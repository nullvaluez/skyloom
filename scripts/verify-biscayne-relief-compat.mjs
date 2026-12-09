// CPU-only real production shader assembly. Each process installs its URL
// switches before importing the latched renderer modules.
import {createHash} from 'node:crypto';
import {register,registerHooks} from 'node:module';
import {fileURLToPath} from 'node:url';
import {execFileSync,spawnSync} from 'node:child_process';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const args=process.argv.slice(2),arm=args.find(a=>a.startsWith('--arm='))?.slice(6);
const flags={default:'',off:'-BAY_LIGHT,-BAY_SURFACES,-BAY_CLOUDS,-FLIGHT_RELIEF',
  owner:'BAY_LIGHT,BAY_SURFACES,BAY_CLOUDS',relief:'-BAY_LIGHT,-BAY_SURFACES,-BAY_CLOUDS,FLIGHT_RELIEF',both:'BAY_LIGHT,BAY_SURFACES,BAY_CLOUDS,FLIGHT_RELIEF'};
const hash=s=>createHash('sha256').update(s).digest('hex');
if(arm){
  globalThis.window={location:{search:'?flags=-PHOTO_LIGHT,-PHOTO_SURFACES,-PHOTO_CLOUDS'+(flags[arm]?','+flags[arm]:''),href:'http://localhost/'}};
  for(const n of ['_node-resolve','_alias-loader','_r25-c-jsx-loader'])register('./'+n+'.mjs',import.meta.url);
  const {installUrlFlags}=await import('../lib/fly/fly-pins.js');installUrlFlags();
  const inert=new Proxy(function(){},{get:(_t,k)=>k===Symbol.toPrimitive?()=>0:inert,apply:()=>inert,construct:()=>inert});
  globalThis.OffscreenCanvas=class{getContext(){return inert;}};
  globalThis.document={createElementNS:()=>({addEventListener(){},removeEventListener(){}})};
  const past=args.find(v=>v.startsWith('--control-relief='));
  if(past){
    const commit=past.split('=')[1];assert.match(commit,/^[0-9a-f]{7,40}$/);
    const source=execFileSync('git',['show',commit+':lib/fly/flight-cloud-relief.js'],{encoding:'utf8'});
    registerHooks({load(url,ctx,next){return url.endsWith('/lib/fly/flight-cloud-relief.js')?{format:'module',source,shortCircuit:true}:next(url,ctx);}});
  }
  const {PerspectiveCamera}=await import('three');
  const {ImmersiveCloudPass}=await import('../lib/fly/immersive-cloud-pass.js');
  const pp=new ImmersiveCloudPass(new PerspectiveCamera(),{});pp.ensureR25();
  const result={programs:{},vertexPrograms:{},defines:{},combined:false};
  for(const k of ['march','filter','composite']){
    const m=pp.r25[k];result.programs[k]=hash(m.fragmentShader);result.vertexPrograms[k]=hash(m.vertexShader);
    result.defines[k]=m.defines;
  }
  const {march,composite}=pp.r25;
  assert.equal(march.fragmentShader.includes('d*=reliefLocalWeight('),arm==='relief'||arm==='both');
  assert.equal(composite.fragmentShader.includes('uniform vec4 uBayNearbySun;'),arm==='default'||arm==='owner'||arm==='both');
  if(arm==='both'){
    assert.equal(composite.fragmentShader.split('casterVisibility*=reliefLocalWeight(length(bayCast-bayEye));').length,2);
    assert.equal(composite.fragmentShader.split('vec3 p=bayDepthPoint;').length,2);
    result.combined=true;
  }
  console.log('RENDER_PROGRAMS '+JSON.stringify(result));
}else{
  const out={};
  for(const key of Object.keys(flags)){
    const q=spawnSync(process.execPath,[fileURLToPath(import.meta.url),'--arm='+key,...args.filter(v=>v.startsWith('--control-relief='))],{encoding:'utf8',env:{...process.env,NODE_NO_WARNINGS:'1'}});
    if(q.status!==0){
      const error=q.stderr.match(/Error: ([^\r\n]+)/)?.[1]||q.stderr;
      if(!args.includes('--record-failure'))throw Error(key+' '+error);
      out[key]={error};continue;
    }
    out[key]=JSON.parse(q.stdout.match(/^RENDER_PROGRAMS (.+)$/m)[1]);
  }
  assert.deepEqual(out.default,out.owner);
  assert.notEqual(out.off.programs.composite,out.owner.programs.composite);
  const from=args.find(v=>v.startsWith('--compare='))?.slice(10);
  if(from){
    const baseline=JSON.parse(fs.readFileSync(from));
    for(const a of ['off','owner','relief'])assert.deepEqual(out[a],baseline[a],a+' differs from its recorded program assembly');
  }
  const file=args.find(v=>v.startsWith('--out='))?.slice(6);
  if(file)fs.writeFileSync(file,JSON.stringify(out,null,2)+'\n');
  console.log(out.both.combined?'PASS — both switches together, independently, explicit-off and default.':'RECORDED — failure in older optional combination.');
}
