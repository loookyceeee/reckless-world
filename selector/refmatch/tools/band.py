# remove baked-in waistbands from the bottom of uppers (male crop: old jeans waistband; female crop + bare body: black
# brief band). The band region is rebuilt as midriff skin: female body via inpainting, crops take the cleaned body skin.
import numpy as np, glob, os, sys, cv2
from PIL import Image
from scipy import ndimage as ndi
sys.path.insert(0,'.')
from build import ld, sv, skinw
OUT='/workspace/reckless-world/selector-refmatch/out'
H,W=1440,1080
def torso_run(a,y):
    r=a[y]>0.5; l=540
    while l>0 and r[l-1]: l-=1
    q=540
    while q<W-1 and r[q+1]: q+=1
    return l,q
def runmask(a):
    m=np.zeros((H,W),bool)
    for y in range(600,760):
        if a[y,540]<=0.01: continue
        r=a[y]>0.01; l=540
        while l>0 and r[l-1]: l-=1
        q=540
        while q<W-1 and r[q+1]: q+=1
        m[y,l:q+1]=True
    return m
def find_band(rX,aX,l,q,maxlen=64):
    sk=ndi.binary_opening((skinw(rX,aX)>0.5)&(aX>0.9),iterations=1)
    tops=np.full(W,-1)
    for x in range(l+4,q-3):
        col=np.nonzero(aX[:,x]>0.02)[0]
        if not len(col): continue
        yb=col.max()
        if yb<665 or yb>730: continue
        y=yb
        while y>yb-maxlen and not sk[y,x]: y-=1
        if y<=yb-maxlen or y<630: continue
        if sk[max(0,y-6):y+1,x].all() and yb-y>=3: tops[x]=y
    return tops
for s in sys.argv[1:]:
    rB,aB=ld(f'{OUT}/{s}/upper-body.png'); l,q=torso_run(aB,675)
    yy=np.arange(H)[:,None]
    # 1) clean bare body
    tb=find_band(rB,aB,l,q)
    cb=np.nonzero(tb>=0)[0]
    if len(cb)>40 and (np.nonzero(aB[:,540]>0.02)[0].max()-np.median(tb[cb]))>6:
        top=np.interp(np.arange(W),cb,ndi.median_filter(tb[cb],7)).astype(int)
        band=ndi.binary_dilation((yy>top[None,:]-5)&runmask(aB),iterations=2)&(aB>0.01)&(yy>600)
        img=(np.clip(rB,0,1)*255+.5).astype(np.uint8)
        # inpaint from skin above only: pretend the background below is unknown too
        msk=(band|((aB<0.5)&(yy>620)&(yy<760))).astype(np.uint8)*255
        inp=cv2.inpaint(img,msk,9,cv2.INPAINT_TELEA).astype(np.float32)/255
        inp=np.dstack([ndi.gaussian_filter(inp[...,k],1.2) for k in range(3)])
        bw=np.clip(ndi.gaussian_filter(band.astype(np.float32),1.5)*1.6,0,1)[...,None]*(aB>0.01)[...,None]; rB=rB*(1-bw)+inp*bw; sv(f'{OUT}/{s}/upper-body.png',rB,aB)
        print(s,'upper-body brief band removed px',int(band.sum()),'rows',int(top[cb].min()),'-',int(np.nonzero(band.any(1))[0].max()))
    # 2) every other upper: a bottom band under bare midriff -> clean body skin
    for p in sorted(glob.glob(f'{OUT}/{s}/upper-*.png')):
        n=os.path.basename(p)
        if n=='upper-body.png': continue
        rX,aX=ld(p); t=find_band(rX,aX,l,q); c=np.nonzero(t>=0)[0]
        if len(c)<40: continue
        top=np.interp(np.arange(W),c,ndi.median_filter(t[c],7)).astype(int)
        band=ndi.binary_dilation((yy>top[None,:]-3)&runmask(aX),iterations=1)&(aX>0.01)&(yy>600)
        rX=np.where(band[...,None],rB,rX); aX=np.where(band,aB,aX)
        bm=ndi.gaussian_filter(band.astype(np.float32),0.8)[...,None]
        sv(p,rX,aX); print(s,n,'baked band removed px',int(band.sum()),'band top rows',int(top[c].min()),int(top[c].max()))
