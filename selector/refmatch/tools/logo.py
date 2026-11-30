import numpy as np, cv2
from PIL import Image
from scipy import ndimage as ndi
def logo_mask(rgb):
    r,g,b=rgb[...,0],rgb[...,1],rgb[...,2]
    orange=(r>0.55)&(r-b>0.3)&(r-g>0.3)
    white=(r>0.6)&(g>0.6)&(b>0.6)
    return orange,white
def cu_logo(s):
    a=np.array(Image.open(f'{s}_closeups_raw.png').convert('RGB')).astype(np.float32)/255
    reg=a[:,750:995]
    o,w=logo_mask(reg)
    ys,xs=np.nonzero(o); oy0,oy1=ys.min(),ys.max(); ox0=xs.min()
    band=np.zeros_like(o); band[oy0-6:oy1+7,ox0-3:]=True
    m=(o|w)&band
    ys,xs=np.nonzero(m); y0,y1,x0,x1=ys.min(),ys.max(),xs.min(),xs.max()
    P=6
    crop=reg[y0-P:y1+P+1,x0-P:x1+P+1]
    lum=crop.max(2)
    tee=np.median(lum[lum<0.2])
    al=np.clip((lum-tee-0.03)/0.35,0,1)
    return crop,al,(x1-x0+1,y1-y0+1),P
def apply(s,rU,aU):
    H,W=aU.shape
    o,w=logo_mask(rU)
    zone=np.zeros_like(o); zone[440:540,520:720]=True
    o&=zone; w&=zone
    ys,xs=np.nonzero(o); oy0,oy1,ox0=ys.min(),ys.max(),xs.min()
    band=np.zeros_like(o); band[oy0-5:oy1+6,ox0-3:ox0+130]=True
    m=(o|w)&band
    ys,xs=np.nonzero(m); fy0,fy1,fx0,fx1=ys.min(),ys.max(),xs.min(),xs.max()
    # inpaint the upscaled logo away
    im8=(np.clip(rU,0,1)*255+.5).astype(np.uint8)
    lm=np.zeros((H,W),np.uint8); lm[fy0-3:fy1+4,fx0-3:fx1+4]=255
    inp=cv2.inpaint(im8,lm,4,cv2.INPAINT_TELEA).astype(np.float32)/255
    crop,al,(cw,ch),P=cu_logo(s)
    sx=(fx1-fx0+1)/cw; sy=(fy1-fy0+1)/ch; sc=(sx+sy)/2 if abs(sx-sy)<0.15*sx else sx
    nh,nw=int(round(crop.shape[0]*sc)),int(round(crop.shape[1]*sc))
    pm=np.dstack([crop*al[...,None],al])
    pm=cv2.resize(pm,(nw,nh),interpolation=cv2.INTER_AREA if sc<1 else cv2.INTER_CUBIC)
    la=np.clip(pm[...,3],0,1); lc=np.where(la[...,None]>1e-3,pm[...,:3]/np.maximum(la[...,None],1e-3),0)
    oy=fy0-int(round(P*sc)); ox=fx0-int(round(P*sc))
    out=inp.copy()
    sl=out[oy:oy+nh,ox:ox+nw]
    out[oy:oy+nh,ox:ox+nw]=sl*(1-la[...,None])+np.clip(lc,0,1)*la[...,None]
    print(s,'logo front bbox',(fx0,fy0,fx1,fy1),'closeup size',(cw,ch),'scale',round(sc,3))
    return out
