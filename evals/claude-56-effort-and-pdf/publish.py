"""Copies the inputs and raw outputs that may be public into results/. No API calls.
Withheld: code from two private repositories, and reports on copyrighted ISO forms (their hashes are in results.json)."""
import glob,hashlib,json,os,shutil,sys
O=sys.argv[1]; sha=lambda s:hashlib.sha256(s.encode()).hexdigest(); PUBLIC=('go-scry','ts-maelstrom','ts-cloudpost','rs-landmark')
os.makedirs(O+'/policies',exist_ok=True)
for f in sorted(glob.glob('/bench/pdf/*/*.pdf')): shutil.copy(f,f"{O}/policies/{f.split('/')[-2]}-{os.path.basename(f)}")
def dump(name,rows): open(f'{O}/{name}','w').write(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in rows)); print(name,len(rows))
L=lambda p:[json.load(open(f)) for f in sorted(glob.glob(p))]
row=lambda r:dict(run=r['run'],model=r['model'],effort=r['effort'],output_sha256=sha(r['text'] or ''),report=r['text'])
dump('policy-reports.jsonl',[row(r) for r in L('/bench/out/pdf/*.json') if not r['pair'].startswith('iso')])
dump('format-follow-up-reports.jsonl',[row(r) for r in L('/bench/out/schema/*.json')])
dump('coding-diffs.jsonl',[dict(run=r['run'],model=r['model'],effort=r['effort'],diff_sha256=sha(r['diff_first']),diff=r['diff_first']) for r in L('/bench/out/code/*__r?.json') if r['task'] in PUBLIC])
dump('extra-items-judged.jsonl',[dict(batch=g['batch'],judge=g['served'],planted_false_claim=i['fake'],**{k:i.get(k) for k in('run','title','effect','expiring_quote','renewal_quote','label','why')}) for g in L('/bench/out/gextra/*.json') for i in g['items']])
