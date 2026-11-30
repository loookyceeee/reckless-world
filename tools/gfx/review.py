# GFX NEXT review sheets: python3 tools/gfx/review.py <REVIEW dir>
# before/after sheet per tier (nave, stage, side, roof + hero), light-show contact sheet and GIF per tier (from show/).
import sys, os, glob, subprocess
from PIL import Image, ImageDraw, ImageFont
R = sys.argv[1]
try: F = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 22)
except Exception: F = ImageFont.load_default()
def lab(im, t):
    d = ImageDraw.Draw(im); d.rectangle([0, 0, len(t) * 14 + 16, 34], fill=(0, 0, 0)); d.text((8, 5), t, fill=(255, 255, 255), font=F); return im
def fit(p, w):
    im = Image.open(p).convert('RGB'); return im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
for tier, w in (('desktop_high', 640), ('phone_lite', 300)):
    views = ['nave', 'stage', 'side', 'roof', 'hero']; rows = []
    for v in views:
        b, a = f'{R}/before_{tier}_{v}.png', f'{R}/after_{tier}_{v}.png'
        if not os.path.exists(a): continue
        A = lab(fit(a, w), f'AFTER {v}')
        if os.path.exists(b): rows.append((lab(fit(b, w), f'BEFORE {v}'), A))
        else: rows.append((lab(Image.new('RGB', A.size, (12, 12, 12)), f'BEFORE {v}: n/a (new view)'), A))
    if rows:
        h = rows[0][0].height; S = Image.new('RGB', (w * len(rows), h * 2), (0, 0, 0))
        for i, (b, a) in enumerate(rows): S.paste(b, (i * w, 0)); S.paste(a, (i * w, h))
        S.save(f'{R}/temple_before_after_{tier}.jpg', quality=88)
    fr = sorted(glob.glob(f'{R}/show/after_{tier}_*.png'))
    if fr:
        tw = 320 if tier == 'desktop_high' else 160; ims = []
        for p in fr: sec = os.path.basename(p).rsplit('_', 1)[1][:-4].upper(); ims.append(lab(fit(p, tw), sec))
        cols = 6; th = ims[0].height; S = Image.new('RGB', (tw * cols, th * ((len(ims) + cols - 1) // cols)), (0, 0, 0))
        for i, im in enumerate(ims): S.paste(im, ((i % cols) * tw, (i // cols) * th))
        S.save(f'{R}/after_{tier}_lightshow_contact.jpg', quality=86)
        gw = 640 if tier == 'desktop_high' else 300; g = [lab(fit(p, gw), os.path.basename(p).rsplit('_', 1)[1][:-4].upper()) for p in fr]
        g[0].save(f'{R}/after_{tier}_lightshow.gif', save_all=True, append_images=g[1:], duration=[700 if '_drop' in p else 450 for p in fr], loop=0, optimize=True)
print('ok')
