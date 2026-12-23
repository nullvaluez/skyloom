import { Vector4 } from 'three';

// The Blender fields store crest height in standard deviations. At a
// coarser scale they describe two intersecting wave trains. Integer bases
// keep the same wrap as the transported 4096 m terrain frame.
const K=2*Math.PI/4096;
const trains=[
  {a:5,b:1,page:0,rms:.36,gradient:.753,speed:11.8},
  {a:8,b:-3,page:128,rms:.22,gradient:.585,speed:9.6},
];
export const swellDrift=new Vector4(0,0,0,0);
export const swellState=new Vector4();
let fields;

export function bindSwell(bytes) {
  fields=bytes;
  swellState.x=0;
}

// Open swell can arrive from a different direction than the local wind.
// Count clear sea horizons independently of the upwind roughness test.
export function seaExposure(x,z,k,waterAt,previous){
  if(waterAt(x,z)!==true)return previous;
  let clear=0,unknown=0;
  for(let i=0;i<12;i++){
    const angle=i*Math.PI/6;
    const dx=k*Math.cos(angle),dz=k*Math.sin(angle);
    for(let r=200;r<=12000;r+=200){
      const wet=waterAt(x+dx*r,z+dz*r);
      if(wet==null){unknown++;break;}
      if(!wet)break;
      if(r===12000)clear++;
    }
  }
  // Hold the previous result only if the missing rays can change it.
  if(unknown && clear<6 && clear+unknown>3)return previous;
  const t=Math.max(0,Math.min(1,(clear/12-.3)/.2));
  return t*t*(3-2*t);
}

export function advanceSwell(dt,wind,exposure,currentX,currentZ) {
  if(!fields)return;
  const target=exposure*Math.min(2,Math.sqrt((.003+.00512*wind.z)/.0286));
  swellState.x+=(target-swellState.x)*(1-Math.exp(-dt/2.2));
  swellState.y=(swellState.y+dt*.032)%(2*Math.PI);
  swellState.z=(swellState.z-dt*.021)%(2*Math.PI);
  for(let i=0;i<2;i++){
    const {a,b,speed}=trains[i], j=2*i;
    const dx=(speed*Math.hypot(a,b)+a*currentX-b*currentZ)/64;
    const dz=(b*currentX+a*currentZ)/64;
    swellDrift.setComponent(j,(swellDrift.getComponent(j)-dt*dx+64)%64);
    swellDrift.setComponent(j+1,(swellDrift.getComponent(j+1)-dt*dz+64)%64);
  }
}

function bilerp(i,x,z){
  const a=fields[i]*(1-x)+fields[i+4]*x;
  const b=fields[i+1024]*(1-x)+fields[i+1028]*x;
  return a*(1-z)+b*z;
}

// Match textureLod at the padded texel centres. Differentiate bilinear
// height for vertical velocity, including the slow phase modulation.
export function sampleSwell(x,z,out,currentX,currentZ) {
  if(!fields || !swellState.x)return;
  const u=K*(6*x+3*z)+swellState.y, v=K*(5*z-4*x)+swellState.z;
  const px=x+14*Math.sin(u),pz=z+14*Math.sin(v);
  const vx=14*.032*Math.cos(u)-currentX, vz=-14*.021*Math.cos(v)-currentZ;
  for(let j=0;j<2;j++){
    const {a,b,rms,page,gradient,speed}=trains[j];
    const tx=(a*px-b*pz)/64+swellDrift.getComponent(2*j)-.5;
    const tz=(b*px+a*pz)/64+swellDrift.getComponent(2*j+1)-.5;
    const ix=Math.floor(tx),iz=Math.floor(tz),fx=tx-ix,fz=tz-iz;
    const i=4*(256*((iz&63)+1)+page+(ix&63)+1);
    const scale=swellState.x*rms;
    out.height+=(bilerp(i+2,fx,fz)-128)*scale/32;
    const gx=(bilerp(i,fx,fz)-128)*scale*gradient/(44*64);
    const gz=(bilerp(i+1,fx,fz)-128)*scale*gradient/(44*64);
    out.dx-=a*gx+b*gz;
    out.dz-=a*gz-b*gx;
    const du=bilerp(i+2,1,fz)-bilerp(i+2,0,fz);
    const dv=bilerp(i+2,fx,1)-bilerp(i+2,fx,0);
    out.velocity+=scale*(du*(a*vx-b*vz-speed*Math.hypot(a,b))+dv*(b*vx+a*vz))/(32*64);
  }
}

export const SWELL_GLSL=`
uniform vec4 uSwellDrift,uSwellState;
vec4 offshoreSwell(vec2 metres,float pixelM){
 vec4 s=vec4(0.);
 #ifdef OCEAN_FIELD_TOP
 if(uSwellState.x>.0001 && pixelM<42.){
   vec2 p=mod(metres,4096.);
   p+=14.*sin(mat2(6.,-4.,3.,5.)*p*${K}+uSwellState.yz);
   ${trains.map(({a,b,page,rms,gradient},j)=>`{
     const mat2 basis=mat2(${a}.,${b}.,${-b}.,${a}.)/64.;
     vec2 uv=(basis*p+uSwellDrift.${j===0?'xy':'zw'})/64.;
     vec4 w=oceanField(uv,${page}.,0.);
     float strength=uSwellState.x*(1.-smoothstep(${j?6:11}.,${j?28:42}.,pixelM));
     vec2 g=(w.xy*255.-128.)*(${rms*gradient}/44.);
     s.xy+=strength*vec2(dot(basis[0],g),dot(basis[1],g));
     s.z+=strength*(w.z*255.-128.)*(${rms}/32.);
     s.w+=strength*(w.w-.24);
   }`).join('\n')}
 }
 #endif
 return s;
}
`;
