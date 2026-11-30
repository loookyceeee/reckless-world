import numpy as np, glob, os, sys
from PIL import Image
from scipy import ndimage as ndi
OLD='/workspace/reckless-world/avatar-quality-pass/selector-2x'
NEW='/workspace/reckless-world/selector-refmatch/out'
def A(p): return np.array(Image.open(p))[...,3].astype(np.float32)/255
for s in ['male','female']:
  for lab,D in [('OLD',OLD),('NEW',NEW)]:
    ub=A(f'{D}/{s}/upper-body.png'); lb=A(f'{D}/{s}/lower-body.png')
    body=np.maximum(ub,lb)
    ups=[os.path.basename(p)[:-4] for p in sorted(glob.glob(f'{D}/{s}/upper-*.png'))]
    los=[os.path.basename(p)[:-4] for p in sorted(glob.glob(f'{D}/{s}/lower-*.png'))]
    bad=[]
    for u in ups:
      au=A(f'{D}/{s}/{u}.png')
      for l in los:
        al=A(f'{D}/{s}/{l}.png'); c=al+au*(1-al); c=au+al*(1-au)
        # interior holes: non-opaque pixels enclosed by the combo silhouette, or inside the body silhouette
        filled=ndi.binary_fill_holes(c>0.5)
        h1=filled&(c<0.9)
        h2=(ndi.binary_erosion(body>0.99,iterations=3))&(c<0.9)
        h=h1|h2
        lab_,n=ndi.label(h); 
        if n:
          sz=ndi.sum(h,lab_,range(1,n+1)); big=int((np.array(sz)>=4).sum()); tot=int(np.array(sz)[np.array(sz)>=4].sum())
          if tot>0:
            ys,xs=np.nonzero(np.isin(lab_,np.nonzero(np.array(sz)>=4)[0]+1)); bad.append((u,l,tot,int(ys.min()),int(ys.max())))
    print(s,lab,'pairs with holes:',len(bad),'/',len(ups)*len(los))
    for b in bad[:400]: print('   ',b)
