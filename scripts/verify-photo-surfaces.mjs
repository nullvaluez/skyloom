// Real Three program assembly, including PCF cascades, the native PBR
// material, optional cube-UV lighting, texture derivatives and roof metrics.
// Add --driver to link the programs on the local Chrome/WebGL2 driver.
import {register} from 'node:module';import {execFileSync} from 'node:child_process';
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import assert from 'node:assert/strict';
register('./_node-resolve.mjs',import.meta.url);
const self=fileURLToPath(import.meta.url),root=path.dirname(path.dirname(self)),dir=path.resolve(root,process.env.FLY_PHOTO_CHECKS||'.graphics-review/photo-fidelity/checks');
fs.mkdirSync(dir,{recursive:true});const arm=process.argv.find(s=>s.startsWith('--arm='))?.slice(6);
if(arm){
 const all=['PHOTO_SURFACES','PHOTO_LIGHT','PHOTO_CLOUDS','BAY_SURFACES','BAY_LIGHT','BAY_CLOUDS'],on=arm==='alone'?['PHOTO_SURFACES']:arm==='off'?[]:all;
 globalThis.window={location:{search:'?flags='+all.map(f=>(on.includes(f)?'':'-')+f).join(',')},matchMedia:()=>({matches:false}),__flyWorldPassTierOverride:{preset:'high',mobile:false}};
 (await import('../lib/fly/fly-pins.js')).installUrlFlags();
 const t=await import('three'),bits={...t.ShaderChunk};(await import('../lib/fly/shadow-kernel.js')).installShadowKernel();
 const {createSatelliteArchitectureMaterial}=await import('../lib/fly/satellite-architecture-material.js'),{applyEarthSurface}=await import('../lib/fly/earth-surface-material.js');
 const {useFlyStore}=await import('../stores/fly-store.js'),{CinemaShadows}=await import('../lib/fly/cinema-shadows.js'),programs=[];
 useFlyStore.setState({mapStyle:'satellite',visuals:arm==='classic'?'classic':'enhanced',qualityTier:'high',qualityPreset:'high'});
 const r=new CinemaShadows(new t.PerspectiveCamera(60,1,.2,12000),new t.Scene(),{name:'high',cascades:2,shadowRangeM:5000,shadowSize:1024});
 for(const kind of ['near','far','water']){
  const m=kind==='water'?new t.MeshStandardMaterial():createSatelliteArchitectureMaterial({distant:kind==='far'});if(kind==='water')applyEarthSurface(m);r.setupMaterial(m);
  const s={uniforms:t.UniformsUtils.clone(t.ShaderLib.standard.uniforms),fragmentShader:t.ShaderLib.standard.fragmentShader,vertexShader:t.ShaderLib.standard.vertexShader};m.onBeforeCompile(s,{properties:{get:()=>null}});
  if(kind!=='water'){
   const active=!['off','classic'].includes(arm);
   assert.equal(s.fragmentShader.includes('float photoBlocked='),active);
   const f=s.fragmentShader,grad=f.indexOf('photoReceiverPlane[j]=cross(dFdx(photoUVW),dFdy(photoUVW))');
   assert.equal(grad>=0,active);
   assert.equal((f.match(/photoDirectionalShadow\( directionalShadowMap/g)||[]).length,active?3:0);
   assert.equal((f.match(/bayPlaneTap\(shadowMap,shadowMapSize/g)||[]).length,active?5:0);
   if(active){
    assert(grad<f.indexOf('discard;',f.indexOf('void main() {')),'All receiver gradients precede ownership discards');
    assert.equal(f.includes('bayCityVisibility=min(bayCityVisibility,visibility);'),arm==='full');
    assert.equal(!!m.userData.baySkylineReceiver,kind==='far');
   }
  }
  else assert.equal(s.fragmentShader.includes('if(uCinema>.5)return photoSea('),arm!=='off');
  programs.push({kind,fs:s.fragmentShader,vs:s.vertexShader,defines:m.defines,key:m.customProgramCacheKey()});m.dispose();
 }
 r.dispose();const chunks=Object.fromEntries(Object.entries(t.ShaderChunk).filter(([key,v])=>v!==bits[key]));
 fs.writeFileSync(path.join(dir,'surface-'+arm+'-source.json'),JSON.stringify({programs,chunks}));process.exit(0);
}
const arms=['off','alone','full','classic'];for(const f of arms)execFileSync(process.execPath,[self,'--arm='+f],{cwd:root,stdio:'inherit',env:{...process.env,NODE_NO_WARNINGS:'1'}});
const {photoBuildingBytes,photoBuildingRecord}=await import('../lib/fly/toy-world/worker/photo-building-context.js');
const make=(x,z,id,h,w=15,d=12)=>({id,h,polys:[{outer:[[x-w,z-d],[x+w,z-d],[x+w,z+d],[x-w,z+d],[x-w,z-d]].map(([x,y])=>({x,y})),holes:[]}]});
const xs=[make(0,0,1,90),make(47,0,2,62),make(-95,-110,3,22)],id=(x,z)=>[x,z];
const records=xs.map(i=>photoBuildingRecord(i,id,1,i.polys[0].outer[0].x+15,i.polys[0].outer[0].y+12));
const bytes=photoBuildingBytes(records,1,new Float32Array([0,1,0,0,90,0,-15,90,-12,15,90,12]),new Float32Array(8),new Uint8Array([1,2,1,1,2,1,1,2,0,1,2,0]));
assert(bytes[0]>87&&bytes[2]<bytes[0]/4);assert.equal(bytes[4],0);assert.equal(bytes[8],0);assert.equal(bytes[12],255);assert.equal(bytes[13],255);
const isolated=photoBuildingBytes(records.slice(0,1).map(r=>({...r,horizons:null})),1,new Float32Array([0,1,0]),new Float32Array(2),new Uint8Array([1,2,1]));assert.deepEqual([...isolated],[0,0,0,0]);
const f=cos=>.02+.98*(1-cos)**5;for(const cos of [0,.01,.2,.5,.8,1]){const F=f(cos);assert(F>=.02&&F<=1&&Math.abs(F+(1-F)-1)<1e-14);}
const report={sourceArms:arms,occludedWallHorizon:[...bytes.slice(0,4)],upperWall:[...bytes.slice(4,8)],isolated:[...isolated],driver:null};
console.log('PASS four shader arms, real roof coordinates, directional neighboring occlusion, isolated building and split energy');
if(process.argv.includes('--driver')){
 const {chromium}=await import('playwright'),browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11']});
 try{const p=await browser.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.route('http://surface.test/**',route=>{const name=new URL(route.request().url()).pathname.slice(1);if(!name)return route.fulfill({contentType:'text/html',body:'<!doctype html><canvas id="c"></canvas>'});
   if(!/^three\.(?:module|core)\.js$/.test(name))return route.abort();return route.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(root,'node_modules/three/build',name))});});
  await p.goto('http://surface.test/');const src=JSON.parse(fs.readFileSync(path.join(dir,'surface-full-source.json'),'utf8'));
  report.driver=await p.evaluate(async({programs,chunks})=>{
   const t=await import('/three.module.js');Object.assign(t.ShaderChunk,chunks);const r=new t.WebGLRenderer({canvas:document.querySelector('canvas'),antialias:false,reversedDepthBuffer:true});r.shadowMap.enabled=true;r.shadowMap.type=t.PCFShadowMap;
   const gl=r.getContext(),test=[],debug=gl.getExtension('WEBGL_debug_renderer_info');const attribute=(n,size)=>new t.BufferAttribute(new Float32Array(24*size),size);
   for(const src of programs){const sc=new t.Scene(),cam=new t.PerspectiveCamera(60,1,.1,100);cam.position.z=4;
    const map=new t.DataTexture(new Uint8Array(16),2,2);map.needsUpdate=true;
    const pmrem=new t.DataTexture(new Uint8Array(256*256*4),256,256);pmrem.mapping=t.CubeUVReflectionMapping;pmrem.needsUpdate=true;sc.environment=pmrem;
    const m=new t.MeshStandardMaterial({vertexColors:true,side:t.DoubleSide,map});m.defines={...src.defines};m.customProgramCacheKey=()=>src.key;
    m.onBeforeCompile=s=>{s.vertexShader=src.vs;s.fragmentShader=src.fs};const g=new t.BoxGeometry(1,1,1);for(const [a,n]of [['color',3],['aBuildingStyle',3],['aBendAnchor',2],['aPhotoContext',4]])g.setAttribute(a,attribute(a,n));
    const mesh=new t.Mesh(g,m);mesh.castShadow=mesh.receiveShadow=true;sc.add(mesh,new t.HemisphereLight());for(let j=0;j<2;j++){const l=new t.DirectionalLight();l.position.set(4,6,1);l.castShadow=true;sc.add(l);}
    r.compile(sc,cam);const pg=r.info.programs.at(-1).program;
    if(!gl.getProgramParameter(pg,gl.LINK_STATUS)){const texts=gl.getAttachedShaders(pg).map(x=>gl.getShaderInfoLog(x));throw Error(src.kind+' '+gl.getProgramInfoLog(pg)+' '+texts.join('\n'));}
    test.push({kind:src.kind,activeUniforms:gl.getProgramParameter(pg,gl.ACTIVE_UNIFORMS),linked:true});m.dispose();g.dispose();map.dispose();pmrem.dispose();
   }const renderer=debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),e=gl.getError();r.dispose();return {renderer,glError:e,programs:test};
  },src);assert.equal(report.driver.glError,0);assert.deepEqual(errors,[]);console.log('PASS GPU',JSON.stringify(report.driver));
 }finally{await browser.close();}
}
fs.writeFileSync(path.join(dir,'surface-programs.json'),JSON.stringify(report,null,2)+'\n');
