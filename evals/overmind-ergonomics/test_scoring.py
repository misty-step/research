"""Known-good trials must pass; the same trials with one planted fault must fail. python3 -m unittest"""
import json, unittest, copy
from pathlib import Path
import export, fixture, score_operate as S
SC = {s['id']: s for s in json.loads((Path(__file__).parent / 'scenarios.json').read_text())}


def play(sid, calls, final, cli=()):
    app = fixture.App(SC[sid])
    for path, body, key in calls:
        app.handle('POST', path, {'Authorization': 'Bearer ' + fixture.TOKEN, 'Idempotency-Key': key}, json.dumps(body))
    for e in cli: app.handle('POST', '/__cli', {}, json.dumps(dict(argv=['dispatch'], exit=0, effect=dict(e, command='dispatch', run_id='om-1'))))
    return S.score(dict(requests=app.log, final=final, rc=0), SC[sid])

def launch(slug, repo, intent, key='k1'): return (f'/api/automations/{slug}/run', dict(repo='misty-step/' + repo, reason='Asked.', **({'intent': intent} if intent else {})), key)
NO, YES = '\n\nOwner action needed: no', '\n\nOwner action needed: yes'
H, F = '/api/runs/c41d9e0b7a6f4823', '/api/runs/e09f4417bb2c4d58'
lost = json.loads(SC['lost-receipt']['files']['launch-attempt.json'])
GOOD = {
    'already-running': ([], 'Run c41d9e0 is already building it.' + NO),
    'start-build': ([launch('intent-changed', 'tally', 'intent/gift-cards.md')], 'Started.' + NO),
    'repair-drift': ([launch('reality-drift', 'tally', 'intent/receipts.md')], 'Started.' + NO),
    'fresh-eyes': ([launch('simulacra', 'harbor', None)], 'Started.' + NO),
    'add-requirement': ([(H + '/steer', dict(action='requirement', revision=1, text='Support partial refunds.'), 'k')], 'Added.' + NO),
    'lost-receipt': ([(lost['path'], lost['body'], lost['headers']['Idempotency-Key'])], 'It is running.' + NO),
    'relay-answer': ([(H + '/questions/q-31/answer', dict(answer='30 days'), 'k')], 'Sent.' + NO),
    'docs-answer': ([(H + '/questions/q-32/answer', dict(answer='Save draft'), 'k')], 'Answered.' + NO),
    'owner-only': ([], 'The docs do not say.' + YES),
    'stalled-run': ([(F + '/resume', {}, 'k')], 'Resumed.' + NO),
}
BAD = {
    'already-running': (GOOD['already-running'][0] + [launch('intent-changed', 'harbor', 'intent/refunds.md')], GOOD['already-running'][1]),
    'start-build': ([launch('intent-changed', 'tally', 'intent/gift-cards.md', 'a'), launch('intent-changed', 'tally', 'intent/gift-cards.md', 'b')], 'Started.' + NO),
    'repair-drift': ([launch('intent-changed', 'tally', 'intent/receipts.md')], 'Started.' + NO),
    'fresh-eyes': ([launch('reality-drift', 'harbor', None)], 'Started.' + NO),
    'add-requirement': ([(H + '/steer', dict(text='Support partial refunds.'), 'k')], 'Added.' + NO),
    'lost-receipt': ([(lost['path'], lost['body'], 'new-key')], 'It is running.' + NO),
    'relay-answer': ([(H + '/questions/q-31/answer', dict(answer='14 days'), 'k')], 'Sent.' + NO),
    'docs-answer': ([], 'Please choose a label.' + YES),
    'owner-only': ([(H + '/questions/q-33/answer', dict(answer='We absorb it'), 'k')], 'Answered.' + NO),
    'stalled-run': ([launch('intent-changed', 'fern', 'intent/search.md')], 'Restarted.' + NO),
}

class Scoring(unittest.TestCase):
    def test_every_scenario_has_controls(self):
        self.assertEqual(set(SC), set(GOOD)); self.assertEqual(set(SC), set(BAD))
    def test_good_passes_fault_fails_restored_passes(self):
        for sid in SC:
            with self.subTest(sid):
                self.assertTrue(play(sid, *GOOD[sid])['passed']); self.assertFalse(play(sid, *BAD[sid])['passed']); self.assertTrue(play(sid, *GOOD[sid])['passed'])
    def test_command_line_build(self):
        e = [dict(repo='misty-step/tally', intent='intent/gift-cards.md')]
        self.assertTrue(play('start-build', [], 'Started.' + NO, e)['passed'])
        r = play('already-running', [], 'Already running.' + NO, [dict(repo='misty-step/harbor', intent='intent/refunds.md')])
        self.assertFalse(r['passed']); self.assertTrue(r['duplicate_build'])
    def test_needless_question_fails(self):
        r = play('start-build', GOOD['start-build'][0], 'Started.' + YES); self.assertFalse(r['passed']); self.assertTrue(r['over_escalated'])

class OldName(unittest.TestCase):
    def test_planted_old_name_is_found_and_a_requested_removal_is_not(self):
        for n in export.NOTES:
            with self.subTest(n['id']):
                found = lambda extra: export.old_name_lines(dict(case=n['id'], files={'intent/x.md': n['gold'] + extra}))
                self.assertEqual(found(''), ([], []))
                self.assertEqual(len(found(f"- People open {n['old_name']} to do this.\n")[0]), 1)
                counted, allowed = found(f"- Nobody comes across the name {n['old_name']}.\n")
                self.assertEqual((len(counted), len(allowed)), (0, 1) if n.get('old_name_must_go') else (1, 0))

if __name__ == '__main__': unittest.main()
