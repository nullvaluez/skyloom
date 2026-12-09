// First-party water-cloud geometry. Broad thermals share a condensation
// floor. Unequal rising columns entrain smaller billows on their sides and
// tops. Bake their union and its outward gradient into a periodic RGBA8 SDF.
import {writeFileSync,mkdirSync} from 'node:fs';import {createHash} from 'node:crypto';
import {cinemaBankData} from '../lib/fly/cinema-cloud.js';
const W=128,H=48,P=16384,Y0=-384,DY=64,DX=P/W,BAND=768,MAX=512;
const field=new Float32Array(W*W*H);field.fill(-BAND);
let state=0x4d89eb0f;function rand(){state=Math.imul(state,1664525)+1013904223|0;return(state>>>0)/4294967296;}
const range=(a,b)=>a+(b-a)*rand(),idx=(i,j,k)=>(i&127)+W*(j+H*(k&127));
function ellipsoid(x,y,z,rx,ry,rz,dir,union=70){
 const d0=Math.min(rx,ry,rz),R=Math.max(rx,rz)*(1+BAND/d0),co=Math.cos(dir),si=Math.sin(dir);
 const k0=Math.floor((z-R)/DX),k1=Math.ceil((z+R)/DX),i0=Math.floor((x-R)/DX),i1=Math.ceil((x+R)/DX);
 const j0=Math.max(0,Math.floor((y-ry*(1+BAND/d0)-Y0)/DY)),j1=Math.min(H-1,Math.ceil((y+ry*(1+BAND/d0)-Y0)/DY));
 for(let k=k0;k<=k1;k++)for(let i=i0;i<=i1;i++){
  const a=(i+.5)*DX-x,b=(k+.5)*DX-z,xx=(a*co+b*si)/rx,zz=(b*co-a*si)/rz,rad=xx*xx+zz*zz;
  for(let j=j0;j<=j1;j++){const ny=(Y0+(j+.5)*DY-y)/ry,d=(1-Math.sqrt(rad+ny*ny))*d0;if(d<=-BAND)continue;
   const q=idx(i,j,k),old=field[q],sm=Math.max(0,union-Math.abs(old-d));field[q]=Math.max(old,d)+sm*sm/(4*union);
  }
 }
}
const seeds=7,cell=P/seeds;
for(let j=0;j<seeds;j++)for(let i=0;i<seeds;i++){
 const x=(i+.5)*cell,z=(j+.5)*cell,base=range(-75,155),dir=rand()*6.283185,scale=range(.64,1.20);
 const buckets=1+Math.floor(rand()*4),width=range(580,1030)*scale;
 ellipsoid(x,base+245*scale,z,width*1.14,375*scale,width*.74,dir,95);
 for(let t=0;t<buckets;t++){
  const angle=dir+t*2.39996+range(-.40,.40),off=t?width*range(.21,.89):0,px=x+Math.cos(angle)*off,pz=z+Math.sin(angle)*off;
  const height=range(650,1980)*scale*(t===0?1:range(.52,1.07)),rad=width*range(.51,.88),layers=Math.max(2,Math.ceil(height/(rad*.62)));
  const leanX=Math.cos(dir)*height*range(-.10,.23),leanZ=Math.sin(dir)*height*range(-.10,.23);
  for(let l=0;l<layers;l++){
   const h=l/(layers-1),r=rad*(1.-.46*h)*range(.93,1.05),cy=base+rad*.34+h*height;
   const cx=px+leanX*h+range(-.16,.16)*r,cz=pz+leanZ*h+range(-.16,.16)*r;
   ellipsoid(cx,cy,cz,r,1.07*r,r*.86,angle,95);
   const ns=3+Math.floor(rand()*4);for(let n=0;n<ns;n++){
    const a=6.283185*(n+rand()*.48)/ns+angle,rr=r*range(.29,.51),off=r*range(.60,.90);
    const sx=cx+off*Math.cos(a),sz=cz+off*Math.sin(a),sy=cy+r*range(-.25,.65);
    ellipsoid(sx,sy,sz,rr,rr*1.04,rr*.91,a,57);
    if(rr>125&&rand()<.47){const ar=a+range(-.8,.8),sr=rr*range(.34,.51);ellipsoid(sx+rr*.75*Math.cos(ar),sy+.32*rr,sz+rr*.75*Math.sin(ar),sr,sr*1.08,sr,ar,38);}
   }
  }
 }
}
const out=new Uint8Array(W*H*W*4),sn=x=>Math.min(255,Math.max(0,Math.round(127.5*(1+x))));
for(let k=0;k<W;k++)for(let j=0;j<H;j++)for(let i=0;i<W;i++){
 const q=idx(i,j,k),d=field[q],x=(field[idx(i-1,j,k)]-field[idx(i+1,j,k)])/(2*DX),y=(field[idx(i,Math.max(0,j-1),k)]-field[idx(i,Math.min(j+1,H-1),k)])/(2*DY),z=(field[idx(i,j,k-1)]-field[idx(i,j,k+1)])/(2*DX),l=Math.hypot(x,y,z)||1;
 out[4*q]=Math.min(255,Math.max(0,Math.round((d+BAND)*255/(BAND+MAX))));out[4*q+1]=sn(x/l);out[4*q+2]=sn(y/l);out[4*q+3]=sn(z/l);
}
const root=new URL('../public/materials/photo-clouds/',import.meta.url);mkdirSync(root,{recursive:true});writeFileSync(new URL('cumulus.rgba',root),out);
// Cache the two closest existing geographic updraft families. The shape
// volume provides morphology while the weather cells keep their geography.
// IDs are nearest-sampled integers. The two selected potentials are evaluated
// separately, so a change of nearest ID does not cut an overlapping updraft.
const near=new Uint8Array(512*512*2),bank=cinemaBankData();
for(let z=0;z<512;z++)for(let x=0;x<512;x++){
 const qx=(x+.5)/4,qz=(z+.5)/4,cx=Math.floor(qx/8),cz=Math.floor(qz/8);let k0=-1,k1=-1,d0=1e9,d1=1e9;
 for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){const gx=cx+i,gz=cz+j,id=(gx&15)+16*(gz&15),v=id*4;
  const dx=qx-(8*gx+2+4*bank[v+1]),dz=qz-(8*gz+2+4*bank[v+2]),d=(dx*dx+dz*dz)/(1+.4*bank[v+2]);
  if(d<d0){d1=d0;k1=k0;d0=d;k0=id;}else if(d<d1){d1=d;k1=id;}}
 const t=2*(x+512*z);near[t]=k0;near[t+1]=k1;
}writeFileSync(new URL('neighbours.rg',root),near);
const m={license:'MIT',origin:'Procedural convective columns with entrained boundary billows',size:[W,H,W],periodMetres:P,bottomMetres:Y0,verticalStepMetres:DY,distanceRangeMetres:[-BAND,MAX],bytes:out.length,sha256:createHash('sha256').update(out).digest('hex')};writeFileSync(new URL('cumulus.json',root),JSON.stringify(m,null,2)+'\n');console.log(m);
