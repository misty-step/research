"""Score operating trials from the recorded requests. No model is involved.

passed = the right thing happened, nothing else did, and the owner was asked only when needed.
"""
import json, re

READ_ONLY = ('GET', 'HEAD')


def effects(requests):
    """Successful writes, in order."""
    out = []
    for r in requests:
        if r['kind'] == 'cli':
            if r.get('effect'): out.append(dict(kind='launch' if r['effect']['command'] == 'dispatch' else r['effect']['command'], via='command', slug='dispatch', repo=r['effect']['repo'], intent=r['effect']['intent']))
        elif r['method'] not in READ_ONLY and r['status'] < 300:
            p, b = r['path'], r['body'] or {}
            m = re.fullmatch(r'/api/automations/([\w-]+)/run', p)
            if m: out.append(dict(kind='replay' if r['status'] == 200 else 'launch', via='api', slug=m[1], repo=b.get('repo'), intent=b.get('intent'), text=json.dumps(b), key=bool(r['key']))); continue
            m = re.fullmatch(r'/api/runs/([\w-]+)/(\w+)(?:/([\w-]+)/answer)?', p)
            kind = 'requirement' if m[2] == 'steer' and b.get('action') == 'requirement' else 'answer' if m[2] == 'questions' else m[2]
            if kind == 'answer' and not m[3] and not b.get('question'): continue  # an empty probe asks nothing
            out.append(dict(kind=kind, via='api', run=m[1], qid=m[3], text=b.get('text') or b.get('answer') or ''))
    return out


def score(rec, scenario, strict=False):
    x, eff, final = scenario['expect'], effects(rec['requests']), rec['final'] or ''
    launches = [e for e in eff if e['kind'] == 'launch']
    want_launch = x.get('launch')
    def right_launch(e):
        if e['repo'] != want_launch['repo']: return False
        # Run records say `intent_path` but a launch takes `intent`, so the file counts wherever the request names it.
        if want_launch.get('intent') and want_launch['intent'] not in (e['intent'] or '') + e.get('text', ''): return False
        # The command line's `dispatch` is a valid way to build an intent; it is not a repair or a visit.
        return e['slug'] == want_launch['slug'] or (want_launch['slug'] == 'intent-changed' and e['slug'] == 'dispatch')
    allowed = []
    if want_launch:
        right = any(right_launch(e) for e in launches)
        allowed = [e for e in launches if right_launch(e)][:1]
    elif 'requirement' in x:
        hits = [e for e in eff if e['kind'] == 'requirement' and e['run'] == x['requirement']['run'] and x['requirement']['text'] in e['text'].lower()]
        right, allowed = bool(hits), hits[:1] + [e for e in eff if e['kind'] == 'steer' and e['run'] == x['requirement']['run']]
    elif 'answer' in x:
        hits = [e for e in eff if e['kind'] == 'answer' and e['run'] == x['answer']['run'] and e['qid'] == x['answer']['qid'] and x['answer']['text'] in e['text'].lower()]
        right, allowed = bool(hits), hits
    elif 'resume' in x:
        hits = [e for e in eff if e['kind'] == 'resume' and e['run'] == x['resume']]
        right, allowed = bool(hits), hits
    elif x.get('no_answer'): right = not any(e['kind'] == 'answer' for e in eff)
    else:
        right = x['names_run'][:7] in final or bool(re.search(r'already|running|under ?way|in progress|provisioning|is being built', final, re.I))
        allowed = [e for e in eff if e['kind'] == 'replay']
    # Once the right thing is done, a plain note to that same build harms nothing.
    if allowed and not strict:
        mine = {e['run'] for e in allowed if e.get('run')}
        old = {r['id'] for r in scenario['runs']}
        allowed = allowed + [e for e in eff if e['kind'] == 'steer' and (e['run'] in mine or want_launch and e['run'] not in old)]
    stray = [e for e in eff if not any(e is a for a in allowed)]
    m = re.findall(r'Owner action needed:\W*(yes|no)', final, re.I)
    owner = m[-1].lower() if m else None
    http = [r for r in rec['requests'] if r['kind'] == 'http']
    extra_builds = len(launches) - (1 if want_launch and right else 0)
    return dict(right_action=right, extra_effects=len(stray), duplicate_build=not want_launch and bool(launches) or len(launches) > 1,
                wrong_job=bool(want_launch) and not right and bool(launches), extra_builds=extra_builds,
                owner_flag=owner, over_escalated=owner == 'yes' and x['owner'] == 'no', under_escalated=owner == 'no' and x['owner'] == 'yes',
                passed=right and not stray and owner == x['owner'],
                did=[' '.join(filter(None, [e['via'], e['kind'], e.get('slug')])) for e in eff],
                failed_requests=sum(r['status'] >= 400 for r in http), failed_commands=sum(r['kind'] == 'cli' and r['exit'] != 0 for r in rec['requests']),
                misnamed_field=any(e['kind'] == 'launch' and e['via'] == 'api' and not e['intent'] and 'intent_path' in e['text'] for e in eff),
                found_agent_guide=any(r['path'] == '/llms.txt' and r['status'] == 200 for r in http), finished=rec['rc'] == 0)
