"""Raw cells -> results.json, provenance.jsonl, pdf-runs.json. No API calls. Private paths, code and session ids stay out."""
import json,glob,hashlib,statistics as st,sys,os
from score_pdf import *
O=sys.argv[1]; os.makedirs(O,exist_ok=True)
PRICE={'claude-opus-5-6':(4,8,.2,20),'claude-sonnet-5-6':(2,4,.1,10)}   # list $/M: input, 1h cache write, cache read, output
ARMS=[(m,e) for m in PRICE for e in('low','medium','high')]
TASKS=['go-proviso','go-scry','ts-maelstrom','ts-cloudpost','rs-landmark','rs-inventory']; PAIRS=['orchard-foods','harborview-retail','kiln-brewing','mill-race-storage','summit-provisions']
aid=lambda m,e:f"{m.split('-')[1]}-{e}"
sha=lambda s:hashlib.sha256(s.encode()).hexdigest()
r2=lambda v,n=2:None if v is None else round(v,n)
def pct(xs,p):
    xs=sorted(xs); k=(len(xs)-1)*p; i=int(k); return xs[i]+(xs[min(i+1,len(xs)-1)]-xs[i])*(k-i)
def wilson(k,n,z=1.96):
    if not n: return (0,0)
    p=k/n; d=1+z*z/n; c=p+z*z/(2*n); h=z*((p*(1-p)/n+z*z/(4*n*n))**.5); return (max(0,(c-h)/d),min(1,(c+h)/d))
prov=[]
def record(kind,run,model,effort,calls,res,t):
    mu=list((res.get('modelUsage') or {}))
    for c in calls: prov.append(dict(kind=kind,run=run,requested_model=model,effort=effort,served_model=c['served_model'],match=c['served_model']==model,response_id_sha256=sha(c['id']),billed_models=mu,fallback_credit=(res.get('usage') or {}).get('fallback_credit'),at=time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime(t))))
import time
scores={}; graderrows=[]
for f in sorted(glob.glob('/bench/out/gcode/*.json')):
    g=json.load(open(f))
    for x in g['reviews']:
        scores.setdefault((g['task'],g['rep'],x['arm']),{})[g['grader']]=x['score']
        graderrows.append(dict(task=g['task'],rep=g['rep'],grader=g['grader'],served=g['served'],arm=x['arm'],score=x['score'],requirement_missed=x.get('requirement_missed'),worst_problem=x.get('worst_problem') if g['task'] not in('go-proviso','rs-inventory') else None))
XL={}
for x in json.load(open('/bench/out/gextra.json')): XL.setdefault(x['run'],[]).append(x)
XF=[i for f in glob.glob('/bench/out/gextra/*.json') for i in json.load(open(f))['items'] if i['fake']]
code=[]
for f in sorted(glob.glob('/bench/out/code/*__r?.json')):
    r=json.load(open(f)); p=r['phases']; u=[x['agent']['result'].get('usage') or {} for x in p]
    for x in p: record('code',r['run'],r['model'],r['effort'],x['agent']['calls'],x['agent']['result'],r['started'])
    a=aid(r['model'],r['effort']); s=scores.get((r['task'],r['rep'],a),{})
    d=r['diff_first']; f0=p[0]['agent']['result']
    code.append(dict(kind='code',task=r['task'],arm=a,model=r['model'],effort=r['effort'],rep=r['rep'],pass_first=p[0]['check']['ok'],pass_repaired=p[-1]['check']['ok'],repaired=len(p)>1,wall_sec=r2(p[0]['wall'],1),model_sec=r2((f0.get('duration_api_ms') or 0)/1000,1),tool_calls=p[0]['agent']['tools'],model_turns=len(p[0]['agent']['calls']),
      input_tokens=sum(u[0].get(k) or 0 for k in('input_tokens','cache_creation_input_tokens','cache_read_input_tokens')),output_tokens=u[0].get('output_tokens'),thinking_tokens=(u[0].get('output_tokens_details') or {}).get('thinking_tokens'),list_usd=r2(f0.get('total_cost_usd'),4),list_usd_uncached=r2((sum(u[0].get(k) or 0 for k in('input_tokens','cache_creation_input_tokens','cache_read_input_tokens'))*PRICE[r['model']][0]+u[0].get('output_tokens')*PRICE[r['model']][3])/1e6,4),list_usd_with_repair=r2(sum(x['agent']['result'].get('total_cost_usd') or 0 for x in p),4),
      lines_changed=sum(1 for l in d.splitlines() if l[:1] in'+-' and l[:3] not in('+++','---')),review=s,diff_sha256=sha(d)))
pdf=[];iso=[]
for f in sorted(glob.glob('/bench/out/pdf/*.json')):
    r=json.load(open(f)); u=r['result']['usage']; pr=PRICE[r['model']]; tin=sum(u.get(k) or 0 for k in('input_tokens','cache_creation_input_tokens','cache_read_input_tokens'))
    record('pdf',r['run'],r['model'],r['effort'],r['calls'],r['result'],r['started'])
    base=dict(kind='pdf',pair=r['pair'],arm=aid(r['model'],r['effort']),model=r['model'],effort=r['effort'],rep=r['rep'],wall_sec=r2(r['wall'],1),input_tokens=tin,output_tokens=u['output_tokens'],thinking_tokens=(u.get('output_tokens_details') or {}).get('thinking_tokens'),list_usd_cold=r2((tin*pr[0]+u['output_tokens']*pr[3])/1e6,4),prompt_cache_hit=(u.get('cache_read_input_tokens') or 0)>1000,output_sha256=sha(r['text']))
    if r['pair'].startswith('iso'):
        items,strict=parse(r['text']); import run_pdf as R; a,b=R.PAIRS[r['pair']]; q=[(x,it.get(k+'_quote'),it.get(k+'_page')) for it in items for k,x in(('expiring',a),('renewal',b)) if it.get(k+'_quote')]
        iso.append({**base,'items':len(items),'valid_json':strict,'quotes':len(q),'quotes_verbatim':sum(anywhere(x,v) is not None for x,v,_ in q),'quotes_right_page':sum(on_page(x,v,p) or anywhere(x,v)==p for x,v,p in q)}); continue
    s=score(r,f"{PD}/{r['pair']}"); g=f"/bench/out/gpdf/{r['run']}.json"; g=json.load(open(g)) if os.path.exists(g) else None
    pdf.append({**base,'planted':len(s['truth']),'found':len(s['hit']),'missed':s['missed'],'items':len(s['items']),'extras':[dict(title=x['title'],kind='repeat of a planted change' if x['repeats'] else 'another real difference',correct=x['label']=='real') for x in XL.get(r['run'],[])],'decoys_reported':len(s['decoy']),'valid_json':s['strict'],'quotes':len(s['quotes']),'quotes_verbatim':sum(x['verbatim'] for x in s['quotes']),'quotes_right_page':sum(x['page_ok'] for x in s['quotes']),'collapsed':len(s['hit'])<len(s['truth'])/2,'n_extra_check':len(s['extra'])==len(XL.get(r['run'],[])),
      'grader':dict(served=g['served'],found=len(g['grade']['found']),false_alarms=len(g['grade']['false_alarms']),agrees=sorted(g['grade']['found'])==g['deterministic']) if g else None})
assert all(x.pop('n_extra_check') for x in pdf)
fmt=[]
for f in sorted(glob.glob('/bench/out/schema/*.json')):
    r=json.load(open(f)); record('pdf-format-check',r['run'],r['model'],r['effort'],r['calls'],r['result'],r['started']); s_=score(r,f"{PD}/{r['pair']}") if r['text'] else None
    fmt.append(dict(pair=r['pair'],arm=aid(r['model'],r['effort']),rep=r['rep'],returned=bool(r['text']),found=len(s_['hit']) if s_ else 0,planted=len(s_['truth']) if s_ else 16,items=len(s_['items']) if s_ else 0,wall_sec=r2(r['wall'],1),output_tokens=r['result']['usage']['output_tokens']))
arms=[]
for m,e in ARMS:
    a=aid(m,e); c=[x for x in code if x['arm']==a]; p=[x for x in pdf if x['arm']==a]; i=[x for x in iso if x['arm']==a]; n=len(c)
    rv=lambda g:[x['review'][g] for x in c if g in x['review']]
    allr=[st.mean(x['review'].values()) for x in c if len(x['review'])==2]
    o=dict(arm=a,model=m,effort=e,code=dict(runs=n,pass_first=sum(x['pass_first'] for x in c),pass_repaired=sum(x['pass_repaired'] for x in c),review_mean=r2(st.mean(allr)) if allr else None,review_n=len(allr),review_astra=r2(st.mean(rv('astra'))) if rv('astra') else None,review_neon=r2(st.mean(rv('neon'))) if rv('neon') else None,merge_ready=sum(v>=4 for v in allr),public_review_mean=r2(st.mean(st.mean(x['review'].values()) for x in c if x['task'] not in('go-proviso','rs-inventory'))),**{k+'_p50':r2(st.median(x[k] for x in c),2) if c else None for k in('wall_sec','model_sec','tool_calls','model_turns','input_tokens','output_tokens','thinking_tokens','list_usd','lines_changed')},list_usd_mean=r2(st.mean(x['list_usd'] for x in c),3) if c else None,list_usd_uncached_mean=r2(st.mean(x['list_usd_uncached'] for x in c),3) if c else None))
    if p:
        k=sum(x['found'] for x in p); t=sum(x['planted'] for x in p); col=sum(x['collapsed'] for x in p); full=sum(x['found']==x['planted'] for x in p); q=sum(x['quotes'] for x in p); w=wilson(col,len(p))
        o['pdf']=dict(runs=len(p),found=k,planted=t,recall_pct=r2(100*k/t,1),complete_reports=full,collapsed=col,collapsed_ci_pct=[r2(100*w[0],1),r2(100*w[1],1)],valid_json=sum(x['valid_json'] for x in p),decoys_reported=sum(x['decoys_reported'] for x in p),items=sum(x['items'] for x in p),extras=sum(len(x['extras']) for x in p),extras_wrong=sum(not y['correct'] for x in p for y in x['extras']),quotes=q,quotes_verbatim=sum(x['quotes_verbatim'] for x in p),quotes_right_page=sum(x['quotes_right_page'] for x in p),wall_sec_p50=r2(st.median(x['wall_sec'] for x in p),1),wall_sec_p95=r2(pct([x['wall_sec'] for x in p],.95),1),output_tokens_p50=st.median(x['output_tokens'] for x in p),thinking_tokens_p50=st.median(x['thinking_tokens'] or 0 for x in p),list_usd_cold_mean=r2(st.mean(x['list_usd_cold'] for x in p),3))
        o['iso']=dict(runs=len(i),valid_json=sum(x['valid_json'] for x in i),quotes=sum(x['quotes'] for x in i),quotes_verbatim=sum(x['quotes_verbatim'] for x in i),quotes_right_page=sum(x['quotes_right_page'] for x in i))
    arms.append(o)
ar={x['arm']:x for x in arms}
for f in('opus','sonnet'): bymodel_extra=ar[f+'-high']['code']['list_usd_mean']/ar[f+'-low']['code']['list_usd_mean']; ar[f+'-low']['code']['high_effort_price_ratio']=r2(bymodel_extra,1)
isog=[]
for f in sorted(glob.glob('/bench/out/giso/*.json')):
    g=json.load(open(f)); d=g['grade']; isog.append(dict(pair=g['pair'],name={'iso-cg0001-2001-2007':'General liability form, 2001 to 2007','iso-cp0010-1995-2000':'Building and property form, 1995 to 2000'}[g['pair']],served=g['served'],pooled=len(d['changes']),arms={r.split('__')[1]:dict(found=sum(c in x['reports'] for x in d['changes']),false_alarms=sum(x['report']==c for x in d['false_alarms'])) for c,r in g['codes'].items()}))
bymodel={}
for m in PRICE:
    p=[x for x in pdf if x['model']==m]; k=sum(x['collapsed'] for x in p); w=wilson(k,len(p)); c=[x for x in code if x['model']==m]
    bymodel[m.split('-')[1]]=dict(pdf_runs=len(p),collapsed=k,collapsed_pct=r2(100*k/len(p),1),ci_pct=[r2(100*w[0],1),r2(100*w[1],1)],valid_json=sum(x['valid_json'] for x in p)+sum(x['valid_json'] for x in iso if x['model']==m),files=len(p)+sum(x['model']==m for x in iso),code_runs=len(c),pass_first=sum(x['pass_first'] for x in c),quotes=sum(x['quotes'] for x in p),quotes_verbatim=sum(x['quotes_verbatim'] for x in p),review_mean=r2(st.mean(v for x in c for v in x['review'].values())) if any(x['review'] for x in c) else None)
from math import comb
def fisher(k1,n1,k2,n2):
    K=k1+k2; N=n1+n2; ph=lambda k:comb(n2,k)*comb(n1,K-k)/comb(N,K) if 0<=K-k<=n1 and k<=n2 else 0; p0=ph(k2); return min(1,sum(ph(k) for k in range(K+1) if ph(k)<=p0*(1+1e-9)))
a,b=bymodel['opus'],bymodel['sonnet']; bymodel['collapsed_p']=float('%.2g'%fisher(a['collapsed'],a['pdf_runs'],b['collapsed'],b['pdf_runs']))
for m,o in(('claude-opus-5-6',a),('claude-sonnet-5-6',b)):
    k=sum(not x['valid_json'] or x.get('collapsed',False) for x in pdf+iso if x['model']==m); w=wilson(k,o['files']); o['unusable']=k; o['unusable_pct']=r2(100*k/o['files'],1); o['unusable_ci_pct']=[r2(100*w[0],1),r2(100*w[1],1)]; o['invalid']=o['files']-o['valid_json']
bad=lambda x:not x['valid_json'] or x.get('collapsed',False)
bydoc=[]
for d in PAIRS+['iso-cg0001-2001-2007','iso-cp0010-1995-2000']:
    o=dict(pair=d)
    for m in PRICE:
        v=[x for x in pdf+iso if x['pair']==d and x['model']==m]; o[m.split('-')[1]]=dict(runs=len(v),malformed=sum(not x['valid_json'] for x in v),short=sum(x.get('collapsed',False) for x in v),unusable=sum(map(bad,v)))
    bydoc.append(o)
bymodel['documents']=len(bydoc)
for m in('opus','sonnet'): bymodel[m]['documents_with_failure']=sum(o[m]['unusable']>0 for o in bydoc)
w0=max(bydoc,key=lambda o:o['sonnet']['unusable']); bymodel['worst_doc']=dict(pair=w0['pair'],runs=w0['sonnet']['runs'],sonnet=w0['sonnet']['unusable'],opus=w0['opus']['unusable'])
pairs_=[]
mean=lambda arm,x:st.mean(x['review'].values())
rv={(x['task'],x['rep'],x['arm']):st.mean(x['review'].values()) for x in code if len(x['review'])==2}
for u,v in(('opus-low','opus-medium'),('opus-low','opus-high'),('sonnet-low','sonnet-medium'),('sonnet-low','sonnet-high'),('opus-low','sonnet-low'),('opus-low','sonnet-medium'),('opus-low','sonnet-high'),('opus-high','sonnet-high')):
    d=[rv[(t,r,u)]-rv[(t,r,v)] for (t,r,q) in rv if q==u and (t,r,v) in rv]; w=sum(x>0 for x in d); l=sum(x<0 for x in d); n=w+l
    pairs_.append(dict(a=u,b=v,n=len(d),mean_diff=r2(st.mean(d)) if d else None,a_better=w,b_better=l,ties=len(d)-n,p=r2(min(1,2*sum(comb(n,i) for i in range(min(w,l)+1))/2**n),3) if n else 1))
gr=[x['grader'] for x in pdf if x['grader']]; bymodel['adjudicated']=len(gr); bymodel['adjudicator_agrees']=sum(x['agrees'] for x in gr); bymodel['adjudicator_false_alarms']=sum(x['false_alarms'] for x in gr)
al=[x for v in XL.values() for x in v]
extra=dict(items=sum(x['items'] for x in pdf),extras=len(al),repeats=sum(bool(x['repeats']) for x in al),other_real=sum(not x['repeats'] for x in al),invented=sum(not(x['quotes_real'] and x['text_differs']) for x in al),wrong_detail=sum(x['label']!='real' for x in al),judge_fakes=len(XF),judge_fakes_caught=sum(i['label']=='false' for i in XF),iso_false_opus=sum(v['false_alarms'] for g in isog for k,v in g['arms'].items() if 'opus' in k),iso_false_sonnet=sum(v['false_alarms'] for g in isog for k,v in g['arms'].items() if 'sonnet' in k),iso_items_opus=sum(x['items'] for x in iso if 'opus' in x['arm']),iso_items_sonnet=sum(x['items'] for x in iso if 'sonnet' in x['arm']))
import score_forms as SF, run_pdf as RP
HAND={('iso-cg0001-2001-2007','sonnet-low'):[9],('iso-cg0001-2001-2007','sonnet-medium'):[9],('iso-cp0010-1995-2000','sonnet-low'):[16],('iso-cp0010-1995-2000','sonnet-high'):[16],('iso-cp0010-1995-2000','sonnet-medium'):[1]}   # reported, but quoted from a neighbouring passage; read by hand
forms=[]
for g in json.load(open('/bench/out/gforms.json')):
    p=g['pair']; A_,B_=map(SF.text,RP.PAIRS[p]); K=SF.key(A_,B_); cov=[m for m,x in enumerate(g['labels']) if x['label']=='coverage']; ar_={}
    for f in sorted(glob.glob(f'/bench/out/pdf/{p}__*__r1.json')):
        it,_=parse(json.load(open(f))['text']); e_,n_=([SF.words(x[s]) for x in it if x.get(s)] for s in('expiring_quote','renewal_quote')); arm=f.split('__')[1]
        rule={m for m in cov if SF.side(e_,A_,*K[m][:2]) or SF.side(n_,B_,*K[m][2:])}; hand=set(HAND.get((p,arm),[]))-rule
        ar_[arm]=dict(matched_by_quote=len(rule),read_by_hand=len(hand),found=len(rule|hand))
    forms.append(dict(pair=p,served=g['served'],wording_changes=len(K),coverage_changes=len(cov),labels=[dict(n=m,label=x['label'],why=x['why']) for m,x in enumerate(g['labels'])],arms=ar_))
for a_ in arms: a_['forms']=dict(found=sum(f['arms'][a_['arm']]['found'] for f in forms),coverage_changes=sum(f['coverage_changes'] for f in forms))
ctl={}
for k in('merged-fix','known-bad'):
    v=[x['score'] for x in graderrows if x['arm']==k]; ctl[k]=dict(n=len(v),mean=r2(st.mean(v)) if v else None,scores=sorted(v))
util=[]
for f in glob.glob('/bench/out/pdf/*.jsonl')+glob.glob('/bench/out/code/*.jsonl'):
    for l in open(f):
        if '"rate_limit_event"' in l:
            try: util.append(json.loads(l)['rate_limit_info']['unifiedWindows']['seven_day']['utilization'])
            except Exception: pass
served={}
for x in prov: served[(x['requested_model'],x['effort'],x['kind'],x['served_model'])]=served.get((x['requested_model'],x['effort'],x['kind'],x['served_model']),0)+1
S_=[(r['model'],r['result']) for d_ in('pdf','schema') for r in [json.load(open(f)) for f in glob.glob(f'/bench/out/{d_}/*.json')]]
raw_=lambda m,u:(sum(u.get(k) or 0 for k in('input_tokens','cache_creation_input_tokens','cache_read_input_tokens'))*PRICE[m][0]+u['output_tokens']*PRICE[m][3])/1e6
pts=round(100*max(util))-round(100*min(util)); cached=sum(x['list_usd'] for x in code)+sum(r.get('total_cost_usd') or 0 for _,r in S_); full=sum(x['list_usd_uncached'] for x in code)+sum(raw_(m,r['usage']) for m,r in S_)
rng=lambda lo,hi:[r2(100*pts*v,1) for v in sorted((lo,hi))]
for a_ in arms: a_['plan']=dict(per_100_coding_pct=rng(a_['code']['list_usd_mean']/cached,a_['code']['list_usd_uncached_mean']/full),per_100_policies_pct=rng(a_['pdf']['list_usd_cold_mean']/cached,a_['pdf']['list_usd_cold_mean']/full),policy_input_tokens_p50=st.median(x['input_tokens'] for x in pdf if x['arm']==a_['arm']))
plan=dict(points_moved=pts,list_usd_cached=r2(cached),list_usd_uncached=r2(full))
out=dict(arms=arms,real_forms=forms,plan_use=plan,extra_items=extra,by_model=bymodel,review_pairs=pairs_,by_document=bydoc,format_check=dict(runs=len(fmt),complete=sum(x['found']==x['planted'] for x in fmt),short=sum(x['found']<x['planted'] for x in fmt),malformed=sum(not x['returned'] for x in fmt),responses=sum(x['kind']=='pdf-format-check' for x in prov),worst_pair_runs=sum(x['pair']=='orchard-foods' for x in fmt),worst_pair_unusable=sum(x['pair']=='orchard-foods' and x['found']<x['planted'] for x in fmt),trials=fmt),code_trials=code,pdf_trials=pdf,iso_trials=iso,iso_pooled=isog,review_controls=ctl,reviews=graderrows,served=[dict(requested=k[0],effort=k[1],kind=k[2],served=k[3],responses=v) for k,v in sorted(served.items())],
  totals=dict(code_runs=len(code),pdf_runs=len(pdf)+len(iso),claude_responses=sum(x['kind']!='pdf-format-check' for x in prov),all_responses=len(prov),mismatched=sum(not x['match'] for x in prov),fallback_credits=sum(x['fallback_credit'] is not None for x in prov),code_list_usd=r2(sum(x['list_usd'] for x in code)),code_list_usd_uncached=r2(sum(x['list_usd_uncached'] for x in code)),pdf_list_usd_uncached=r2(sum(x['list_usd_cold'] for x in pdf+iso)),list_usd_equivalent=r2(sum(x['list_usd_with_repair'] for x in code)+sum(x['list_usd_cold'] for x in pdf+iso)),weekly_limit_pct=[r2(100*min(util),0),r2(100*max(util),0)] if util else None))
json.dump(out,open(f'{O}/results.json','w'),indent=1); open(f'{O}/provenance.jsonl','w').write(''.join(json.dumps(x)+'\n' for x in prov))
for a in arms: print(json.dumps(a))
print(json.dumps(out['totals']),ctl,isog,extra,bymodel['adjudicator_false_alarms'],bymodel['adjudicated'])
