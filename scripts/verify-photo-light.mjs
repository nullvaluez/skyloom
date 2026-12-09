import assert from 'node:assert/strict';
import {ShaderLib, ShaderChunk} from 'three';
import {CSMShader} from 'three/addons/csm/CSMShader.js';
import {atmosphereParams,createAtmosphereCpu,medium,newMedium,miePhase} from '../lib/fly/atmosphere/model.js';
import {ATMO_TRANSMITTANCE_FRAG,ATMO_MULTISCATTER_FRAG,ATMO_SKYVIEW_FRAG,ATMO_AERIAL_FRAG,photoAtmosphereShader} from '../lib/fly/atmosphere/glsl.js';
import {PerspectiveCamera} from 'three';
import {PHOTO_MEDIUM,diffuseSky,directBeam,exposureForLight,adaptStops,applyPhotoLight,highlightMeter} from '../lib/fly/photo-light.js';
import {photoFinish,patchPhotoAircraft} from '../lib/fly/photo-aircraft.js';
import {geoUV} from '../lib/fly/photo-ground-environment.js';
import {paintCityProbe} from '../lib/fly/photo-city-environment.js';
import {photoDirectionalCalls,shadowBiasForCascade,cascadeSnapDelta} from '../lib/fly/photo-shadows.js';
import {bayDirectionalCalls} from '../lib/fly/bay-roof-shadow.js';
const cpu=createAtmosphereCpu(atmosphereParams(PHOTO_MEDIUM)),{p,trans,ms}=cpu,E=4.96;
const rows=[];
for(const elevation of [1.5,5,22,61]){
  const s=Math.sin(elevation*Math.PI/180),beam=directBeam(p,trans,.001,s,E),up=directBeam(p,trans,8,s,E),sky=diffuseSky(p,trans,ms,.001,s,E);
  assert(beam.every((v,i)=>v>0&&v<=up[i]&&up[i]<=E));
  assert(sky.every(v=>v>=0&&Number.isFinite(v)));
  for(const cover of [0,.65,1]){
    const e={sunDir:[0,s,Math.sqrt(1-s*s)],fog:.1,overcast:cover,sun:1,keyGain:1,keyColor:[1,1,1],
      cloudUpper:[1,1,1],cloudLower:[1,1,1],fillColor:[1,1,1],groundColor:[1,1,1],fill:1,environment:1,exposureStops:0,bloomIntensity:1,bloomThreshold:1};
    const r={cinemaGeography:{groundVisualM:1},cinemaIBL:{width:768,groundAlbedo:[.035,.08,.05]}};
    const reflected=applyPhotoLight(e,r,cpu,8,E,.016,1),d=r.photoLighting;
    assert(e.keyColor.every((x,i)=>Math.abs(x*e.sun-beam[i]*d.beamFogT)<1e-6),'one spectral solar beam');
    assert(reflected.every((x,i)=>Math.abs(x-d.groundExitance[i]*d.groundAlbedo[i])<1e-9),'Lambert lower hemisphere');
    assert(d.groundSkyIrradiance.every((x,i)=>x<=sky[i]+beam[i]*s*cover));
    assert(Math.abs(e.fill-(1-Math.min(1,(s+.075)/.11)))<1e-6,'ready PMREM provides daytime diffuse and fades the legacy night fill');
    assert.equal(e.environment,1);assert.equal(e.exposure,2**d.stops);
  }
  rows.push({elevation,solar:beam,sky,eyeSolar:up,clearMeterStops:exposureForLight(beam,sky,s)});
}
assert(rows[0].solar[0]/rows[0].solar[2]>rows.at(-1).solar[0]/rows.at(-1).solar[2]);
assert(rows[0].clearMeterStops>rows.at(-1).clearMeterStops);
const c=new PerspectiveCamera(54,16/9,1,1000);c.updateMatrixWorld();
// Rectangular lens solid angle from the projected frustum's half-extents.
// The centered solar flux is integrated once, including at a different FOV.
for(const fov of [45,54,80]){
  c.fov=fov;
  const a=Math.tan(fov*Math.PI/360),b=a*c.aspect,omega=4*Math.atan(a*b/Math.sqrt(1+a*a+b*b));
  const y=.2126*2+.7152+.0722*.3;
  assert(Math.abs(highlightMeter(c,[0,0,-1],[2,1,.3],0)-y/Math.max(.62,omega))<1e-10);
}
assert.equal(highlightMeter(c,[1,0,0],[2,1,.3],0),0);
const dry=atmosphereParams({...PHOTO_MEDIUM,boundary:null});
for(const h of [0,.72,2.16,8]){
  const local=medium(p,h,newMedium()),base=medium(dry,h,newMedium());
  assert(Math.abs(local.ext[1]-base.ext[1]-.014*Math.exp(-h/.72))<1e-12);
}
let integral=0;for(let i=0;i<100000;i++){const x=2*(i+.5)/100000-1;
  integral+=(.38*miePhase(x,.84)+.62*miePhase(x,.955))*4*Math.PI/100000;}
assert(Math.abs(integral-1)<.0001);
for(const frag of [ATMO_TRANSMITTANCE_FRAG,ATMO_MULTISCATTER_FRAG,ATMO_SKYVIEW_FRAG,ATMO_AERIAL_FRAG]){
  assert.equal(photoAtmosphereShader(frag,dry),frag);assert(photoAtmosphereShader(frag,p).includes('uAtmoBoundary.z'));
}
const data=new Uint8Array(128*48*4),z=new Float32Array(128*48),eye={x:0,y:30,z:0};
const city=paintCityProbe(data,z,[{x:0,z:85,hx:8,hz:5,ux:1,uz:0,baseY:0,topY:60}],eye,1,
  {sun:[0,.8,-.6],beam:[4,2,1],beamT:1,sky:[.2,.3,.5],bounce:[.05,.04,.03]});
assert(city.angularTexels>=20&&city.angularTexels<100);
assert(z[24*128+64]>80&&z[24*128+64]<82);assert(data[4*(24*128+64)+3]===255);
assert(data[4*(24*128)+3]===0,'unblocked sky retains full coverage');assert(data[4*(24*128+64)]>data[4*(24*128+64)+2]);
for(const v of [-1,1]){const a=adaptStops(0,v,.12),b=adaptStops(adaptStops(0,v,.06),v,.06);assert(Math.abs(a-b)<1e-12);assert(Math.abs(a)<Math.abs(v));}
assert.deepEqual(geoUV(0,0),[.5,.5]);assert(geoUV(-80,25)[0]<.5&&geoUV(-80,25)[1]<.5);
for(const [name,glass,metal] of [['hull',false,0],['glass',true,0],['bare metal',false,.94],['tire',false,0]]){
  const props=photoFinish({name},glass);assert.equal(props.metalness,metal);
  if(glass){assert(Math.abs(((props.ior-1)/(props.ior+1))**2-.04)<1e-9);assert.equal(props.clearcoat,0);}
}
for(const baked of [false,true]){
  const s={uniforms:{},...ShaderLib.physical};s.uniforms={};
  patchPhotoAircraft(s,baked);assert.equal(s.vertexShader.includes('_bay_access'),baked);
  assert.equal(s.fragmentShader.includes('vPhotoSkyAccess'),baked);assert(!s.fragmentShader.includes('totalEmissiveRadiance +='));
  assert(ShaderChunk.lights_physical_pars_fragment.includes('computeSpecularOcclusion('));
}
for(const chunk of [CSMShader.lights_fragment_begin,bayDirectionalCalls(CSMShader.lights_fragment_begin)]){
  const patched=photoDirectionalCalls(chunk);assert.equal((patched.match(/PHOTO_SHADOW_RADIUS/g)||[]).length,3);
  assert.equal((patched.match(/spotLightShadow\.shadowRadius/g)||[]).length,(chunk.match(/spotLightShadow\.shadowRadius/g)||[]).length);
}
for(const d of [14000,26000]){const close=shadowBiasForCascade(.08,d),far=shadowBiasForCascade(3,d);
  assert(-close.depth*d<.035&&-far.depth*d<=.721&&close.normal<.06&&close.normal<far.normal);}
for(let i=-500;i<=500;i++){
  const t=173/1536,c=i*173/1024,delta=cascadeSnapDelta(c,t);
  assert(Math.abs((c+delta)/t-Math.round((c+delta)/t))<1e-8&&Math.abs(delta)<=.50001*t);
}
console.log(JSON.stringify({passed:true,medium:PHOTO_MEDIUM,rows},null,2));
