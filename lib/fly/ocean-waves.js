import { Vector4 } from 'three';
import { SWELL_GLSL, advanceSwell, sampleSwell, swellDrift, swellState } from './ocean-swell.js';
import { GRID_SIZE } from './water-grid.js';
import { isMobileGraphicsClass } from './device-class.js';

// Two directional gravity-wave bands in a periodic, locally metric frame.
// Each octave covers the compass independently. Wind changes redistribute
// energy between fixed modes, never rotate a wave under the camera.
const TAU=2*Math.PI, PERIOD=4096;
const groups=isMobileGraphicsClass()? 3 : 4;
const modes=Array.from({length:groups*4},(_,i)=>{
  const swell=i%4<2;
  const index=(i>>2)*2+(i&1);
  const wavelength=swell ? 14*Math.pow(3.5,index/(groups*2-1)) : 3+6*((index*.56984029+.11)%1);
  const angle=i*2.39996323;
  const kx=TAU*Math.round(PERIOD*Math.cos(angle)/wavelength)/PERIOD;
  const kz=TAU*Math.round(PERIOD*Math.sin(angle)/wavelength)/PERIOD;
  const k=Math.hypot(kx,kz);
  return {kx,kz,k,omega:Math.sqrt(9.81*k),phase:(i*17.13+i*i*.79)%TAU,
    weight:0,amplitude:0};
});
// x and y are the live slope fractions. z enables the two Blender fields
// only after the packed data is resident. w is the sheltered-water blend.
export const oceanUniforms={
  uWaveBands:{value:new Vector4(.022,.05,0,0)},
  uSwellDrift:{value:swellDrift},uSwellState:{value:swellState},
  uGustDrift:{value:new Vector4(0,0,0,0)},uWaterFetch:{value:new Vector4()},
};
export const surfaceCurrent={x:0,z:0};
for(let i=0;i<groups;i++){
  oceanUniforms['uWavePhase'+i]={value:new Vector4()};
  oceanUniforms['uWaveAmplitude'+i]={value:new Vector4()};
}

// Estimate the available fetch along three upwind rays through the same
// classification as the aircraft. A missing tile says nothing about land.
export function waterShelter(x,z,k,wind,waterAt,previous) {
  if (waterAt(x,z)!==true) return previous;
  let shelter=0;
  for(let ray=-1;ray<=1;ray++){
    const dx=k*(wind.x-.42*ray*wind.y), dz=k*(wind.y+.42*ray*wind.x);
    for(let r=96;r<=3072;r*=2) {
      const wet=waterAt(x-dx*r,z-dz*r);
      if(wet==null)return previous;
      if(!wet){
        shelter+=1/(1+(r/1750)**2);
        break;
      }
    }
  }
  return shelter/3;
}

// Normalise each band to its share of wind-driven mean squared slope.
let lastX,lastZ,lastSpeed,lastShelter,lastFields;
export function advanceOcean(dt,wind,shelter=0,exposure=1) {
  const bands=oceanUniforms.uWaveBands.value;
  bands.w+=(shelter-bands.w)*(1-Math.exp(-dt/2.2));
  if(Math.abs(shelter-bands.w)<.0001)bands.w=shelter;
  // Approximate wind-driven surface drift. This is a local estimate,
  // not a tide prediction or a live ocean observation.
  const speed=Math.min(.45,.02*wind.z)*(1-.7*bands.w);
  const follow=1-Math.exp(-dt/3);
  surfaceCurrent.x+=(wind.x*speed-surfaceCurrent.x)*follow;
  surfaceCurrent.z+=(wind.y*speed-surfaceCurrent.z)*follow;
  const gust=oceanUniforms.uGustDrift.value;
  gust.x=(gust.x-dt*wind.x*wind.z+4096)%4096;
  gust.y=(gust.y-dt*wind.y*wind.z+4096)%4096;
  gust.z=(gust.z-dt*surfaceCurrent.x+4096)%4096;
  gust.w=(gust.w-dt*surfaceCurrent.z+4096)%4096;
  if(bands.z>.5)advanceSwell(dt,wind,exposure,surfaceCurrent.x,surfaceCurrent.z);
  if(wind.x!==lastX || wind.y!==lastZ || wind.z!==lastSpeed || bands.w!==lastShelter || bands.z!==lastFields){
    lastFields=bands.z;
    lastShelter=bands.w;
    // Change energy, never wave numbers. Long swell dies in the lee
    // while the shorter wind sea retains the bulk of its energy.
    bands.x=.022*(1-.92*bands.w)**2*(bands.z>.5?.28:1);
    bands.y=.05*(1-.28*bands.w);
    let swell=0,chop=0;
    for(let i=0;i<modes.length;i++){
      const m=modes[i], alignment=Math.max(0,(m.kx*wind.x+m.kz*wind.y)/m.k);
      m.weight=.08+alignment*alignment;
      if(i%4<2)swell+=m.weight*m.weight;
      else chop+=m.weight*m.weight;
    }
    const variance=.003+.00512*Math.min(30,wind.z);
    for(let i=0;i<modes.length;i++){
      const m=modes[i], norm=i%4<2?swell:chop;
      m.amplitude=m.weight*Math.sqrt(2*(i%4<2?bands.x:bands.y)*variance/norm)/m.k;
      oceanUniforms['uWaveAmplitude'+(i>>2)].value.setComponent(i%4,m.amplitude);
    }
    lastX=wind.x; lastZ=wind.y; lastSpeed=wind.z;
  }
  for(let i=0;i<modes.length;i++){
    const m=modes[i];
    m.rate=m.omega+m.kx*surfaceCurrent.x+m.kz*surfaceCurrent.z;
    m.phase=(m.phase-m.rate*dt+TAU)%TAU;
    oceanUniforms['uWavePhase'+(i>>2)].value.setComponent(i%4,m.phase);
  }
}

// Same surface the shader sees at full resolution, excluding the sub-metre
// normal detail. Height is relative to the local mapped mean water level.
export function sampleOcean(x,z,out) {
  let height=0, velocity=0, dx=0, dz=0;
  for(let i=0;i<modes.length;i++){
    const m=modes[i], phase=x*m.kx+z*m.kz+m.phase;
    const slope=m.amplitude*Math.cos(phase);
    height+=m.amplitude*Math.sin(phase);
    velocity-=(m.rate ?? m.omega)*slope;
    dx+=slope*m.kx; dz+=slope*m.kz;
  }
  out.height=height; out.velocity=velocity; out.dx=dx; out.dz=dz;
  out.currentX=surfaceCurrent.x; out.currentZ=surfaceCurrent.z;
  if(oceanUniforms.uWaveBands.value.z>.5)sampleSwell(x,z,out,surfaceCurrent.x,surfaceCurrent.z);
  out.swellHeight=out.height-height;
  return out;
}

function waveGroup(i, heightOnly=false) {
  const part=modes.slice(4*i,4*i+4);
  const vec=key=>'vec4('+part.map(m=>m[key].toFixed(10)).join(',')+')';
  return `{
    const vec4 kx=${vec('kx')}, kz=${vec('kz')};
    vec4 phase=kx*p.x+kz*p.y+uWavePhase${i};
    ${heightOnly?`height+=dot(uWaveAmplitude${i},sin(phase));`:`vec4 amplitude=uWaveAmplitude${i}*r.xxyy;
    vec4 height=amplitude*sin(phase);
    vec4 grad=amplitude*cos(phase);
    s.height+=dot(height,vec4(1.));
    s.slope-=vec2(dot(grad,kx),dot(grad,kz));
    compression+=dot(height,${vec('k')});`}
  }`;
}

export const OCEAN_GLSL=`
uniform vec4 uWaveBands,uGustDrift,uWaterFetch;
#ifdef OCEAN_FIELD_TOP
// Four independently padded mip levels. The sea shares a single atlas
// with land, so implicit mip selection would filter across material pages.
vec4 oceanField(vec2 uv,float page,float level){
 float n=64.*exp2(-level);
 float x=128.-2.*n+2.*level;
 vec2 texel=vec2(${GRID_SIZE}.+page+x+1.,OCEAN_FIELD_TOP+1.)+fract(uv)*n;
 return textureLod(uEarthAppearance,texel/vec2(textureSize(uEarthAppearance,0)),0.);
}
vec4 oceanDetail(vec2 p,mat2 basis,vec2 drift,float page,float pixelM,out float energy){
 float cells=length(basis[0]);
 float footprint=pixelM*cells;
 if(footprint>=10.){energy=0.;return vec4(0.);}
 float lod=clamp(log2(max(1.,footprint)),0.,3.);
 float lo=floor(lod),f=lod-lo;
 vec2 uv=(basis*p+drift)/64.;
 vec4 field=oceanField(uv,page,lo);
 if(f>.001)field=mix(field,oceanField(uv,page,min(3.,lo+1.)),f);
 // Measured variance remaining after each linear box filter.
 float fade=1.-smoothstep(5.,10.,footprint);
 energy=fade*fade*mix(mix(1.,.745,min(1.,lod)),mix(.36,.065,max(0.,lod-2.)),clamp(lod-1.,0.,1.));
 vec2 grad=(field.xy*255.-128.)/44.;
 vec2 slope=vec2(dot(basis[0],grad),dot(basis[1],grad))/cells;
 return vec4(slope,(field.z*255.-128.)/32.,field.w)*fade;
}
#endif
${SWELL_GLSL}
${Array.from({length:groups},(_,i)=>`uniform vec4 uWavePhase${i},uWaveAmplitude${i};`).join('\n')}
float oceanElevation(vec2 metres){
 vec2 p=mod(metres,4096.);
 float height=0.;
 ${Array.from({length:groups},(_,i)=>waveGroup(i,true)).join('\n')}
 return height;
}
SeaSample seaWithSwell(vec2 metres,float time,float pixelM,vec4 swell){
 vec2 p=mod(metres,4096.);
 vec4 r=vec4(1.-smoothstep(vec2(1.4,.21),vec2(6.,1.25),vec2(pixelM)),0.,0.);
 SeaSample s;
 s.height=0.; s.slope=vec2(0.);
 float compression=0.;
 if(r.x>0.){
  ${Array.from({length:groups},(_,i)=>waveGroup(i)).join('\n')}
 }
 // The converging faces of long waves carry shorter ripples and break
 // first. Filter detail into the lighting lobe as it leaves the pixel.
 float total=seaSlopeVariance();
 float crest=compression*inversesqrt(max(.00001,total*(uWaveBands.x+uWaveBands.y)));
 vec3 gust=seaNoise((p+uGustDrift.xy)/512.,8.);
 vec3 seaWind=seaNoise((p+uGustDrift.xy)/128.,32.);
 s.rough=clamp(.95+.10*crest+1.46*gust.x+.87*seaWind.x+.28*swell.w,.32,1.87);
 vec2 crestUV=p+uGustDrift.zw+(s.slope+swell.xy)*2.4;
 float detail, fine, lace;
 #ifdef OCEAN_FIELD_TOP
 if(uWaveBands.z>.5) {
   // Independent wave trains with integer periods in the 4096 m frame.
   // Short crests ride on the converging faces of the longer wind sea.
   // Slowly varying gust gradients break up the repeat of the longest
   // baked wave train without changing the physical swell coordinates.
   crestUV+=10.*gust.yz+3.5*seaWind.yz;
   vec4 windSea=oceanDetail(crestUV,mat2(2.,.375,-.375,2.),uSeaDriftB.xy,0.,pixelM,r.z);
   float intermediate;
   float fade=1.-smoothstep(.75,2.,pixelM);
   windSea*=fade;
   r.z*=fade*fade;
   vec2 waveUV=crestUV+windSea.xy*.14;
   vec4 wave=oceanDetail(waveUV,mat2(3.9375,-1.75,1.75,3.9375),uSeaDriftC,0.,pixelM,intermediate);
   vec4 chop=oceanDetail(waveUV+wave.xy*.06,mat2(7.,-4.,4.,7.),uSeaDriftB.zw,128.,pixelM,r.w);
   // Wind-driven intermediate facets break up the sun path after the
   // short ripples become smaller than a pixel. Use the moving gust phase.
   float windEnergy;
   vec4 facets=oceanDetail(p+gust.yz*14.+seaWind.yz*4.,mat2(.4375,.15625,-.15625,.4375),
     mat2(.4375,.15625,-.15625,.4375)*uGustDrift.xy,128.,pixelM,windEnergy);
   // Filtered wind ripples break up the regular wave fronts at distance.
   float broken;
   vec3 rip=seaBand(crestUV,32.,mat2(3.,-1.,1.,3.),uGustDrift.xy/32.,pixelM,broken);
   s.slope+=sqrt(total*s.rough)*(.42*windSea.xy+.37*wave.xy+.26*chop.xy+.31*facets.xy+.32*rip.yz);
   detail=windSea.z*.82+facets.z*.54;
   fine=mix(chop.z,wave.z,.45);
   lace=.31*windSea.w+.28*wave.w+.18*chop.w+.23*facets.w;
   r.z=.1764*r.z+.1369*intermediate+.0961*windEnergy+.1024*SEA_UNIT_SLOPE*broken*broken;
   r.w*=.0676;
 } else
 #endif
 {
   vec3 ripple=seaBand(crestUV,8.,mat2(5,3,-3,5),uSeaDriftB.xy,pixelM,r.z);
   vec3 capillary=seaBand(crestUV,2.,mat2(4,-3,3,4),uSeaDriftB.zw,pixelM,r.w);
   vec2 amp=sqrt(SEA_SHARE.zw*total*s.rough/SEA_UNIT_SLOPE);
   s.slope+=ripple.yz*amp.x+capillary.yz*amp.y;
   detail=ripple.x/.216; fine=capillary.x/.216;
   lace=clamp(.22+.18*detail+.1*fine,0.,1.);
   r.zw=SEA_SHARE.zw*r.zw*r.zw;
 }
 s.height+=swell.z;
 s.slope+=swell.xy;
 float swellEnergy=.00077*uSwellState.x*uSwellState.x*(1.-smoothstep(6.,39.,pixelM));
 s.unresolved=max(.04*total,total*(s.rough*(1.-r.z-r.w)-dot(uWaveBands.xy,r.xy*r.xy))-swellEnergy);
 s.crest=.52*crest+.72*detail+.62*swell.w;
 s.crestResolved=max(r.y,1.-smoothstep(.8,3.,pixelM));
 s.fine=fine;
 s.lace=lace;
 return s;
}
SeaSample seaSample(vec2 metres,float time,float pixelM){
 return seaWithSwell(metres,time,pixelM,offshoreSwell(metres,pixelM));
}
`;
