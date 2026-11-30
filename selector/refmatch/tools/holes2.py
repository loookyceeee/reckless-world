import numpy as np, glob, os, sys, json
from PIL import Image
from scipy import ndimage as ndi
OLD='/workspace/reckless-world/avatar-quality-pass/selector-2x'
NEW='/workspace/reckless-world/selector-refmatch/repo/selector/refmatch'
def A(p): return np.array(Image.open(p))[...,3].astype(np.float32)/255
res={}
for s in ['male','female']:
  for lab,D in [('OLD',OLD),('NEW',NEW)]:
    ub=A(f'{D.replace("/SEX/2x","")}/{s}/' + ('2x/' if 'SEX' in D else '') + f'upper-body.png'); lb=A(f'{D.replace("/SEX/2x","")}/{s}/' + ('2x/' if 'SEX' in D else '') + f'lower-body.png')
    body=np.maximum(ub,lb)
    core=ndi.binary_erosion(body>0.99,iterations=3)
    # torso only: remove arms by keeping central component columns 380..700, rows 400..1000
    roi=np.zeros_like(core); roi[380:1000,400:680]=True; core&=roi
    ups=[os.path.basename(p)[:-4] for p in sorted(glob.glob(f'{D.replace("/SEX/2x","")}/{s}/' + ('2x/' if 'SEX' in D else '') + f'upper-*.png'))]
    los=[os.path.basename(p)[:-4] for p in sorted(glob.glob(f'{D.replace("/SEX/2x","")}/{s}/' + ('2x/' if 'SEX' in D else '') + f'lower-*.png'))]
    bad=[]
    for u in ups:
      au=A(f'{D.replace("/SEX/2x","")}/{s}/' + ('2x/' if 'SEX' in D else '') + f'{u}.png')
      for l in los:
        al=A(f'{D.replace("/SEX/2x","")}/{s}/' + ('2x/' if 'SEX' in D else '') + f'{l}.png'); c=au+al*(1-au)
        h=core&(c<0.95)
        n=int(h.sum())
        if n>=3:
          ys,xs=np.nonzero(h); bad.append((u,l,n,int(ys.min()),int(ys.max()),int(xs.min()),int(xs.max())))
    print(s,lab,'pairs with torso gaps:',len(bad),'/',len(ups)*len(los))
    for b in bad: print('   ',b)
