# hood-down rebuild of upper-hoodie / upper-zip (both sexes): old hood removed, new head + neck fully visible,
# neck runs into the garment's own V neckline, and a bunched hood is drawn behind the neck/shoulders using the
# garment's own hood fabric (texture + colour sampled from the old hood crown).
import numpy as np, cv2, sys, os, json
from PIL import Image
from scipy import ndimage as ndi
sys.path.insert(0,'.')
from build import ld, sv, over, sstep, skinw, CFG
OLD='/workspace/reckless-world/avatar-quality-pass/selector-2x'
OUT='/workspace/reckless-world/selector-refmatch/out'
H,W=1440,1080; yy=np.arange(H)[:,None].astype(np.float32); xx=np.arange(W)[None,:].astype(np.float32)
P=dict(male=dict(hmax=46,reach=178,lift=10),female=dict(hmax=42,reach=165,lift=10))
DBG=os.environ.get('DBG')
for s in sys.argv[1:]:
    c=CFG[s]; p=P[s]
    rB0,aB0=ld(f'{OLD}/{s}/upper-body.png')
    rN,aN=ld(f'{OUT}/{s}/upper-body.png')            # new head + neck (Poisson-fixed neck, recoloured skin)
    for g in ['upper-hoodie','upper-zip']:
        rX,aX=ld(f'{OLD}/{s}/{g}.png')
        d=np.maximum(np.abs(rX*aX[...,None]-rB0*aB0[...,None]).max(2),np.abs(aX-aB0))
        op=(d<6/255)&(aX>0.5); op[c['cut']+70:]=False
        lab,n=ndi.label(op); sz=ndi.sum(op,lab,range(1,n+1)); op=lab==(np.argmax(sz)+1)
        op=ndi.binary_fill_holes(op)
        # neck run of the new body at the cut
        r=aN[c['cut']+8]>0.5; nl=540
        while nl>0 and r[nl-1]: nl-=1
        nr=540
        while nr<W-1 and r[nr+1]: nr+=1
        # shoulder line of the (old) body outside the neck
        Sh=np.full(W,np.nan)
        for x in range(W):
            if nl-2<=x<=nr+2: continue
            col=np.nonzero(aB0[c['chin']+10:,x]>0.5)[0]
            if len(col): Sh[x]=col.min()+c['chin']+10
        # cut curve: inside the neck the garment's own V (bottom of the old hood opening), outside the shoulder line
        ob=np.array([np.nonzero(op[:,x])[0].max() if op[:,x].any() else np.nan for x in range(W)],np.float32)
        C=np.where(np.isnan(Sh),ob,Sh-p['lift'])
        for x in range(nl-2,nr+3): C[x]=ob[x] if not np.isnan(ob[x]) else C[x]
        v=~np.isnan(C); C=np.interp(np.arange(W),np.nonzero(v)[0],C[v])
        # make the neckline a clean V/U: monotone from the neck edges down to the centre crossing
        cx=int(np.nanargmax(np.where((np.arange(W)>nl)&(np.arange(W)<nr),ob,-1)))
        yN=C[cx]
        for x in range(nl-14,cx): C[x]=max(C[x],C[x-1]) if x>nl-14 else C[x]
        for x in range(nr+14,cx,-1): C[x]=max(C[x],C[x+1]) if x<nr+14 else C[x]
        # explicit V neckline across the neck: from the neck edges (bunch base) down to the centre crossing,
        # never above the old opening bottom so everything under it is real garment
        yE=float(min(np.nanmin([C[nl-16],C[nr+16]]),yN-34))
        hv=half_e=(nr-nl)/2+16
        for x in range(int(540-half_e),int(540+half_e)+1):
            t=max(0.0,1-abs(x-540)/half_e)
            vline=yE+(yN-yE)*t**0.9
            C[x]=max(vline,ob[x] if not np.isnan(ob[x]) else vline)
        C=ndi.gaussian_filter1d(C,2)
        Cm=C[None,:]
        # ---- torso (garment below the cut), recoloured skin bits none (garment only)
        tA=aX*sstep(yy,Cm-1.0,Cm+1.0)
        # remove any old skin left below the cut inside the V (would be the old neck): only garment pixels survive
        G=(d>6/255)
        # garment cleanup under the cut: old skin (zip gap / old neck) and the old teal hair streak become fabric
        teal=((rX[...,2]-rX[...,0]>0.08)&(rX[...,1]-rX[...,0]>0.04)&(xx<520)&(rX.max(2)<0.5)) if s=='female' else np.zeros((H,W),bool)
        orange=(rX[...,0]-rX[...,2]>0.2)&(rX[...,0]>0.3)
        nG=(~G) if s=='male' else np.zeros((H,W),bool)
        lum=rX.mean(2)
        glow=(rX[...,0]-rX[...,2]>0.05)&(lum>0.12)&(np.abs(xx-540)<24)&(yy<yN+90)
        pip=((lum>0.3)&(rX.max(2)-rX.min(2)<0.12)&(np.abs(xx-540)>(nr-nl)/2+30)&(yy<Cm+45)&(xx<540)) if s=='female' and g=='upper-hoodie' else np.zeros((H,W),bool)
        bad=(nG|orange|teal|glow|pip)&(yy<yN+110)&(yy>=Cm-2)&(aX>0.5)
        bad=ndi.binary_dilation(bad,iterations=2)&(aX>0.5)&(yy>=Cm-2)
        img=(np.clip(rX,0,1)*255+.5).astype(np.uint8)
        inp=cv2.inpaint(img,(bad|(aX<0.5)|(yy<Cm-2)).astype(np.uint8)*255,7,cv2.INPAINT_TELEA).astype(np.float32)/255
        rX=np.where(bad[...,None],inp,rX)
        if DBG: Image.fromarray((bad*255).astype(np.uint8)).save(f'/tmp/bad_{s}_{g}.png'); print('bad px',int(bad.sum()),'orange',int((orange&(aX>0.5)).sum()),'teal',int(teal.sum()),'nonG',int(((~G)&(aX>0.5)&(yy<yN+110)&(yy>=Cm-2)).sum()))
        # light catching the cut edge of the neckline
        rim=np.exp(-np.abs(yy-Cm)/1.4)*(yy>=Cm-1)
        rX=np.clip(rX+0.10*rim[...,None]*((np.abs(xx-540)<(nr-nl)/2+18)[...,None]),0,1)
        # ---- head + neck from the new body: head anywhere above the shoulders, neck run down under the neckline
        neckcol=(xx>=nl-1)&(xx<=nr+1)
        Shf=np.where(np.isnan(Sh),C,Sh)[None,:]
        hm=np.where(neckcol,(yy<Cm+14),(yy<Shf-2)&(yy<c['cut']+60))
        hA=aN*hm
        # ---- bunched hood behind the neck
        dx=np.abs(xx-540)
        half=(nr-nl)/2
        prof=np.where(dx<=half+22,1.0,0.5*(1+np.cos(np.pi*np.clip((dx-half-22)/(p['reach']-half-22),0,1))))
        hg=p['hmax']*prof
        top=Cm-hg
        bot=np.where(neckcol,Cm,Cm+6)
        m=(yy>=top)&(yy<=bot)&(prof>0.02)
        mA=np.clip(ndi.gaussian_filter(m.astype(np.float32),1.2),0,1)
        # fabric texture from the old hood crown
        crown=(G&(aX>0.98)&~ndi.binary_dilation(op,iterations=6)); crown[op.nonzero()[0].min()+10:]=False
        ys,xs=np.nonzero(crown); y0,y1,x0,x1=ys.min(),ys.max(),xs.min(),xs.max()
        patch=rX[y0:y1+1,x0:x1+1]; pm=crown[y0:y1+1,x0:x1+1]
        # fill holes in the patch with its mean so sampling never hits background
        mean=patch[pm].mean(0); patch=np.where(pm[...,None],patch,mean)
        vv=np.clip((Cm-yy)/np.maximum(hg,1),0,1)
        su=((xx-540)/(p['reach']*2)+0.5)*(patch.shape[1]-1)
        sv_=(1-vv)*(patch.shape[0]-1)*0.85
        mapx=np.broadcast_to(su,(H,W)).astype(np.float32); mapy=np.broadcast_to(sv_,(H,W)).astype(np.float32)
        tex=cv2.remap(patch.astype(np.float32),mapx,mapy,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REFLECT)
        # shading: rounded roll (light on the upper ridge), dark inner lining next to the neck, fold shadow at the base
        ridge=0.72+0.42*np.sin(np.pi*np.clip(vv*1.05,0,1))**1.5
        ndist=ndi.distance_transform_edt(~(neckcol&(yy<Cm)))
        lining=1-0.55*np.exp(-ndist/10.0)
        base=1-0.35*np.exp(-np.maximum(bot-yy,0)/5.0)
        rM=np.clip(tex*(ridge*lining*base)[...,None],0,1)
        # ---- composite: torso shoulders, hood resting on them, head/neck, then the V neckline over the neck
        T=(rX,tA)
        outside=(~neckcol).astype(np.float32)
        res=over((rM,mA*np.where(neckcol,1.0,1.0)),T)
        res=over((rN,hA),res)
        vz=neckcol|(np.abs(xx-540)<half+30)
        res=over((rX,tA*vz*(yy>=Cm-1)),res)
        # contact shadow of the neckline onto the neck (just above the V)
        sh=np.clip(1-0.35*np.exp(-np.maximum(Cm-yy,0)/4.0)*(yy<Cm)*neckcol,0,1)
        rr,aa=res; rr=rr*np.where((hA>0.5)[...,None],sh[...,None],1); res=(rr,aa)
        sv(f'{OUT}/{s}/{g}.png',*res)
        print(s,g,'neck',(nl,nr),'V bottom',int(yN),'hood bunch px',int(m.sum()))
        if DBG: Image.fromarray((np.clip(np.dstack([rM*mA[...,None]]),0,1)*255).astype(np.uint8)).save(f'/tmp/hd_{s}_{g}.png')
