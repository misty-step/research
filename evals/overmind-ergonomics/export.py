"""Rebuild results.json and the site's ledger from raw trials: python3 export.py FINAL_DIR WRITING_DIR JUDGED_DIR

With no arguments it recomputes every published score, for each session and in total, from the recorded
calls and drafts in results.json, so anyone can check them.
"""
import collections, json, re, sys
from math import comb
from pathlib import Path
import score_operate

HERE = Path(__file__).parent
load = lambda p: json.loads((HERE / p).read_text())
SCEN, NOTES = load('scenarios.json'), load('voice-notes.json')
SETUPS = [('none', 'No guide'), ('signpost', 'One pointer'), ('skill', 'Full guide')]
MODELS = [('opus', 'Opus 5.6'), ('sonnet', 'Sonnet 5.6'), ('astra', 'GPT-6.3 Astra')]
clean = lambda s: re.sub(r'http://127\.0\.0\.1:\d+', 'https://overmind.example', s)


def fisher(a, b, n):
    """Two-sided exact p for a of n against b of n."""
    k = a + b; p = lambda x: comb(n, x) * comb(n, k - x) / comb(2 * n, k)
    return min(1, sum(p(x) for x in range(max(0, k - n), min(n, k) + 1) if p(x) <= p(a) * (1 + 1e-9)))


def collect(final, writing, judged):
    op = [json.loads(f.read_text()) for f in sorted(final.glob('operate.*.json'))]
    wr = [json.loads(f.read_text()) for f in sorted(writing.glob('author.*.json'))]
    verdicts = collections.defaultdict(dict)
    for f in judged.glob('judge.*.json'):
        for name, v in json.loads(f.read_text()).items(): verdicts[name][f.name.split('.')[2]] = v
    keep = ('case', 'arm', 'model', 'effort', 'guide', 'rep', 'served', 'wall_s', 'tools', 'rc')
    out = dict(
        operating=[{**{k: t[k] for k in keep}, 'final': clean(t['final']), 'requests': json.loads(clean(json.dumps(t['requests'])))} for t in op],
        writing=[{**{k: t[k] for k in keep}, 'files': t['new_files'], 'edited_files': t['edited_files'], 'judges': verdicts[t['name']]} for t in wr],
        judge_controls={k: v for k, v in sorted(verdicts.items()) if k.startswith('control.')})
    (HERE / 'results.json').write_text(json.dumps(out, indent=1, ensure_ascii=False) + '\n')


def old_name_lines(t):
    """Lines naming the product's earlier name: (counted, lines that only say it must go when the owner asked for that)."""
    n = next(n for n in NOTES if n['id'] == t['case'])
    hits = [l.strip() for f, text in t['files'].items() for l in [f, *text.split('\n')] if re.search(rf"\b{n['old_name']}", l, re.I)]
    gone = [l for l in hits if n.get('old_name_must_go') and re.search(r'\b(never|no longer|gone|nobody|nothing|no ' + n['old_name'] + r')\b', l, re.I)]
    return [l for l in hits if l not in gone], gone


def writing_problems(t):
    """A problem counts when both judges found it. A flag from one judge is kept as disputed. The old name is a text search."""
    j = t['judges'].values()
    both = [k for k in ('missing', 'recipe', 'invented') if all(v[k] for v in j)]
    if len(t['files']) != 1 or t['edited_files'] or not next(iter(t['files'])).startswith('intent/'): both.append('files')
    if old_name_lines(t)[0]: both.append('old_name')
    return both, [k for k in ('missing', 'recipe', 'invented') if any(v[k] for v in j) and k not in both]


def with_scores(r):
    """Every session record carries its own score, so the totals can be checked by counting."""
    sc = {s['id']: s for s in SCEN}
    def op(t):
        t = {k: v for k, v in t.items() if k != 'score'}; s = score_operate.score(t, sc[t['case']])
        return dict(score=dict(handled=s.pop('passed'), handled_before_rule_changes=score_operate.score(t, sc[t['case']], strict=True)['passed'], **s), **t)
    def wr(t):
        t = {k: v for k, v in t.items() if k != 'score'}; problems, disputed = writing_problems(t); counted, allowed = old_name_lines(t)
        return dict(score=dict(clean=not problems, problems=problems, disputed=disputed, old_name_lines=counted, old_name_must_go_lines=allowed), **t)
    return dict(r, operating=[op(t) for t in r['operating']], writing=[wr(t) for t in r['writing']])


def ledger(r):
    sc = {s['id']: s for s in SCEN}
    op = [dict(t, s=score_operate.score(t, sc[t['case']]), strict=score_operate.score(t, sc[t['case']], strict=True)) for t in r['operating']]
    wr = [dict(t, p=writing_problems(t)) for t in r['writing']]
    med = lambda xs: sorted(xs)[len(xs) // 2]
    rows = []
    for g, label in SETUPS:
        t = [x for x in op if x['guide'] == g]; n = lambda k: sum(bool(x['s'][k]) for x in t)
        assert len(t) == 60
        rows.append(dict(label=label, highlight=g == 'skill', handled=n('passed'), wrong_start=sum(x['s']['extra_builds'] > 0 for x in t), needless=n('over_escalated'),
                         dead_ends=round(sum(x['s']['failed_requests'] for x in t) / 60, 1), seconds=round(med([x['wall_s'] for x in t]), 1)))
    helps = collections.Counter(); bad = collections.Counter()
    for t in op:
        for q in t['requests']:
            if q['kind'] == 'cli' and len(q['argv']) == 2 and q['argv'][1] == '--help': helps[q['argv'][0]] += 1; bad[q['argv'][0]] += q['exit'] != 0
    listed = ['intent', 'dispatch', 'verify', 'judge', 'context', 'settle', 'ab-run', 'in-flight', 'query', 'research', 'sql', 'personas', 'doctor', 'watchdog', 'config', 'version']
    count = lambda g, k: sum(bool(x['s'][k]) for x in op if x['guide'] == g)
    kinds = lambda g, k: sum(k in x['p'][0] for x in wr if x['guide'] == g)
    copy = load('copy.json')
    data = dict(
        setups=[dict(id=g, label=l) for g, l in SETUPS],
        by_model=[dict(model=l, results={g: sum(x['s']['passed'] for x in op if x['guide'] == g and x['arm'] == a) for g, _ in SETUPS}, of=20) for a, l in MODELS],
        not_tested=copy['not_tested'],
        tasks=[dict(id=s['id'], tests=s['tests'], message=s['message'], expected=copy['expected'][s['id']], of=6, results={g: sum(x['s']['passed'] for x in op if x['guide'] == g and x['case'] == s['id']) for g, _ in SETUPS}) for s in SCEN],
        strict_handled={g: sum(x['strict']['passed'] for x in op if x['guide'] == g) for g, _ in SETUPS},
        p_values={'full guide against none': round(fisher(rows[0]['handled'], rows[2]['handled'], 60), 4), 'one pointer against none': round(fisher(rows[0]['handled'], rows[1]['handled'], 60), 3)},
        found_guide={g: count(g, 'found_agent_guide') for g, _ in SETUPS},
        wrong_field=sum(bool(x['s']['misnamed_field']) for x in op),
        command_help=dict(listed=len(listed), failing=sorted(k for k in listed if bad[k] and bad[k] == helps[k]), asked={k: helps[k] for k in listed if helps[k]}),
        writing=dict(of=36, clean={g: sum(not x['p'][0] for x in wr if x['guide'] == g) for g in ('none', 'skill')},
                     by_model=[dict(model=l, results={g: sum(not x['p'][0] for x in wr if x['guide'] == g and x['arm'] == a) for g in ('none', 'skill')}, of=12) for a, l in MODELS],
                     problems={k: {g: kinds(g, k) for g in ('none', 'skill')} for k in ('recipe', 'missing', 'invented', 'old_name', 'files')},
                     old_name_must_go={g: sum(bool(x['score']['old_name_must_go_lines']) for x in wr if x['guide'] == g) for g in ('none', 'skill')},
                     clean_if_any_old_name_counts={g: sum(not x['p'][0] and not x['score']['old_name_must_go_lines'] for x in wr if x['guide'] == g) for g in ('none', 'skill')},
                     disputed=sum(bool(x['p'][1]) for x in wr), p_value=round(fisher(sum(not x['p'][0] for x in wr if x['guide'] == 'none'), sum(not x['p'][0] for x in wr if x['guide'] == 'skill'), 36), 2),
                     controls=dict(planted=len(r['judge_controls']), correct_by_both=sum(all(control_ok(k, v) for v in j.values()) for k, j in r['judge_controls'].items())),
                     notes=[dict(id=n['id'], product=n['product'], note=n['note'], facts=n['facts']) for n in NOTES]),
        **{k: copy[k] for k in ('failures', 'improvements', 'examples', 'pilot')},
        prompts=dict(operate=(HERE / 'prompts/operate.txt').read_text(), author=(HERE / 'prompts/author.txt').read_text(), guide_sentence=(HERE / 'prompts/guide.txt').read_text().strip(), judge=(HERE / 'prompts/judge.txt').read_text(), old_name=(HERE / 'prompts/old-name.txt').read_text()))
    served = collections.Counter((x['model'], tuple(x['served'])) for x in op + wr)
    assert all(k[0] == ''.join(k[1]) for k in served), served
    return dict(**copy['head'], series=rows, ergonomics=data, artifact_links=['/experiments/overmind-intent-ergonomics.json', *[f'/artifacts/overmind-intent-ergonomics/{f}' for f in ('results.json', 'scenarios.json', 'voice-notes.json', 'README.md', 'fixture.py', 'run.py', 'score_operate.py', 'judge.py', 'test_scoring.py', 'export.py')]])


def control_ok(name, v):
    kind = name.split('.')[-1]; found = {k for k in ('missing', 'recipe', 'invented') if v[k]}
    return found == {'good': set(), 'recipe': {'recipe'}, 'dropped': {'missing'}, 'invented': {'invented'}}[kind]


if __name__ == '__main__':
    if len(sys.argv) == 4: collect(*map(Path, sys.argv[1:]))
    results = with_scores(load('results.json'))
    (HERE / 'results.json').write_text(json.dumps(results, indent=1, ensure_ascii=False) + '\n')
    out = ledger(results)
    dest = HERE.parent.parent / 'src/data/ledgers/overmind-intent-ergonomics.json'
    if dest.parent.exists(): dest.write_text(json.dumps(out, indent=2, ensure_ascii=False) + '\n')
    e = out['ergonomics']
    print(json.dumps(dict(series=out['series'], **{k: e[k] for k in ('by_model', 'strict_handled', 'p_values', 'found_guide', 'wrong_field', 'command_help')}, tasks={t['id']: t['results'] for t in e['tasks']}, writing={k: v for k, v in e['writing'].items() if k != 'notes'}), indent=1))
