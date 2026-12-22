"""Follow-up: does enforcing the output format fix Sonnet's malformed and short files? Same prompt and pairs, --json-schema added."""
import json,os,random,subprocess,sys,time,threading,queue
import run_pdf as R
OUT='/bench/out/schema'; os.makedirs(OUT,exist_ok=True)
q=lambda t:{'type':[t,'null']}
SCHEMA={'type':'object','required':['changes'],'additionalProperties':False,'properties':{'changes':{'type':'array','items':{'type':'object','additionalProperties':False,'required':['title','direction','expiring_page','expiring_quote','renewal_page','renewal_quote','effect'],'properties':{'title':{'type':'string'},'direction':{'enum':['restricts','broadens','neutral']},'expiring_page':q('integer'),'expiring_quote':q('string'),'renewal_page':q('integer'),'renewal_quote':q('string'),'effect':{'type':'string'}}}}}}
def cell(pair,model,effort,rep):
    run=f"{pair}__{model.split('-')[1]}-{effort}__s{rep}"; f=f'{OUT}/{run}.json'
    if os.path.exists(f): return
    a,b=R.PAIRS[pair]; msg=dict(type='user',message=dict(role='user',content=[R.doc(a,'EXPIRING policy'),R.doc(b,'RENEWAL policy'),dict(type='text',text=R.PROMPT)]))
    env=dict(HOME='/home/user',PATH=os.environ['PATH'],CLAUDE_CODE_OAUTH_TOKEN=os.environ['CLAUDE_CODE_OAUTH_TOKEN'],DISABLE_AUTOUPDATER='1',LANG='C.UTF-8')
    cmd=['claude','-p','--model',model,'--effort',effort,'--input-format','stream-json','--output-format','stream-json','--verbose','--tools','','--setting-sources','','--strict-mcp-config','--disable-slash-commands','--no-session-persistence','--system-prompt','You are a careful commercial insurance analyst.','--json-schema',json.dumps(SCHEMA)]
    t=time.time(); p=subprocess.run(cmd,input=json.dumps(msg)+'\n',text=True,capture_output=True,cwd='/bench/work/empty',env=env,timeout=900); wall=time.time()-t
    calls={};res={}
    for l in p.stdout.splitlines():
        try: e=json.loads(l)
        except Exception: continue
        if e.get('type')=='assistant': m=e['message']; calls[m['id']]=dict(id=m['id'],served_model=m['model'],stop_reason=m.get('stop_reason'))
        if e.get('type')=='result': res=e
    so=res.get('structured_output')
    rec=dict(run=run,pair=pair,model=model,effort=effort,rep=rep,wall=wall,rc=p.returncode,calls=list(calls.values()),text=json.dumps(so,ensure_ascii=False) if so else '',result={k:res.get(k) for k in('subtype','is_error','num_turns','total_cost_usd','usage','modelUsage')},started=t)
    if p.returncode==0: json.dump(rec,open(f,'w'))
    print(time.strftime('%H:%M:%S'),run,p.returncode,res.get('subtype'),f'{wall:.0f}s','items',len(so['changes']) if so else None,p.stderr[-200:],flush=True)
if __name__=='__main__':
    qq=queue.Queue(); rng=random.Random(3); b=[(p,'claude-sonnet-5-6',e,r) for p,n in (('orchard-foods',15),('mill-race-storage',5)) for r in range(1,n+1) for e in R.EFFORTS]; rng.shuffle(b); [qq.put(x) for x in b]
    def w():
        while True:
            try: x=qq.get_nowait()
            except queue.Empty: return
            try: cell(*x)
            except Exception as ex: print('ERR',x,repr(ex)[:200],flush=True)
    ts=[threading.Thread(target=w) for _ in range(int(sys.argv[1]))]; [t.start() for t in ts]; [t.join() for t in ts]
