import numpy as np, cv2, sys
from PIL import Image
from scipy import ndimage as ndi
for s in ['male','female']:
    a=np.array(Image.open(f'{s}_front_raw.png').convert('RGB'))
    H,W=a.shape[:2]
    lum=a.astype(float).mean(2)
    # background model: fit 2D poly to clearly-background pixels
    rough=lum>lum[:, :30].mean()+8
    rough=ndi.binary_dilation(ndi.binary_fill_holes(rough),iterations=12)
    yy,xx=np.mgrid[0:H,0:W]/np.array([H,W])[:,None,None]
    X=np.stack([np.ones_like(xx),xx,yy,xx*xx,yy*yy,xx*yy,yy**3,yy**4],-1)
    sel=~rough
    coef,*_=np.linalg.lstsq(X[sel],lum[sel],rcond=None)
    bg=X@coef
    d=lum-bg
    fg_sure=ndi.binary_erosion(ndi.binary_fill_holes(d>14),iterations=3)
    bg_sure=~ndi.binary_dilation(d>5,iterations=6)
    m=np.full((H,W),cv2.GC_PR_BGD,np.uint8)
    m[d>6]=cv2.GC_PR_FGD
    m[fg_sure]=cv2.GC_FGD; m[bg_sure]=cv2.GC_BGD
    bgd=np.zeros((1,65));fgd=np.zeros((1,65))
    cv2.grabCut(a[...,::-1].copy(),m,None,bgd,fgd,8,cv2.GC_INIT_WITH_MASK)
    fg=(m==cv2.GC_FGD)|(m==cv2.GC_PR_FGD)
    lab,n=ndi.label(fg); sz=ndi.sum(fg,lab,range(1,n+1)); fg=lab==(np.argmax(sz)+1)
    # fill small holes only
    holes=ndi.binary_fill_holes(fg)&~fg
    hl,hn=ndi.label(holes); hs=ndi.sum(holes,hl,range(1,hn+1))
    for i,v in enumerate(hs):
        if v<60: fg|=hl==i+1
    Image.fromarray((fg*255).astype(np.uint8)).save(f'{s}_gc.png')
    np.save(f'{s}_bg.npy',bg)
    ys,xs=np.nonzero(fg);print(s,xs.min(),ys.min(),xs.max(),ys.max())
    v=a.copy(); edge=fg^ndi.binary_erosion(fg); v[edge]=[255,0,255]
    Image.fromarray(v).crop((40,0,300,640)).resize((780,1920),Image.NEAREST).save(f'/tmp/{s}_gcview.png')
