import numpy as np, sys
from PIL import Image
O='/workspace/reckless-world/selector-refmatch/out'
def comp(s,lo,up,bg=(18,18,18)):
    c=Image.new('RGBA',(1080,1440),bg+(255,))
    c.alpha_composite(Image.open(f'{O}/{s}/{lo}.png')); c.alpha_composite(Image.open(f'{O}/{s}/{up}.png')); return c.convert('RGB')
combos=[('lower-body','upper-body'),('lower-jeans','upper-tee'),('lower-jeans','upper-hoodie'),('lower-artillery','upper-rckls-tee'),('lower-raw-shorts','upper-crop'),('lower-jeans','upper-zip')]
for s in ['male','female']:
    W=Image.new('RGB',(1080*len(combos),1440))
    for i,(l,u) in enumerate(combos): W.paste(comp(s,l,u),(1080*i,0))
    W.resize((W.width//3,480),Image.LANCZOS).save(f'/tmp/{s}_new_sheet.png')
