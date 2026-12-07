import numpy as np, cv2, json, sys, os
from PIL import Image
from scipy import ndimage as ndi
LIVE='../live'; OUT=sys.argv[1] if len(sys.argv)>1 else 'out'
P=json.load(open('params.json')); K=1.06
ANCH={'male':(540,395,1.0,1.0),'female':(540,407,0.9,1.0)}
FILE={'skate-tee':'upper-tee','rckls-tee':'upper-rckls-tee','deject-sleeve':'upper-deject','moltin-tee':'upper-moltin','stripped-tee':'upper-stripped','isometric-tee':'upper-isometric','ultra-tee':'upper-ultra','pinner-tee':'upper-pinner','distress-shirt':'upper-distress','see-me-crop':'upper-crop','rcklstv-jersey':'upper-jersey','mesh-jersey':'upper-mesh','seasoned-hoodie':'upper-hoodie','rawdwg-zip':'upper-zip','manager-zip':'upper-manager','stan-hoodie':'upper-stan-hoodie'}
ICON={'skate-tee':'tee','rckls-tee':'rckls-tee','deject-sleeve':'deject','moltin-tee':'moltin','stripped-tee':'stripped','isometric-tee':'isometric','ultra-tee':'ultra','pinner-tee':'pinner','distress-shirt':'distress','see-me-crop':'crop','rcklstv-jersey':'jersey','mesh-jersey':'mesh','seasoned-hoodie':'hoodie','rawdwg-zip':'zip','manager-zip':'manager','stan-hoodie':'stan-hoodie'}
# recipe: shape (tee|ls|hood), flags
R={
 'rckls-tee':dict(shape='tee'),
 'moltin-tee':dict(shape='tee'),
 'stripped-tee':dict(shape='tee'),
 'isometric-tee':dict(shape='tee'),
 'ultra-tee':dict(shape='tee'),
 'pinner-tee':dict(shape='tee'),
 'mesh-jersey':dict(shape='tee',vneck=True,collar=18,fill='tile'),
 'distress-shirt':dict(shape='tee',collar=28,hem=40,fill='tile'),
 'see-me-crop':dict(shape='tee',crop=True,fill='patch'),
 'deject-sleeve':dict(shape='ls',vneck=True),
 'rcklstv-jersey':dict(shape='ls',vneck=True,arms=True),
 'manager-zip':dict(shape='ls',collar=70,fill='tile'),
 'stan-hoodie':dict(shape='hood'),
}
def sstep(x,a,b):
    t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def ld(p):
    x=np.array(Image.open(p).convert('RGBA')).astype(np.float32)/255; return x[...,:3].copy(),x[...,3].copy()
def sv(p,rgb,a):
    a=np.clip(a,0,1); rgb=np.where(a[...,None]>0,np.clip(rgb,0,1),0)
    Image.fromarray((np.dstack([rgb,a])*255+.5).astype(np.uint8),'RGBA').save(p,optimize=True)
def over(top,bot):
    (rt,at),(rb,ab)=top,bot
    ao=at+ab*(1-at); pm=rt*at[...,None]+rb*(ab*(1-at))[...,None]
    return np.where(ao[...,None]>1e-5,pm/np.maximum(ao[...,None],1e-5),0),ao
def down2(rgb,a):
    pm=rgb*a[...,None]; H,W=a.shape
    pm1=cv2.resize(pm,(W//2,H//2),interpolation=cv2.INTER_AREA); a1=cv2.resize(a,(W//2,H//2),interpolation=cv2.INTER_AREA)
    rgb1=np.where(a1[...,None]>1e-4,pm1/np.maximum(a1[...,None],1e-4),0); a1=np.where(a1<1/255,0,a1)
    return np.clip(rgb1,0,1),np.clip(a1,0,1)
def skinmask(rgb):
    r,g,b=rgb[...,0],rgb[...,1],rgb[...,2]
    return (r-b>0.035)&(r>0.30)&(r>=g-0.01)&(r-g<0.34)&((r-g)>-0.01)
def Mof(n,sex):
    s,cx,cy=P[n]; ax,ay,fx,fy=ANCH[sex]; sx=s*fx; sy=s*K*fy
    return np.float32([[sx,0,ax-sx*cx],[0,sy,ay-sy*cy]])
def garment_of(rgbX,aX,rgbB,aB):
    d=np.maximum(np.abs(rgbX*aX[...,None]-rgbB*aB[...,None]).max(2),np.abs(aX-aB))
    G=(aX>0.5)&((d>0.05)|(aB<0.5))&~ndi.binary_dilation(skinmask(rgbX)&(aX>0.5),iterations=1)
    G=ndi.binary_opening(G,iterations=2)
    lab,n=ndi.label(G); sz=ndi.sum(G,lab,range(1,n+1)); G=np.isin(lab,np.nonzero(np.array(sz)>2000)[0]+1)
    return ndi.binary_fill_holes(G)
def tile_fill(rgb,valid,G):
    # fill G&~valid by sampling valid pixels shifted by multiples of a local period (pattern-preserving), fallback nearest
    out=rgb.copy(); need=G&~valid
    if not need.any(): return out
    # estimate period via autocorrelation of a valid patch
    ys,xs=np.nonzero(ndi.binary_erosion(valid,iterations=20))
    if len(ys)<1000: 
        _,(iy,ix)=ndi.distance_transform_edt(~valid,return_indices=True); out[need]=rgb[iy[need],ix[need]]; return out
    cy,cx=int(np.median(ys)),int(np.median(xs)); h=60
    patch=rgb[cy-h:cy+h,cx-h:cx+h].mean(2); patch=patch-patch.mean()
    f=np.fft.fft2(patch); ac=np.real(np.fft.ifft2(f*np.conj(f))); ac=np.fft.fftshift(ac)
    c=h; ac[c-6:c+7,c-6:c+7]=-1e9
    def per(axis):
        prof=ac[c,:] if axis==1 else ac[:,c]
        k=np.argmax(prof[c+8:c+h])+8; return k
    px,py=per(1),per(0)
    cur=rgb.copy(); have=valid.copy()
    for it in range(40):
        if not (G&~have).any(): break
        for dy,dx in ((0,px),(0,-px),(py,0),(-py,0)):
            sh=np.roll(have,(dy,dx),(0,1)); shr=np.roll(cur,(dy,dx),(0,1))
            m=G&~have&sh
            cur[m]=shr[m]; have=have|m
    rest=G&~have
    if rest.any():
        _,(iy,ix)=ndi.distance_transform_edt(~have,return_indices=True); cur[rest]=cur[iy[rest],ix[rest]]
    return cur
def nearest_fill(rgb,valid,G):
    out=rgb.copy(); need=G&~valid
    if need.any():
        _,(iy,ix)=ndi.distance_transform_edt(~valid,return_indices=True); out[need]=rgb[iy[need],ix[need]]
    return out
def icon_skin(name):
    ic=np.array(Image.open(f'icons4x/icon-{name}.png').convert('RGBA')).astype(np.float32)/255
    rgb,a=ic[...,:3],ic[...,3]
    L=rgb.mean(2); f=np.dstack([L,(rgb[...,0]-rgb[...,2])*3,(rgb[...,1]-rgb[...,2])*3])
    strict=skinmask(rgb)&(a>0.5)
    strict=ndi.binary_erosion(strict,iterations=3)
    lab0,n0=ndi.label(strict)
    if n0:
        sz0=ndi.sum(strict,lab0,range(1,n0+1)); strict=np.isin(lab0,np.nonzero(np.array(sz0)>0.004*strict.size)[0]+1)
    Hh,Ww=a.shape
    box=np.zeros_like(strict); box[int(Hh*0.45):int(Hh*0.85),int(Ww*0.3):int(Ww*0.7)]=True
    gar=box&(a>0.5)&~ndi.binary_dilation(strict,iterations=20)
    from scipy.cluster.vq import kmeans2
    np.random.seed(0)
    fs=f[strict][::7]; fg=f[gar][::7]
    if len(fs)<50: return strict
    cs,_=kmeans2(fs,3,minit='++',seed=1); cg,_=kmeans2(fg,5,minit='++',seed=1)
    X=f.reshape(-1,3)
    ds=np.min(((X[:,None,:]-cs[None])**2).sum(2),1); dg=np.min(((X[:,None,:]-cg[None])**2).sum(2),1)
    sk=(ds<dg).reshape(a.shape)&(a>0.5)
    sk=ndi.binary_opening(sk,iterations=3)
    # keep components touching strict skin
    lab,n=ndi.label(sk); keep=np.unique(lab[strict&sk]); keep=keep[keep>0]
    return np.isin(lab,keep)
def warp_icon(name,M,W=1080,H=1440):
    ic=np.array(Image.open(f'icons4x/icon-{name}.png').convert('RGBA')).astype(np.float32)/255
    m=M.copy(); m[:,:2]/=4
    rgb=cv2.warpAffine(ic[...,:3],m,(W,H),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_CONSTANT,borderValue=0)
    a=cv2.warpAffine(ic[...,3],m,(W,H),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_CONSTANT,borderValue=0)
    inside=cv2.warpAffine(np.ones(ic.shape[:2],np.float32),m,(W,H),flags=cv2.INTER_NEAREST,borderMode=cv2.BORDER_CONSTANT,borderValue=0)>0.5
    inside=ndi.binary_erosion(inside,iterations=8)
    return np.clip(rgb,0,1),a,inside
ARMS={'jersey':{'L':[(30,45),(16,203)],'R':[(226,45),(238,203)]}}
TARM={'male':{'L':[(400,440),(342,738)],'R':[(680,440),(738,738)]},'female':{'L':[(440,450),(365,742)],'R':[(640,450),(715,742)]}}
def patch_fill(rgb,valid,G):
    cur=rgb.copy()
    logo=ndi.binary_dilation((rgb.min(2)>0.80)&valid,iterations=30)
    have=valid&~logo
    G=G|(valid&logo)
    offs=[(0,160),(0,-160),(160,0),(-160,0),(120,120),(120,-120),(-120,120),(-120,-120),(0,320),(0,-320),(240,0),(-240,0)]
    for it in range(4):
        for dy,dx in offs:
            if not (G&~have).any(): break
            sh=np.roll(have,(dy,dx),(0,1)); shr=np.roll(cur,(dy,dx),(0,1))
            m=G&~have&sh; cur[m]=shr[m]; have|=m
    rest=G&~have
    if rest.any():
        _,(iy,ix)=ndi.distance_transform_edt(~have,return_indices=True); cur[rest]=cur[iy[rest],ix[rest]]
    return cur
def build(sex,top,dbg=None):
    rec=R[top]; name=ICON[top]
    rB,aB=ld(f'{LIVE}/{sex}/2x/upper-body.png')
    rT,aT=ld(f'{LIVE}/{sex}/2x/upper-tee.png')
    rH,aH=ld(f'{LIVE}/{sex}/2x/upper-hoodie.png')
    H,W=aB.shape; yy=np.arange(H)[:,None]; xx=np.arange(W)[None,:]
    Gt=garment_of(rT,aT,rB,aB); Gh=garment_of(rH,aH,rB,aB)
    ttop=np.full(W,H); 
    cols=np.nonzero(Gt.any(0))[0]
    for x in cols: ttop[x]=np.nonzero(Gt[:,x])[0][0]
    collar_y=ttop[530:551].min()
    if rec['shape']=='tee': rX,aX,Gx=rT,aT,Gt
    else: rX,aX,Gx=rH,aH,Gh
    if rec['shape']=='tee': G=Gt.copy()
    elif rec['shape']=='ls':
        G=Gh&~((yy<ttop[None,:]-1)&(Gt.any(0)[None,:]))
        nk=(np.abs(xx-540)<(150 if sex=='male' else 120))&(yy<collar_y+140)
        G=(G&~nk)|(Gt&nk)
        G=ndi.binary_opening(G,iterations=2)
    else: G=Gh.copy()
    M=Mof(name,sex)
    rI,aI,inside=warp_icon(name,M,W,H)
    if rec.get('arms') and name in ARMS:
        tx0=TARM[sex]
        for side in ('L','R'):
            (s0,c0)=ARMS[name][side]; (S0,C0)=tx0[side]
            src=np.float32([s0,c0]); dst=np.float32([S0,C0])
            # similarity from 2 points (icon 256 coords -> layer)
            vs=src[1]-src[0]; vd=dst[1]-dst[0]
            sc=np.linalg.norm(vd)/np.linalg.norm(vs); ang=np.arctan2(vd[1],vd[0])-np.arctan2(vs[1],vs[0])
            ca,sa=sc*np.cos(ang),sc*np.sin(ang)
            Ma=np.float32([[ca,-sa,0],[sa,ca,0]]); Ma[:,2]=dst[0]-Ma[:,:2]@src[0]
            r2,a2,in2=warp_icon(name,Ma,W,H)
            # weight: along the arm beyond the shoulder, on this side of the torso
            tor_x=(S0[0]+15) if side=='L' else (S0[0]-15)
            far=(tor_x-xx) if side=='L' else (xx-tor_x)
            w=sstep(far.astype(np.float32),-10,30)*sstep(yy.astype(np.float32),S0[1]-20,S0[1]+60)
            w=np.broadcast_to(w,(H,W))*in2
            rI=rI*(1-w[...,None])+r2*w[...,None]; aI=aI*(1-w)+a2*w; inside=inside|in2
    m4=M.copy(); m4[:,:2]/=4
    skI=cv2.warpAffine(icon_skin(name).astype(np.uint8),m4,(W,H),flags=cv2.INTER_NEAREST)>0
    skI&=inside
    op=aI>0.5
    # transparent holes inside the icon garment (alpha artefacts): opaque on both sides within 90px on the row
    k=np.ones((1,91),bool)
    leftop=np.zeros_like(op); rightop=np.zeros_like(op)
    cs=np.cumsum(op,1)
    for dx in (90,):
        L=np.zeros_like(cs); L[:,dx:]=cs[:,:-dx]
        leftop=(cs-L)>0
        Rr=np.zeros_like(cs); Rr[:,:-dx]=cs[:,dx:]
        rightop=(Rr-cs)>0
    chest=op&(yy>collar_y+120)&(yy<collar_y+330)&(np.abs(xx-540)<120)
    darkg=np.median(rI[chest].mean(1))<0.3 if chest.sum()>500 else True
    hole=(~op)&leftop&rightop&inside&(rI.max(2)<0.22)&darkg
    fgI=(op|hole)&inside
    valid=fgI&~ndi.binary_dilation(skI,iterations=2)&inside
    # bra top for female (keep V above it)
    vlim=collar_y+(170 if sex=='male' else 60)
    neckzone=(yy<vlim)&(np.abs(xx-540)<(130 if sex=='male' else 95))
    if rec.get('vneck'):
        cut=skI&neckzone&(yy>collar_y-40)
        cut=ndi.binary_closing(cut,iterations=3)
        G&=~cut
        if sex=='female':
            # V must stop above the bra: if V reaches vlim, close its bottom with fabric (G stays)
            pass
    if rec.get('collar'):
        zone=(yy<collar_y+30)&(yy>collar_y-90)&(np.abs(xx-540)<(105 if sex=='male' else 80))
        ch=rec['collar'] if not isinstance(rec['collar'],bool) else 30
        add=(aI>0.5)&inside&zone&~ndi.binary_dilation(skI,iterations=3)&ndi.binary_dilation(aB>0.5,iterations=10)
        add&=(yy>=ttop[None,:]-ch)
        lab_,n_=ndi.label(add|G); keep=np.unique(lab_[G]); add&=np.isin(lab_,keep[keep>0])
        add=ndi.binary_opening(add,iterations=2)
        G|=add
    if rec.get('crop'):
        # midriff: icon skin below chest and inside torso -> body shows
        cut=skI&(yy>collar_y+150)
        cut=ndi.binary_closing(cut,iterations=4)
        # everything below the top of the midriff in torso columns
        if cut.any():
            ys,xs=np.nonzero(cut)
            hem=np.percentile(ys,5)
            if sex=='female':
                # never stop above the sports-bra band
                col=(rB[:,530:551].max(2).mean(1)<0.25)&(aB[:,530:551].mean(1)>0.9)
                bys=np.nonzero(col[collar_y:collar_y+400])[0]
                if len(bys): hem=max(hem,collar_y+bys.max()+10)
            tor=(yy>hem)&(np.abs(xx-540)<(150 if sex=='male' else 120))
            G&=~tor
    if rec.get('hem'):
        bot=np.zeros(W,int)
        for x in cols: bot[x]=np.nonzero(Gt[:,x])[0][-1]
        ext=valid&(yy>bot[None,:]-2)&(yy<bot[None,:]+rec['hem'])&(Gt.any(0)[None,:])
        ext&=(np.abs(xx-540)<200)
        G|=ext
    G=ndi.binary_fill_holes(G) if not rec.get('vneck') else G
    # albedo (defined a little beyond G so edge pixels never blend with the old garment)
    G2=ndi.binary_dilation(G,iterations=3)
    use=valid&G
    if rec.get('fill')=='tile': fil=tile_fill(rI,use,G2)
    elif rec.get('fill')=='patch': fil=patch_fill(rI,use,G2)
    else:
        box=use&(yy>collar_y+120)&(yy<collar_y+330)&(np.abs(xx-540)<120)
        dom=np.median(rI[box],0) if box.sum()>500 else np.median(rI[use],0)
        fil=np.broadcast_to(dom,rI.shape).copy()
    # template shading on the filled part (folds of the template tee/hoodie)
    Lx=rX.mean(2); gm=ndi.binary_erosion(Gx,iterations=3)
    Lb=ndi.gaussian_filter(Lx*gm,25)/np.maximum(ndi.gaussian_filter(gm.astype(np.float32),25),1e-4)
    shade=np.clip((Lx+0.04)/(Lb+0.04),0.55,1.5)
    gl=np.dstack([ndi.gaussian_filter(fil[...,k],30) for k in range(3)]).mean(2)
    amp=np.clip(1.0-(gl-0.25)*1.6,0.3,1.0)
    shade=np.where(Gx,1+(shade-1)*amp,1.0)
    fil=np.clip(fil*shade[...,None],0,1)
    wv=ndi.gaussian_filter(ndi.binary_erosion(use,iterations=4).astype(np.float32),3.0)
    alb=rI*wv[...,None]+fil*(1-wv[...,None])
    aG=ndi.gaussian_filter(G.astype(np.float32),0.9); aG=sstep(aG,0.15,0.85)
    # template garment pixels the new top does not cover (V-neck, crop, hood bunch) -> body shows there
    GxF=ndi.binary_dilation(Gx,iterations=2)&(aX>0.01)&~(skinmask(rX)&(aX>0.5))
    cut=GxF&~ndi.binary_dilation(G,iterations=2)
    nz=((yy<collar_y+70)&(np.abs(xx-540)<230))&~ndi.binary_dilation(G,iterations=2)
    c=np.clip(ndi.gaussian_filter((cut|nz).astype(np.float32),1.0)*1.6,0,1)
    cb=np.clip(ndi.gaussian_filter(ndi.binary_dilation(cut|nz,iterations=6).astype(np.float32),2.0)*1.5,0,1)
    base=over((rX,aX*(1-c)),(rB,aB*cb))
    rb,ab=base
    # garment weight: hard inside the template garment (keeps its anti-aliased outline), soft at new edges
    w=np.maximum(aG,(G2&GxF&~cut).astype(np.float32)*(ab>0.01))
    a=np.maximum(ab*(1-w)+w*np.maximum(ab,aG), 0)
    a=np.where(w>0,np.maximum(ab,aG)*(w>=0.999)+ (ab*(1-w)+aG*w)*(w<0.999),ab)
    pm=alb*(w*np.where(ab>0.01,ab,aG))[...,None]+rb*(ab*(1-w))[...,None]
    a=np.clip(w*np.where(ab>0.01,ab,aG)+ab*(1-w),0,1)
    # extension pixels (collar/hem beyond the template): alpha from G
    ext=(aG>ab)
    a=np.where(ext,np.maximum(a,aG),a); pm=np.where(ext[...,None],alb*aG[...,None]+rb*(ab*(1-aG))[...,None],pm)
    rgb=np.where(a[...,None]>1e-4,pm/np.maximum(a[...,None],1e-4),0)
    res=(np.clip(rgb,0,1),a)
    if dbg is not None:
        os.makedirs(dbg,exist_ok=True)
        Image.fromarray((np.dstack([G,valid,skI]).astype(np.uint8)*255)).save(f'{dbg}/{sex}_{top}_masks.png')
    return res
if __name__=='__main__':
    tops=sys.argv[2].split(',') if len(sys.argv)>2 else list(R)
    sexes=sys.argv[3].split(',') if len(sys.argv)>3 else ['male','female']
    for sex in sexes:
        os.makedirs(f'{OUT}/{sex}/2x',exist_ok=True); os.makedirs(f'{OUT}/{sex}/1x',exist_ok=True)
        for top in tops:
            rgb,a=build(sex,top,dbg=f'{OUT}/dbg')
            f=FILE[top]+'.png'
            sv(f'{OUT}/{sex}/2x/{f}',rgb,a); sv(f'{OUT}/{sex}/1x/{f}',*down2(rgb,a))
            print(sex,top,flush=True)
