import numpy as np, cv2, json, sys, os, glob
from PIL import Image
from scipy import ndimage as ndi
sys.path.insert(0,'.')
from place import load_ref, warp, finish_alpha
OLD='/workspace/reckless-world/avatar-quality-pass/selector-2x'
OUT='/workspace/reckless-world/selector-refmatch/out'
CFG={'male':dict(cut=352,chin=336,nx=(468,608),side=348),'female':dict(cut=360,chin=386,nx=(482,598),side=388)}
def sstep(x,a,b):
    t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def down2(rgb,a):
    pm=rgb*a[...,None]; H,W=a.shape
    pm1=cv2.resize(pm,(W//2,H//2),interpolation=cv2.INTER_AREA); a1=cv2.resize(a,(W//2,H//2),interpolation=cv2.INTER_AREA)
    rgb1=np.where(a1[...,None]>1e-4,pm1/np.maximum(a1[...,None],1e-4),0); a1=np.where(a1<1/255,0,a1); rgb1[a1==0]=0
    return np.clip(rgb1,0,1).astype(np.float32),np.clip(a1,0,1).astype(np.float32)
def ld(p):
    x=np.array(Image.open(p).convert('RGBA')).astype(np.float32)/255; return x[...,:3],x[...,3]
def sv(p,rgb,a):
    a=np.clip(a,0,1); rgb=np.where(a[...,None]>0,np.clip(rgb,0,1),0)
    Image.fromarray((np.dstack([rgb,a])*255+.5).astype(np.uint8),'RGBA').save(p,optimize=True)
def over(top,bot):
    (rt,at),(rb,ab)=top,bot
    ao=at+ab*(1-at); pm=rt*at[...,None]+rb*(ab*(1-at))[...,None]
    return np.where(ao[...,None]>1e-5,pm/np.maximum(ao[...,None],1e-5),0),ao
def skinw(rgb,a):
    r,g,b=rgb[...,0],rgb[...,1],rgb[...,2]
    return sstep(r-b,0.02,0.07)*sstep(r,0.2,0.32)*(a>0)
for s in (sys.argv[1:] if __name__=='__main__' else []):
    c=CFG[s]; xf=json.load(open(f'{s}_xf.json')); f,tx,ty=xf['f'],xf['tx'],xf['ty']
    rgb4,rgbf4,a4,M4=load_ref(s)
    L4=(np.array(Image.open(f'{s}_lower4x.png'))>0).astype(np.float32)
    hem4=np.load(f'{s}_hem4x.npy')
    W2,H2=2160,2880
    r2=warp(rgbf4,f,tx,ty,W2,H2)
    a2=finish_alpha(warp(a4,f,tx,ty,W2,H2,cv2.INTER_LINEAR))
    # grow the lower mask outward (not into the tee) so jeans edge AA pixels don't leak into the upper layer
    grow=ndi.binary_dilation(L4>0.5,iterations=4)&~ndi.binary_dilation(~(L4>0.5)&(M4),iterations=0)
    hemrow=np.load(f'{s}_hem4x.npy')
    yy4=np.arange(L4.shape[0])[:,None]
    grow&=yy4>hemrow[None,:]+2
    Ls=ndi.gaussian_filter(np.maximum(L4,grow.astype(np.float32)),1.2)
    l2=finish_alpha(warp(Ls,f,tx,ty,W2,H2,cv2.INTER_LINEAR))
    Lb4=np.maximum(L4,grow.astype(np.float32))>0.5
    U4=M4&~Lb4
    U4=ndi.binary_opening(U4,iterations=1)
    lab_,n_=ndi.label(U4); sz_=ndi.sum(U4,lab_,range(1,n_+1)); U4=np.isin(lab_,np.nonzero(np.array(sz_)>3000)[0]+1)
    u2=finish_alpha(warp(ndi.gaussian_filter(U4.astype(np.float32),1.2),f,tx,ty,W2,H2,cv2.INTER_LINEAR))
    up_a=np.minimum(a2,u2)
    lo_a=a2*l2
    # extend lower upward under the tee by 40px(2x) with nearest fill (hidden in starter)
    Lb=lo_a>0.5; ys,xs=np.nonzero(Lb); ytop=ys.min()
    ext=np.zeros_like(lo_a); rgbl=r2.copy()
    for x in np.unique(xs):
        col=np.nonzero(Lb[:,x])[0]; y0=col.min()
        if y0>ytop+260: continue
        y1=max(0,y0-80); ext[y1:y0,x]=1; rgbl[y1:y0,x]=r2[min(y0+14,H2-1),x]
    ext=ndi.gaussian_filter(ext,1.0)*(ndi.uniform_filter(Lb.astype(float),(1,9))>0)
    lo_a2=np.maximum(lo_a,ext*(1-0))
    rU,aU=down2(r2,up_a); rL,aL=down2(rgbl,lo_a2); rF,aF=down2(r2,a2); rLn,aLn=down2(r2,lo_a)
    os.makedirs(f'{OUT}/{s}',exist_ok=True)
    # ---- head layer (1080 space) from the new full figure
    H,W=1440,1080; yy=np.arange(H)[:,None]; xx=np.arange(W)[None,:]
    hz=np.ones((H,W),np.float32)
    nz=(yy>=c['chin'])&((xx<c['nx'][0])|(xx>c['nx'][1])); hz[nz]=0
    inn=((xx>=c['nx'][0])&(xx<=c['nx'][1]))
    hz*=np.where(inn,1-sstep(yy.astype(np.float32),c['cut']-3,c['cut']+3),1-sstep(yy.astype(np.float32),c['side']-4,c['side']))
    # never take tee pixels: dark & below chin
    rr,gg,bb=rF[...,0],rF[...,1],rF[...,2]
    head_a=aF*hz
    hb=head_a>0.08; lab_,n_=ndi.label(hb,structure=np.ones((3,3))); sz_=ndi.sum(hb,lab_,range(1,n_+1))
    for i_,v_ in enumerate(sz_):
        if v_<400: head_a[ndi.binary_dilation(lab_==i_+1,iterations=2)]=0
    # ---- old bases
    rB,aB=ld(f'{OLD}/{s}/upper-body.png'); rLB,aLB=ld(f'{OLD}/{s}/lower-body.png')
    # skin recolour: gain from old arms -> new arms
    def armstats(rgb,a):
        w=skinw(rgb,a)*(a>0.98); w[:560]=0; w[880:]=0
        return (rgb*w[...,None]).sum((0,1))/w.sum()
    gain=armstats(rU,aU)/armstats(rB,aB)
    print(s,'skin gain',gain.round(3))
    def recol(rgb,a,ref=None,refa=None):
        w=skinw(rgb,a)
        if ref is not None:
            dd=np.maximum(np.abs(rgb*a[...,None]-ref*refa[...,None]).max(2),np.abs(a-refa))
            w=w*(1-sstep(dd,20/255,45/255))
        w=w[...,None]; return rgb*(1-w)+np.clip(rgb*gain,0,1)*w
    rB2=recol(rB,aB); rLB2=recol(rLB,aLB)
    # neck tone match: old body skin just below the cut -> new neck colour at the cut, fading over 60px
    cy=c['cut']; x0,x1=c['nx']
    def rowmean(rgb,a,y0,y1):
        w=(skinw(rgb,a)*(a>0.98))[y0:y1,x0:x1]; return (rgb[y0:y1,x0:x1]*w[...,None]).sum((0,1))/max(w.sum(),1)
    # per-column offset at the cut so the old neck continues the new neck's shading, fading out over 60px
    ya,yb=cy+1,cy+5
    nrow=(rF[cy-5:cy-1]*aF[cy-5:cy-1,:,None]).sum(0)/np.maximum(aF[cy-5:cy-1].sum(0),1e-3)[:,None]
    orow=(rB2[ya:yb]*aB[ya:yb,:,None]).sum(0)/np.maximum(aB[ya:yb].sum(0),1e-3)[:,None]
    valid=(aF[cy-5:cy-1].min(0)>0.9)&(aB[ya:yb].min(0)>0.9)
    offc=np.where(valid[:,None],nrow-orow,0)
    # extend offsets to edge columns (nearest valid) and smooth
    vi=np.nonzero(valid)[0]
    if len(vi):
        for ch in range(3): offc[:,ch]=np.interp(np.arange(W),vi,offc[vi,ch])
    offc=ndi.gaussian_filter1d(offc,4,axis=0)
    print(s,'neck offset range',(offc[vi].min(0)*255).round(0),(offc[vi].max(0)*255).round(0))
    def necktone(rgb,a):
        w=(skinw(rgb,a)*(1-sstep(yy.astype(np.float32),cy,cy+60))*(yy>=cy-14))[...,None]
        return np.clip(rgb+offc[None,:,:]*w,0,1)
    # neck width warp: bend the bottom of the new neck to the old neck edges at the cut
    def edges(a,y,cx=540):
        row=a[y]>0.5
        if not row[cx]: return None
        l=cx
        while l>0 and row[l-1]: l-=1
        r=cx
        while r<W-1 and row[r+1]: r+=1
        if r-l>170: return None
        return (l,r)
    y_s=cy-16; y_e=min(cy+3,H-1)
    rFw=rF.copy(); hw=head_a.copy()
    for y in range(y_s,y_e+1):
        en=edges(aF,y); eo=edges(aB,cy+1)
        if en is None or eo is None: continue
        t=sstep(float(y),y_s,cy)
        lt=en[0]+t*(eo[0]-en[0]); rt=en[1]+t*(eo[1]-en[1])
        xs_=np.arange(W,dtype=np.float32)
        # inverse map: target x -> source x (linear inside, shift outside)
        src_x=np.where(xs_<lt,xs_-lt+en[0],np.where(xs_>rt,xs_-rt+en[1],en[0]+(xs_-lt)*(en[1]-en[0])/max(rt-lt,1)))
        for ch in range(3): rFw[y,:,ch]=np.interp(src_x,xs_,rF[y,:,ch])
        hw[y]=np.interp(src_x,xs_,head_a[y])
    print(s,'neck edges new',edges(aF,cy),'old',edges(aB,cy))
    rF_head=rFw; head_a=hw
    head_a=head_a*np.where(yy>=cy-8,ndi.binary_erosion(aB>0.5,iterations=1),1)
    keep=sstep(yy.astype(np.float32),c['cut']-4,c['cut']-1)*np.ones((1,W))
    keep[(yy[:,0]<c['cut']+14)[:,None]&((xx<x0)|(xx>x1))]=0
    body_up=over((rF_head,head_a),(rB2,aB*keep))
    # Poisson-blend the old neck below the cut so its shading continues the new neck (no band)
    br,ba=body_up
    m=(ndi.binary_erosion(aB>0.99,iterations=3)&(yy>=cy-10)&(yy<cy+56)&(xx>=x0)&(xx<=x1))
    m=ndi.binary_opening(m,iterations=1)
    lab_,n_=ndi.label(m); sz_=ndi.sum(m,lab_,range(1,n_+1)); m=lab_==(np.argmax(sz_)+1)
    dst=(np.clip(br,0,1)*255+.5).astype(np.uint8)[...,::-1].copy()
    srcim=np.full((H,W,3),128,np.uint8)
    ys_,xs_=np.nonzero(m)
    ctr=(int((xs_.min()+xs_.max()+1)//2),int((ys_.min()+ys_.max()+1)//2))
    mm=np.zeros((H,W),np.uint8); mm[m]=255
    bl=cv2.seamlessClone(srcim,dst,mm,ctr,cv2.NORMAL_CLONE)[...,::-1].astype(np.float32)/255
    br=np.where(m[...,None],bl,br); body_up=(br,ba)
    rBody_fixed=br
    sv(f'{OUT}/{s}/upper-body.png',*body_up)
    lower_body=(rLB2,aLB); sv(f'{OUT}/{s}/lower-body.png',*lower_body)
    for p in sorted(glob.glob(f'{OLD}/{s}/upper-*.png')):
        n=os.path.basename(p)
        if n=='upper-body.png': continue
        if n=='upper-tee.png':
            import logo; sv(f'{OUT}/{s}/{n}',logo.apply(s,rU,aU),aU); continue
        rX,aX=ld(p)
        d=np.maximum(np.abs(rX*aX[...,None]-rB*aB[...,None]).max(2),np.abs(aX-aB))
        G=ndi.binary_dilation(d>6/255,iterations=1)
        G=G&(aX>0)
        gA=aX*G
        hood=(G[:c['cut']-40]&(aX[:c['cut']-40]>0.5)).sum()>2000
        if hood:
            # new head only inside the hood opening (pixels identical to the old body above the cut)
            op=(d<6/255)&(aX>0.5); op[c['cut']:]=False
            lab_,n_=ndi.label(op); sz_=ndi.sum(op,lab_,range(1,n_+1)); op=lab_==(np.argmax(sz_)+1)
            op=ndi.binary_fill_holes(ndi.binary_closing(op,iterations=2))
            op=ndi.binary_dilation(op,iterations=4); op=ndi.gaussian_filter(op.astype(np.float32),3.0)>0.5; ops=ndi.gaussian_filter(op.astype(np.float32),0.8)
            ops[c['cut']-20:]=np.maximum(ops[c['cut']-20:],0)
            rXr=necktone(recol(rX,aX)*(~G)[...,None]+rX*G[...,None],aX*(~G))*(~G)[...,None]+rX*G[...,None]
            # opening keeps its old pixels only where the new head doesn't reach
            if s=='female':
                # rebuild the opening: old face/jaw pixels the new head doesn't cover become hood-interior fabric
                Gf=(G&(aX>0.98)&~op).astype(np.float32); fill=np.zeros_like(rX)
                acc=np.zeros_like(rX); wacc=np.zeros(aX.shape,np.float32)
                for sg in (4,10,24,60):
                    num=np.dstack([ndi.gaussian_filter(rX[...,k]*Gf,sg) for k in range(3)]); den=ndi.gaussian_filter(Gf,sg)
                    est=num/np.maximum(den[...,None],1e-6); w=(den>1e-3)*(1-wacc)
                    acc+=est*w[...,None]; wacc+=w
                fill=acc*0.82
                # inner shadow on the fabric next to the face
                hf=ndi.gaussian_filter((head_a>0.5).astype(np.float32),6)
                fill*=(1-0.35*np.clip(hf*1.6,0,1))[...,None]
                opf=op.copy(); nkc=ndi.binary_dilation(head_a>0.6,iterations=1)
                opf[c['cut']-14:]&=~nkc[c['cut']-14:]
                xsk=(skinw(rX,aX)>0.5); xsk[:c['cut']-8]=False; xsk[:,:c['nx'][0]-12]=False; xsk[:,c['nx'][1]+12:]=False
                opf&=~xsk
                opz=ndi.gaussian_filter(opf.astype(np.float32),1.0)
                opz[c['cut']-14:]*=~nkc[c['cut']-14:]
                rXr=rXr*(1-opz[...,None])+fill*opz[...,None]
                nb=(m&(skinw(rX,aX)>0.5)&(aX>0.99))
                rXr=np.where(nb[...,None],br,rXr)
                # new head keeps its full silhouette inside the hood frame (hood fabric itself stays on top of the bun)
                hmask=np.clip(ndi.gaussian_filter(ndi.binary_dilation(op,iterations=10).astype(np.float32),1.0),0,1)
                hmask[c['cut']-20:]=np.maximum(hmask[c['cut']-20:],0)
                res=over((rF_head,head_a*hmask),(rXr,aX))
                Image.fromarray((op*255).astype(np.uint8)).save(f'/tmp/op_{n}')
                sv(f'{OUT}/{s}/{n}',*res); print(' ',n,'hood opening rebuilt px',int(op.sum())); continue
            res=over((rF_head,head_a*ops),(rXr,aX))
            sv(f'{OUT}/{s}/{n}',*res); print(' ',n,'hood opening px',int(op.sum())); continue
        # recolour this layer's own skin in place (no re-composite over the base, so no stale-skin patches)
        Xr=recol(rX,aX,rB,aB)
        same=(d<6/255)
        Xr=np.where((m&same)[...,None],br,Xr)          # Poisson-fixed neck where the layer shows bare neck
        Gab=G&(yy<c['cut']+2)
        if Gab.sum()<200: Gab[:]=False
        res=over((rF_head,head_a),(Xr,aX*np.maximum(keep,Gab)))
        if Gab.any(): res=over((rX,aX*Gab),res)
        sv(f'{OUT}/{s}/{n}',*res)
        print(' ',n,'garment px',int(G.sum()),'above-cut garment px',int(Gab.sum()))
    for p in sorted(glob.glob(f'{OLD}/{s}/lower-*.png')):
        n=os.path.basename(p)
        if n=='lower-body.png': continue
        rX,aX=ld(p)
        if n=='lower-jeans.png':
            ys_=np.nonzero((aLn>0.5)[:,420:660].any(1))[0]; jt=ys_.min()
            ot=np.nonzero((aX>0.5).any(1))[0].min()   # old waist top
            K=170; y0t=ot-2
            src_y=np.arange(H,dtype=np.float32)
            zone=(src_y>=y0t)&(src_y<jt+K)
            src_y[zone]=jt+(src_y[zone]-y0t)*K/(jt+K-y0t)
            src_y[src_y<y0t]=-10
            mapx=np.tile(np.arange(W,dtype=np.float32)[None,:],(H,1)); mapy=np.tile(src_y[:,None],(1,W))
            pm=np.dstack([rLn*aLn[...,None],aLn])
            st=cv2.remap(pm,mapx,mapy,cv2.INTER_CUBIC,borderMode=cv2.BORDER_CONSTANT,borderValue=0)
            sa=np.clip(st[...,3],0,1); srgb=np.where(sa[...,None]>1e-4,st[...,:3]/np.maximum(sa[...,None],1e-4),0)
            sv(f'{OUT}/{s}/{n}',srgb,sa); print('  jeans top',jt,'-> stretched to',y0t); continue
        if False:
            # waist from old jeans (recoloured to the new denim), new jeans over it
            j=ndi.binary_erosion(aL>0.99,iterations=4); jo=ndi.binary_erosion(aX>0.99,iterations=4)
            band=(yy>760)&(yy<900)
            mn=(rL*(j&band)[...,None]).sum((0,1))/max(1,(j&band).sum()); mo=(rX*(jo&band)[...,None]).sum((0,1))/max(1,(jo&band).sum())
            rXc=np.clip(rX*(mn/mo),0,1)
            ys_=np.nonzero((aL>0.5).any(1))[0]; jtop=ys_.min()
            join=jtop+14
            wo=(1-sstep(yy.astype(np.float32),join,join+16))*np.ones((1,W))
            res=over((rL,aL),(rXc,aX*wo))
            sv(f'{OUT}/{s}/{n}',*res); print('  jeans top',jtop,'denim gain',(mn/mo).round(3)); continue
        sv(f'{OUT}/{s}/{n}',recol(rX,aX,rLB,aLB),aX)
    sv(f'{OUT}/{s}/_newfull.png',rF,aF)
