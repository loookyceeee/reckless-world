import numpy as np, cv2, json, sys
from PIL import Image
from scipy import ndimage as ndi
OLD='/workspace/reckless-world/avatar-quality-pass/selector-2x'
def load_ref(s):
    rgb=np.array(Image.open(f'{s}_front_x4plus.png').convert('RGB')).astype(np.float32)/255
    M=(np.array(Image.open(f'{s}_bin4x.png'))>0)
    # decontaminate: push interior colour into outer 3px of the mask (and outside) by nearest-interior fill
    inner=ndi.binary_erosion(M,iterations=3)
    _,(iy,ix)=ndi.distance_transform_edt(~inner,return_indices=True)
    rgbf=rgb.copy(); band=~inner
    rgbf[band]=rgb[iy[band],ix[band]]
    # keep true colour in mask band where it's brighter than the fill (rim light), blend 50/50
    a=ndi.gaussian_filter(M.astype(np.float32),1.2)
    return rgb,rgbf,a,M
def warp(img,s,tx,ty,W,H,interp=cv2.INTER_CUBIC):
    A=np.float32([[s,0,tx],[0,s,ty]])
    return cv2.warpAffine(img,A,(W,H),flags=interp,borderMode=cv2.BORDER_CONSTANT,borderValue=0)
def finish_alpha(a2):
    t=np.clip((a2-0.2)/0.6,0,1); return t*t*(3-2*t)
def to_target(rgb2,a2):
    # premultiplied area downsample 2x -> 1x
    pm=rgb2*a2[...,None]
    H,W=a2.shape
    pm1=cv2.resize(pm,(W//2,H//2),interpolation=cv2.INTER_AREA)
    a1=cv2.resize(a2,(W//2,H//2),interpolation=cv2.INTER_AREA)
    rgb1=np.where(a1[...,None]>1e-4,pm1/np.maximum(a1[...,None],1e-4),0)
    a1[a1<1/255]=0; rgb1[a1==0]=0
    return np.clip(rgb1,0,1),np.clip(a1,0,1)
def rgba8(rgb,a): return Image.fromarray((np.dstack([rgb,a])*255+.5).astype(np.uint8),'RGBA')
