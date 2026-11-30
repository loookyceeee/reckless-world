from PIL import Image; import numpy as np, sys
def C(p,u='upper-tee',l='lower-jeans'):
  c=Image.new('RGBA',(1080,1440),(255,0,255,255)); c.alpha_composite(Image.open(f'{p}/{l}.png')); c.alpha_composite(Image.open(f'{p}/{u}.png')); return c.convert('RGB')
R='/workspace/reckless-world/selector-refmatch/repo/selector/refmatch'
o=Image.new('RGB',(1800,650))
for i,s in enumerate(['male','female']):
  a=C(f'/tmp/base/selector/refmatch/{s}/2x'); b=C(f'{R}/{s}/2x')
  o.paste(a.crop((380,640,700,840)).resize((450,281)),(900*i,0)); o.paste(b.crop((380,640,700,840)).resize((450,281)),(900*i+450,0))
  for j,u in enumerate(['upper-body','upper-crop']):
    b=C(f'{R}/{s}/2x',u); o.paste(b.crop((330,560,750,860)).resize((450,321)),(900*i+450*j,300))
o.save(sys.argv[1])
