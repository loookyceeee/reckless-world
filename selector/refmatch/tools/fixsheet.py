from PIL import Image, ImageDraw, ImageFont
import glob, os
R='/workspace/reckless-world/selector-refmatch/repo/selector/refmatch'
OLD='/workspace/reckless-world/avatar-quality-pass/selector-2x'
OUTD='/workspace/reckless-world/selector-refmatch/REVIEW'
try: F=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',13); FB=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',22)
except: F=FB=ImageFont.load_default()
BG=(58,58,58,255)
def comp(D,l,u,bg=BG):
    c=Image.new('RGBA',Image.open(f'{D}/{l}.png').size,bg); c.alpha_composite(Image.open(f'{D}/{l}.png')); c.alpha_composite(Image.open(f'{D}/{u}.png')); return c.convert('RGB')
TW,TH=170,360
def names(D,k): return sorted(os.path.basename(p)[:-4] for p in glob.glob(f'{D}/{k}-*.png'))
D='%s/female/1x'%R; ups=names(D,'upper'); los=names(D,'lower')
rows=[('female',u) for u in ups]+[('male','upper-hoodie'),('male','upper-crop')]
LW,HH=150,60
sheet=Image.new('RGB',(LW+TW*len(los),HH+50+TH*len(rows)),(20,20,20)); d=ImageDraw.Draw(sheet)
d.text((10,8),'FIX COMPOSITES  -  lower + upper ONLY (no body layer), 540x720 layers, grey bg so any see-through gap shows',font=FB,fill=(240,240,240))
d.text((10,36),'rows: every female upper, then male hoodie + male crop   |   columns: every lower',font=F,fill=(200,200,200))
for j,l in enumerate(los): d.text((LW+TW*j+6,HH+30),l.replace('lower-',''),font=F,fill=(255,200,120))
for i,(s,u) in enumerate(rows):
    y=HH+50+TH*i; d.text((8,y+TH//2-10),f'{s.upper()}\n{u.replace("upper-","")}',font=F,fill=(255,200,120))
    for j,l in enumerate(los):
        im=comp(f'{R}/{s}/1x',l,u).crop((100,0,440,720)).resize((TW,TH),Image.LANCZOS); sheet.paste(im,(LW+TW*j,y))
sheet.save(f'{OUTD}/fix_composites.jpg',quality=90); print(sheet.size)
# close-ups: female hood layers old vs new (head), and waist zone old vs new for crop/body + jeans, 2x
tiles=[]
def lab(im,t):
    d=ImageDraw.Draw(im); d.rectangle((0,0,im.width,24),fill=(0,0,0)); d.text((6,4),t,font=F,fill=(255,255,255)); return im
for u in ['upper-hoodie','upper-zip','upper-stan-hoodie']:
    for tag,DD in [('OLD',f'{OLD}/female'),('NEW',f'{R}/female/2x')]:
        tiles.append(lab(comp(DD,'lower-jeans',u,(14,14,14,255)).crop((340,0,740,520)).resize((400,520)),f'{tag} female {u[6:]}'))
for s in ['female','male']:
    for u in ['upper-crop','upper-body']:
        for tag,DD in [('OLD',f'{OLD}/{s}'),('NEW',f'{R}/{s}/2x')]:
            tiles.append(lab(comp(DD,'lower-jeans',u).crop((340,560,740,900)).resize((400,340)),f'{tag} {s} {u[6:]} + jeans (waist)'))
W=400*6; c1=Image.new('RGB',(W,520+340*2+20),(20,20,20))
for k,t in enumerate(tiles[:6]): c1.paste(t,(400*k,0))
for k,t in enumerate(tiles[6:]): c1.paste(t,(400*(k%6),530+350*(k//6)))
c1.save(f'{OUTD}/fix_closeups.jpg',quality=92); print(c1.size)
