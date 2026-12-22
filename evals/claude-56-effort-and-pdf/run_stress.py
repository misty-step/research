"""Stress pair: same call as run_pdf.py, 3 repeats per arm."""
import random,sys,queue,threading; sys.argv=['x','1','1']
import run_pdf as R
q=queue.Queue(); rng=random.Random(11)
for r in (1,2,3):
    b=[('summit-provisions',m,e,r) for m in R.MODELS for e in R.EFFORTS]; rng.shuffle(b); [q.put(x) for x in b]
def w():
    while True:
        try: x=q.get_nowait()
        except queue.Empty: return
        try: R.cell(*x)
        except Exception as ex: print('ERR',x,repr(ex)[:300],flush=True)
ts=[threading.Thread(target=w) for _ in range(3)]; [t.start() for t in ts]; [t.join() for t in ts]
