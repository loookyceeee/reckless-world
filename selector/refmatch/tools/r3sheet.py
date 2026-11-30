from PIL import Image, ImageDraw, ImageFont
import glob, os
R='/workspace/reckless-world/selector-refmatch/repo/selector/refmatch'
B='/tmp/base_cff/selector/refmatch'     # cff7d51 (before round 3)
OUTD='/workspace/reckless-world/selector-refmatch/REVIEW'
F=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',13); FB=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',22)
BG=(58,58,58,255)
def comp(D,l,u,bg=BG):
    c=Image.new('RGBA',Image.open(f'{D}/{l}.png').size,bg); c.alpha_composite(Image.open(f'{D}/{l}.png')); c.alpha_composite(Image.open(f'{D}/{u}.png')); return c.convert('RGB')
TW,TH=170,360; LW,HH=150,60
los=sorted(os.path.basename(p)[:-4] for p in glob.glob(f'{R}/female/1x/lower-*.png'))
rows=[(s,u) for s in ['male','female'] for u in ['upper-hoodie','upper-zip','upper-crop']]
sheet=Image.new('RGB',(LW+TW*len(los),HH+50+TH*len(rows)),(20,20,20)); d=ImageDraw.Draw(sheet)
d.text((10,8),'ROUND 3  -  hoodie / zip (hood down) and crop x every lower, both sexes, lower+upper only, 540x720',font=FB,fill=(240,240,240))
d.text((10,36),'grey bg so any see-through gap would show',font=F,fill=(200,200,200))
for j,l in enumerate(los): d.text((LW+TW*j+6,HH+30),l.replace('lower-',''),font=F,fill=(255,200,120))
for i,(s,u) in enumerate(rows):
    y=HH+50+TH*i; d.text((8,y+TH//2-10),f'{s.upper()}\n{u.replace("upper-","")}',font=F,fill=(255,200,120))
    for j,l in enumerate(los):
        sheet.paste(comp(f'{R}/{s}/1x',l,u).crop((100,0,440,720)).resize((TW,TH),Image.LANCZOS),(LW+TW*j,y))
sheet.save(f'{OUTD}/round3_composites.jpg',quality=90); print(sheet.size)
def lab(im,t):
    d=ImageDraw.Draw(im); d.rectangle((0,0,im.width,24),fill=(0,0,0)); d.text((6,4),t,font=F,fill=(255,255,255)); return im
tiles=[]
for s in ['male','female']:
    for u in ['upper-hoodie','upper-zip']:
        for tag,DD in [('BEFORE',f'{B}/{s}/2x'),('AFTER',f'{R}/{s}/2x')]:
            tiles.append(lab(comp(DD,'lower-jeans',u,(40,40,40,255)).crop((340,0,740,560)).resize((400,560)),f'{tag} {s} {u[6:]}'))
nk=[]
for s in ['male','female']:
    for u in ['upper-hoodie','upper-zip']:
        nk.append(lab(comp(f'{R}/{s}/2x','lower-jeans',u,(40,40,40,255)).crop((420,300,660,480)).resize((400,300),Image.LANCZOS),f'AFTER {s} {u[6:]} neck/collar 2x zoom'))
wb=[]
for s in ['male','female']:
    for u,l in [('upper-crop','lower-jeans'),('upper-crop','lower-raw-shorts'),('upper-body','lower-jeans')]:
        for tag,DD in [('BEFORE',f'{B}/{s}/2x'),('AFTER',f'{R}/{s}/2x')]:
            wb.append(lab(comp(DD,l,u).crop((360,560,720,800)).resize((400,267)),f'{tag} {s} {u[6:]}+{l[6:]}'))
W=400*8; c=Image.new('RGB',(W,560+10+300+10+267*3+30),(20,20,20))
for k,t in enumerate(tiles): c.paste(t,(400*k,0))
for k,t in enumerate(nk): c.paste(t,(400*k*2,570))
for k,t in enumerate(wb): c.paste(t,(400*(k%8),880+277*(k//8)))
c.save(f'{OUTD}/round3_closeups.jpg',quality=92); print(c.size)
