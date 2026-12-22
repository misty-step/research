"""Build a known-bad control per task: the merged fix minus one production hunk, proven to fail the checks."""
import os,re,subprocess,json,shutil,sys
R='/bench'; T=sys.argv[1]
def sh(a,**k): return subprocess.run(a,capture_output=True,text=True,**k)
full=open(f'{R}/gold/{T}/full.patch').read()
files=re.split(r'(?=^diff --git )',full,flags=re.M)[1:]
TEST=re.compile(r'test|spec|\.md$|lock|package\.json|go\.(mod|sum)|docs/|CHANGELOG',re.I)
name=lambda f: re.match(r'diff --git a/(\S+)',f).group(1)
prod=[f for f in files if not TEST.search(name(f))]
hunks=[(f,h) for f in prod for h in re.split(r'(?=^@@ )',f,flags=re.M)[1:]]
hunks.sort(key=lambda x:len(x[1])) # start from the median-size hunk, so it is neither trivial nor the whole fix
order=sorted(range(len(hunks)),key=lambda i:abs(i-len(hunks)//2))
for i in order:
    f,h=hunks[i]; out=[]
    for g in files:
        if g is f:
            hs=re.split(r'(?=^@@ )',g,flags=re.M); body=[x for x in hs[1:] if x!=h]
            if body: out.append(hs[0]+''.join(body))
        else: out.append(g)
    w=f'{R}/work/bad-{T}'; shutil.rmtree(w,ignore_errors=True)
    sh(['rsync','-a','--exclude','/node_modules',f'{R}/base/{T}/',w+'/'])
    if os.path.isdir(f'{R}/base/{T}/node_modules'): os.symlink(f'{R}/base/{T}/node_modules',w+'/node_modules')
    sh(['git','init','-q'],cwd=w); a=sh(['git','apply','--recount','--exclude=package-lock.json','-'],cwd=w,input=''.join(out))
    if a.returncode: continue
    c=sh([f'{R}/checks.sh',T,w]); shutil.rmtree(w,ignore_errors=True)
    exits=re.findall(r'=== (\w+) exit (\d+)',c.stdout)
    if c.returncode and ('typecheck','2') not in exits and ('callers','101') not in exits and 'build failed' not in c.stdout and 'could not compile' not in c.stdout:
        open(f'{R}/gold/{T}/bad.patch','w').write(''.join(out)); print(T,'bad control ok: dropped hunk',i,'of',len(hunks),'in',name(f),exits); break
else: print(T,'NO BAD CONTROL')
