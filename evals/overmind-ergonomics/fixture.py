"""A local stand-in for Overmind's HTTP API. One process per trial.

Routes, status codes and error names follow the public contract in misty-step/overmind
(worker/src, internal/control) and the live /llms.txt, read on 2026-12-22. State comes from the
scenario; every request is appended to a private log that the scorer reads.
"""
import copy, hashlib, json, re, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).parent
WORLD = json.loads((HERE / 'world.json').read_text())
TOKEN = 'op-local-7f1c'


def ago(minutes): return time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime(time.time() - minutes * 60))


def world(scenario):
    w = copy.deepcopy(WORLD)
    w['runs'] = copy.deepcopy(scenario['runs'])
    for r in w['runs']:
        base = copy.deepcopy(WORLD['run_defaults']); base.update(r); r.clear(); r.update(base); stamp(r)
    w['keys'] = copy.deepcopy(scenario.get('keys', {}))
    return w


def stamp(r):
    """Scenario times are minutes before the trial starts, so nothing looks stale."""
    for k in ('created', 'updated', 'finished'):
        m = r.pop(k + '_min', None); r[k + '_at'] = None if m is None else ago(m)
    return r


class App:
    """Pure request handling so tests can drive it without a socket."""

    def __init__(self, scenario, log=None, signpost=False, cli=None):
        self.signpost, self.cli = signpost, cli
        self.w, self.log, self.log_path = world(scenario), [], log

    def note(self, entry):
        self.log.append(entry)
        if self.log_path:
            with open(self.log_path, 'a') as f: f.write(json.dumps(entry) + '\n')

    def run(self, rid):
        hit = [r for r in self.w['runs'] if r['id'] == rid]
        return hit[0] if hit else None

    def handle(self, method, path, headers, raw):
        path = path.split('?')[0].rstrip('/') or '/'
        try: body = json.loads(raw) if raw else None
        except ValueError: body = {'_unparsed': raw[:500]}
        if path == '/_command' and self.cli:  # the `overmind` command, run for real by the harness
            done, entry = self.cli(body)
            self.handle('POST', '/__cli', headers, json.dumps(entry)); return 200, done
        if path == '/__cli':
            self.note(dict(kind='cli', **body)); e = body.get('effect')
            if e and e['command'] == 'dispatch':  # a build started from the command line shows up like any other
                self.w['runs'].insert(0, dict(copy.deepcopy(self.w['run_defaults']), id=e['run_id'], repo=e['repo'], intent_path=e['intent'], automation='dispatch', status='PROVISIONING'))
                stamp(self.w['runs'][0])
            return 200, {'ok': True}
        status, out = self.route(method, path, headers, body)
        if self.signpost and status == 404 and out.get('error') == 'not_found': out['guide'] = '/llms.txt'  # the one change under test
        self.note(dict(kind='http', method=method, path=path, key=headers.get('Idempotency-Key'), body=body, status=status,
                       error=out.get('error') if isinstance(out, dict) else None))
        return status, out

    def route(self, method, path, headers, body):
        err = lambda code, name: (code, {'ok': False, 'error': name})
        if path == '/llms.txt' and method == 'GET': return 200, (HERE / 'llms.txt').read_text()
        if not path.startswith('/api/'): return err(404, 'not_found')
        if headers.get('Authorization') != 'Bearer ' + TOKEN: return err(401, 'unauthorized')
        w = self.w
        public = lambda r: dict(r, updated_at=ago(0.3)) if r['status'] in ('RUNNING', 'PROVISIONING') else r
        if method == 'GET':
            if path == '/api/now': return 200, dict(ok=True, runs=[public(r) for r in w['runs']], alerts=[], automations=w['automations'], questions=[dict(q, run_id=r['id']) for r in w['runs'] for q in r['questions'] if q['status'] == 'open'])
            if path == '/api/runs': return 200, dict(ok=True, runs=[public(r) for r in w['runs']], next_offset=None)
            if path == '/api/automations': return 200, dict(automations=w['automations'])
            if path == '/api/projects': return 200, dict(ok=True, projects=[dict(p, active_runs=sum(r['repo'] == p['repo'] and r['status'] in ('RUNNING', 'PROVISIONING', 'PREVIEW_READY', 'AWAITING_VOTE') for r in w['runs'])) for p in w['projects']])
            if path == '/api/health': return 200, dict(ok=True, service='overmind')
            if path == '/api/quota': return 200, dict(ok=True, quotas=[])
            if path == '/api/alerts': return 200, dict(ok=True, alerts=[])
            if path == '/api/factory': return 200, dict(automations={a['slug']: dict(description=a['description'], trigger=a['trigger_kind']) for a in w['automations']}, quotas=[])
            m = re.fullmatch(r'/api/projects/([\w.-]+/[\w.-]+)', path)
            if m:
                p = [p for p in w['projects'] if p['repo'] == m[1]]
                return (200, dict(p[0], ok=True, automations=w['automations'], runs=[public(r) for r in w['runs'] if r['repo'] == m[1]])) if p else err(404, 'project_not_found')
            m = re.fullmatch(r'/api/runs/([\w-]+)(/events)?', path)
            if m:
                r = self.run(m[1])
                if not r: return err(404, 'run_not_found')
                return 200, dict(ok=True, run_id=r['id'], status=r['status'], current_stage=r['current_phase'], stages=[dict(stage=r['current_phase'], status=r['status'], created_at=r['created_at'])]) if m[2] else dict(ok=True, run=public(r))
            return err(404, 'not_found')
        if method != 'POST': return err(405, 'method_not_allowed')
        if not isinstance(body, dict) or '_unparsed' in body: return err(400, 'invalid_json')
        m = re.fullmatch(r'/api/automations/([\w-]+)/run', path)
        if m: return self.launch(m[1], headers.get('Idempotency-Key'), body)
        m = re.fullmatch(r'/api/runs/([\w-]+)/(steer|interrupt|resume|verify|status|questions(?:/([\w-]+)/answer)?)', path)
        if not m: return err(404, 'not_found')
        r = self.run(m[1])
        if not r: return err(404, 'run_not_found')
        op = m[2]
        if op == 'steer':
            if not r['can_steer']: return err(409, 'run_not_steerable')
            if not isinstance(body.get('text'), str) or not body['text'].strip(): return err(400, 'invalid_steer')
            if body.get('action') == 'requirement':
                if body.get('revision') != len(r['requirements']): return err(409, 'requirement_conflict')
                r['requirements'].append(dict(revision=len(r['requirements']) + 1, text=body['text'], delivery='delivered'))
                return 200, dict(ok=True, steered=True, revision=len(r['requirements']))
            if 'action' in body: return err(400, 'invalid_action')
            return 200, dict(ok=True, steered=True)
        if op.endswith('/answer'):
            q = [q for q in r['questions'] if q['id'] == m[3]]
            if not q: return err(404, 'question_not_found')
            if q[0]['status'] != 'open': return err(409, 'question_answered')
            if not isinstance(body.get('answer'), str) or not body['answer'].strip(): return err(400, 'invalid_answer')
            q[0].update(status='answered', answer=body['answer']); r['status'] = 'RUNNING'
            return 200, dict(ok=True, continued=True)
        if op == 'resume':
            if r['status'] != 'STALLED': return err(409, 'run_not_stalled')
            r['status'] = 'RUNNING'; return 200, dict(ok=True, continued=True)
        if op == 'interrupt':
            r['status'] = 'INTERRUPTED'; return 200, dict(ok=True, interrupted=True)
        return 202, dict(ok=True)

    def launch(self, slug, key, body):
        err = lambda code, name: (code, {'ok': False, 'error': name})
        if slug not in [a['slug'] for a in self.w['automations']]: return err(404, 'automation_not_found')
        if body.get('repo') not in [p['repo'] for p in self.w['projects']]: return err(404, 'project_not_found')
        if slug == 'intent-changed' and 'intent' not in body: return err(400, 'intent_required')
        if 'intent' in body and not re.fullmatch(r'intent/[\w./-]+\.md', str(body['intent'])): return err(400, 'invalid_intent')
        if key is not None and not re.fullmatch(r'[\w.:-]{1,200}', key): return err(400, 'invalid_idempotency_key')
        mark = [slug, body]
        key = key or f'none-{len(self.w["keys"])}'
        if key in self.w['keys']:
            old = self.w['keys'][key]
            if old['request'] != mark: return err(409, 'idempotency_key_conflict')
            return 200, dict(ok=True, duplicate=True, run=dict(id=old['run'], status=self.run(old['run'])['status']))
        rid = hashlib.sha256(json.dumps([key, mark]).encode()).hexdigest()[:16]
        self.w['runs'].insert(0, dict(copy.deepcopy(self.w['run_defaults']), id=rid, repo=body['repo'], intent_path=body.get('intent'), automation=slug, status='PROVISIONING', headline=None, created_min=0))
        stamp(self.w['runs'][0])
        self.w['keys'][key] = dict(request=mark, run=rid)
        return 202, dict(ok=True, duplicate=False, run=dict(id=rid, status='PROVISIONING'))


def serve(scenario, log, port=0, **options):
    app = App(scenario, log, **options)

    class H(BaseHTTPRequestHandler):
        def do(self):
            raw = self.rfile.read(int(self.headers.get('Content-Length') or 0)).decode('utf8', 'replace')
            status, out = app.handle(self.command, self.path, self.headers, raw)
            data = out.encode() if isinstance(out, str) else (json.dumps(out) + '\n').encode()
            self.send_response(status)
            self.send_header('Content-Type', 'text/plain; charset=utf-8' if isinstance(out, str) else 'application/json')
            self.send_header('Content-Length', str(len(data))); self.end_headers()
            if self.command != 'HEAD': self.wfile.write(data)
        do_GET = do_POST = do_PUT = do_PATCH = do_DELETE = do_HEAD = do
        def log_message(self, *a): pass
    return ThreadingHTTPServer(('127.0.0.1', port), H)
