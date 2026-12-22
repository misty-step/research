"""Every report item that matches no planted change: is it real? Rule check, then blind adjudication by
gpt-6.3-astra against the cited pages, with deliberately false claims mixed in to test the judge."""
import collections,functools,glob,json,os,random,re,sys,time
from concurrent.futures import ThreadPoolExecutor
from score_pdf import *; from grade_code import codex,js
OUT='/bench/out/gextra'; W='/bench/work/gx'
P='''You are checking claims from anonymous reports that compare last year's insurance policy (EXPIRING) with this year's (RENEWAL). The policies are fictional. Use only the pages below; run no commands.

{pages}

CLAIMS
{claims}

Label every claim:
"real" = the two years really differ this way, and the title and effect describe it correctly.
"false" = there is no such difference, or the direction, subject, amount or effect is materially wrong.
Reply with only JSON: {{"labels":[{{"n":1,"label":"real","why":"under 15 words"}}]}} with one entry per claim.'''
FAKE=[(r'heading',dict(title='Headings now control how the policy is read',effect='A heading now overrides the text beneath it, which narrows cover.')),
 (r'debris',dict(title='Debris removal limit improved',effect='The additional limit now renews for every loss, so the insured has more cover than last year.')),
 (r'amendatory',dict(title='Amendatory Endorsement removed',effect='The endorsement was on last year\'s policy and has been taken off this year.')),
 (r'windstorm|hail',dict(title='Windstorm or hail deductible removed',effect='No separate windstorm or hail deductible applies any more.')),
 (r'theft|kiosk|location 4',dict(title='Location 4 limit increased',effect='The insured has a higher limit at Location 4 than last year.')),
 (r'suit|dispute',dict(title='Definition of suit broadened',effect='More kinds of proceeding now count as a suit, so the insurer must defend more claims.'))]
@functools.lru_cache(None)
def raw(pdf): return subprocess.run(['pdftotext','-layout','-enc','UTF-8',pdf,'-'],capture_output=True,text=True).stdout.split('\f')
def extras():
    for f in sorted(glob.glob('/bench/out/pdf/*.json')):
        r=json.load(open(f))
        if r['pair'].startswith('iso'): continue
        d=f"{PD}/{r['pair']}"; s=score(r,d); A,B=f'{d}/expiring.pdf',f'{d}/renewal.pdf'; T=s['truth']
        for i in s['extra']:
            it=s['items'][i]; e,n=it.get('expiring_quote'),it.get('renewal_quote')
            yield dict(run=r['run'],pair=r['pair'],item=i,title=it.get('title'),effect=it.get('effect'),expiring_quote=e,renewal_quote=n,
                pe=anywhere(A,e) if e else None,pn=anywhere(B,n) if n else None,
                quotes_real=bool(e or n) and (not e or anywhere(A,e) is not None) and (not n or anywhere(B,n) is not None),
                text_differs=(bool(n) and anywhere(A,n) is None) or (bool(e) and anywhere(B,e) is None),
                repeats=[t['ID'] for t in T if (t['After'] and ov(t['After'],n)>=.5) or (t['Before'] and ov(t['Before'],e)>=.5)])
key=lambda x:json.dumps([x['pair'],x['title'],x['effect'],x['expiring_quote'],x['renewal_quote']])
def batch(a):
    k,pair,xs=a; f=f'{OUT}/{k}.json'
    if os.path.exists(f): return json.load(open(f))
    rng=random.Random(k); items=[dict(x,fake=False) for x in xs]
    for x in rng.sample(xs,len(xs)):
        if sum(i['fake'] for i in items)==4: break
        for rx,v in FAKE:
            if re.search(rx,x['title'] or '',re.I) and not any(i['fake'] and i['title']==v['title'] for i in items): items.append(dict(x,**v,fake=True)); break
    rng.shuffle(items); d=f'{PD}/{pair}'; A,B=raw(f'{d}/expiring.pdf'),raw(f'{d}/renewal.pdf')
    # each cited page, and the page holding the same wording in the other year
    pg={('EXPIRING',x['pe']) for x in items if x['pe']}|{('RENEWAL',x['pn']) for x in items if x['pn']}|{('EXPIRING',1),('RENEWAL',1)}
    for x in items:
        for nm,doc in(('EXPIRING',A),('RENEWAL',B)):
            for rx in('Debris Removal','Suit.{0,3} means','LOCATION-SPECIFIC|SCHEDULE OF LOCATIONS'):
                if re.search(rx.split(' ')[0],(x['title'] or '')+' '+(x['effect'] or ''),re.I) or 'LOCATION' in rx:
                    pg|={(nm,i+1) for i,t in enumerate(doc) if re.search(rx,re.sub(r'\s+',' ',t),re.I)}
    pages_=''.join(f"=== {n} page {p} ===\n{re.sub(r'[ .]{4,}','  ',(A if n=='EXPIRING' else B)[p-1])}\n" for n,p in sorted(pg))
    claims='\n'.join(f"{i+1}. {json.dumps({q:x[q] for q in('title','effect','expiring_quote','renewal_quote')},ensure_ascii=False)}" for i,x in enumerate(items))
    cwd=f'{W}/{k}'; os.makedirs(cwd,exist_ok=True); text,served,p=codex(P.format(pages=pages_,claims=claims),cwd); g=js(text)
    if not g or {l['n'] for l in g['labels']}!=set(range(1,len(items)+1)): print('BAD',k,p.stderr[-200:],text[:200]); return None
    for l in g['labels']: items[l['n']-1].update(label=l['label'],why=l['why'])
    r=dict(batch=k,served=served,items=items); json.dump(r,open(f,'w'),ensure_ascii=False); return r
if __name__=='__main__':
    os.makedirs(OUT,exist_ok=True); X=list(extras()); U=collections.OrderedDict((key(x),x) for x in X); by=collections.defaultdict(list)
    for x in U.values(): by[x['pair']].append(x)
    jobs=[(f'{p}-{i//30}',p,xs[i:i+30]) for p,xs in by.items() for i in range(0,len(xs),30)]
    print(len(X),'extras',len(U),'distinct',len(jobs),'batches',flush=True)
    with ThreadPoolExecutor(5) as t: R=[r for r in t.map(batch,jobs) if r]
    lab={key(i):i['label'] for r in R for i in r['items'] if not i['fake']}
    for x in X: x['label']=lab.get(key(x))
    json.dump(X,open(OUT+'.json','w'),ensure_ascii=False)
    fk=[i for r in R for i in r['items'] if i['fake']]
    print('batches ok',len(R),'fakes caught',sum(i['label']=='false' for i in fk),'/',len(fk),collections.Counter(x['label'] for x in X),{s for r in R for s in r['served']})
    for r in R:
        for i in r['items']:
            if (i['label']=='false')!=i['fake']: print(r['batch'],'FAKE' if i['fake'] else 'claim',i['title'],'|',i['effect'][:200],'|',i['why'])
