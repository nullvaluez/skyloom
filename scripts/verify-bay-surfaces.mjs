// Node program and numerical regression for the Enhanced waterfront pass.
// Optional historical comparison: --control=6a049e20 (the Biscayne baseline).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync,writeFileSync } from 'node:fs';
import { register, registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import { join,relative,resolve } from 'node:path';

const self=fileURLToPath(import.meta.url), root=fileURLToPath(new URL('../',import.meta.url));
const arm=process.argv.find(v=>v.startsWith('--arm='))?.slice(6);
const control=process.argv.find(v=>v.startsWith('--control='))?.slice(10);
if (arm) {
  register('./_node-resolve.mjs',import.meta.url);
  if (arm==='historical') {
    assert.match(control,/^[0-9a-f]{7,40}$/);
    const baseline = ['lib/fly/satellite-architecture-material.js','lib/fly/coastal-water.js','lib/fly/earth-surface-material.js','lib/fly/cinema-shadows.js'];
    const original = new Map(baseline.map(p=>[p,execFileSync('git',['show',control+':'+p],{cwd:root,encoding:'utf8'})]));
    registerHooks({load(url,ctx,next) {
      const key=url.startsWith('file:')?relative(root,fileURLToPath(url)).replaceAll('\\','/'):'';
      return original.has(key)?{format:'module',source:original.get(key),shortCircuit:true}:next(url,ctx);
    }});
  }
  const {installUrlFlags}=await import('../lib/fly/fly-pins.js');
  const query={off:'?flags=-BAY_SURFACES,-BAY_LIGHT',surface:'?flags=BAY_SURFACES,-BAY_LIGHT',
    light:'?flags=-BAY_SURFACES,BAY_LIGHT',both:'?flags=BAY_SURFACES,BAY_LIGHT'}[arm]||'';
  globalThis.window={location:{search:(query||'?flags=')+(query?',':'')+'-PHOTO_LIGHT,-PHOTO_SURFACES,-PHOTO_CLOUDS'+(arm==='historical'?',-BAY_SURFACES,-BAY_LIGHT':'')},matchMedia:()=>({matches:false}),console:{info(){}},
    __flyWorldPassTierOverride:{preset:'high',mobile:false}};
  installUrlFlags();
  const THREE=await import('three'), {ShaderLib,UniformsUtils,MeshStandardMaterial,Scene,PerspectiveCamera}=THREE;
  const {installShadowKernel}=await import('../lib/fly/shadow-kernel.js');
  installShadowKernel();
  const {createSatelliteArchitectureMaterial}=await import('../lib/fly/satellite-architecture-material.js');
  const {applyEarthSurface}=await import('../lib/fly/earth-surface-material.js');
  const {CinemaShadows}=await import('../lib/fly/cinema-shadows.js');
  const {useFlyStore}=await import('../stores/fly-store.js');
  const {COASTAL_WATER_GLSL}=await import('../lib/fly/coastal-water.js');
  const digest=v=>createHash('sha256').update(v).digest('hex');
  const programs={};
  for (const visuals of ['enhanced','classic']) {
    useFlyStore.setState({mapStyle:'satellite',visuals,qualityPreset:'high',qualityTier:'high'});
    const rig=new CinemaShadows(new PerspectiveCamera(60,1,.2,100000),new Scene(),
      {name:'high',cascades:2,shadowSize:1536,shadowRangeM:9000});
    const teardown=[];
    for (const kind of ['near','far','water']) {
      let m;
      if(kind==='water'){m=new MeshStandardMaterial();applyEarthSurface(m);}
      else m=createSatelliteArchitectureMaterial({distant:kind==='far'});
      rig.setupMaterial(m);
      const s={vertexShader:ShaderLib.standard.vertexShader,fragmentShader:ShaderLib.standard.fragmentShader,uniforms:UniformsUtils.clone(ShaderLib.standard.uniforms)};
      m.onBeforeCompile(s,{properties:{get:()=>null}});
      if(process.argv.includes('--dump')&&visuals==='enhanced'&&kind==='near'){
        const dir=resolve(root,process.env.FLY_BISCAYNE_REVIEW_DIR||'.graphics-review/biscayne-lighting','inspection');mkdirSync(dir,{recursive:true});
        writeFileSync(join(dir,'diagnostic-city-source-'+arm+'.glsl'),s.fragmentShader);
      }
      // Each skyline chunk is unloaded independently. Also cover a complete
      // rig replacement while the geometry is still resident. Other owners
      // can already have enabled shadow reception on a mesh.
      const receiving={};
      for(const end of ['geometry','rig','owned']){
        const g=new THREE.BufferGeometry(),mesh=new THREE.Mesh(g,m);mesh.receiveShadow=end==='owned';
        rig.registerObject(mesh);rig.registerObject(mesh);
        receiving[end]=[mesh.receiveShadow,mesh.castShadow];
        if(end==='geometry'){g.dispose();receiving[end].push(mesh.receiveShadow);}
        else teardown.push(()=>{receiving[end].push(mesh.receiveShadow);g.dispose();});
      }
      const response={};
      for(const name of ['bayHighSun','bayClear','baySunlit','bayLateShade','baySolarGlint']){
        const expr=s.fragmentShader.match(new RegExp('float '+name+'=([^;]+);'));
        if(expr)response[name]=expr[1];
      }
      programs[visuals+'-'+kind]={
        fs:digest(s.fragmentShader),vs:digest(s.vertexShader),key:m.customProgramCacheKey(),receiving,response,
        family:s.fragmentShader.includes('float bayRibbon = '),plane:(s.fragmentShader.match(/bayDirectionalShadow\( directionalShadowMap/g)||[]).length,
        taps:(s.fragmentShader.match(/bayPlaneTap\(shadowMap/g)||[]).length,
        water:s.fragmentShader.includes('float baySlope='),sector:s.fragmentShader.includes('float baySunSector=')};
      m.dispose();
    }
    rig.dispose();for(const finish of teardown)finish();
  }
  console.log(JSON.stringify({programs,sea:digest(COASTAL_WATER_GLSL)}));process.exit(0);
}

const probe=arm=>JSON.parse(execFileSync(process.execPath,[self,'--arm='+arm,...(control?['--control='+control]:[])],
  {encoding:'utf8',cwd:root,stdio:['ignore','pipe','inherit']}).trim().split('\n').at(-1));
const d=probe('default'),off=probe('off'),surface=probe('surface'),light=probe('light'),both=probe('both');
assert.deepEqual(d,both);console.log('PASS shipped BAY pair matches its explicit on setting');
if(control){assert.deepEqual(off,probe('historical'));console.log('PASS legacy off program text and keys match '+control);}
for(const key of Object.keys(off.programs)){
  const a=off.programs[key],b=both.programs[key],s=surface.programs[key],l=light.programs[key];
  for(const p of [a,b,s,l]){
    const receive=key==='enhanced-far'&&(p===b||p===s);
    assert.deepEqual(p.receiving,{geometry:[receive,false,false],rig:[receive,false,false],owned:[true,false,true]});
  }
  assert(!a.family && !a.taps && !a.water && !a.sector);
  if(key.endsWith('water')){
    assert(s.water && !s.sector && !l.water && l.sector && b.water && b.sector);
    for (const p of [s,l,b]) assert.notEqual(p.key,a.key);
  } else {
    assert.deepEqual(l,a); assert.deepEqual(s,b);
    if(key.startsWith('enhanced')){
      assert(s.family); assert.notEqual(s.key,a.key);
      assert.equal(s.plane,key.endsWith('near')?3:0);assert.equal(s.taps,key.endsWith('near')?5:0);
    }else assert.deepEqual(s,a);
  }
}
console.log('PASS real CSM near/far material assembly, independent surface/light programs and stock Classic architecture');
console.log('PASS real skyline receiver on eligible Enhanced meshes, geometry and rig cleanup, prior receiver ownership and no new casters');
// Exercise the scalar expressions from the assembled shader directly. At a
// grazing sun, a back face and a shadowed forward face get the same cool
// fill. A true reflection requires the surface, the sun and the view to
// agree, and it disappears behind an actual occluder.
const smoothstep=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
const dot=(a,b)=>a.reduce((v,c,i)=>v+c*b[i],0);
let responses=0;
for(const k of ['enhanced-near','enhanced-far'])for(const p of [surface,both]){
  const terms=p.programs[k].response;assert.equal(Object.keys(terms).length,5);
  function response(sy,ndl,visibility,aligned,cloud=0){
    const bayL=[Math.sqrt(1-sy*sy),sy,0];
    const scope={smoothstep,dot,bayL,bayRef:bayL.map(v=>v*(aligned?1:-1)),baySunY:sy,bayNdl:ndl,bayCityVisibility:visibility,bayMass:1,uBayCityLight:{w:cloud}};
    for(const [name,expr] of Object.entries(terms))scope[name]=Function(...Object.keys(scope),'return '+expr)(...Object.values(scope));
    responses++;return scope;
  }
  const back=response(.12187,-.7,1,true),cast=response(.12187,.8,0,true),front=response(.12187,.8,1,true);
  assert(back.bayLateShade>.97&&back.baySolarGlint===0);
  assert(cast.bayLateShade===back.bayLateShade&&cast.baySolarGlint===0);
  assert(front.baySolarGlint>.999&&front.bayLateShade===0);
  assert.equal(response(.12187,.8,1,false).baySolarGlint,0);
  assert(response(.12187,-.7,1,true,1).bayLateShade<.2);
  assert.equal(response(.7657,-.7,1,true).bayLateShade,0);
}
console.log('PASS assembled low-sun facade response for back faces, real cast visibility, reflected-ray alignment, overcast and high sun',responses);
// Real PCF considers four neighbours at each tap. Across both depth
// conventions a sloping plane must pass each comparison; a different caster
// a little more than one texel closer to the light must still cover it.
let samples=0,selfFailures=0,legacyFailures=0;
for(const sign of [-1,1]) for(const slope of [[.00008,.00024],[-.00002,.00031],[-.00015,-.0001]]) {
  for(let j=0;j<30;j++) for(let i=0;i<30;i++){
    const pos=[(i+.31)/30,(j+.79)/30],offset=[.73,-.36],z=.52;
    const phase=pos.map((x,k)=>x+offset[k]-.5-Math.floor(x+offset[k]-.5));
    const corner=slope.map(v=>v*sign>=0?1:0);
    const depth=(x,y)=>z+slope[0]*(offset[0]+x-phase[0])+slope[1]*(offset[1]+y-phase[1]);
    const bias=sign*.000001;
    const candidate=depth(...corner)+bias, legacy=z+bias;
    for(const x of [0,1])for(const y of [0,1]){
      samples++;const stored=depth(x,y);
      selfFailures+=Number(sign*(candidate-stored)<0);legacyFailures+=Number(sign*(legacy-stored)<0);
      assert(sign*(candidate-(stored+sign*.0006))<0);
    }
  }
}
assert.equal(selfFailures,0);assert(legacyFailures>samples*.2);
console.log('PASS synthetic planar shadow comparisons',JSON.stringify({samples,legacyFailures,selfFailures,occluderComparisons:samples}));
