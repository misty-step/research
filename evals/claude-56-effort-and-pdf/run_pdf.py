import json,os,random,subprocess,sys,time,threading,queue,base64
OUT='/bench/out/pdf'; os.makedirs(OUT,exist_ok=True)
MODELS=['claude-opus-5-6','claude-sonnet-5-6']; EFFORTS=['low','medium','high']
HARD={s:(f'/bench/pdf/{s}/expiring.pdf',f'/bench/pdf/{s}/renewal.pdf') for s in ['orchard-foods','harborview-retail','kiln-brewing','mill-race-storage']}
STRESS={'summit-provisions':('/bench/pdf/summit-provisions/expiring.pdf','/bench/pdf/summit-provisions/renewal.pdf')}
REAL={'iso-cg0001-2001-2007':('/bench/isopdf/cg0001_1001.pdf','/bench/isopdf/cg0001_1207.pdf'),'iso-cp0010-1995-2000':('/bench/isopdf/cp0010_0695.pdf','/bench/isopdf/cp0010_1000.pdf')}
PAIRS={**HARD,**REAL,**STRESS}; PROMPT=open('/bench/prompts/pdf.md').read()
def doc(p,title): return dict(type='document',title=title,source=dict(type='base64',media_type='application/pdf',data=base64.b64encode(open(p,'rb').read()).decode()))
def cell(pair,model,effort,rep):
    run=f"{pair}__{model.split('-')[1]}-{effort}__r{rep}"; f=f'{OUT}/{run}.json'
    if os.path.exists(f): return
    a,b=PAIRS[pair]
    msg=dict(type='user',message=dict(role='user',content=[doc(a,'EXPIRING policy'),doc(b,'RENEWAL policy'),dict(type='text',text=PROMPT)]))
    cwd='/bench/work/empty'; os.makedirs(cwd,exist_ok=True)
    env=dict(HOME='/home/user',PATH=os.environ['PATH'],CLAUDE_CODE_OAUTH_TOKEN=os.environ['CLAUDE_CODE_OAUTH_TOKEN'],DISABLE_AUTOUPDATER='1',LANG='C.UTF-8')
    cmd=['claude','-p','--model',model,'--effort',effort,'--input-format','stream-json','--output-format','stream-json','--verbose','--tools','','--setting-sources','','--strict-mcp-config','--disable-slash-commands','--no-session-persistence','--system-prompt','You are a careful commercial insurance analyst.']
    t=time.time(); p=subprocess.run(cmd,input=json.dumps(msg)+'\n',text=True,capture_output=True,cwd=cwd,env=env,timeout=1500); wall=time.time()-t
    calls={};text='';res={}
    for l in p.stdout.splitlines():
        try: e=json.loads(l)
        except Exception: continue
        if e.get('type')=='assistant':
            m=e['message']; calls[m['id']]=dict(id=m['id'],served_model=m['model'],stop_reason=m.get('stop_reason'))
            text+=''.join(x['text'] for x in m['content'] if x['type']=='text')
        if e.get('type')=='result': res=e
    r=dict(run=run,pair=pair,model=model,effort=effort,rep=rep,wall=wall,rc=p.returncode,err=p.stderr[-500:],calls=list(calls.values()),text=text,result={k:res.get(k) for k in('subtype','is_error','num_turns','duration_ms','duration_api_ms','total_cost_usd','usage','modelUsage','stop_reason','safety_stops','fast_mode_state','result')},started=t)
    open(f'{OUT}/{run}.jsonl','w').write(p.stdout)
    if p.returncode==0 and not res.get('is_error'): json.dump(r,open(f,'w'))
    u=res.get('usage') or {}
    try: n=len(json.loads(text[text.index('{'):text.rindex('}')+1])['changes'])
    except Exception as ex: n='UNPARSED '+repr(ex)[:80]
    print(time.strftime('%H:%M:%S'),run,f'rc={p.returncode} wall={wall:.0f}s changes={n} in={u.get("input_tokens",0)+u.get("cache_creation_input_tokens",0)+u.get("cache_read_input_tokens",0)} out={u.get("output_tokens")} ${res.get("total_cost_usd")}',(res.get('result') or '')[:120] if res.get('is_error') else '',flush=True)
if __name__=='__main__':
    q=queue.Queue(); rng=random.Random(7)
    for r in [int(x) for x in sys.argv[1].split(',')]:
        b=[(p,m,e,r) for p in (PAIRS if r==1 else HARD) for m in MODELS for e in EFFORTS]; rng.shuffle(b); [q.put(x) for x in b if len(sys.argv)<4 or sys.argv[3] in f'{x[0]}__{x[1].split("-")[1]}-{x[2]}']
    def w():
        while True:
            try: x=q.get_nowait()
            except queue.Empty: return
            try: cell(*x)
            except Exception as ex: print('ERR',x,repr(ex)[:300],flush=True)
    ts=[threading.Thread(target=w) for _ in range(int(sys.argv[2]))]; [t.start() for t in ts]; [t.join() for t in ts]
