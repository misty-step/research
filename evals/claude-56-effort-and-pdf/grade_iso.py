"""Real ISO form pairs have no planted key: a second vendor pools and checks every reported change against the text."""
import json,os,random,subprocess,glob,threading,time
from score_pdf import *; from grade_code import codex,js; import run_pdf as R
OUT='/bench/out/giso'; os.makedirs(OUT,exist_ok=True)
P='''Below are two editions of the same real insurance form as text and six anonymous comparison reports. Do not guess who wrote them. Do not run commands or use tools; everything you need is below.

1. Pool the reports into one list of distinct substantive coverage changes that the two texts really support. Merge items that describe the same change. Leave out pure rewording, renumbering and typography.
2. For each pooled change, list which reports state it correctly.
3. For each report, list items that are false alarms: the texts do not support them, or they are materially misdescribed.
Reply with only JSON: {"changes":[{"change":"short description","reports":["code",...]}],"false_alarms":[{"report":"code","item":"title","why":"one sentence"}]}'''
def job(pair):
    f=f'{OUT}/{pair}.json'
    if os.path.exists(f): return
    cwd=f'/bench/work/iso-{pair}'; os.makedirs(cwd+'/reports',exist_ok=True); a,b=R.PAIRS[pair]
    for p,n in((a,'expiring'),(b,'renewal')): subprocess.run(['pdftotext','-enc','UTF-8',p,f'{cwd}/{n}.txt'])
    rng=random.Random(pair); runs=[os.path.basename(x)[:-5] for x in glob.glob(f'/bench/out/pdf/{pair}__*__r1.json')]; rng.shuffle(runs); codes={}
    for r in runs:
        c='%04x'%rng.randrange(4096,65536); codes[c]=r; json.dump(parse(json.load(open(f'/bench/out/pdf/{r}.json'))['text'])[0],open(f'{cwd}/reports/{c}.json','w'),indent=1,ensure_ascii=False)
    rd=lambda p:open(p,errors='replace').read()
    text,served,p=codex(P+'\n\n# EXPIRING\n'+rd(cwd+'/expiring.txt')+'\n\n# RENEWAL\n'+rd(cwd+'/renewal.txt')+''.join(f'\n\n# Report {c}\n'+rd(f'{cwd}/reports/{c}.json') for c in codes),cwd); d=js(text)
    if d: json.dump(dict(pair=pair,served=served,codes=codes,grade=d),open(f,'w'),indent=1)
    print(time.strftime('%H:%M:%S'),pair,'ok' if d else 'BAD '+p.stderr[-300:],served,flush=True)
    if d:
        for c,r in codes.items(): print(' ',r,sum(c in x['reports'] for x in d['changes']),'/',len(d['changes']),'false',sum(x['report']==c for x in d['false_alarms']))
ts=[threading.Thread(target=job,args=(p,)) for p in R.REAL]; [t.start() for t in ts]; [t.join() for t in ts]
