// True-metre roof profiles. The cap replaces the existing flat cap, keeping
// the surveyed ridge height. An unsound offset falls back to the original
// triangulation, never to a convex hull over a courtyard or an alley.
import earcut from 'earcut';

export const ROOF_LIMIT = 18000;
const sq = (x) => x*x;
const dist = (a,b) => Math.hypot(b.x-a.x,b.y-a.y);
const cross = (a,b,c) => (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
function signed(ring) {
  let a=0;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++) a+=ring[j].x*ring[i].y-ring[i].x*ring[j].y;
  return a*.5;
}
function inside(p,ring) {
  let hit=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++) {
    const a=ring[j], b=ring[i];
    if ((a.y>p.y)!==(b.y>p.y) && p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x) hit=!hit;
  }
  return hit;
}
function meet(a,b,c,d) {
  if(Math.min(a.x,b.x)>Math.max(c.x,d.x)||Math.min(c.x,d.x)>Math.max(a.x,b.x)||
    Math.min(a.y,b.y)>Math.max(c.y,d.y)||Math.min(c.y,d.y)>Math.max(a.y,b.y))return false;
  return cross(a,b,c)*cross(a,b,d)<=0 && cross(c,d,a)*cross(c,d,b)<=0;
}
function clean(points) {
  const r=[];
  for(const p of points) if(!r.length||dist(r.at(-1),p)>.001) r.push(p);
  if(r.length>1&&dist(r[0],r.at(-1))<.001)r.pop();
  for(let i=r.length-1;i>=0 && r.length>3;i--){
    if(Math.abs(cross(r[(i+r.length-1)%r.length],r[i],r[(i+1)%r.length]))<1e-6)r.splice(i,1);
  }
  return r;
}

function inset(ring,width,hole) {
  const n=ring.length, sign=Math.sign(signed(ring))*(hole?-1:1), cap=[];
  if(!sign||n<3)return null;
  for(let i=0;i<n;i++) {
    const a=ring[(i+n-1)%n], b=ring[i], c=ring[(i+1)%n];
    const h=dist(a,b), k=dist(b,c);
    if(h<.001||k<.001)return null;
    const x=(b.x-a.x)/h, y=(b.y-a.y)/h, u=(c.x-b.x)/k, v=(c.y-b.y)/k;
    const denom=1+x*u+y*v;
    if (denom<.32) return null;
    cap.push({x:b.x-sign*width*(y+v)/denom,y:b.y+sign*width*(x+u)/denom});
  }
  for(let i=0;i<n;i++) {
    const j=(i+1)%n, a=cap[i], b=cap[j];
    // A short return can turn inside out before the whole polygon collapses.
    if((b.x-a.x)*(ring[j].x-ring[i].x)+(b.y-a.y)*(ring[j].y-ring[i].y)<.07*sq(width))return null;
    if(inside(a,ring)===hole)return null;
    for(let k=0;k<n;k++) {
      const l=(k+1)%n;
      if(meet(a,b,ring[k],ring[l]) || (k!==i && k!==j && l!==i && meet(a,b,cap[k],cap[l])))return null;
    }
  }
  return cap;
}

export function offsetRings(rings,width) {
  const caps=[];
  for(let i=0;i<rings.length;i++) {
    const cap=inset(rings[i],width,i!==0);
    if(!cap)return null;
    if(i){
      if(!inside(cap[0],caps[0]))return null;
      for(const other of caps){
        if(other!==caps[0]&&(inside(cap[0],other)||inside(other[0],cap)))return null;
        for(let a=0;a<cap.length;a++) for(let b=0;b<other.length;b++)
          if(meet(cap[a],cap[(a+1)%cap.length],other[b],other[(b+1)%other.length]))return null;
      }
    }
    caps.push(cap);
  }
  return caps;
}

export function roofProfile(item,style,metres,country,extent,remaining=ROOF_LIMIT) {
  if (remaining<6 || item.elevated || item.polys.length!==1 || item.h<4.8 || item.h>35 ||
      style.family>=3&&style.family!==6 || style.roofRise===0 && country!=='FRA')return null;
  const poly=item.polys[0];
  if(poly.outer.length>38||poly.holes.length>3)return null;
  const pitched=style.family===0 || style.family===6;
  const oldTown=style.region==='europe'||style.region==='mediterranean';
  const seed=style.seed;
  if(!pitched && (!oldTown || seed%11===0))return null;
  const rings=[poly.outer,...poly.holes].map(clean);
  const count=rings.reduce((n,r)=>n+r.length,0);
  if(count>40 || count*2>remaining || rings.some(r=>r.length<3))return null;
  // Never put a false ridge on a tile cut or a roof shared by a mapped part.
  if (rings[0].some(p=>p.x<=0||p.y<=0||p.x>=extent||p.y>=extent))return null;
  let longest=0,edgeIndex=0,perimeter=0;
  const outer=rings[0];
  for(let i=0;i<outer.length;i++){
    const d=dist(outer[i],outer[(i+1)%outer.length]);
    perimeter+=d;
    if(d>longest){longest=d;edgeIndex=i;}
  }
  const area=Math.abs(signed(outer))*metres*metres;
  if(area<40 || area>(pitched?660:3100)||perimeter===0)return null;
  const scale=area/(perimeter*metres);
  const rise=Math.min(item.h*.265, (pitched?2.65:3.2)*(.78+(seed%7)*.045),scale*.91);
  if(rise<.85)return null;
  let run=Math.min(scale*(pitched?1.02:.53),pitched?3.9:1.85);
  let caps=offsetRings(rings,run/metres);
  // A narrow wing on a courtyard block can require a steeper slope. Retry
  // once, keeping all the same containment and intersection tests.
  if(!caps && !pitched && run>1.35) {
    run*=.55;
    caps=offsetRings(rings,run/metres);
  }
  if(!caps)return null;
  const xy=[], holes=[];
  for(const ring of caps) {
    if(xy.length)holes.push(xy.length/2);
    for(const p of ring)xy.push(p.x,p.y);
  }
  const triangles=earcut(xy,holes);
  if(triangles.length!==3*(count+2*holes.length-2))return null;
  const start=outer[edgeIndex], end=outer[(edgeIndex+1)%outer.length];
  const ux=(end.x-start.x)/longest, uy=(end.y-start.y)/longest;
  return {rings,caps,triangles,xy,rise,run,edgeIndex,ux,uy,start,seed,oldTown,pitched,
    cost:count*2,slate:country==='FRA'||(style.region==='europe' && seed%4!==0)};
}

// Assign roof-only UVs AFTER the ordinary neutral vertex write. The explicit
// non-wall style byte still excludes all windows, including the night pass.
function topVertex(mesh,push,p,y,col,u,v) {
  const a=push(p.x,p.y,y,col);
  mesh.uv[2*a]=.5+u/26.4;mesh.uv[2*a+1]=v/27.2;
  return a;
}
function quad(mesh,a,b,c,d) { mesh.idx.push(a,c,b,a,d,c); }

export function emitDistrictRoof(mesh,push,plan,top,col,metres) {
  const {xy,triangles,rings,caps,rise,run,start,ux,uy,seed,slate}=plan;
  // Zinc, slate and terracotta keep a share of the local photographic colour.
  const pigment=slate?[.119,.147,.181]:plan.oldTown?[.285,.112,.062]:[.117,.121,.124];
  const base=col.map((x,i)=>x*.33+pigment[i]*(.53+(seed%6)*.051));
  const face=base.map(x=>x*.76);
  const begin=mesh.vtx;
  for(let i=0;i<xy.length;i+=2) {
    const x=xy[i]-start.x,y=xy[i+1]-start.y;
    topVertex(mesh,push,{x:xy[i],y:xy[i+1]},top,base,(x*ux+y*uy)*metres,(y*ux-x*uy)*metres);
  }
  for(let j=0;j<triangles.length;j+=3) mesh.idx.push(begin+triangles[j],begin+triangles[j+2],begin+triangles[j+1]);
  for(let r=0;r<rings.length;r++){
    const ring=rings[r],cap=caps[r];
    for(let i=0;i<ring.length;i++) {
      const j=(i+1)%ring.length,a=ring[i],b=ring[j],c=cap[j],d=cap[i];
      const length=dist(a,b),u=(b.x-a.x)/length,v=(b.y-a.y)/length;
      const along=p=>((p.x-a.x)*u+(p.y-a.y)*v)*metres;
      const slope=Math.hypot(rise,run);
      const ab=topVertex(mesh,push,a,top-rise,face,0,0);
      const bb=topVertex(mesh,push,b,top-rise,face,length*metres,0);
      const cc=topVertex(mesh,push,c,top,base,along(c),slope);
      const dd=topVertex(mesh,push,d,top,base,along(d),slope);
      if((signed(ring)>0)===(r===0))quad(mesh,ab,bb,cc,dd);
      else quad(mesh,bb,ab,dd,cc);
    }
  }
}

// Short projecting dormers sunk into the slope. Append to the existing fine
// index range so auxiliary passes need only the primary roof silhouette.
export function dressDistrictRoof(mesh,push,plan,top,metres,allowance) {
  if(plan.pitched||plan.rise<1.52||!plan.oldTown||allowance<6)return 0;
  const ring=plan.rings[0],cap=plan.caps[0],sgn=Math.sign(signed(ring));
  const lead=plan.edgeIndex;
  let total=0;
  for(let i=0;i<ring.length && total<Math.min(36,allowance);i++) {
    const k=(lead+i)%ring.length,j=(k+1)%ring.length;
    const a=ring[k],b=ring[j],len=dist(a,b),ux=(b.x-a.x)/len,uy=(b.y-a.y)/len;
    if(len*metres<9)continue;
    const along=p=>((p.x-a.x)*ux+(p.y-a.y)*uy)*metres;
    const start=Math.max(0,along(cap[k]))+.96,end=Math.min(len*metres,along(cap[j]))-.96;
    const n=Math.min(5,Math.floor((end-start)/3.7));
    for(let m=0;m<n && total+6<=Math.min(36,allowance);m++) {
      const at=start+(end-start)*(m+.5)/n;
      const pt=(d,r,z,c)=>push(a.x+((at+d)*ux-sgn*r*uy)/metres,a.y+((at+d)*uy+sgn*r*ux)/metres,z,c);
      const bottom=top-plan.rise*.89,y=top-plan.rise*.18,front=plan.run*.19,back=plan.run*.86;
      const dark=[.032,.051,.064],side=[.15,.164,.175],cover=[.243,.262,.279];
      const left=pt(-.61,front,bottom,dark),right=pt(.61,front,bottom,dark);
      const tl=pt(-.61,front,y,dark),tr=pt(.61,front,y,dark);
      quad(mesh,left,right,tr,tl);
      const bl=pt(-.61,back,y,side),br=pt(.61,back,y,side);
      mesh.idx.push(left,tl,bl,right,br,tr);
      quad(mesh,pt(-.74,front-.09,y+.06,cover),pt(.74,front-.09,y+.06,cover),pt(.74,back,y+.06,cover),pt(-.74,back,y+.06,cover));
      total+=6;
    }
  }
  return total;
}
