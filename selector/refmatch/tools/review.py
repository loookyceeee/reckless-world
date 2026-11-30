import numpy as np, json
from PIL import Image, ImageDraw, ImageFont
R='/workspace/reckless-world/selector-refmatch/repo/selector/refmatch'
OLD='/workspace/reckless-world/avatar-quality-pass/selector-2x'
REF='/home/box/shared/reckless-crew/avatar-refs/selector-target'
OUTD='/workspace/reckless-world/selector-refmatch/REVIEW'
BG=(14,14,14)
try: F=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',26)
except: F=ImageFont.load_default()
def comp(root,s,lo,up,res='2x'):
    p=lambda n:(f'{root}/{s}/{res}/{n}.png' if root==R else f'{root}/{s}/{n}.png')
    c=Image.new('RGBA',(1080,1440),BG+(255,)); c.alpha_composite(Image.open(p(lo)).convert('RGBA')); c.alpha_composite(Image.open(p(up)).convert('RGBA')); return c.convert('RGB')
def ref_front(s):
    # native ref front crop placed with the same similarity transform used for the build (Lanczos only, no SR) for an honest view
    xf=json.load(open(f'{s}_xf.json')); f4=xf['f']; sc=f4*4/2  # 4x-native->2x-target factor f; native->1x target = f*4/2
    im=Image.open(f'{REF}/{s}-target.png').convert('RGB').crop((0,0,330,640))
    big=im.resize((round(330*sc),round(640*sc)),Image.LANCZOS)
    c=Image.new('RGB',(1080,1440),BG); c.paste(big,(round(xf['tx']/2),round(xf['ty']/2))); return c
def label(im,t):
    d=ImageDraw.Draw(im); d.text((24,18),t,fill=(235,235,235),font=F); return im
def row(ims,gap=16):
    W=sum(i.width for i in ims)+gap*(len(ims)-1); H=max(i.height for i in ims)
    o=Image.new('RGB',(W,H),(0,0,0)); x=0
    for i in ims: o.paste(i,(x,0)); x+=i.width+gap
    return o
DESK=(846,1128)   # ~ /crew desktop stage (600 css px tall at 94%) on a 2x display
for s in ['male','female']:
    rf=ref_front(s).resize(DESK,Image.LANCZOS); nw=comp(R,s,'lower-jeans','upper-tee').resize(DESK,Image.LANCZOS)
    row([label(rf,f'REF FRONT ({s.upper()})'),label(nw,'NEW SELECTOR')]).save(f'{OUTD}/{s}_desktop.jpg',quality=93)
    # face + hair close-ups: ref close-up panel | ref front head | new selector head
    cu=Image.open(f'{REF}/{s}-target.png').convert('RGB')
    face_cu=cu.crop((24,718,262,1000))           # FRONT face close-up panel
    hair_cu=cu.crop((512,718,742,1000))          # back hair close-up panel
    side_cu=cu.crop((268,718,502,1000))          # 3/4 hair close-up panel
    new=comp(R,s,'lower-jeans','upper-tee')
    a=np.array(Image.open(f'{R}/{s}/2x/upper-tee.png'))[...,3]
    ys,xs=np.nonzero(a[:420]>128); x0,x1,y0=xs.min(),xs.max(),ys.min()
    head=new.crop((x0-20,max(0,y0-20),x1+20,max(0,y0-20)+int((x1-x0+40)*282/238)))
    rfh=ref_front(s).crop(head.getbbox() and (x0-20,max(0,y0-20),x1+20,max(0,y0-20)+int((x1-x0+40)*282/238)))
    S=(476,564)
    row([label(face_cu.resize(S,Image.LANCZOS),'REF FACE CLOSE-UP'),label(rfh.resize(S,Image.LANCZOS),'REF FRONT VIEW'),label(head.resize(S,Image.LANCZOS),'NEW SELECTOR')]).save(f'{OUTD}/{s}_face_closeup.jpg',quality=93)
    hair_new=new.crop((x0-10,max(0,y0-10),x1+10,max(0,y0-10)+int((x1-x0+20)*0.55)))
    hn=hair_new.resize((560,int(560*hair_new.height/hair_new.width)),Image.LANCZOS)
    row([label(side_cu.resize((390,470),Image.LANCZOS),'REF HAIR 3/4'),label(hair_cu.resize((390,470),Image.LANCZOS),'REF HAIR BACK'),label(hn,'NEW SELECTOR (FRONT)')]).save(f'{OUTD}/{s}_hair_closeup.jpg',quality=93)
    # logo close-up
    cu_logo=cu.crop((750,718,995,1000)); lg=new.crop((480,400,720,560))
    row([label(cu_logo.resize((490,564),Image.LANCZOS),'REF LOGO'),label(lg.resize((846,564),Image.LANCZOS),'NEW SELECTOR')]).save(f'{OUTD}/{s}_logo_closeup.jpg',quality=93)
    # phone size
    PH=(330,440)
    row([label(ref_front(s).resize(PH,Image.LANCZOS),'REF'),label(comp(R,s,'lower-jeans','upper-tee','1x').resize(PH,Image.LANCZOS),'NEW 540')],8).save(f'{OUTD}/{s}_phone_540.jpg',quality=93)
    # wardrobe alignment: OLD set vs NEW set for 3 swaps
    combos=[('lower-artillery','upper-tee','TEE + ARTILLERY'),('lower-jeans','upper-hoodie','HOODIE + JEANS'),('lower-raw-shorts','upper-crop','CROP + RAW SHORTS')]
    tiles=[]
    for lo,up,t in combos:
        o=comp(OLD,s,lo,up).resize((540,720),Image.LANCZOS); n=comp(R,s,lo,up).resize((540,720),Image.LANCZOS)
        tiles.append(label(o,'OLD SET: '+t)); tiles.append(label(n,'NEW SET: '+t))
    row(tiles,10).save(f'{OUTD}/{s}_wardrobe_align.jpg',quality=92)
print('ok')
