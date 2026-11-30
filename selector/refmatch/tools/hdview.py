from PIL import Image; import sys
o=Image.new('RGB',(1600,800),(40,40,40))
for i,s in enumerate(['male','female']):
  for j,g in enumerate(['upper-hoodie','upper-zip']):
    c=Image.new('RGBA',(1080,1440),(70,70,70,255)); c.alpha_composite(Image.open(f'../out/{s}/{g}.png')); o.paste(c.convert('RGB').crop((340,280,740,480)).resize((800,400)),(800*j,400*i))
o.save(sys.argv[1])
