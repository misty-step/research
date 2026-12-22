"""Wording changes in the real forms that a setup did not quote: did coverage change, or is it layout or tidy-up?
Judged blind by gpt-6.3-astra from the passage in both editions."""
import glob,json,os
from concurrent.futures import ThreadPoolExecutor
from score_forms import *; from grade_code import codex,js
P='''Below are passages where a word-by-word comparison found a difference between two editions of a real insurance form. [[ ]] marks the changed words; nothing between them means no words on that side. The text extraction can scramble columns and tables.
For each, answer:
"coverage" = it changes what is covered, excluded, limited or required of either party
"wording" = a real edit that does not change cover (clarification, tidy-up, cross-reference, renamed term)
"layout" = not an edit: a moved passage, table order or extraction noise
Run no commands. Reply with only JSON: {{"items":[{{"n":0,"label":"coverage","why":"under 15 words"}}]}} covering every number.

{items}'''
def ctx(t,i,j): return ' '.join(t[max(0,i-45):i])+' [['+' '.join(t[i:j])+']] '+' '.join(t[j:j+45])
def one(p):
    import run_pdf as R
    a,b=map(text,R.PAIRS[p]); K=key(a,b); hits={}
    for f in sorted(glob.glob(f'/bench/out/pdf/{p}__*__r1.json')):
        it,_=parse(json.load(open(f))['text']); e,n=([words(x[s]) for x in it if x.get(s)] for s in('expiring_quote','renewal_quote'))
        hits[f.split('__')[1]]=[m for m,(i,j,k,l) in enumerate(K) if side(e,a,i,j) or side(n,b,k,l)]
    cwd=f'/bench/work/gf-{p}'; os.makedirs(cwd,exist_ok=True)
    t,served,q=codex(P.format(items='\n\n'.join(f'{m}. OLD: {ctx(a,i,j)}\n   NEW: {ctx(b,k,l)}' for m,(i,j,k,l) in enumerate(K))),cwd); g=js(t)
    lab={x['n']:x for x in g['items']}; assert set(lab)==set(range(len(K))),(p,len(lab),len(K))
    return dict(pair=p,served=served,labels=[lab[m] for m in range(len(K))],hits=hits,old=[' '.join(a[i:j]) for i,j,k,l in K],new=[' '.join(b[k:l]) for i,j,k,l in K])
if __name__=='__main__':
    with ThreadPoolExecutor(2) as x: r=list(x.map(one,('iso-cg0001-2001-2007','iso-cp0010-1995-2000')))
    json.dump(r,open('/bench/out/gforms.json','w'),ensure_ascii=False)
