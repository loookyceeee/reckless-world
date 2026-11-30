import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from pymatting import estimate_alpha_cf, estimate_foreground_ml
import sys
for s in sys.argv[1:]:
    big=Image.open(f'{s}_front_x4plus.png').convert('RGB')
    W,H=big.size; w,h=W//2,H//2
    img=np.array(big.resize((w,h),Image.LANCZOS)).astype(np.float64)/255
    m=np.array(Image.open(f'{s}_mask_isnet-general-use.png').resize((w,h),Image.BILINEAR)).astype(float)/255
    core=m>0.5
    lab,n=ndi.label(core); sz=ndi.sum(core,lab,range(1,n+1)); core=lab==(np.argmax(sz)+1)
    fg=ndi.binary_erosion(m>0.97,iterations=4)&ndi.binary_dilation(core,iterations=2)
    bg=~ndi.binary_dilation(m>0.03,iterations=4)
    tri=np.full((h,w),0.5); tri[fg]=1; tri[bg]=0
    np.save(f'{s}_tri.npy',tri)
    a=estimate_alpha_cf(img,tri)
    F=estimate_foreground_ml(img,a)
    Image.fromarray((np.clip(a,0,1)*255+.5).astype(np.uint8)).save(f'{s}_alpha2x.png')
    Image.fromarray((np.clip(F,0,1)*255+.5).astype(np.uint8)).save(f'{s}_fg2x.png')
    print(s,'done',(tri==0.5).mean())
