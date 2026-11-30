# every upper x lower pair, stacked alone (lower then upper, no body layer): count see-through pixels inside the
# torso/waist of the body silhouette (rows from armpit to crotch, centre run only, so arm gaps don't count)
import numpy as np, glob, os, sys, json
from PIL import Image
from scipy import ndimage as ndi
def A(p): return np.array(Image.open(p))[...,3].astype(np.float32)/255
def run(mask,y,cx):
    r=mask[y]
    if not r[cx]: return None
    l=cx
    while l>0 and r[l-1]: l-=1
    q=cx
    while q<len(r)-1 and r[q+1]: q+=1
    return l,q
out={}
for root,tag in [(sys.argv[1],sys.argv[2])]:
  for s in ['male','female']:
    for res in (['2x','1x'] if tag=='NEW' else ['']):
      D=os.path.join(root,s,res) if res else os.path.join(root,s)
      ub=A(f'{D}/upper-body.png'); lb=A(f'{D}/lower-body.png'); H,W=ub.shape; k=W/1080
      core=np.zeros((H,W),bool)
      for y in range(int(470*k),int(900*k)):
        r=run(np.maximum(ub,lb)>0.5,y,W//2)
        if r is None: break
        core[y,r[0]:r[1]+1]=True
      core=ndi.binary_erosion(core,iterations=3 if k==1 else 2)
      ups=sorted(os.path.basename(p)[:-4] for p in glob.glob(f'{D}/upper-*.png'))
      los=sorted(os.path.basename(p)[:-4] for p in glob.glob(f'{D}/lower-*.png'))
      bad=[]; worst=0
      for u in ups:
        au=A(f'{D}/{u}.png')
        for l in los:
          al=A(f'{D}/{l}.png'); c=au+al*(1-au)
          h=core&(c<0.95); n=int(h.sum())
          if n: 
            ys,xs=np.nonzero(h); bad.append([u,l,n,round(float(c[h].min()),3),int(ys.min()),int(ys.max())])
      key=f'{tag} {s} {res}'; out[key]=dict(pairs=len(ups)*len(los),pairs_with_gaps=len(bad),gaps=bad)
      print(key,'pairs',len(ups)*len(los),'with torso/waist see-through px:',len(bad))
      for b in bad: print('   ',b)
json.dump(out,open(sys.argv[3],'w'),indent=1)
