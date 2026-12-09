import fs from 'node:fs';
import {register} from 'node:module';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {photoCloudDensity,photoDirectT,loadPhotoWeather} from '../lib/fly/photo-cloud-field.js';
import {loadCinemaCloudVolume,sampleCinemaCloudVolume as noise} from '../lib/fly/cinema-cloud-volume.js';
const digest=s=>createHash('sha256').update(s).digest('hex');
const mode=process.argv.find(a=>a.startsWith('--arm='))?.slice(6);
if(mode){
  const shipped=mode==='default'||mode==='all',photo=shipped||mode.startsWith('photo'),bay=shipped||mode.includes('bay'),relief=mode.includes('relief');
  const flags=mode==='default'?[]:[...['PHOTO_LIGHT','PHOTO_SURFACES'].map(k=>(shipped?'':'-')+k),(photo?'':'-')+'PHOTO_CLOUDS',...['BAY_LIGHT','BAY_SURFACES','BAY_CLOUDS'].map(k=>(bay?'':'-')+k),(relief?'':'-')+'FLIGHT_RELIEF'];
  globalThis.window={location:{search:flags.length?'?flags='+flags.join(','):'',href:'http://localhost/'}};
  for(const n of ['_node-resolve','_alias-loader','_r25-c-jsx-loader'])register('./'+n+'.mjs',import.meta.url);
  const {installUrlFlags}=await import('../lib/fly/fly-pins.js');installUrlFlags();
  const inert=new Proxy(function(){},{get:(_t,k)=>k===Symbol.toPrimitive?()=>0:inert,apply:()=>inert,construct:()=>inert});
  globalThis.OffscreenCanvas=class{getContext(){return inert;}};
  globalThis.document={createElementNS:()=>({addEventListener(){},removeEventListener(){}})};
  const {PerspectiveCamera}=await import('three');const {ImmersiveCloudPass}=await import('../lib/fly/immersive-cloud-pass.js');
  const pp=new ImmersiveCloudPass(new PerspectiveCamera(),{});const {march,filter,composite}=pp.ensureR25();
  const m=march.fragmentShader,c=composite.fragmentShader,f=filter.fragmentShader;
  assert.equal(m.includes('photoWaterLight(p,d,'),photo);assert.equal(c.includes('uniform sampler2D uPhotoWeather;'),photo);
  assert.equal(f.includes('vec4 centre=texture2D(clouds,vUv);'),photo);
  assert.equal(m.includes('d*=reliefLocalWeight('),relief);
  if(photo){
    assert.ok(!m.includes('float cinemaBank(')&&!m.includes('float livKeyDepth('));
    assert.ok(m.includes('photoMoment/opacity')&&c.includes('if(uCinema<.5&&uR25CFlags.y>.5&&c.a<.999){'));
    assert.ok(c.includes('total>.001?sum/total:vec4(0,0,0,1)')&&m.includes('cloudRayBounds(eye,ray,limit,bendCenter,bendK,base-.55*thickness,high)'));
    const def=t=>t.slice(t.indexOf('float cinemaDensity('),t.indexOf('\n}',t.indexOf('float cinemaDensity('))+2);
    assert.equal(def(m),def(c));assert.ok(pp.baySunProbe&&pp.photoWeather);
  }
  console.log('PROGRAMS '+JSON.stringify({flags,fragments:{march:digest(m),filter:digest(f),composite:digest(c)},bytes:[m.length,f.length,c.length]}));
}else{
  const arms={};for(const name of ['default','all','off','bay','photo','photo-bay','photo-bay-relief']){
    const r=spawnSync(process.execPath,[fileURLToPath(import.meta.url),'--arm='+name],{encoding:'utf8',env:{...process.env,NODE_NO_WARNINGS:'1'}});
    if(r.status!==0)throw Error(name+' '+r.stderr+' '+r.stdout);
    arms[name]=JSON.parse(r.stdout.match(/^PROGRAMS (.+)$/m)[1]);
  }
  assert.deepEqual(arms.default.fragments,arms.all.fragments,'Shipped shader equals explicit six-flag shader');
  const prior='.graphics-review/biscayne-lighting-v2/checks/final/relief-compat-post.json';
  if(fs.existsSync(prior)){const all=JSON.parse(fs.readFileSync(prior));assert.deepEqual(arms.off.fragments,all.default.programs);assert.deepEqual(arms.bay.fragments,all.owner.programs);}
  const map=fs.readFileSync('public/materials/photo-clouds/weather.rgba');
  const fetch0=globalThis.fetch;globalThis.fetch=async(url)=>{const d=fs.readFileSync('public'+url);return{ok:true,arrayBuffer:async()=>d.buffer.slice(d.byteOffset,d.byteOffset+d.byteLength)};};
  await Promise.all([loadPhotoWeather(),loadCinemaCloudVolume()]);globalThis.fetch=fetch0;
  const stats={clear:0,scattered:0,broken:0,overcast:0,curtain:0,openBelow:0,rebaseMax:0};
  const layer={base:1500,thickness:2500,coverage:.608},H=layer.thickness;
  const reports={clear:.4145,scattered:.437,broken:.608,overcast:.74},fewTop=[],brokenTop=[];
  for(let z=0;z<77;z++)for(let i=0;i<81;i++){const x=i*1577.73,zp=z*1727.29,h=320+257*Math.sin(i*z*.94);let prev=-1;
    for(const [key,cover] of Object.entries(reports)){
      const L={...layer,coverage:cover},d=photoCloudDensity(x,1500+h,zp,L,noise);assert.ok(d>=prev-1e-6,'coverage must not erase a column');prev=d;
      if(d>.08)stats[key]++;
      stats.rebaseMax=Math.max(stats.rebaseMax,Math.abs(d-photoCloudDensity(x+131072,1500+h,zp-131072,L,noise)));
    }
    const v=photoCloudDensity(x,1500-.18*H,zp,layer,noise);if(v>.018)stats.curtain++;if(v===0)stats.openBelow++;
    if(i%2===0&&z%2===0){let ft=-1,bt=-1;for(let dy=-150;dy<=2500;dy+=50){
      const dry=photoCloudDensity(x,1500+dy,zp,{...layer,coverage:reports.scattered},noise);
      const wet=photoCloudDensity(x,1500+dy,zp,layer,noise);
      assert.ok(wet>=dry-1e-6,'deeper convection cannot erase water in the shallow cell');
      if(dry>.08)ft=dy;if(wet>.08)bt=dy;
    }if(ft>=0){fewTop.push(ft);brokenTop.push(bt);}}
  }
  assert.ok(stats.clear<stats.scattered&&stats.scattered<stats.broken&&stats.broken<stats.overcast);
  assert.ok(stats.rebaseMax<1e-10&&stats.curtain>30&&stats.openBelow>2500);
  assert.equal(photoDirectT(0,4500,0,layer,1,{x:0,y:1,z:0},noise,true),1);
  const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];
  const tops={geographicColumns:fewTop.length,sampleStepM:50,fewMedianAboveNominalM:median(fewTop),brokenMedianAboveNominalM:median(brokenTop)};
  assert.ok(tops.geographicColumns>40&&tops.brokenMedianAboveNominalM>tops.fewMedianAboveNominalM*1.35,JSON.stringify(tops));
  const result={status:'PASS',weatherSHA256:digest(map),samples:77*81,weatherInputs:reports,stats,tops,arms};
  const out=process.argv.find(a=>a.startsWith('--out='))?.slice(6);if(out)fs.writeFileSync(out,JSON.stringify(result,null,2)+'\n');console.log(result);
}
