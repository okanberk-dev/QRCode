import sys, time; sys.path.insert(0,'.')
from lib import *; import scenes, importlib
# usage: run.py <out dir> <scale> <samples> <threads> name...
out,sc,sm,th=sys.argv[1],float(sys.argv[2]),int(sys.argv[3]),int(sys.argv[4])
os.makedirs(out,exist_ok=True)
for n in sys.argv[5:]:
    t=time.time(); reset(); fresh(); random.seed(7); cfg=scenes.SC[n](); w,h=cfg['size']
    render(f'{R}/{out}/{n}.png',round(w*sc),round(h*sc),sm,cfg.get('exp',0),thr=cfg.get('thr',.02) if sc>.6 else .05,threads=th,look=cfg.get('look','None')); print('DONE',n,round(time.time()-t,1),flush=True)
