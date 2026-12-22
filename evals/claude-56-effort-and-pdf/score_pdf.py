"""Deterministic scoring of the policy comparisons against the planted changes."""
import json,glob,re,sys; sys.path.insert(0,'/bench/h'); from textlib import *
from difflib import SequenceMatcher
PD='/bench/pdf'
def parse(t):
    """strict JSON first; else repair unescaped inner quotes field by field"""
    s=t[t.find('{'):t.rfind('}')+1]
    try: return json.loads(s)['changes'],True
    except Exception: pass
    out=[]
    keys=['title','direction','expiring_page','expiring_quote','renewal_page','renewal_quote','effect']
    for o in re.split(r'(?=\{\s*"title"\s*:)',s)[1:]:
        d={}
        for i,k in enumerate(keys):
            nxt=r'\s*,\s*"'+keys[i+1]+r'"\s*:' if i+1<len(keys) else r'\s*\}'
            m=re.search(r'"'+k+r'"\s*:\s*(.*?)'+nxt,o,re.S)
            v=m.group(1).strip() if m else None
            if v in(None,'null'): d[k]=None
            elif v[0]=='"': d[k]=v[1:-1].replace('\\"','"').replace('\\n',' ')
            else: d[k]=int(v) if v.isdigit() else None
        out.append(d)
    return out,False
def txt(it): return norm(' '.join(str(it.get(k) or '') for k in('title','expiring_quote','renewal_quote','effect')))
def ov(a,b):
    a,b=tight(a),tight(b)
    if not a or not b: return 0
    if a in b or b in a and len(b)>=6: return 1
    m=SequenceMatcher(None,a,b,autojunk=False).find_longest_match(0,len(a),0,len(b)); return m.size/min(len(a),len(b))
def cand(it,t):
    need=all(re.search(p,txt(it),re.I) for p in t['Need'])
    side=max(ov(t['After'],it.get('renewal_quote')) if t['After'] else 0, ov(t['Before'],it.get('expiring_quote')) if t['Before'] else 0)
    title=all(re.search(p,norm(it.get("title") or ""),re.I) for p in t["Need"])
    form=re.match(r"H[GPL] \d\d \d\d$",t["Before"] or t["After"]) is not None
    amt=lambda x:set(re.findall(r"\$[\d,]+|\d+%",x or ""))
    n=(amt(t["After"])|amt(t["Before"])) and amt(t["After"])<=amt(it.get("renewal_quote")) and amt(t["Before"])<=amt(it.get("expiring_quote"))
    return 1+side if need and (side>=.5 or title or form or n) else 0
def score(run,pdir):
    items,strict=parse(run['text']); T=json.load(open(f'{pdir}/truth.json')); a,b=f'{pdir}/expiring.pdf',f'{pdir}/renewal.pdf'
    hit={};used={}
    for t in T['truth']:
        best=sorted(((cand(it,t),i) for i,it in enumerate(items)),reverse=True)
        if best and best[0][0]>0: hit[t['ID']]=best[0][1]; used.setdefault(best[0][1],[]).append(t['ID'])
    q=[]
    for i,it in enumerate(items):
        for side,pdf in(('expiring',a),('renewal',b)):
            v=it.get(side+'_quote'); p=it.get(side+'_page')
            if v: q.append(dict(i=i,side=side,verbatim=anywhere(pdf,v) is not None,page_ok=on_page(pdf,v,p) or (isinstance(p,int) and anywhere(pdf,v)==p),q=v,p=p,found=anywhere(pdf,v)))
    decoy=[i for i,it in enumerate(items) if i not in used and any(ov(d['Repl'],it.get('renewal_quote'))>.8 and ov(d['Find'],it.get('expiring_quote'))>.8 for d in T['decoys'])]
    return dict(items=items,strict=strict,truth=T['truth'],hit=hit,missed=[t['ID'] for t in T['truth'] if t['ID'] not in hit],extra=[i for i in range(len(items)) if i not in used],decoy=decoy,quotes=q)
if __name__=='__main__':
    for f in sorted(glob.glob('/bench/out/pdf/*.json')):
        r=json.load(open(f)); 
        if r['pair'].startswith('iso'): continue
        s=score(r,f"{PD}/{r['pair']}"); q=s['quotes']
        print(r['run'],f"hit {len(s['hit'])}/{len(s['truth'])} miss={s['missed']} items={len(s['items'])} extra={[ (s['items'][i]['title'] or '')[:70] for i in s['extra']]} decoy={s['decoy']} strict={s['strict']} verb={sum(x['verbatim'] for x in q)}/{len(q)} page={sum(x['page_ok'] for x in q)}")
