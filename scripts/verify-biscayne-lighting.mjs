// Node checks for the two lighting candidates. Each arm constructs the actual
// Enhanced march and composite with a fresh set of load-time URL pins.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import { createHash } from 'node:crypto';

const file=fileURLToPath(import.meta.url);
const hash=s=>createHash('sha256').update(s).digest('hex');
const arm=process.argv[2];
if(arm){
  globalThis.window={location:{search:'',href:'http://localhost/'}};
  const {installUrlFlags}=await import('../lib/fly/fly-pins.js');
  window.location.search='?flags=-PHOTO_LIGHT,-PHOTO_SURFACES,-PHOTO_CLOUDS';
  if(arm!=='default'){
    window.location.search+=','+['BAY_LIGHT','BAY_CLOUDS'].map((key,i)=>(Number(arm)&(1<<i)?'':'-')+key).join(',');
  }
  installUrlFlags();
  const inert=new Proxy(function(){},{get:(_t,k)=>k===Symbol.toPrimitive?()=>0:inert,apply:()=>inert,construct:()=>inert});
  globalThis.OffscreenCanvas=class{getContext(){return inert;}};
  register('./_node-resolve.mjs',import.meta.url);
  register('./_alias-loader.mjs',import.meta.url);
  register('./_r25-c-jsx-loader.mjs',import.meta.url);
  const {PerspectiveCamera,ShaderLib,ShaderChunk}=await import('three');
  const {ImmersiveCloudPass}=await import('../lib/fly/immersive-cloud-pass.js');
  const {BAY_LIGHT_ON,BAY_CLOUDS_ON}=await import('../lib/fly/bay-light-flags.js');
  const p=new ImmersiveCloudPass(new PerspectiveCamera(),{});
  p.ensureR25();
  const m=p.r25.march.fragmentShader,c=p.r25.composite.fragmentShader;
  assert.equal(m.includes('float bayWarm='),BAY_LIGHT_ON);
  assert.equal(m.includes('float skyAccess='),BAY_CLOUDS_ON);
  assert.equal(m.includes('vec4 caps='),BAY_CLOUDS_ON);
  assert.equal(c.includes('vec4 caps='),BAY_CLOUDS_ON);
  assert.ok(c.includes('if(casterVisibility>0.)')&&c.includes('total>.001?sum/total:vec4(0,0,0,1)'));
  if(BAY_CLOUDS_ON){
    const fn=(s,n)=>s.slice(s.indexOf('float '+n+'(')).split('\n}')[0];
    for(const name of ['cinemaBank','cinemaDensity'])assert.equal(fn(m,name),fn(c,name));
    assert(m.includes('float bayStart=float(i)*bayLinearStride')&&m.includes('sampleJitter*stride;'));
    assert(m.includes('alpha=(1.-exp(-d*stride*metricRay')&&m.includes('footprint=max(stride,t*rayCone)'));
    assert(m.includes('return t*uLivLight.x*bayStep;')&&m.includes('float baySingle='));
    const cast=c.slice(c.indexOf('vec3 bayEye=metric(eye)'),c.indexOf('}else{',c.indexOf('vec3 bayEye=metric(eye)')));
    assert.equal((cast.match(/densityAt\(/g)||[]).length,5,'one ground tap, plus four on the original five-tap tier');
    assert(cast.includes('p+shadowDir*')&&cast.includes('cloudShadowVisibility(bayCast,bayEye,rangeM)'));
    assert(cast.includes('smoothstep(800.,3500.,bayMetres)')&&cast.includes('p-bayEye'));
    assert(cast.includes('bayBottom=max(base,p.y)')&&cast.includes('bayTrans=mix(exp(-bayTau)'));
    assert(cast.includes('max(0.,dot(n,shadowDir))')&&cast.includes('directFraction=continuous*sunE/'));
    assert(c.indexOf('dFdx(bayDepthPoint)')<c.indexOf('if(dist>900000.'),'depth normal outside the sky branch');
  }
  const {bayPaintShader,applyBayLight}=await import('../lib/fly/bay-light.js');
  const {CINEMA_UNIFORMS}=await import('../lib/fly/cinema-frame.js');
  const {createCinemaEnvironment,evaluateCinemaEnvironment}=await import('../lib/fly/cinema-environment.js');
  const s={fragmentShader:ShaderLib.physical.fragmentShader,uniforms:{}};
  bayPaintShader(s,CINEMA_UNIFORMS);
  assert.equal(s.uniforms.uBayKey,CINEMA_UNIFORMS.uCinemaKey);
  const {trueScaleOn}=await import('../lib/fly/true-scale.js');
  const nfn=trueScaleOn()?'tsTrueNormalByInverseViewMatrix':'transformNormalByInverseViewMatrix';
  assert.ok(ShaderChunk.common.includes(nfn)&&s.fragmentShader.includes('bayN='+nfn+'(normal,viewMatrix)'));
  // The common chunk's projection correction is shared with sky reflections.
  // Unrotating a true view normal through the stretched camera yields S*n.
  // Dividing its vertical component by k recovers the same solar incidence.
  const n=[.36,.48,.8], sun=[.6,.8,0], expected=n[0]*sun[0]+n[1]*sun[1];
  for(const k of [1,1.11,2]){
    const w=[n[0],k*n[1],n[2]], d=[w[0],w[1]/k,w[2]];
    const ndl=(d[0]*sun[0]+d[1]*sun[1])/Math.hypot(...d);
    assert.ok(Math.abs(ndl-expected)<1e-12);
  }
  for(const el of [-19,4,43]){
    const e=evaluateCinemaEnvironment(createCinemaEnvironment(),{sinEl:Math.sin(el*Math.PI/180),az:1.9},{overcastT:.1});
    const before=structuredClone(e);
    applyBayLight(e);
    assert.deepEqual(e.keyDir,before.keyDir); assert.deepEqual(e.sunDir,before.sunDir);
    assert.equal(e.exposureStops,before.exposureStops); assert.equal(e.bloomIntensity,before.bloomIntensity);
    if(el<0)assert.deepEqual(e,before);
    else {assert.ok(e.fill>before.fill);assert.ok(e.groundColor.every(Number.isFinite));}
  }
  console.log('BAY_RESULT '+JSON.stringify({march:hash(m),composite:hash(c),classic:hash(p.marchMaterial.fragmentShader+p.compositeMaterial.fragmentShader),
    reconstruct:hash(c.slice(c.indexOf('// At disocclusions reject low-res'),c.indexOf('vec3 cloudLight=c.rgb;')))}));
}else{
  const run=n=>JSON.parse(execFileSync(process.execPath,[file,String(n)],{encoding:'utf8',env:{...process.env,NODE_NO_WARNINGS:'1'}}).match(/^BAY_RESULT (.+)$/m)[1]);
  const [defaults,off,light,clouds,both]=['default',0,1,2,3].map(run);
  assert.deepEqual(defaults,both);
  for(const c of [light,clouds,both]){
    assert.equal(c.classic,off.classic);assert.equal(c.reconstruct,off.reconstruct);
  }
  assert.equal(light.composite,off.composite);
  assert.notEqual(clouds.composite,off.composite);
  assert.equal(clouds.composite,both.composite);
  assert.equal(new Set([off,light,clouds,both].map(c=>c.march)).size,4);
  const {bayCloudDensity,bayDirectT,createBaySunProbe}=await import('../lib/fly/bay-clouds.js');
  const {cinemaCloudDensity}=await import('../lib/fly/cinema-cloud.js');
  const {loadCinemaCloudVolume,sampleCinemaCloudVolume:noise}=await import('../lib/fly/cinema-cloud-volume.js');
  const bytes=fs.readFileSync(new URL('../public/materials/cinema-v1/cloud-density.rg',import.meta.url));
  const saved=globalThis.fetch;
  globalThis.fetch=async()=>new Response(bytes);
  try{await loadCinemaCloudVolume();}finally{globalThis.fetch=saved;}
  let open=0,dense=0,changed=0,overcast=0;
  const cfg={base:1500,thickness:2300,coverage:.57};
  for(let j=0;j<75;j++)for(let i=0;i<75;i++){
    const x=(i-17)*1673,y=2200,z=(j-9)*1791;
    const d=bayCloudDensity(x,y,z,cfg,noise,true);
    const d2=bayCloudDensity(x+131072,y+40,z-131072,{...cfg,base:1540},noise,true);
    const wet=bayCloudDensity(x,y,z,{...cfg,coverage:.8},noise,true);
    assert.ok(Number.isFinite(d)&&d>=0&&Math.abs(d-d2)<1e-8,'period wrap / base datum');
    assert.ok(wet>=d-1e-8,'more cloud cover must not hollow an existing cell');
    open+=d===0;dense+=d>.15;overcast+=wet>.15;
    changed+=Math.abs(d-cinemaCloudDensity(x,y,z,cfg,noise,true))>.08;
  }
  assert.ok(open>1500&&dense>300&&overcast>dense&&changed>500);
  // A high-accuracy optical-depth survey of the captured broken-cloud eye.
  // This is a volume test. It neither renders nor predicts an output colour.
  // Distance is physical. The two horizontal components fed to the field
  // are in the geographic coordinates used by the actual pass.
  const {Quaternion,Vector3}=await import('three');
  const q=new Quaternion(-.02496167918,.64244626552,.02094533579,.76563764498),field={base:1500,thickness:2502.5,coverage:.608};
  const eye=[118656+385.39038424,1655.16233735,45184-192.1569876],K=1.1103647562253,fov=Math.tan(42*Math.PI/360);
  let near=0,middle=0,far=0,clear=0;
  for(let j=0;j<15;j++)for(let i=0;i<47;i++){
    const v=new Vector3((i/46*2-1)*16/9*fov,(1-j/29*2)*fov,-1).normalize().applyQuaternion(q);
    let tau=0,first=Infinity;
    for(let t=110;t<22000;t+=95){
      const y=eye[1]+t*v.y+t*t/12742000;
      const d=bayCloudDensity(eye[0]+t*K*v.x,y,eye[2]+t*K*v.z,field,noise,true);
      tau+=d*95*.0027;if(tau>.8){first=t;break;}
    }
    if(first<2200)near++;else if(first<4500)middle++;else if(first<22000)far++;else clear++;
  }
  assert(near>60&&middle>30&&far>75&&clear>120,'broken field needs nearby overhangs, intermediate banks and clear holes');
  const key={x:-.5277082105863,y:.7656028614246,z:.36793518866545};
  const first=[119005.74929285,1650,44985.55852636],last=[118472.12507363,1654.53994740,44356.85504707];
  const v=bayDirectT(...first,field,K,key,noise,true),end=bayDirectT(...last,field,K,key,noise,true);
  assert(Math.abs(v-.53025)<.025 && end===1,'partial direct sunlight at take entry, full direct light in the open channel');
  let reads=0;const counted=(...p)=>{reads++;return noise(...p);},probe=createBaySunProbe();
  const read=(x,t,layer=field)=>probe.update(x,first[1],first[2],layer,K,key,counted,true,1,t);
  assert.equal(read(first[0],100),v);const initialReads=reads;assert(initialReads>0);
  assert.equal(read(first[0]+5,140),v);assert.equal(reads,initialReads);
  assert.equal(read(first[0],1000),v);assert.equal(reads,initialReads,'stationary probe does no more density work');
  assert.equal(read(first[0]+5,1010),v);assert(reads>initialReads,'changed field, after the limit, interpolates to a newly evaluated column');
  const beforeReset=reads;read(first[0]+5,1011,{...field,coverage:.85});assert(reads>beforeReset,'weather change invalidates immediately');
  const beforeWarp=reads;read(first[0]+350,1012);assert(reads>beforeWarp,'a warp invalidates immediately');
  assert.equal(bayDirectT(first[0],4400,first[2],field,K,key,counted,true),1,'no cloud above a receiver above the top');
  console.log('PASS — shipped BAY pair and explicit off, four independent programs, unchanged Classic and edge rejection, bounded light and ground samples, day/night lighting and CPU density invariants.');
  console.log(JSON.stringify({samples:75*75,open,dense,overcast,changed,brokenWide:{total:705,near,middle,far,clear},directSun:{entry:v,exit:end}},null,2));
}
