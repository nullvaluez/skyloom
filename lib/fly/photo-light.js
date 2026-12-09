// All values are linear RGB in the atmosphere LUT's unit-sun convention.
// E is irradiance, L is radiance. A diffuse surface sends E * albedo / pi
// back into the scene. The analytic sun disk is excluded from the sky integral.
import {Vector3} from 'three';
import {lookupTransmittance, skyRadiance, sunVisibility} from './atmosphere/model.js';

export {PHOTO_MEDIUM} from './atmosphere/photo-medium.js';
export const PHOTO_LIGHT_UNIFORMS={
  uPhotoAirframeSunRatio:{value:new Vector3(1,1,1)},
  uPhotoGroundExitance:{value:new Vector3(.1,.1,.1)},
};
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const Y=c=>.2126*c[0]+.7152*c[1]+.0722*c[2];
const PI=Math.PI;
// Equal-area samples in projected solid angle. Each point covers the same
// fraction of the cosine-weighted hemisphere. Rotate alternate rings to
// avoid interpreting the strong Mie peak along a single azimuth as a ring.
export function diffuseSky(p,trans,ms,h,muS,illum){
  const out=[0,0,0], sample=[0,0,0], rings=3, az=8;
  for(let j=0;j<rings;j++)for(let k=0;k<az;k++){
    const mu=Math.sqrt((j+.5)/rings);
    const phi=2*PI*(k+.25+.5*(j&1))/az;
    skyRadiance(p,trans,ms,h,mu,Math.cos(phi),muS,20,sample);
    for(let i=0;i<3;i++)out[i]+=sample[i]*(PI*illum/(rings*az));
  }
  return out;
}
export function directBeam(p,trans,h,muS,illum){
  const t=lookupTransmittance(p,trans,h,muS);
  const k=sunVisibility(p,h,muS)*illum;
  return t.map(v=>v*k);
}
export function exposureForLight(beam,sky,muS,highlight=0){
  // An incident meter with a hemispherical diffuser. Direct light is
  // projected onto a forward/up-facing subject; it still registers a low sun.
  const irradiance=Y(sky)+Y(beam)*(.48+.32*Math.max(muS,0))+highlight;
  return clamp(Math.log2(2.96/Math.max(.035,irradiance)), -1.65,2.15);
}
export function highlightMeter(camera,sun,beam,cover){
  if(!camera?.matrixWorld)return 0;
  const dir=camera.matrixWorld.elements;
  const theta=Math.acos(clamp((-dir[8]*sun[0]-dir[9]*sun[1]-dir[10]*sun[2])/Math.max(.001,Math.hypot(dir[8],dir[9],dir[10])),-1,1));
  const half=clamp((camera.fov??54)*PI/360,.052,1.20), wide=Math.atan(Math.tan(half)*clamp(camera.aspect??1.777,.4,3.5));
  const angle=Math.sqrt(half*wide), omega=4*Math.asin(Math.sin(half)*Math.sin(wide));
  // Incident solar flux in the lens' solid angle. A soft angular mask makes
  // this broad highlight meter continuous as the horizon rotates past the sun.
  const edge=clamp((theta-.50*angle)/(1.24*angle),0,1);
  const weight=1-edge*edge*(3-2*edge);
  // The beam is already integrated over the Sun's solid angle. Dividing
  // once by the lens solid angle gives its mean incident radiance. A second
  // gain here made the real waterfront lose a stop of shadow detail.
  return Y(beam)*weight*(1-.75*cover)/Math.max(.62,omega);
}
export function adaptStops(previous,target,dt){
  if(!Number.isFinite(previous))return target;
  return previous+(target-previous)*(-Math.expm1(-clamp(dt,0,.25)/(target<previous?.78:2.4)));
}
const caches=new WeakMap();
function atAltitude(c,name,h,s,illum){
  let cache=caches.get(c);if(!cache){cache={};caches.set(c,cache);}
  let q=cache[name];
  if(!q||Math.abs(h-q.h)>.045||Math.abs(s-q.s)>.001){
    q=cache[name]={h,s,sky:diffuseSky(c.p,c.trans,c.ms,h,s,illum),beam:directBeam(c.p,c.trans,h,s,illum)};
  }return q;
}
export function applyPhotoLight(e,r,c,h,illum,dt,warp){
  const ground=clamp((r.cinemaGeography?.groundVisualM??0)*.001,.001,80);
  const s=e.sunDir[1], g=atAltitude(c,'ground',ground,s,illum);
  const at=Math.abs(h-ground)<.045?g:atAltitude(c,'air',h,s,illum);
  const info=r.photoLighting??(r.photoLighting={});
  // The cloud marcher applies actual local solar transmittance to receivers.
  // Only unresolved fog attenuates the primary beam globally. This avoids
  // imposing a second cloud shadow under perfectly clear holes.
  const fog=clamp(e.fog,0,1);
  const beamT=Math.exp(-1.6*fog/Math.max(.28,s));
  const aboveFog=Math.exp(-Math.max(0,h-ground)/.48);
  const maxBeam=Math.max(...g.beam);
  const solar=s>=Math.sin(-4*PI/180);
  const cover=clamp(e.overcast,0,1);
  // Under a covered sky some intercepted direct energy returns as diffuse
  // light. The fraction cannot exceed the intercepted horizontal flux.
  // The upper cloud surface sees the open sky and gets direct light separately.
  const scattered=.33*cover*Math.max(0,s);
  const groundSky=g.sky.map((v,i)=>v*(1-.42*cover)+scattered*g.beam[i]);
  const groundE=groundSky.map((v,i)=>v+g.beam[i]*Math.max(s,0)*beamT*(1-.76*cover));
  const groundL=PHOTO_LIGHT_UNIFORMS.uPhotoGroundExitance.value.fromArray(groundE).multiplyScalar(1/PI);
  const albedo=r.cinemaIBL?.groundAlbedo??[.14,.14,.14];
  const bounce=groundE.map((v,i)=>Math.max(0,v/PI*albedo[i]));
  PHOTO_LIGHT_UNIFORMS.uPhotoAirframeSunRatio.value.set(...g.beam.map((v,i)=>
    solar&&v>.012?clamp(at.beam[i]/v*Math.exp(-1.6*fog*aboveFog/Math.max(.28,s))/beamT,.25,8):1));
  if(solar){
    e.sun=maxBeam*beamT*e.keyGain;
    if(maxBeam>1e-7)for(let i=0;i<3;i++)e.keyColor[i]=g.beam[i]/maxBeam;
  }
  const daylight=clamp((s+.075)/.11,0,1);
  for(let i=0;i<3;i++){
    e.cloudUpper[i]+=(at.sky[i]/PI-e.cloudUpper[i])*daylight;
    e.cloudLower[i]+=(bounce[i]-e.cloudLower[i])*daylight;
    e.fillColor[i]+=(groundSky[i]-e.fillColor[i])*daylight;
    e.groundColor[i]+=(PI*bounce[i]-e.groundColor[i])*daylight;
  }
  // If PMREM has not finished baking yet, Three's hemisphere can supply
  // diffuse irradiance. Once available, the probe itself supplies this energy.
  const skyReady=!!r.cinemaIBL?.width;
  e.fill+=( (skyReady?0:1)-e.fill)*daylight;
  e.environment+=(1-e.environment)*daylight;
  const highlight=highlightMeter(r.camera,e.sunDir,at.beam,cover);
  const target=e.exposureStops+(exposureForLight(at.beam,groundSky,s,highlight)-e.exposureStops)*daylight;
  const snap=info.warp!==warp||!Number.isFinite(info.stops);
  info.stops=adaptStops(snap?NaN:info.stops,target,dt);info.warp=warp;
  e.exposureStops=info.stops;e.exposure=2**info.stops;
  e.bloomIntensity+=(.12-e.bloomIntensity)*daylight;
  e.bloomThreshold+=(2.35-e.bloomThreshold)*daylight;
  Object.assign(info,{enabled:true,exposure:e.exposure,targetStops:target,solarElevationDeg:Math.asin(s)*180/PI,
    groundHeightKm:ground,eyeHeightKm:h,groundBeam:g.beam,eyeBeam:at.beam,groundSkyIrradiance:groundSky,
    eyeSkyIrradiance:at.sky,groundExitance:groundL.toArray(),groundAlbedo:albedo,groundRadiance:bounce,
    beamFogT:beamT,cloudCover:cover,hemisphereFill:e.fill,environmentIntensity:e.environment,highlightMeter:highlight});
  return bounce;
}
