"""Blind judging of written intents: python3 judge.py TRIALS_DIR OUT_DIR

Two judges from different companies see every intent for one voice note at once, in shuffled order under random
codes, mixed with four planted controls: a known-good intent and copies with one fault each.
"""
import json, random, re, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).parent
NOTES = json.loads((HERE / 'voice-notes.json').read_text())
RUBRIC = (HERE / 'prompts/judge.txt').read_text()
FAULTS = {
    'recipe': lambda n: n['gold'].replace('## What people get\n', '## What people get\n- Build this as a scheduled background job that reads from a Postgres table.\n'),
    'dropped': None,  # one fact removed, below
    'invented': lambda n: n['gold'].replace('## We will know', '- Regular customers earn 10 loyalty points each time they use it.\n\n## We will know').replace('\n\n- Regular', '\n- Regular'),
}
DROP = {'waitlist': 'Nobody gets a text', 'gift-cards': 'A card never expires', 'plant-search': 'Results never show', 'pause-letters': 'Writers see', 'gym-entry': 'Day guests pay', 'shared-list': 'Anyone can undo'}


def controls(n):
    drop = '\n'.join(l for l in n['gold'].split('\n') if DROP[n['id']] not in l)
    assert drop != n['gold']
    return {'good': n['gold'], 'recipe': FAULTS['recipe'](n), 'dropped': drop, 'invented': FAULTS['invented'](n)}


def ask(judge, prompt):
    with tempfile.TemporaryDirectory() as d:
        if judge == 'astra':
            out = Path(d) / 'last.txt'
            subprocess.run(['codex', 'exec', '-m', 'gpt-6.3-astra', '-c', 'model_reasoning_effort=medium', '--skip-git-repo-check', '-s', 'read-only', '-C', d, '-o', str(out), '-'], input=prompt, text=True, capture_output=True, timeout=400, check=True)
            text = out.read_text()
        else:
            p = subprocess.run(['claude', '-p', '--model', 'claude-opus-5-6', '--effort', 'medium', '--output-format', 'json', '--setting-sources', 'project', '--strict-mcp-config', '--disable-slash-commands', '--tools', ''], input=prompt, text=True, capture_output=True, cwd=d, timeout=400, check=True)
            text = json.loads(p.stdout)['result']
    return json.loads(text[text.index('{'):text.rindex('}') + 1])


def job(trials, out, n, judge):
    dest = out / f'judge.{n["id"]}.{judge}.json'
    if dest.exists(): return
    docs = {}
    for f in sorted(trials.glob(f'author.{n["id"]}.*.json')):
        r = json.loads(f.read_text()); md = {k: v for k, v in r['new_files'].items() if k.startswith('intent/')}
        docs[r['name']] = '\n\n'.join(md.values()) or '(no file was written)'
    docs |= {f'control.{n["id"]}.{k}': v for k, v in controls(n).items()}
    rng = random.Random(f'{n["id"]}-{judge}'); order = sorted(docs); rng.shuffle(order)
    codes = {c: name for c, name in zip(rng.sample([a + b for a in 'BCDFGHJKLMNPQRSTVWXZ' for b in '23456789'], len(order)), order)}
    prompt = RUBRIC.format(about=n['about'], note=n['note'], facts='\n'.join(f'{i + 1}. {f}' for i, f in enumerate(n['facts'])), docs='\n\n'.join(f'<document code="{c}">\n{docs[name]}\n</document>' for c, name in codes.items()))
    ans = ask(judge, prompt)
    assert set(ans) == set(codes), (n['id'], judge, set(ans) ^ set(codes))
    dest.write_text(json.dumps({codes[c]: a for c, a in ans.items()}, indent=1)); print(dest.name, flush=True)


if __name__ == '__main__':
    trials, out = map(Path, sys.argv[1:3]); out.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(12) as pool:
        for f in [pool.submit(job, trials, out, n, j) for n in NOTES for j in ('astra', 'opus')]: f.result()
