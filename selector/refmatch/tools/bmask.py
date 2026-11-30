import numpy as np, sys
from PIL import Image
from scipy import ndimage as ndi
def build(s, save=True):
    big=Image.open(f'{s}_front_x4plus.png').convert('RGB'); W,H=big.size
    img=np.array(big).astype(float)
    m=np.array(Image.open(f'{s}_mask_isnet-general-use.png')).astype(float)/255
    lum=img.mean(2)
    bg=np.load(f'{s}_bg.npy'); bg=np.array(Image.fromarray(bg.astype(np.float32)).resize((W,H),Image.BILINEAR))
    d=lum-bg
    M=m>0.5
    band=(m>0.04)&(m<0.96)
    # in band: fg if clearly brighter than bg, or isnet confident
    dl=ndi.gaussian_filter(d,1.5)
    M=np.where(band,(dl>7)|(m>0.85),M)
    # floor zone (shoes): darker than floor also counts if isnet>0.25
    feet=np.zeros_like(M); fy=int(H*0.88); feet[fy:]=True
    M|=feet&(m>0.3)&(dl<-6)
    M=ndi.binary_opening(M,iterations=2)
    lab,n=ndi.label(M); sz=ndi.sum(M,lab,range(1,n+1)); M=lab==(np.argmax(sz)+1)
    holes=ndi.binary_fill_holes(M)&~M; hl,hn=ndi.label(holes); hs=ndi.sum(holes,hl,range(1,hn+1))
    for i,v in enumerate(hs):
        if v<1500 and d[hl==i+1].mean()>6: M|=hl==i+1
    # shoes: close + fill in feet zone (shoe tops are as dark as the floor)
    fz=np.zeros_like(M); fz[int(H*0.86):]=True
    st=ndi.generate_binary_structure(2,1)
    C=ndi.binary_closing(np.pad(M|(fz&(m>0.25)),40),structure=st,iterations=18)[40:-40,40:-40]
    C=ndi.binary_fill_holes(C)
    M=np.where(fz,C&(ndi.binary_dilation(m>0.15,iterations=6)),M)
    M=np.where(fz,ndi.binary_fill_holes(M),M)
    M=ndi.binary_fill_holes(M) if False else M
    holes=ndi.binary_fill_holes(M)&~M; hl,hn=ndi.label(holes); hs=ndi.sum(holes,hl,range(1,hn+1))
    for i,v in enumerate(hs):
        if v<1500 and d[hl==i+1].mean()>6: M|=hl==i+1
    FLOOR={'female':2531}
    if s in FLOOR: M[FLOOR[s]:]=False
    if save: Image.fromarray((M*255).astype(np.uint8)).save(f'{s}_bin4x.png')
    return img,M,d
if __name__=='__main__':
    for s in sys.argv[1:]:
        img,M,d=build(s)
        v=np.clip((img/90)**0.6*255,0,255).astype(np.uint8); e=M^ndi.binary_erosion(M,iterations=2); v[e]=[255,0,255]
        V=Image.fromarray(v)
        for i,c in enumerate([(200,2200,1160,2560),(150,700,1200,1700),(350,40,1000,800)]):
            V.crop(c).save(f'/tmp/{s}_bm{i}.png')
