# post-pass on out/: (1) rebuild the hidden waist of the new lower-jeans from the old jeans waist (recoloured,
# width-matched) so it reaches the standard waist line like every other lower; starter-visible pixels untouched.
# (2) skin underlays: every upper carries torso skin down to the upper-body bottom, every lower carries the
# lower-body hip/waist skin under its garment, so lower+upper alone never shows a waist/midriff gap.
import numpy as np, cv2, glob, os, sys
from PIL import Image
from scipy import ndimage as ndi
sys.path.insert(0,'.')
from build import ld, sv, over, sstep, skinw
OLD='/workspace/reckless-world/avatar-quality-pass/selector-2x'
OUT='/workspace/reckless-world/selector-refmatch/out'
H,W=1440,1080; yy=np.arange(H)[:,None].astype(np.float32); xx=np.arange(W)[None,:]
def run_at(mask,y,cx=540):
    r=mask[y]
    if not r[cx]: return None
    l=cx
    while l>0 and r[l-1]: l-=1
    q=cx
    while q<W-1 and r[q+1]: q+=1
    return l,q
for s in sys.argv[1:]:
    rJ,aJ=ld(f'{OUT}/{s}/lower-jeans.png'); rT,aT=ld(f'{OUT}/{s}/upper-tee.png')
    rO,aO=ld(f'{OLD}/{s}/lower-jeans.png')
    # tee hem per column (lowest opaque tee row), smoothed
    hem=np.full(W,-1)
    for x in range(W):
        c=np.nonzero(aT[:,x]>0.5)[0]
        if len(c): hem[x]=c.max()
    jcols=np.nonzero((aJ[700:900]>0.5).any(0))[0]
    hc=hem[jcols]; ref=int(np.median(hc[hc>0]))
    hemS=np.where(hem>0,hem,ref).astype(np.float32); hemS=ndi.median_filter(hemS,9)
    yr=ref+12
    ln,rn=run_at(aJ>0.5,yr); lo,ro=run_at(aO>0.5,yr)
    sx=(rn-ln)/(ro-lo)
    src_x=lo+(np.arange(W,dtype=np.float32)-ln)/sx
    mapx=np.tile(src_x[None,:],(H,1)); mapy=np.tile(np.arange(H,dtype=np.float32)[:,None],(1,W))
    pm=np.dstack([rO*aO[...,None],aO]).astype(np.float32)
    st=cv2.remap(pm,mapx,mapy,cv2.INTER_LINEAR,borderMode=cv2.BORDER_CONSTANT,borderValue=0)
    aS=np.clip(st[...,3],0,1); rS=np.where(aS[...,None]>1e-4,st[...,:3]/np.maximum(aS[...,None],1e-4),0)
    # recolour: denim gain from a band just below the hem; skin strip to the new body skin
    band=(yy>=ref+14)&(yy<ref+70)
    wn=(aJ>0.99)&band&(skinw(rJ,aJ)<0.2); wo=(aS>0.99)&band&(skinw(rS,aS)<0.2)
    g=np.median(rJ[wn],0)/np.maximum(np.median(rS[wo],0),1e-3)
    rB,aB=ld(f'{OUT}/{s}/upper-body.png'); rLB,aLB=ld(f'{OUT}/{s}/lower-body.png')
    ws=(skinw(rS,aS)>0.6)&(aS>0.99)&(yy<ref-40)
    wb=(skinw(rLB,aLB)>0.6)&(aLB>0.99)&(yy>=640)&(yy<720)
    gs=rLB[wb].mean(0)/np.maximum(rS[ws].mean(0),1e-3) if ws.sum()>50 and wb.sum()>50 else np.ones(3)
    sk=skinw(rS,aS)[...,None]
    rS=np.clip(rS*(g*(1-sk)+gs*sk),0,1)
    aS=aS*(1-sk[...,0]*(1-aLB))   # waist skin strip never wider than the body
    # keep the new jeans wherever the starter shows them, ramp to the synth above the hem (hidden under the tee)
    vis=ndi.binary_dilation(aT<0.98,iterations=3)&(yy>=hemS[None,:]-24)&(aT>0.02)
    ramp=sstep(yy,hemS[None,:]-16,hemS[None,:]-2)
    wk=np.clip(np.maximum(ndi.gaussian_filter(vis.astype(np.float32),1.0),ramp),0,1)
    wk=np.where(yy>=hemS[None,:]+1,1.0,wk)
    pa=aJ*wk+aS*(1-wk); pr=(rJ*aJ[...,None]*wk[...,None]+rS*aS[...,None]*(1-wk)[...,None])
    rN=np.where(pa[...,None]>1e-4,pr/np.maximum(pa[...,None],1e-4),0)
    # starter check
    a0=aT+aJ*(1-aT); a1=aT+pa*(1-aT)
    c0=rT*aT[...,None]+rJ*(aJ*(1-aT))[...,None]; c1=rT*aT[...,None]+rN*(pa*(1-aT))[...,None]
    print(s,'jeans waist: denim gain',g.round(3),'skin gain',np.round(gs,3),'width scale',round(sx,3),
          'starter max diff /255',round(float(max(np.abs(c0-c1).max(),np.abs(a0-a1).max()))*255,2))
    sv(f'{OUT}/{s}/lower-jeans.png',rN,pa)
    # ---- skin underlays
    ub_bot=np.nonzero((aB>0.5)[:,500:580].any(1))[0].max()
    lb_top=np.nonzero((aLB>0.5)[:,500:580].any(1))[0].min()
    TU=np.zeros((H,W),bool); ref_lr=run_at(aLB>0.5,lb_top+6)
    for y in range(520,ub_bot+1):
        r=run_at(aB>0.5,y)
        if r is None: continue
        l,q=r
        if ref_lr: l=max(l,ref_lr[0]-30); q=min(q,ref_lr[1]+30)
        TU[y,l:q+1]=True
    TU=ndi.binary_erosion(TU,iterations=1)
    aTU=ndi.gaussian_filter(TU.astype(np.float32),0.8)*aB
    TL=np.zeros((H,W),bool)
    for y in range(lb_top,901):
        r=run_at(aLB>0.5,y)
        if r is None: break
        TL[y,r[0]:r[1]+1]=True
    TL=ndi.binary_erosion(TL,iterations=1)
    aTL=ndi.gaussian_filter(TL.astype(np.float32),0.8)*aLB
    for p in sorted(glob.glob(f'{OUT}/{s}/upper-*.png')):
        n=os.path.basename(p)
        if n=='upper-body.png': continue
        rX,aX=ld(p); r2,a2=over((rX,aX),(rB,aTU))
        ch=int(((a2-aX)>0.02).sum()); sv(p,r2,a2); print('  ',n,'skin px added',ch)
    for p in sorted(glob.glob(f'{OUT}/{s}/lower-*.png')):
        n=os.path.basename(p)
        if n=='lower-body.png': continue
        rX,aX=ld(p); r2,a2=over((rX,aX),(rLB,aTL))
        ch=int(((a2-aX)>0.02).sum()); sv(p,r2,a2); print('  ',n,'skin px added',ch)

    # torso/waist zone: interior pixels of every layer are fully opaque (some old art had 0.85-alpha patches)
    for p in sorted(glob.glob(f'{OUT}/{s}/upper-*.png'))+sorted(glob.glob(f'{OUT}/{s}/lower-*.png')):
        rX,aX=ld(p)
        inner=ndi.binary_erosion(aX>0.5,iterations=3); inner[:470]=False; inner[920:]=False
        n=int((inner&(aX<0.999)).sum())
        if n: aX=np.where(inner,1.0,aX); sv(p,rX,aX); print('  ',os.path.basename(p),'interior alpha fixed px',n)
    # top rows: drop sub-visible haze (alpha<6/255) inherited from the old hood art so the 540 canvas row 0 stays empty
    for p in sorted(glob.glob(f'{OUT}/{s}/*.png')):
        if os.path.basename(p).startswith('_'): continue
        rX,aX=ld(p); z=(aX<6/255)&(yy<12)&(aX>0)
        if z.any(): aX=np.where(z,0,aX); sv(p,rX,aX); print('  ',os.path.basename(p),'top haze px cleared',int(z.sum()))
