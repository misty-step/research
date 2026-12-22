"""Missed changes on real published forms. The key uses no model: a word-by-word diff of the two editions' plain
text (pdftotext + difflib), without running heads, renumbering, reordered words or long passages that only moved.
A change counts as found when a report quote contains its changed words. Layout noise stays in the key, so this
understates every setup equally; compare setups, do not read it as a true miss rate."""
import collections,difflib,glob,json,os,re,subprocess
from score_pdf import parse
FOLD=str.maketrans({'“':'"','”':'"','‘':"'",'’':"'",'–':'-','—':'-','\u00a0':' '})
NUM=re.compile(r'\(?(\d{1,2}|[a-z]|[ivx]{1,4})[.)]$')
FURN=re.compile(r'\b[A-Z]{2} \d{2} \d{2} \(?\d{2}[ /]\d{2}|^Page \d+ ?of \d+|©|ISO Properties|Insurance Services Office|^Copyright')
def words(t):
    t=re.sub(r'(\w)- (?=[a-z])',r'\1',t.translate(FOLD)); t=re.sub(r'(^|\s)(\(?(?:\d{1,2}|[a-z]|[ivx]{1,4})[.)])(?=["A-Za-z])',r'\1\2 ',t)
    return [w for w in (re.sub(r'[^a-z0-9$%,.]','',x.lower()).strip(',.') for x in t.split() if not NUM.match(x)) if w]
def text(pdf):
    L=[l.strip() for l in subprocess.run(['pdftotext','-enc','UTF-8',pdf,'-'],capture_output=True,text=True).stdout.splitlines()]; n=collections.Counter(L); s=''
    for l in L:
        if len(l)<3 or FURN.search(l) or (n[l]>1 and l.isupper() and len(l.split())<6): continue
        s=s[:-1]+l if s.endswith('-') and l[0].islower() else s+' '+l
    return words(s)
has=lambda hay,n:f" {' '.join(n)} " in f" {' '.join(hay)} "
def moved(x,o): g=[x[i:i+4] for i in range(len(x)-3)]; return len(x)>=8 and sum(has(o,k) for k in g)/len(g)>=.8
def key(a,b):
    H=[];c=None
    for t,i,j,k,l in difflib.SequenceMatcher(None,a,b,autojunk=False).get_opcodes():
        if t=='equal':
            if c and j-i>3: H.append(c); c=None
            elif c: c=(c[0],j,c[2],l)
        else: c=(i,j,k,l) if c is None else (c[0],j,c[2],l)
    if c: H.append(c)
    out=[]
    for i,j,k,l in H:
        d,n=a[i:j],b[k:l]
        if ''.join(d)==''.join(n) or (len(d)>1 and sorted(d)==sorted(n)) or (not n and moved(d,b)) or (not d and moved(n,a)): continue
        out.append((i,j,k,l))
    return out
def side(q,t,i,j):
    x=t[i:j]
    if not x: return False
    if len(x)>=5: return any(has(h,x[m:m+5]) for h in q for m in range(len(x)-4))
    # a short change needs two neighbouring words, on either side, because columns can scramble one of them
    return any(has(h,t[max(0,i-2):j]) or has(h,t[i:j+2]) for h in q)
def score():
    import run_pdf as R; out=[]
    for p in('iso-cg0001-2001-2007','iso-cp0010-1995-2000'):
        a,b=map(text,R.PAIRS[p]); K=key(a,b); arms={}; seen=set()
        for f in sorted(glob.glob(f'/bench/out/pdf/{p}__*__r1.json')):
            it,_=parse(json.load(open(f))['text']); e,n=([words(x[s]) for x in it if x.get(s)] for s in('expiring_quote','renewal_quote'))
            hit={m for m,(i,j,k,l) in enumerate(K) if side(e,a,i,j) or side(n,b,k,l)}; seen|=hit; arms[f.split('__')[1]]=len(hit)
        out.append(dict(pair=p,wording_changes=len(K),found_by_any=len(seen),found=arms))
    return out
if __name__=='__main__': print(json.dumps(score(),indent=1))
