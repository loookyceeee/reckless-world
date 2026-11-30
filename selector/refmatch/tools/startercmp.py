from PIL import Image; import numpy as np
R='/tmp/base/selector/refmatch'
def C(p):
  c=Image.new('RGBA',(1080,1440),(0,0,0,255)); c.alpha_composite(Image.open(f'{p}/lower-jeans.png')); c.alpha_composite(Image.open(f'{p}/upper-tee.png')); return np.array(c).astype(int)
for s in ['male','female']:
  d=np.abs(C(f'{R}/{s}/2x')-C(f'/workspace/reckless-world/selector-refmatch/repo/selector/refmatch/{s}/2x')).max(2)
  ys,xs=np.nonzero(d>2); print(s,'starter px differing >2/255:',len(ys),'max',d.max(), (ys.min(),ys.max(),xs.min(),xs.max()) if len(ys) else '')
