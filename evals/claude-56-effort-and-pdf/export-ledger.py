"""results/ -> src/data/ledgers/claude-56-effort-and-pdf-eval.json. No API calls."""
import json,os,re,sys
H=os.path.dirname(os.path.abspath(__file__)); R=json.load(open(f'{H}/results/results.json')); P=json.load(open(f'{H}/results/planted-changes.json')); C=json.load(open(f'{H}/copy.json'))
SLUG='claude-56-effort-and-pdf-eval'
A={a['arm']:a for a in R['arms']}
TRAP={'schedule_override':'Schedule overrides the front page','aggregate_vs_occurrence':'Per-event limit becomes a yearly or shared one','silent_sublimit':'Quiet cut to a smaller limit','silent_wording':'Quiet wording change','endorsement_override':'New endorsement overrides the front page','broadening':'Coverage improved','declarations':'Front-page number','exclusion':'Exclusion added or widened','endorsement_removed':'Endorsement removed','endorsement_added':'Endorsement added'}
planted={}
for p in P:
    for t in p['truth']:
        c=planted.setdefault(t['id'],dict(id=t['id'],what=t['what'],trap=TRAP[t['trap']],opus=[0,0],sonnet=[0,0]))
        for x in R['pdf_trials']:
            if x['pair']==p['id']:
                k=c['opus' if 'opus' in x['model'] else 'sonnet']; k[1]+=1; k[0]+=t['id'] not in x['missed']
def files(root): return sorted(os.path.relpath(os.path.join(d,f),root) for d,_,fs in os.walk(root) if '__pycache__' not in d for f in fs)
def fill(v):
    """{arm.path} placeholders in copy.json are read from the results, so prose cannot drift from data."""
    if isinstance(v,str):
        def g(m):
            o=A.get(m[1]) or R.get(m[1])
            for k in m[2].split('.'): o=o[k]
            f=m[3]; return format(o,f) if f else str(o)
        return re.sub(r'\{([\w-]+)\.([\w.-]+?)(?::([^}]+))?\}',g,v)
    if isinstance(v,list): return [fill(x) for x in v]
    if isinstance(v,dict): return {k:fill(x) for k,x in v.items()}
    return v
C=fill(C); s=C.pop('sweep')
label=lambda a:('Opus ' if 'opus' in a['model'] else 'Sonnet ')+a['effort']
runs=R['arms'][0]['pdf']['runs']; assert all(a['pdf']['runs']==runs for a in R['arms'])
n=R['totals']['code_runs']+R['totals']['pdf_runs']
prompts=[dict(name='Policy comparison, identical for every setup',text=open(f'{H}/prompts/pdf.md').read()),dict(name='Coding frame, before every change request',text=open(f'{H}/prompts/_frame.txt').read())]
for t in s['tasks']:
    f=f"{H}/prompts/{t['id']}.md"
    if os.path.exists(f): prompts.append(dict(name=f"Change request: {t['short']} ({t['repo']})",text=open(f).read()))
e=dict(slug=SLUG,**C,sample_size=n,sample_unit='graded model runs',
 metrics=dict(complete_reports=dict(label='Policy comparisons with every change reported',short='Complete reports',unit='',digits=0,style='dots',total=runs),review_score=dict(label='Blind review score on real code changes, out of 5',short='Code review',unit='',digits=2,style='bar'),list_price=dict(label='List price per coding task, US dollars',short='Price',unit='',digits=2,style='bar')),
 series=[dict(label=label(a),model=a['arm'],highlight=a['arm']==s['focus'],complete_reports=a['pdf']['complete_reports'],review_score=a['code']['review_mean'],list_price=a['code']['list_usd_mean']) for a in R['arms']],
 trials=R['code_trials']+R['pdf_trials']+R['iso_trials'],
 effort_sweep=dict(**s,forms=json.load(open(f'{H}/results/published-forms.json')),prompts=prompts,pairs=[{k:v for k,v in p.items() if k!='truth'}|dict(planted=len(p['truth'])) for p in P],planted=list(planted.values()),**{k:R[k] for k in('arms','extra_items','real_forms','plan_use','code_trials','pdf_trials','iso_pooled','reviews','review_controls','review_pairs','by_model','by_document','format_check','served','totals')}),
 artifact_links=[f'/experiments/{SLUG}.json']+[f'/artifacts/{SLUG}/{f}' for f in files(f'{H}/results')]+[f'/artifacts/{SLUG}/harness/{f}' for f in files(H) if not f.startswith('results/')])
del e['trials']; e['trials']=R['iso_trials']   # coding and policy trials live once, under effort_sweep
out=f'{H}/../../src/data/ledgers/{SLUG}.json'; json.dump(e,open(out,'w'),indent=1,ensure_ascii=False); print(os.path.getsize(out),'bytes',n,'runs')
# findings.md is the same record in plain Markdown
m=[f"# {e['title']}\n",f"> **What we're testing:** {e['testing_banner']}\n",f"**{s['answer']['lead']} {s['answer']['point']}** {s['answer']['rest']}\n",f"{e['date']} · {n} graded model runs · {R['totals']['mismatched']} of {R['totals']['all_responses']} responses came from a different model than requested\n","## What to use\n"]+[f"- **{r['job']}:** {r['pick']}. {r['why']}" for r in s['routes']]+["\n## Results\n","| Setup | Tests passed | Review /5 | List price per task | Model time | Planted changes found | Unusable policy files |","| --- | --- | --- | --- | --- | --- | --- |"]
for a in R['arms']:
    bad=sum(not x['valid_json'] or x['collapsed'] for x in R['pdf_trials'] if x['arm']==a['arm'])
    m.append(f"| {label(a)} | {a['code']['pass_first']}/{a['code']['runs']} | {a['code']['review_mean']:.2f} | ${a['code']['list_usd_mean']:.2f} | {a['code']['model_sec_p50']:.0f} s | {a['pdf']['found']}/{a['pdf']['planted']} | {bad}/{a['pdf']['runs']} |")
m+=["",f"## {e['synthesis']['heading']}\n",e['synthesis']['lead'],""]+[f"### {i['label']} {i['status']}.\n\n{i['body']}\n" for i in e['synthesis']['items']]+["## Controls\n"]+[f"- {x}" for x in e['controls']]+["\n## Method and limits\n"]+[f"- {x}" for x in e['method']]+["\n## Receipts\n"]+[f"- {x['label']}: {x['value']}" for x in e['receipt']['facts']]
open(f'{H}/results/findings.md','w').write('\n'.join(m)+'\n')
