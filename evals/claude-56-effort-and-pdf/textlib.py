import re,subprocess,functools
FOLD=str.maketrans({'“':'"','”':'"','‘':"'",'’':"'",'–':'-','—':'-','\u00a0':' ','\u00ad':'','•':' '})
def norm(s): 
    s=(s or '').translate(FOLD).lower(); s=re.sub(r'(\w)-\s+(?=[a-z])',r'\1-',s); return re.sub(r'\s+',' ',s).strip()
def tight(s): return re.sub(r'[\s\-]+','',norm(s))
@functools.lru_cache(None)
def pages(pdf):
    a=subprocess.run(['pdftotext','-enc','UTF-8',pdf,'-'],capture_output=True,text=True).stdout.split('\f')
    b=subprocess.run(['pdftotext','-layout','-enc','UTF-8',pdf,'-'],capture_output=True,text=True).stdout.split('\f')
    return [(tight(x),tight(y)) for x,y in zip(a,b)][:-1] if a and not a[-1].strip() else [(tight(x),tight(y)) for x,y in zip(a,b)]
def on_page(pdf,q,p):
    P=pages(pdf); t=tight(q)
    return bool(t) and p is not None and 1<=p<=len(P) and any(t in x for x in P[p-1])
def anywhere(pdf,q):
    t=tight(q); P=pages(pdf)
    if not t: return None
    for i,x in enumerate(P):
        if any(t in y for y in x): return i+1
    for k in (0,1):   # quotes that cross a page break
        for i in range(len(P)-1):
            if t in P[i][k]+P[i+1][k]: return i+1
    return None
