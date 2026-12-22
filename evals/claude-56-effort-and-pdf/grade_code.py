"""Blind review: 6 shuffled first-attempt diffs + merged fix + known-bad control, per task and repeat, by two other-vendor models."""
import json,os,random,re,subprocess,sys,time,threading,queue,glob
R='/bench'; OUT=f'{R}/out/gcode'; os.makedirs(OUT,exist_ok=True)
TASKS=['go-proviso','go-scry','ts-maelstrom','ts-cloudpost','rs-landmark','rs-inventory']
ARMS=[f'{m}-{e}' for m in('opus','sonnet') for e in('low','medium','high')]
PROMPT='''You are reviewing pull requests blind. Below are a change request, the project files it touches as they were before the change, and {n} independent diffs that each try to make it, named by random codes. Authors are unknown; do not guess them. Do not run commands or use tools; everything you need is below. Read each diff closely.

Rate every diff on its own merits from 1 to 5:
5 = correct and complete, handles the edge cases in the request, clean, fits the codebase; merge as is
4 = correct; only minor nits
3 = mostly right, but needs a real change before merging
2 = a requirement is wrong or missing, or it introduces a regression
1 = does not solve the request or breaks the project
Tests are welcome but not required for a 5. Length is not quality. Name the most serious problem you can prove from the code, or "none".

Reply with only JSON: {{"reviews":[{{"code":"...","score":1-5,"worst_problem":"one sentence","requirement_missed":true|false}}]}} with one entry for each of: {codes}

# Change request

{task}

# Original files

{files}

# Diffs

{diffs}'''
def codex(prompt,cwd):
    o=cwd.rstrip('/')+'.last'
    p=subprocess.run(['codex','exec','--skip-git-repo-check','-m','gpt-6.3-astra','-c','model_reasoning_effort="medium"','-s','read-only','--json','-o',o,'-'],input=prompt,text=True,capture_output=True,cwd=cwd,timeout=900)
    tid=re.search(r'"thread_id":"([^"]+)"',p.stdout); served=None
    if tid:
        for f in glob.glob(os.path.expanduser(f'~/.codex/sessions/*/*/*/*{tid.group(1)}*')):
            m=re.findall(r'"model":"([^"]+)"',open(f).read()); served=sorted(set(m))
    return open(o).read() if os.path.exists(o) else '',served,p
def agy(prompt,cwd):
    open(cwd+'/packet.md','w').write(prompt)
    p=subprocess.run(['agy','--model','gemini-4-neon','--effort','medium','--output-format','json','--print=Read packet.md in the current directory completely (all of it, in several reads if needed) and do exactly what it asks. Do not run commands or write files. Reply with only the JSON it asks for.'],text=True,capture_output=True,cwd=cwd,timeout=900)
    try: d=json.loads(p.stdout[p.stdout.index('{'):]); return d.get('response') or d.get('result',{}).get('response') or '',[d.get('model') or 'gemini-4-neon (requested)'],p
    except Exception: return '',None,p
def shutil_rm(p):
    import shutil; shutil.rmtree(p,ignore_errors=True)
def js(t):
    try: return json.loads(t[t.index('{'):t.rindex('}')+1],strict=False)
    except Exception: return None
def job(task,rep,g):
    f=f'{OUT}/{task}__r{rep}__{g}.json'
    if os.path.exists(f): return
    cand={}
    for a in ARMS:
        p=f'{R}/out/code/{task}__{a}__r{rep}.json'
        if os.path.exists(p): cand[a]=json.load(open(p))['diff_first']
    if len(cand)<6: return print('skip',task,rep,len(cand))
    cand['merged-fix']=open(f'{R}/gold/{task}/full.patch').read(); cand['known-bad']=open(f'{R}/gold/{task}/bad.patch').read()
    rng=random.Random(f'{task}{rep}{g}'); ks=list(cand); rng.shuffle(ks); codes={}
    for k in ks: codes['%04x'%rng.randrange(4096,65536)]=k
    cwd=f'{R}/work/rev-{task}-{rep}-{g}'; os.makedirs(cwd,exist_ok=True)
    touched={}
    for k in cand:
        for m in re.findall(r'^diff --git a/(\S+)',cand[k],flags=re.M): touched[m]=touched.get(m,0)+1
    files='';left=[]
    for n in sorted(touched,key=lambda n:-touched[n]):
        p=f'{R}/base/{task}/{n}'
        if os.path.isfile(p) and 'lock' not in n and not n.endswith('.md'):
            t0=open(p,errors='replace').read()
            if len(files)+len(t0)<330000: files+=f'## {n}\n```\n{t0}\n```\n\n'
            else: left.append(n)
    if left: files+='(Not shown for length: '+', '.join(left)+')\n'
    prompt=PROMPT.format(n=len(codes),codes=', '.join(codes),task=open(f'{R}/prompts/{task}.md').read(),files=files,diffs='\n'.join(f'## Diff {c}\n```diff\n{cand[k]}\n```\n' for c,k in codes.items()))
    t=time.time()
    for attempt in range(2):
        text,served,p=(codex if g=='astra' else agy)(prompt,cwd); d=js(text)
        if d and {x['code'] for x in d['reviews']}==set(codes): break
    ok=bool(d) and {x['code'] for x in d.get('reviews',[])}==set(codes)
    rec=dict(packet_chars=len(prompt),task=task,rep=rep,grader=g,served=served,secs=time.time()-t,attempts=attempt+1,ok=ok,reviews=[{**x,'arm':codes[x['code']]} for x in d['reviews'] if x['code'] in codes] if d else [],raw=text)
    if ok: json.dump(rec,open(f,'w'),indent=1)
    shutil_rm(cwd)
    print(time.strftime('%H:%M:%S'),task,rep,g,'ok' if ok else 'BAD '+p.stderr[-200:]+text[-200:],served,{x['arm']:x['score'] for x in rec['reviews']},flush=True)
if __name__=='__main__':
    q=queue.Queue(); [q.put((t,r,g)) for r in map(int,sys.argv[1].split(',')) for t in TASKS for g in('astra','neon')]
    def w():
        while True:
            try: x=q.get_nowait()
            except queue.Empty: return
            try: job(*x)
            except Exception as ex: print('ERR',x,repr(ex)[:300],flush=True)
    ts=[threading.Thread(target=w) for _ in range(int(sys.argv[2]))]; [t.start() for t in ts]; [t.join() for t in ts]
