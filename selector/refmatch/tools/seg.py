# split the ref figure (4x native space) into upper (head, tee, arms) and lower (jeans + shoes)
import numpy as np, sys
from PIL import Image
from scipy import ndimage as ndi
for s in sys.argv[1:]:
    rgb=np.array(Image.open(f'{s}_front_x4plus.png').convert('RGB')).astype(np.float32)/255
    M=np.array(Image.open(f'{s}_bin4x.png'))>0
    H,W=M.shape
    r,g,b=rgb[...,0],rgb[...,1],rgb[...,2]
    lum=rgb.mean(2); mx=rgb.max(2); mn=rgb.min(2)
    blue=(b-r>0.035)&(mx>0.18)
    skin=(r-b>0.04)&(r>0.25)
    ys,xs=np.nonzero(M); top=ys.min(); bot=ys.max()
    # hem: per column, first row (below 30% height) where the smoothed blue fraction dominates
    bl=ndi.uniform_filter(blue.astype(float),(9,9))
    y0=int(top+0.45*(bot-top)); y1=int(top+0.70*(bot-top))
    hem=np.full(W,H,int)
    for x in range(W):
        col=bl[y0:y1,x]; idx=np.nonzero(col>0.5)[0]
        if len(idx) and M[y0+idx[0],x]: hem[x]=y0+idx[0]
    valid=hem<H
    xv=np.nonzero(valid)[0]
    # keep only the main torso run of columns, smooth the hem line
    from scipy.signal import medfilt
    hv=medfilt(hem[xv].astype(float),31)
    # columns of torso: longest contiguous run
    runs=np.split(xv,np.nonzero(np.diff(xv)>3)[0]+1); run=max(runs,key=len)
    hs=np.interp(np.arange(W),xv,hv); hs=ndi.gaussian_filter1d(hs,6)
    # snap to the tee's dark hem line (local luminance minimum just above where denim turns blue)
    lums=ndi.gaussian_filter(lum,(1.5,3))
    hm=hs.copy()
    for x in run:
        y1_=int(hs[x])-3; y0_=y1_-60
        hm[x]=y0_+int(np.argmin(lums[y0_:y1_,x]))+3
    hm=np.interp(np.arange(W),run,ndi.median_filter(hm[run],15)); hs=ndi.gaussian_filter1d(hm,4)
    print(s,'hem run',run[0],run[-1],'hem y range',hs[run].min(),hs[run].max())
    yy=np.arange(H)[:,None]
    below=yy>hs[None,:]
    # legs: everything in M below the hem that is not skin-connected (hands)
    skd=ndi.binary_dilation(skin&below,iterations=4)
    L=M&below&~skd
    # hands region: skin components below hem -> exclude, and anything lateral of torso run above crotch
    lab,n=ndi.label(L); sz=ndi.sum(L,lab,range(1,n+1)); L=lab==(np.argmax(sz)+1)
    L=ndi.binary_opening(L,iterations=2); L=ndi.binary_fill_holes(L)
    lab,n=ndi.label(L); sz=ndi.sum(L,lab,range(1,n+1)); L=lab==(np.argmax(sz)+1)
    # restrict above-crotch area to the torso run columns (hands are outside)
    xa,xb=run[0]-6,run[-1]+6
    side=np.zeros_like(L); side[:, :xa]=True; side[:, xb:]=True
    knee=int(top+0.80*(bot-top))
    # re-grow into the hand-adjacent band only where pixels are clearly denim (blue), not skin
    L|=ndi.binary_dilation(L,iterations=10)&M&below&~skd
    L=ndi.binary_fill_holes(L)
    Image.fromarray((L*255).astype(np.uint8)).save(f'{s}_lower4x.png')
    np.save(f'{s}_hem4x.npy',hs)
    v=(rgb*255).astype(np.uint8).copy(); e=L^ndi.binary_erosion(L,iterations=2); v[e]=[255,0,255]
    Image.fromarray(v).resize((W//3,H//3)).save(f'/tmp/{s}_seg.png')
