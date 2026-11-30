import sys, numpy as np
sys.path.insert(0,'/workspace/reckless-world/avatar-quality-pass/tools')
from sr import sr4
from PIL import Image
src,out,k=sys.argv[1],sys.argv[2],sys.argv[3]
rgb=np.array(Image.open(src).convert('RGB')).astype(np.float32)/255
big=sr4(rgb,k)
Image.fromarray((big*255+.5).astype(np.uint8)).save(out)
