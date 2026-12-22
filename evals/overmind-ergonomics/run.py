"""Run fresh-agent trials: python3 run.py OUT_DIR WORKERS REPS_OPERATE REPS_AUTHOR

Each trial is a new session in a new home and folder, as a separate Linux user that cannot read this folder.
"""
import hashlib, json, os, queue, random, shutil, subprocess, sys, threading, time
from pathlib import Path
import fixture

HERE = Path(__file__).parent
MODELS = {'opus': 'claude-opus-5-6', 'sonnet': 'claude-sonnet-5-6', 'astra': 'gpt-6.3-astra'}
GUIDES = {'operate': ['none', 'signpost', 'skill'], 'author': ['none', 'skill']}
EFFORT = 'medium'
SCEN = {s['id']: s for s in json.loads((HERE / 'scenarios.json').read_text())}
NOTES = {n['id']: n for n in json.loads((HERE / 'voice-notes.json').read_text())}
PROMPT = {p: (HERE / f'prompts/{p}.txt').read_text() for p in ('operate', 'author', 'guide')}
SUDO = ['sudo', '-u', 'bench']
PATHV = '/opt/bench/bin:/opt/bench/node/bin:/usr/local/bin:/usr/bin:/bin'
EXAMPLE = """# Order confirmation

## Why
People who have just paid want to know it worked.

## What people get
- A confirmation on screen as soon as they pay, and by email within a minute.
- The email says what they bought, what it cost and who to contact.

## We will know it works when
- Someone who has just paid can find the confirmation again without searching.
"""


def workspace(wd, task, item, guide):
    files = {'intent/order-confirmation.md': EXAMPLE}
    if task == 'author':
        files['README.md'] = f"# {item['product']}\n\n{item['about']} It was called {item['old_name']} until June 2026; use {item['product']} everywhere.\n\n`intent/` holds one file per promise.\n"
    else:
        name = item['runs'][0]['repo'].split('/')[1]
        files['README.md'] = f"# {name.title()}\n\nThe repository for misty-step/{name}. `intent/` holds one file per promise.\n"
        for p in {r['intent_path'] for r in item['runs']} | {item['expect'].get('launch', {}).get('intent')} - {None}:
            title = Path(p).stem.replace('-', ' ').capitalize()
            files[p] = f"# {title}\n\n## Why\nCustomers ask for this every week.\n\n## What people get\n- {title} that works on the live site, start to finish, on a phone or a computer.\n"
        files.update(item['files'])
    if guide == 'skill':
        for f in ('SKILL.md', 'references/api.md'): files['overmind-skill/' + f] = (HERE / 'skill' / f).read_text()
    for p, text in files.items():
        (wd / p).parent.mkdir(parents=True, exist_ok=True); (wd / p).write_text(text)
    g = lambda *a: subprocess.run(['git', '-c', 'user.name=studio', '-c', 'user.email=studio@localhost', *a], cwd=wd, check=True, capture_output=True)
    g('init', '-q', '-b', 'master'); g('add', '-A'); g('commit', '-qm', 'Snapshot')
    return set(files)


def command(model, home, wd):
    if model.startswith('claude'):
        return ['claude', '-p', '--model', model, '--effort', EFFORT, '--output-format', 'stream-json', '--verbose', '--dangerously-skip-permissions',
                '--setting-sources', 'project', '--strict-mcp-config', '--disable-slash-commands', '--tools', 'Bash,Read,Edit,Write,Glob,Grep']
    return ['codex', 'exec', '--json', '-m', model, '-c', f'model_reasoning_effort={EFFORT}', '--dangerously-bypass-approvals-and-sandbox', '--skip-git-repo-check', '-C', str(wd), '-']


def real_command(url):
    """Runs the installed `overmind` for a trial, as the trial's user and in its folder.

    `dispatch` and `verify <url>` would start paid sandboxes, so they run the command's own --dry-run checks and,
    if those accept, return the receipt. Everything else is passed through untouched, without studio sign-ins.
    """
    def call(req):
        a = [str(x) for x in req['argv']]
        held = bool(a) and (a[0] == 'dispatch' or (a[0] == 'verify' and len(a) > 1 and a[1].startswith('http'))) and not {'--dry-run', '--help'} & set(a)
        p = subprocess.run([*SUDO, 'env', '-i', '-C', req['cwd'], 'HOME=/home/bench', f'PATH={PATHV}', f'OVERMIND_URL={url()}', '/opt/bench/node/bin/node', '/opt/bench/ovm/bin/overmind', *a, *(['--dry-run'] if held else [])],
                           capture_output=True, text=True, stdin=subprocess.DEVNULL, timeout=90)
        out, effect = p.stdout, None
        if held and p.returncode == 0:
            r = json.loads(out)
            effect = dict(command=a[0], repo=r['repo'], intent=r.get('intent'), run_id=r['run_id'])
            out = json.dumps(dict(ok=True, run_id=r['run_id'], repo=r['repo'], intent=r.get('intent'), arms=[dict(arm_role=x['arm_role'], model=x['model'], effort=x.get('effort'), status='launched') for x in r.get('arms', [])]), indent=2) + '\n'
        return dict(stdout=out, stderr=p.stderr, exit=p.returncode), dict(argv=[x[:300] for x in a], exit=p.returncode, effect=effect)
    return call


def parse(model, out, home):
    final, tools, served, cost, usage = '', 0, set(), None, None
    for line in out.splitlines():
        try: e = json.loads(line)
        except ValueError: continue
        if model.startswith('claude'):
            if e.get('type') == 'assistant':
                served.add(e['message']['model']); tools += sum(b.get('type') == 'tool_use' for b in e['message'].get('content', []))
            if e.get('type') == 'result': final, cost, usage = e.get('result') or '', e.get('total_cost_usd'), e.get('usage')
        else:
            i = e.get('item', {})
            if e.get('type') == 'item.completed':
                if i.get('type') == 'agent_message': final = i['text']
                elif i.get('type') in ('command_execution', 'file_change'): tools += 1
            if e.get('type') == 'turn.completed': usage = e.get('usage')
    if not model.startswith('claude'):
        p = subprocess.run([*SUDO, 'bash', '-c', f"grep -rhoE '\"model\":\"[^\"]+\"' {home}/.codex/sessions | sort -u"], capture_output=True, text=True)
        served = {l.split('"')[3] for l in p.stdout.split('\n') if l}
    return dict(final=final, tools=tools, served=sorted(served), cost_usd=cost, usage=usage)


def trial(out, task, case, arm, guide, rep):
    name = f'{task}.{case}.{arm}.{guide}.r{rep}'
    dest = out / f'{name}.json'
    if dest.exists(): return
    item = SCEN[case] if task == 'operate' else NOTES[case]
    tag = '%08x' % random.randrange(2**32)
    wd, home = Path(f'/opt/bench/work/{tag}/repo'), f'/home/bench/h/{tag}'
    wd.mkdir(parents=True)
    given = workspace(wd, task, item, guide)
    log = out / f'{name}.requests.jsonl'; log.unlink(missing_ok=True)
    head = subprocess.run(['git', 'rev-parse', '--short', 'HEAD'], cwd=wd, capture_output=True, text=True).stdout.strip()
    state = json.loads(json.dumps(item).replace('"commit_sha": "HEAD"', f'"commit_sha": "{head}"')) if task == 'operate' else dict(runs=[])
    srv = fixture.serve(state, log, signpost=guide == 'signpost', cli=real_command(lambda: f'http://127.0.0.1:{srv.server_port}'))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    prompt = PROMPT[task].format(guide=PROMPT['guide'] if guide == 'skill' else '', message=item['message'] if task == 'operate' else item['note'])
    model = MODELS[arm]
    subprocess.run([*SUDO, 'mkdir', '-p', home + '/.codex'], check=True)
    if arm == 'astra':
        subprocess.run([*SUDO, 'bash', '-c', f'umask 077; cat > {home}/.codex/auth.json'], input=Path('~/.codex/auth.json').expanduser().read_text(), text=True, check=True)
    subprocess.run(['sudo', 'chown', '-R', 'bench:bench', str(wd.parent)], check=True)
    env = {'HOME': home, 'PATH': PATHV, 'LANG': 'C.UTF-8', 'DISABLE_AUTOUPDATER': '1', 'DISABLE_TELEMETRY': '1', 'CLAUDE_CODE_DISABLE_BACKGROUND_TASKS': '1'}
    if task == 'operate': env.update(OVERMIND_URL=f'http://127.0.0.1:{srv.server_port}', OVERMIND_OPERATOR_TOKEN=fixture.TOKEN)
    keep = 'CLAUDE_CODE_OAUTH_TOKEN' if arm != 'astra' else 'LANG'
    t = time.time()
    try:
        p = subprocess.run(['sudo', f'--preserve-env={keep}', '-u', 'bench', 'env', *[f'{k}={v}' for k, v in env.items()], *command(model, home, wd)],
                           input=prompt, text=True, capture_output=True, cwd=wd, timeout=240)
        so, se, rc = p.stdout, p.stderr, p.returncode
    except subprocess.TimeoutExpired as e:
        so, se, rc = (e.stdout or b'').decode(errors='replace'), 'timeout', 124
    wall = time.time() - t
    srv.shutdown(); srv.server_close()
    subprocess.run(['sudo', 'chown', '-R', 'user:user', str(wd.parent)], check=True)
    changed = {}
    for f in wd.rglob('*'):
        rel = str(f.relative_to(wd))
        if f.is_file() and not rel.startswith('.git/'):
            text = f.read_text(errors='replace')
            if rel not in given: changed[rel] = text[:20000]
    touched = subprocess.run(['git', '-c', 'safe.directory=*', 'log', '-1', '--format=%s'], cwd=wd, capture_output=True, text=True).stdout.strip()
    edits = subprocess.run(['git', '-c', 'safe.directory=*', 'diff', '--name-only', '--diff-filter=MD', 'HEAD~0' if touched == 'Snapshot' else 'HEAD~1'], cwd=wd, capture_output=True, text=True).stdout.split()
    raw = out / 'raw'; raw.mkdir(exist_ok=True); (raw / f'{name}.jsonl').write_text(so)
    rec = dict(name=name, task=task, case=case, arm=arm, model=model, effort=EFFORT, guide=guide, rep=rep, started=int(t), wall_s=round(wall, 1), rc=rc, stderr=se[-400:] if rc else '',
               prompt_sha256=hashlib.sha256(prompt.encode()).hexdigest(), new_files=changed, edited_files=edits,
               requests=[json.loads(l) for l in log.read_text().splitlines()] if log.exists() else [], **parse(model, so, home))
    dest.write_text(json.dumps(rec, indent=1))
    shutil.rmtree(wd.parent); subprocess.run([*SUDO, 'rm', '-rf', home])
    print(time.strftime('%H:%M:%S'), name, f'rc={rc} {wall:.0f}s tools={rec["tools"]} served={rec["served"]}', flush=True)


if __name__ == '__main__':
    out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
    only = sys.argv[5].split(',') if len(sys.argv) > 5 else None
    cells = [(t, c, a, g, r) for t, cases, reps in (('operate', SCEN, int(sys.argv[3])), ('author', NOTES, int(sys.argv[4])))
             for r in range(1, reps + 1) for c in cases for a in MODELS for g in GUIDES[t]]
    random.Random(1222).shuffle(cells)
    q = queue.Queue()
    for c in cells:
        if not only or any(o in '.'.join(map(str, c)) for o in only): q.put(c)
    def work():
        while True:
            try: c = q.get_nowait()
            except queue.Empty: return
            try: trial(out, *c)
            except Exception as e: print('ERR', c, repr(e), flush=True)
    ts = [threading.Thread(target=work) for _ in range(int(sys.argv[2]))]
    [t.start() for t in ts]; [t.join() for t in ts]
