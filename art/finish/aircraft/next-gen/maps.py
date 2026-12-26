"""Repack the approved studio coat, height and roughness into the three fleet maps."""
import os, sys, ctypes, json
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

if os.name=='nt':
    k=ctypes.windll.kernel32
    k.SetPriorityClass(ctypes.c_void_p(-1),64)
    k.SetProcessAffinityMask(ctypes.c_void_p(-1),0x5500)
root=Path(__file__).resolve().parents[4]
study=Path(os.environ.get('SKYLOOM_STUDY',root/'.graphics-review/design-2060'))
slug=sys.argv[1]
out=study/'game'/slug
out.mkdir(parents=True,exist_ok=True)
bane=slug=='bane'
tiles={'top':(0,0,4096,2192),'belly':(0,2192,3620,1904)} if bane else {
    'top':(0,0,2824,4096),'belly':(2824,0,1272,1730),'fin':(2824,1744,1272,702),'inlet':(2824,2458,1272,418)}
sources={'top':slug,'belly':slug+'-lower','fin':'fin','inlet':'inlet'}
house=[[.068,.086,.112],[.018,.026,.038],[.72,.31,.061]] if bane else [[.53,.635,.706],[.085,.141,.199],[.76,.32,.06]]
(out/'layout.json').write_text(json.dumps(dict(tiles=tiles,house=house)))
maps=[Image.new('RGBA',(4096,4096),(186,186,186,0)),Image.new('RGBA',(4096,4096),(254,119,0,0)),Image.new('RGB',(4096,4096),(128,128,255))]
def byte(a):return np.clip(a*255+.5,0,255).astype('uint8')
for key,(x,y,w,h) in tiles.items():
    def load(s):
        return Image.open(study/'studio'/(sources[key]+'-'+s+'.png')).convert('RGB').resize((w,h),Image.Resampling.LANCZOS)
    paint=load('coat')
    grain=load('grain')
    tone=paint.getchannel('G').filter(ImageFilter.GaussianBlur(3.5 if bane else 1.65))
    rough=grain.getchannel('G').filter(ImageFilter.GaussianBlur(1.1))
    relief=grain.getchannel('R').filter(ImageFilter.GaussianBlur(.68))
    for j in range(0,h,112):
        b=(0,j,w,min(j+112,h))
        a=np.asarray(paint.crop(b),dtype='f')/255
        r,g,blue=a.transpose(2,0,1)
        dark=(np.asarray(tone.crop(b))<(40 if bane else 119)).astype('f')
        copper=np.clip((r-blue-.08)*4,0,1)
        bare=np.clip((g-(.445 if bane else .81))*14,0,1)*(1-copper)
        base=np.array(house[0])+dark[:,:,None]*(np.array(house[1])-np.array(house[0]))
        base=base*(1-copper[:,:,None])+np.array(house[2])*copper[:,:,None]
        base=base*(1-bare[:,:,None])+.83*bare[:,:,None]
        ratio=((a+.055)/1.055)**2.4/np.maximum(.01,base)
        # Keep high-frequency seams but leave the large colour changes to the livery masks.
        mul=np.clip(ratio,.075,1.93)
        col=1.055*(mul*.5)**(1/2.4)-.055
        rr=np.asarray(rough.crop(b),dtype='f')/255
        f=np.asarray(relief.crop((0,max(0,j-1),w,min(h,j+113))),dtype='f')/255
        dy,dx=np.gradient(f)
        idx=slice(int(j>0),int(j>0)+len(a))
        nx,ny=-dx[idx]*.67,dy[idx]*.67
        length=np.sqrt(1+nx*nx+ny*ny)
        normal=np.stack([nx/length,ny/length,1/length],-1)*.5+.5
        orm=np.stack([np.minimum(.99,.86+f[idx]*.20),np.clip(rr,.285,.67),bare,copper],-1)
        for m,q in zip(maps,[np.dstack([col,dark]),orm,normal]):
            m.paste(Image.fromarray(byte(q)),(x,y+j))
for name,m in zip(['col','orm','nrm'],maps):
    m.save(out/(name+'.png'),compress_level=1)
print(slug,tiles,flush=True)
