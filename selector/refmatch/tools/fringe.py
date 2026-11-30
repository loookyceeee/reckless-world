import numpy as np, glob, os, sys
from PIL import Image
from scipy import ndimage as ndi
def fr(p):
    A=np.array(Image.open(p).convert('RGBA')).astype(np.float32)/255
    a=A[...,3]; rgb=A[...,:3]; L=rgb.mean(2)
    edge=(a>0.05)&(a<0.95); inner=a>0.99
    _,(iy,ix)=ndi.distance_transform_edt(~inner,return_indices=True)
    d=L[edge]-L[iy[edge],ix[edge]]
    # light fringe = edge much brighter than adjacent interior; dark fringe = much darker
    return float((d>0.15).mean()*100), float((d<-0.25).mean()*100), int(edge.sum())
root=sys.argv[1]
for s in ['male','female']:
    for n in ['upper-tee.png','lower-jeans.png','upper-body.png','upper-hoodie.png']:
        print(s,n,'light%%=%.2f dark%%=%.2f edge px=%d'%fr(f'{root}/{s}/{n}' if 'selector-2x' in root else f'{root}/{s}/2x/{n}'))
