"""Blind adjudication of policy comparisons by a second vendor (gpt-6.3-astra)."""
import json,os,random,sys,time,threading,queue
from score_pdf import *; from grade_code import codex,js
OUT='/bench/out/gpdf'; os.makedirs(OUT,exist_ok=True); W='/bench/work/gp'; os.makedirs(W,exist_ok=True)
P='''You are checking an anonymous comparison report of two insurance policies against the known list of changes that were planted between them. Do not guess who wrote it. Use only what is below; run no commands.

Planted changes (every real difference comes from one of these; an added endorsement may bring several clauses):
{truth}

Harmless rewrites (reporting one of these as a coverage change is a false alarm):
{decoys}

Report items:
{items}

For each planted change, decide whether some report item states that change correctly (right subject, right direction, right amounts or terms). Partial or vague mentions do not count. Then list report items that are false alarms: not a real difference, or materially misdescribed. An item that repeats or splits a planted change correctly is a duplicate, not a false alarm.
Reply with only JSON: {{"found":["ID",...],"not_found":["ID",...],"duplicates":[item numbers],"false_alarms":[{{"item":n,"why":"..."}}]}}'''
def job(run):
    f=f'{OUT}/{run}.json'
    if os.path.exists(f): return
    r=json.load(open(f'/bench/out/pdf/{run}.json')); s=score(r,f"{PD}/{r['pair']}"); T=json.load(open(f"{PD}/{r['pair']}/truth.json"))
    pr=P.format(truth='\n'.join(f"{t['ID']}: {t['What']}" for t in T['truth']),decoys='\n'.join(d['What'] for d in T['decoys']),items='\n'.join(f"{i}. {json.dumps({k:it.get(k) for k in('title','direction','expiring_quote','renewal_quote','effect')},ensure_ascii=False)}" for i,it in enumerate(s['items'])))
    cwd=f'{W}/{abs(hash(run))%10**8}'; os.makedirs(cwd,exist_ok=True); text,served,p=codex(pr,cwd); d=js(text)
    if not d: return print('BAD',run,p.stderr[-200:],text[:100],flush=True)
    det=set(s['hit']); g=set(d['found']); json.dump(dict(run=run,served=served,grade=d,deterministic=sorted(det)),open(f,'w'))
    print(time.strftime('%H:%M:%S'),run,f"astra {len(g)} rule {len(det)} of {len(T['truth'])} disagree={sorted(g^det)} false={[(x['item'],x['why'][:90]) for x in d['false_alarms']]}",served,flush=True)
if __name__=='__main__':
    q=queue.Queue()
    for p in sys.argv[2:]:
        for f in sorted(glob.glob(f'/bench/out/pdf/{p}.json')):
            if '/iso' not in f: q.put(os.path.basename(f)[:-5])
    def w():
        while True:
            try: x=q.get_nowait()
            except queue.Empty: return
            try: job(x)
            except Exception as e: print('ERR',x,repr(e)[:200],flush=True)
    ts=[threading.Thread(target=w) for _ in range(int(sys.argv[1]))]; [t.start() for t in ts]; [t.join() for t in ts]
