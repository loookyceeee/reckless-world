import numpy as np, cv2, glob, os, json
from PIL import Image
from scipy import ndimage as ndi
OUT='/workspace/reckless-world/selector-refmatch/out'
DST='/workspace/reckless-world/selector-refmatch/repo/selector/refmatch'
rep={}
for s in ['male','female']:
    for res in ['2x','1x']: os.makedirs(f'{DST}/{s}/{res}',exist_ok=True)
    for p in sorted(glob.glob(f'{OUT}/{s}/*.png')):
        n=os.path.basename(p)
        if n.startswith('_'): continue
        x=np.array(Image.open(p).convert('RGBA')).astype(np.float32)/255
        a=x[...,3]; rgb=x[...,:3]
        # close interior pinholes (<=40 px, inherited from the old layers): make them opaque, colour from neighbours
        solid=a>=250/255
        holes=ndi.binary_fill_holes(solid)&~solid
        hl,hn=ndi.label(holes)
        if hn:
            hs=ndi.sum(holes,hl,range(1,hn+1)); small=np.isin(hl,np.nonzero(np.array(hs)<=40)[0]+1)
            lowa=small&(a<0.5)
            if lowa.any():
                _,(iy,ix)=ndi.distance_transform_edt(~(solid),return_indices=True)
                rgb[lowa]=rgb[iy[lowa],ix[lowa]]
            a[small]=1.0
        rgb[a<1/255]=0; a[a<1/255]=0
        Image.fromarray((np.dstack([rgb,a])*255+.5).astype(np.uint8),'RGBA').save(f'{DST}/{s}/2x/{n}',optimize=True)
        pm=rgb*a[...,None]
        pm1=cv2.resize(pm,(540,720),interpolation=cv2.INTER_AREA); a1=cv2.resize(a,(540,720),interpolation=cv2.INTER_AREA)
        r1=np.where(a1[...,None]>1e-4,pm1/np.maximum(a1[...,None],1e-4),0); r1[a1<1/255]=0; a1[a1<1/255]=0
        Image.fromarray((np.dstack([np.clip(r1,0,1),a1])*255+.5).astype(np.uint8),'RGBA').save(f'{DST}/{s}/1x/{n}',optimize=True)
        # QA
        A=(np.array(Image.open(f'{DST}/{s}/2x/{n}'))).astype(int)
        trans_rgb=int((A[...,:3][A[...,3]==0]!=0).sum())
        solid=A[...,3]>=250
        holes=ndi.binary_fill_holes(solid)&~solid
        hl,hn=ndi.label(holes); hs=ndi.sum(holes,hl,range(1,hn+1)) if hn else []
        partial_inside=int(sum(v for v in hs if v<=40))  # tiny pinholes only (big holes are real gaps e.g. hoops/arm gaps)
        rep[f'{s}/{n}']=dict(transparent_nonzero_rgb=trans_rgb,pinhole_px=partial_inside)
json.dump(rep,open('/workspace/reckless-world/selector-refmatch/qa.json','w'),indent=1)
bad={k:v for k,v in rep.items() if v['transparent_nonzero_rgb'] or v['pinhole_px']}
print(len(rep),'layers; issues:',bad)
