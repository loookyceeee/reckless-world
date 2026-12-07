import os, json
from PIL import Image, ImageDraw, ImageFont
F='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
font=ImageFont.truetype(F,22); small=ImageFont.truetype(F,16)
TOPS=[('skate-tee','SKATE TEE','upper-tee','icon-tee'),('rckls-tee','RCKLS TEE','upper-rckls-tee','icon-rckls-tee'),('deject-sleeve','DEJECT SLEEVE','upper-deject','icon-deject'),('moltin-tee','MOLTIN TEE','upper-moltin','icon-moltin'),('stripped-tee','STRIPPED TEE','upper-stripped','icon-stripped'),('isometric-tee','ISOMETRIC TEE','upper-isometric','icon-isometric'),('ultra-tee','ULTRA TEE','upper-ultra','icon-ultra'),('pinner-tee','PINNER TEE','upper-pinner','icon-pinner'),('distress-shirt','DISTRESS SHIRT','upper-distress','icon-distress'),('see-me-crop','SEE ME CROP','upper-crop','icon-crop'),('rcklstv-jersey','RCKLSTV JERSEY','upper-jersey','icon-jersey'),('mesh-jersey','MESH JERSEY','upper-mesh','icon-mesh'),('seasoned-hoodie','SEASONED HOODIE (outer)','upper-hoodie','icon-hoodie'),('rawdwg-zip','RAWDWG ZIP (outer)','upper-zip','icon-zip'),('manager-zip','MANAGER ZIP (outer)','upper-manager','icon-manager'),('stan-hoodie','STAN HOODIE (outer)','upper-stan-hoodie','icon-stan-hoodie')]
NEW='/workspace/reckless-world/selector-refmatch/repo/selector/refmatch'
OLD='../live'
def equip(root,sex,up,size=1):
    # app order: lower (starter BARREL JEANS) then upper, nothing under; 2x assets
    p=lambda f: f'{root}/{sex}/2x/{f}.png' if root==OLD else f'{root}/{sex}/2x/{f}.png'
    b=Image.new('RGBA',(1080,1440),(0,0,0,255))
    b.alpha_composite(Image.open(p('lower-jeans')).convert('RGBA'))
    b.alpha_composite(Image.open(p(up)).convert('RGBA'))
    return b.crop((180,40,900,1000)).resize((420,560),Image.LANCZOS).convert('RGB')
def thumb(ic):
    im=Image.open(f'{OLD}/icons/{ic}.png').convert('RGBA').resize((420,420),Image.LANCZOS)
    bg=Image.new('RGBA',im.size,(255,255,255,255)); bg.alpha_composite(im)
    t=Image.new('RGB',(420,560),(20,20,20)); t.paste(bg.convert('RGB'),(0,70)); return t
def card(top,label,up,ic,newroot,out):
    W=420; cols=[('THUMBNAIL',thumb(ic)),('MALE BEFORE',equip(OLD,'male',up)),('MALE AFTER',equip(newroot,'male',up)),('FEMALE BEFORE',equip(OLD,'female',up)),('FEMALE AFTER',equip(newroot,'female',up))]
    im=Image.new('RGB',(W*5+40,560+90),(0,0,0)); d=ImageDraw.Draw(im)
    d.text((20,12),f'{label}   [{top}  ->  {up}.png]',fill='white',font=font)
    for i,(h,t) in enumerate(cols):
        x=20+i*W; im.paste(t,(x,80)); d.text((x+8,52),h,fill=(255,80,80) if 'BEFORE' in h else ((120,255,120) if 'AFTER' in h else 'white'),font=small)
    im.save(out,quality=90); return im
if __name__=='__main__':
    import sys
    newroot=sys.argv[1]; outdir=sys.argv[2]
    os.makedirs(outdir,exist_ok=True)
    cards=[]
    for top,label,up,ic in TOPS:
        cards.append(card(top,label,up,ic,newroot,f'{outdir}/{top}.jpg'))
    # contact sheet: two columns of cards at half size
    cw,ch=cards[0].width//2,cards[0].height//2
    sheet=Image.new('RGB',(cw*2,ch*((len(cards)+1)//2)),(0,0,0))
    for i,c in enumerate(cards): sheet.paste(c.resize((cw,ch),Image.LANCZOS),((i%2)*cw,(i//2)*ch))
    sheet.save(f'{outdir}/_CONTACT_SHEET.jpg',quality=88)
