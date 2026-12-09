import {DataTexture,LinearFilter,RGBAFormat,RepeatWrapping,UnsignedByteType} from 'three';
const W=128,H=48,PI=Math.PI,TAU=2*PI,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const sin=Array.from({length:W},(_,i)=>Math.sin((i+.5)*TAU/W-PI));
const cos=Array.from({length:W},(_,i)=>Math.cos((i+.5)*TAU/W-PI));
const rayY=Array.from({length:H},(_,i)=>Math.sin(((i+.5)/H-.5)*PI)),flat=rayY.map(y=>Math.sqrt(1-y*y));
export const PHOTO_CITY_GLSL=`
uniform sampler2D uPhotoCityProbe;
vec3 photoCityEnvironment(vec3 ray,vec3 background){
 vec2 uv=vec2(atan(ray.x,ray.z)/6.283185307+.5,asin(clamp(ray.y,-1.,1.))/3.141592654+.5);
 vec4 city=texture2D(uPhotoCityProbe,uv);
 // Stored with premultiplied coverage so bilinear samples on a rooftop or
 // a narrow gap cannot introduce a black outline into a curved canopy.
 return background*(1.-city.a)+city.rgb*2.;
}
`;
export function paintCityProbe(data,zbuf,boxes,eye,k,light){
  data.fill(0);zbuf.fill(Infinity);
  let hits=0,seen=0;
  for(const b of boxes){
    const cx=(b.x-eye.x)/k,cz=(b.z-eye.z)/k,hx=b.hx/k,hz=b.hz/k;
    if(!(hx>0&&hz>0)||!Number.isFinite(b.topY)||!(b.topY>b.baseY))continue;
    const ux=b.ux,uz=b.uz,ox=-cx*ux-cz*uz,oz=cx*uz-cz*ux,oy=eye.y-b.baseY,height=b.topY-b.baseY;
    if(Math.abs(ox)<=hx&&Math.abs(oz)<=hz&&oy>=0&&oy<=height)continue;
    const d=Math.hypot(cx,cz),radius=Math.hypot(hx,hz),near=Math.max(1,d-radius),far=d+radius;
    const heading=Math.atan2(cx,cz),arc=d<=radius?PI:Math.asin(Math.min(1,radius/d));
    const low=Math.min(Math.atan2(-oy,near),Math.atan2(-oy,far)),high=Math.max(Math.atan2(height-oy,near),Math.atan2(height-oy,far));
    const y0=clamp(Math.floor((low/PI+.5)*H),0,H-1),y1=clamp(Math.ceil((high/PI+.5)*H),0,H-1);
    const x0=Math.floor(((heading-arc)/TAU+.5)*W),x1=Math.min(x0+W-1,Math.ceil(((heading+arc)/TAU+.5)*W));
    const wall=b.color??[.28,.29,.30],roof=b.roofColor??wall;
    for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++){
      const i=((x%W)+W)%W,at=y*W+i,dx=sin[i]*flat[y],dy=rayY[y],dz=cos[i]*flat[y];
      const ax=dx*ux+dz*uz,az=-dx*uz+dz*ux;
      const ix=1/(Math.abs(ax)<1e-9?1e-9:ax),iy=1/(Math.abs(dy)<1e-9?1e-9:dy),iz=1/(Math.abs(az)<1e-9?1e-9:az);
      const a=(-hx-ox)*ix,c=(hx-ox)*ix,e=-oy*iy,f=(height-oy)*iy,g=(-hz-oz)*iz,j=(hz-oz)*iz;
      const tx=Math.min(a,c),ty=Math.min(e,f),tz=Math.min(g,j),t=Math.max(tx,ty,tz);
      if(t<.5||t>=zbuf[at]||t>Math.min(Math.max(a,c),Math.max(e,f),Math.max(g,j)))continue;
      const nx=t===tx?-Math.sign(ax)*ux:t===tz?Math.sign(az)*uz:0;
      const nz=t===tx?-Math.sign(ax)*uz:t===tz?-Math.sign(az)*ux:0,ny=t===ty?-Math.sign(dy):0;
      const direct=Math.max(0,nx*light.sun[0]+ny*light.sun[1]+nz*light.sun[2])*light.beamT;
      const upper=.5+.5*ny,pigment=ny>.5?roof:wall;
      zbuf[at]=t;
      for(let ch=0;ch<3;ch++){
        const L=pigment[ch]*(direct*light.beam[ch]+upper*light.sky[ch]+(1-upper)*PI*light.bounce[ch])/PI;
        data[4*at+ch]=Math.round(255*clamp(L*.5,0,1));
      }
      if(data[4*at+3]===0)hits++;data[4*at+3]=255;
    }
    seen++;
  }
  return {footprints:seen,angularTexels:hits};
}
export function createCityProbe(){
  const data=new Uint8Array(W*H*4),zbuf=new Float32Array(W*H);
  const texture=new DataTexture(data,W,H,RGBAFormat,UnsignedByteType);
  texture.name='nearby-architecture-radiance';texture.minFilter=texture.magFilter=LinearFilter;texture.wrapS=RepeatWrapping;texture.needsUpdate=true;
  const uniforms={uPhotoCityProbe:{value:texture}},stats={footprints:0,angularTexels:0,revision:0};
  let next=0,lastKey='';
  function update(r,now){
    const eye=r.flight?.pos,engine=r.satBuildings,info=r.photoLighting;
    if(!eye||!info||now<next)return;next=now+2.5;
    const k=r.cinemaGeography?.worldUnitsPerMetre??1,ground=r.cinemaGeography?.groundVisualM??0,agl=eye.y-ground;
    const detailed=engine?.photoReflectionFootprints;
    let boxes=[];
    if(engine&&agl<1150){
      if(detailed)boxes=engine.photoReflectionFootprints(eye.x,eye.z,1300*k,96);
      if(!boxes.length){
        const cs=engine.queryColumns?.(eye.x,eye.z,800*k,170)??[];
        boxes=cs.filter(c=>c.topY>ground+8).map(c=>({x:c.x,z:c.z,baseY:ground,topY:c.topY,hx:c.r*.67,hz:c.r*.67,ux:1,uz:0})).slice(0,64);
      }
    }
    const e=r.cinemaEnvironment;
    const key=boxes.length?[Math.round(eye.x/(k*60)),Math.round(eye.z/(k*60)),Math.round(eye.y/28),boxes.length,
      Math.round((boxes[0]?.x??0)/64),Math.round(e.sunDir[1]*80),Math.round(e.sunDir[0]*80)].join('/'):'empty';
    if(key===lastKey)return;lastKey=key;
    const light={sun:e.keyDir,beam:info.groundBeam,beamT:info.beamFogT,sky:info.groundSkyIrradiance,bounce:info.groundRadiance};
    Object.assign(stats,paintCityProbe(data,zbuf,boxes,eye,k,light),{revision:stats.revision+1,mode:detailed?'mapped footprint bounds':'collision bounds'});
    texture.needsUpdate=true;
  }
  return {uniforms,stats,update,dispose:()=>texture.dispose()};
}
