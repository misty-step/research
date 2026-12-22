"""Run one benchmark cell per queue entry: agent -> hidden tests -> (one repair turn) -> hidden tests."""
import json,os,random,subprocess,sys,time,shutil,threading,queue
ROOT='/bench'; OUT=f'{ROOT}/out/code'
TASKS=['go-proviso','go-scry','ts-maelstrom','ts-cloudpost','rs-landmark','rs-inventory']
MODELS=['claude-opus-5-6','claude-sonnet-5-6']; EFFORTS=['low','medium','high']
PATHV='/bench/node/bin:/usr/local/bin:/usr/local/cargo/bin:/usr/local/go/bin:/usr/bin:/bin'
def sh(a,**k): return subprocess.run(a,**k)
def agent(run,wd,model,effort,prompt,resume=None):
    home=f'{ROOT}/homes/{run}'
    env=dict(CLAUDE_CODE_OAUTH_TOKEN=os.environ['CLAUDE_CODE_OAUTH_TOKEN'],PATH='/usr/bin:/bin')
    inner=['env',f'HOME={home}',f'PATH={PATHV}','GOMODCACHE=/bench/toolhome/gomod','GOCACHE=/bench/homes/gocache','GOFLAGS=-modcacherw','GOPROXY=off','RUSTUP_HOME=/usr/local/rustup','CARGO_HOME=/bench/toolhome/cargo','CARGO_NET_OFFLINE=true','CARGO_BUILD_JOBS=2','CLAUDE_CODE_DISABLE_BACKGROUND_TASKS=1','DISABLE_AUTOUPDATER=1','DISABLE_TELEMETRY=1','LANG=C.UTF-8',
      'claude','-p','--model',model,'--effort',effort,'--output-format','stream-json','--verbose','--dangerously-skip-permissions','--setting-sources','project','--strict-mcp-config','--disable-slash-commands','--tools','Bash,Read,Edit,Write,Glob,Grep']
    if resume: inner+=['--resume',resume]
    t=time.time()
    try:
        p=sh(['sudo','--preserve-env=CLAUDE_CODE_OAUTH_TOKEN','-u','bench']+inner,input=prompt,text=True,capture_output=True,cwd=wd,env=env,timeout=1200)
        return p.stdout,p.stderr,p.returncode,time.time()-t
    except subprocess.TimeoutExpired as e:
        return (e.stdout or b'').decode(errors='replace') if isinstance(e.stdout,bytes) else (e.stdout or ''),'TIMEOUT',124,time.time()-t
def parse(raw):
    calls={};res={};tools=0;cmds=[];sid=None
    for l in raw.splitlines():
        try: e=json.loads(l)
        except Exception: continue
        if e.get('type')=='system' and e.get('subtype')=='init': sid=e.get('session_id')
        if e.get('type')=='assistant':
            m=e['message']; calls[m['id']]=dict(id=m['id'],served_model=m['model'],stop_reason=m.get('stop_reason'))
            for b in m.get('content',[]):
                if b.get('type')=='tool_use': tools+=1; cmds.append((b['name'],json.dumps(b['input'])[:600]))
        if e.get('type')=='system' and e.get('subtype') not in('init',None,'thinking_tokens'): cmds.append(('SYSTEM:'+str(e.get('subtype')),json.dumps(e)[:300]))
        if e.get('type')=='result': res=e
    return dict(session=sid,calls=list(calls.values()),tools=tools,cmds=cmds,result={k:res.get(k) for k in('subtype','is_error','num_turns','duration_ms','duration_api_ms','total_cost_usd','usage','modelUsage','stop_reason','result','safety_stops','fast_mode_state','permission_denials')})
def check(task,wd):
    t=time.time(); p=sh([f'{ROOT}/checks.sh',task,wd],capture_output=True,text=True,timeout=900,env={**os.environ,'TAILN':'80'})
    return dict(ok=p.returncode==0,log=p.stdout[-14000:],secs=time.time()-t)
def cell(task,model,effort,rep):
    run=f"{task}__{model.split('-')[1]}-{effort}__r{rep}"; f=f'{OUT}/{run}.json'
    if os.path.exists(f): return
    tag='%08x'%random.randrange(2**32); wd=f'{ROOT}/work/{tag}'; base=f'{ROOT}/base/{task}'
    sh(['rsync','-a','--exclude','/node_modules',base+'/',wd+'/'],check=True)
    if os.path.isdir(base+'/node_modules'): os.symlink(base+'/node_modules',wd+'/node_modules')
    git=lambda *a,**k: sh(['git','-c','safe.directory=*','-c','user.name=bench','-c','user.email=bench@localhost',*a],cwd=wd,capture_output=True,text=True,**k)
    git('init','-q'); open(wd+'/.git/info/exclude','a').write('\nnode_modules\ntarget\n'); git('add','-A'); git('commit','-qm','snapshot')
    os.makedirs(f'{ROOT}/homes',exist_ok=True); sh(['sudo','-u','bench','mkdir','-p',f'{ROOT}/homes/{run}'])
    own=lambda u: sh(['sudo','chown','-R',f'{u}:{u}',wd])
    own('bench'); prompt=open(f'{ROOT}/prompts/_frame.txt').read()+open(f'{ROOT}/prompts/{task}.md').read()
    rec=dict(run=run,task=task,model=model,effort=effort,rep=rep,tag=tag,started=time.time(),phases=[])
    out,err,rc,wall=agent(run,wd,model,effort,prompt); open(f'{OUT}/{run}.first.jsonl','w').write(out)
    a=parse(out); own('user'); git('add','-A'); rec['diff_first']=git('diff','--cached','HEAD').stdout
    c=check(task,wd); rec['phases'].append(dict(name='first',rc=rc,err=err[-800:],wall=wall,agent=a,check=c)); 
    if not c['ok'] and a['session'] and rc==0:
        # restore the agent's own files before handing back (hidden tests overwrote some)
        git('checkout','--','.'); sh('git -c safe.directory=* clean -fdq',shell=True,cwd=wd); own('bench')
        fb="The maintainers' acceptance checks failed on your change. Output:\n\n```\n"+c['log'][-7000:]+"\n```\n\nFix the production code so these checks pass. Reply with a short summary when done."
        out,err,rc,wall=agent(run,wd,model,effort,fb,resume=a['session']); open(f'{OUT}/{run}.repair.jsonl','w').write(out)
        b=parse(out); own('user'); git('add','-A'); rec['diff_final']=git('diff','--cached','HEAD').stdout
        c2=check(task,wd); rec['phases'].append(dict(name='repair',rc=rc,err=err[-800:],wall=wall,agent=b,check=c2))
    rec['finished']=time.time(); json.dump(rec,open(f,'w')); sh(['sudo','rm','-rf',wd])
    p=rec['phases']; print(time.strftime('%H:%M:%S'),run,'pass' if p[0]['check']['ok'] else 'FAIL','' if len(p)<2 else 'repair:'+str(p[1]['check']['ok']),f"wall={p[0]['wall']:.0f}s rc={p[0]['rc']} tools={p[0]['agent']['tools']} ${p[0]['agent']['result'].get('total_cost_usd')}",flush=True)
if __name__=='__main__':
    reps=[int(x) for x in sys.argv[1].split(',')]; n=int(sys.argv[2]); only=sys.argv[3].split(',') if len(sys.argv)>3 else None
    rng=random.Random(56); q=queue.Queue()
    for r in reps:
        b=[(t,m,e,r) for t in TASKS for m in MODELS for e in EFFORTS]; rng.shuffle(b)   # interleave arms so load is shared
        for x in b:
            if not only or f'{x[0]}:{x[1].split("-")[1]}-{x[2]}' in only: q.put(x)
    def w():
        while True:
            try: x=q.get_nowait()
            except queue.Empty: return
            try: cell(*x)
            except Exception as ex: print('ERR',x,repr(ex),flush=True)
    ts=[threading.Thread(target=w) for _ in range(n)]; [t.start() for t in ts]; [t.join() for t in ts]
