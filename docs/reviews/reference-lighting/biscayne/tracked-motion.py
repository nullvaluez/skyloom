"""Track identifiable static details during the matched daylight crossing.

python docs/reviews/reference-lighting/biscayne/tracked-motion.py [before] [after]
Requires NumPy, Pillow and ffmpeg. This reads the encoded movies, not the render loop.
Registration can measure texture stability. It cannot establish display tearing.
"""
from pathlib import Path
import json, math, os, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw
from numpy.lib.stride_tricks import sliding_window_view

ROOT = Path(os.environ.get('FLY_BISCAYNE_REVIEW_DIR','.graphics-review/biscayne-lighting'))
OUT = ROOT / 'compare'
W,H = 1600,900
R = 6
SEARCH = 6
MIN_CORR = .82
MAX_BACK = .8

def movie(p):
    return subprocess.Popen(['ffmpeg','-v','error','-threads','2','-nostdin','-i',str(p),'-f','rawvideo','-pix_fmt','gray','-'],
                            stdin=subprocess.DEVNULL,stdout=subprocess.PIPE)

def read_frame(src):
    buffer = src.stdout.read(W*H)
    if not buffer: return None
    if len(buffer) != W*H: raise ValueError('Truncated frame')
    return np.frombuffer(buffer, dtype=np.uint8).reshape(H,W)

def half(frame):
    return np.asarray(Image.fromarray(frame).resize((W//2,H//2),Image.Resampling.BILINEAR),dtype=np.float32)

def select(frame):
    h,w=frame.shape
    gy,gx=np.gradient(frame)
    def box(v): return sliding_window_view(np.pad(v,3,mode='edge'),(7,7)).mean(axis=(-1,-2))
    xx,yy,xy=box(gx*gx),box(gy*gy),box(gx*gy)
    minimum_eigenvalue=(xx+yy-np.sqrt((xx-yy)**2+4*xy*xy))*.5
    y,x=np.mgrid[0:h,0:w];x=x/w;y=y/h
    rois={
        'causeway structures': (x>.025)&(x<.365)&(np.abs(y-(.628-.272*x))<.015),
        'near tree-lined shore': (x>.035)&(x<.42)&(np.abs(y-(.751-.445*x))<.015),
        'waterfront towers': (x>.40)&(x<.83)&(y>.400)&(y<.476),
    }
    seeds=[]
    for name,roi in rois.items():
        score=np.where(roi,minimum_eigenvalue,-np.inf)
        for n in range(6):
            i=np.argmax(score); row,col=np.unravel_index(i,score.shape)
            if not np.isfinite(score[row,col]) or score[row,col]<1:break
            seeds.append({'group':name,'id':n+1,'pt':(float(col),float(row)),'confidence':float(score[row,col])})
            score[max(0,row-13):row+14,max(0,col-16):col+17]=-np.inf
    return seeds

def sample(im,pt,r):
    x,y=pt
    ix,iy=math.floor(x),math.floor(y);fx,fy=x-ix,y-iy
    a=im[iy-r:iy+r+2,ix-r:ix+r+2].astype(np.float32)
    return ((1-fx)*(1-fy)*a[:-1,:-1] + fx*(1-fy)*a[:-1,1:]
            +(1-fx)*fy*a[1:,:-1] + fx*fy*a[1:,1:])

def corr(a,b):
    a=a-a.mean();b=b-b.mean();n=np.sqrt((a*a).sum()*(b*b).sum())
    return float((a*b).sum()/max(.001,n))

def match(old,new,pt,guess):
    cx,cy=round(guess[0]),round(guess[1]);sx,sy=pt
    h,w=new.shape
    if min(cx,cy,w-cx-1,h-cy-1)<R+SEARCH+3 or min(sx,sy,w-sx-1,h-sy-1)<R+3: return None
    tpl=sample(old,pt,R);tpl-=tpl.mean()
    source=new[cy-R-SEARCH:cy+R+SEARCH+1,cx-R-SEARCH:cx+R+SEARCH+1]
    boxes=sliding_window_view(source,(2*R+1,2*R+1))
    norm=boxes-boxes.mean(axis=(-2,-1),keepdims=True)
    sims=np.einsum('ijkl,kl->ij',norm,tpl)/np.maximum(.001,np.sqrt((norm*norm).sum(axis=(-2,-1))*(tpl*tpl).sum()))
    iy,ix=np.unravel_index(sims.argmax(),sims.shape)
    if ix==0 or iy==0 or ix==2*SEARCH or iy==2*SEARCH:return None
    def offset(a,b,c):
        d=a-2*b+c
        return float(np.clip((a-c)/(2*d),-.5,.5)) if abs(d)>.00001 else 0.
    px=cx-SEARCH+ix+offset(sims[iy,ix-1],sims[iy,ix],sims[iy,ix+1])
    py=cy-SEARCH+iy+offset(sims[iy-1,ix],sims[iy,ix],sims[iy+1,ix])
    return (px,py),float(sims[iy,ix])

def residual(old,new,pt,pn):
    # The half-size image uses pixel-centre scaling. Measure detail on the unscaled native images.
    full=lambda point: (2*point[0]+.5,2*point[1]+.5)
    a,b=sample(old,full(pt),11),sample(new,full(pn),11)
    delta=(a-a.mean())-(b-b.mean())
    return float(np.abs(delta).mean())

def stats(x):
    if not len(x):return None
    return dict(median=float(np.median(x)),p95=float(np.percentile(x,95)),mean=float(np.mean(x)))

def main():
    a=sys.argv[1] if len(sys.argv)>1 else 'before'
    b=sys.argv[2] if len(sys.argv)>2 else 'after'
    if any(not n.replace('-','').replace('_','').isalnum() for n in (a,b)):raise ValueError('Invalid arm')
    out=OUT if (a,b)==('before','after') else ROOT/'comparisons'/(a+'-vs-'+b)
    out.mkdir(exist_ok=True,parents=True)
    pa,pb=[movie(ROOT/n/'daylight'/'flight.mp4') for n in (a,b)]
    try:
        ar,br=read_frame(pa),read_frame(pb)
        aa,bb=half(ar),half(br)
        seeds=select(aa)
        im=Image.fromarray(aa.astype(np.uint8)).convert('RGB');draw=ImageDraw.Draw(im)
        by_group={'causeway structures':'#ffbc62','near tree-lined shore':'#80e4b4','waterfront towers':'#dbaaff'}
        for seed in seeds:
            x,y=seed['pt']; ink=by_group[seed['group']];draw.ellipse((x-4,y-4,x+4,y+4),outline=ink,width=1)
            draw.text((x+5,y-11),str(seed['id']),fill=ink,stroke_width=1,stroke_fill='#080b10')
        im.save(out/'tracked-daylight-seeds.png')
        tracks=[dict(**s,history=[],initial=s['pt'],velocity=(0.,0.),rejected=0,attempts=0,alive=True) for s in seeds]
        n=1
        while True:
            an,bn=read_frame(pa),read_frame(pb)
            assert (an is None)==(bn is None)
            if an is None:break
            ah,bh=half(an),half(bn)
            for k in tracks:
                if not k['alive']:continue
                k['attempts']+=1
                pt=k['pt']; v=k['velocity']; prior=(pt[0]+v[0],pt[1]+v[1])
                forward=match(aa,ah,pt,prior)
                if forward is None:k['alive']=False;continue
                pn,cf=forward;back=match(ah,aa,pn,pt)
                if back is None or cf<MIN_CORR or back[1]<MIN_CORR or math.dist(back[0],pt)>MAX_BACK:
                    k['alive']=False;continue
                # Same registered world detail on both arms. If new painting makes a patch
                # ambiguous, reject the paired sample instead of silently searching for a better one.
                cc=corr(sample(bb,pt,R),sample(bh,pn,R))
                if cc>=MIN_CORR:
                    k['history'].append([n,round(residual(ar,an,pt,pn),4),round(residual(br,bn,pt,pn),4),round(cf,5),round(cc,5),round(math.dist(back[0],pt),4)])
                else:k['rejected']+=1
                k['velocity']=(pn[0]-pt[0],pn[1]-pt[1]);k['pt']=pn
            ar,br,aa,bb=an,bn,ah,bh;n+=1
        if pa.wait()!=0 or pb.wait()!=0 or n!=360:raise ValueError('Both 360-frame movies must decode cleanly')
        summaries={}
        for group in by_group:
            take=[k for k in tracks if k['group']==group]
            vals=np.array([v for k in take for v in k['history']])
            if not vals.size:
                summaries[group]={'validPairedSamples':0};continue
            summaries[group]=dict(
                initialTracks=len(take),validPairedSamples=len(vals),secondsObserved=(float(vals[:,0].max())/30),
                rejectedWhileControlTracked=sum(k['rejected'] for k in take),trackedAttempts=sum(k['attempts'] for k in take),
                beforeResidualLuma255=stats(vals[:,1]),afterResidualLuma255=stats(vals[:,2]),
                medianPairDifference=float(np.median(vals[:,2]-vals[:,1])),
                medianTemplateCorrelation=[float(np.median(vals[:,3])),float(np.median(vals[:,4]))],
                medianBacktrackErrorNativePx=float(np.median(vals[:,5]))*2)
        data=dict(arms=[a,b],frameSize=[W,H],decodedFrames=n,method='Shi–Tomasi corners selected on frame zero of the control, six per region. Subpixel template correlation and forward/backward verification at half size. The same motion is applied to both arms. The mean absolute, mean-subtracted temporal residual is measured on a 23x23 native luma patch. Both correlations must exceed 0.82 and reverse error must be below 1.6 native pixels. Stop on tracking loss, without reseeding.',
                  limitations='Residuals include legitimate perspective, foliage and light changes, subpixel sampling, native film grain and video compression. These samples do not measure the entire frame or presented-game performance.',
                  groups=summaries,tracks=[{key:value for key,value in k.items() if key not in ('velocity','pt','alive')} for k in tracks])
        (out/'tracked-daylight.json').write_text(json.dumps(data,separators=(',',':')),encoding='utf8')
        print(json.dumps(summaries,indent=2))
    finally:
        for p in (pa,pb):
            if p.poll() is None:p.kill();p.wait()

if __name__=='__main__':main()
