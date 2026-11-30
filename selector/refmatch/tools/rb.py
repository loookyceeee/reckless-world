import sys
from rembg import new_session, remove
from PIL import Image
model=sys.argv[1]
ss=new_session(model)
for s in ['male','female']:
    im=Image.open(f'{s}_front_x4plus.png').convert('RGB')
    m=remove(im,session=ss,only_mask=True)
    m.save(f'{s}_mask_{model}.png')
    print(s,model,m.size)
