// Native/Classic bulb geometry is untouched. Check the real stock material
// composition and its detector-space point-spread function at night.
import assert from 'node:assert/strict';import {register} from 'node:module';import fs from 'node:fs';import path from 'node:path';
register('./_node-resolve.mjs',import.meta.url);
const {photoHouseTwilight:night,PHOTO_LAMP_RADIUS_M:radius,PHOTO_LAMP_FILTER_PX:blur,applyPhotoHouseLights:apply}=await import('../lib/fly/photo-house-lights.js');
const {applyBendAnchor}=await import('../lib/fly/toy-world/world-bend.js'),T=await import('three');
const radians=d=>d*Math.PI/180,rows={};
for(const a of [20,7,2.55,.75,0,-1,-3,-5.5,-12])rows[a]=night(Math.sin(radians(a)));
assert.equal(rows[2.55],0);assert.equal(rows[-12],1);assert(rows[-3]>rows[-1]&&rows[-1]>rows[0]&&rows[0]>0);
const assembled=active=>{const m=new T.MeshBasicMaterial({color:'#ffd9a0',blending:T.AdditiveBlending,transparent:true,depthWrite:false});applyBendAnchor(m);if(active)apply(m);
 const s={vertexShader:T.ShaderLib.basic.vertexShader,fragmentShader:T.ShaderLib.basic.fragmentShader,uniforms:T.UniformsUtils.clone(T.ShaderLib.basic.uniforms)};
 m.onBeforeCompile(s,{});return {m,s};};
const stock=assembled(false),{m,s}=assembled(true);assert(!stock.s.vertexShader.includes('vPhotoLampArea'));assert(s.vertexShader.includes('transformed*=sqrt(lampArea);'));assert(s.fragmentShader.includes('diffuseColor.rgb*=vPhotoLampArea;'));
assert(s.uniforms.uBendCenter&&s.uniforms.uBendK&&s.uniforms.uEdgeFade&&s.uniforms.uPhotoLampRows===m.userData.photoLampRaster);
let worst=0;for(const k of [1,1.1,2.8])for(const height of [390,720,900,1440,2160])for(const fov of [25,55,76]){
 let previous=Infinity;for(const metres of [8,80,160,450,1200,2600]){
  const mpp=2*k*metres*Math.tan(radians(fov)*.5)/height,r=k*radius,area=1+(blur*mpp/r)**2,support=r*Math.sqrt(area)/mpp;
  const energy=support*support/area,ideal=(r/mpp)**2;assert(Math.abs(energy/ideal-1)<2e-14&&support>=blur&&energy<previous);
  worst=Math.max(worst,Math.abs(energy/ideal-1));previous=energy;
 }
}
const report={twilight:rows,stockKey:stock.m.customProgramCacheKey(),candidateKey:m.customProgramCacheKey(),radiusMetres:radius,filterRadiusPixels:blur,checks:270,worstIntegratedFluxRelativeError:worst,driver:null};
if(process.argv.includes('--driver')){
 const {chromium}=await import('playwright'),browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11']});
 try{const p=await browser.newPage();await p.route('http://house.test/**',route=>{const name=new URL(route.request().url()).pathname.slice(1);
   if(!name)return route.fulfill({contentType:'text/html',body:'<canvas id="c"></canvas>'});if(!/^three\.(?:module|core)\.js$/.test(name))return route.abort();return route.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.resolve('node_modules/three/build',name))});});await p.goto('http://house.test/');
   report.driver=await p.evaluate(async({vs,fs,radius})=>{const t=await import('/three.module.js'),r=new t.WebGLRenderer({canvas:document.querySelector('canvas'),antialias:true});r.setSize(256,256,false);r.setClearColor(0,1);
    const gl=r.getContext(),sc=new t.Scene(),cam=new t.PerspectiveCamera(55,1,.1,10000),m=new t.MeshBasicMaterial({color:'#ffd9a0',transparent:true,blending:t.AdditiveBlending,depthWrite:false});
    m.onBeforeCompile=s=>{s.vertexShader=vs;s.fragmentShader=fs;s.uniforms.uBendCenter={value:new t.Vector2()};s.uniforms.uBendK={value:0};s.uniforms.uEdgeFade={value:new t.Vector2(80000,90000)};s.uniforms.uPhotoLampRows={value:256};};
    const mesh=new t.InstancedMesh(new t.SphereGeometry(1,6,4),m,1),M=new t.Matrix4();M.makeScale(radius,radius,radius);mesh.setMatrixAt(0,M);sc.add(mesh);
    const obs=[];for(const [metres,alpha] of [[60,0],[60,1],[250,1],[600,1]]){cam.position.z=metres;m.opacity=alpha;r.render(sc,cam);const out=new Uint8Array(256*256*4);gl.readPixels(0,0,256,256,gl.RGBA,gl.UNSIGNED_BYTE,out);let peak=0,count=0;for(let i=0;i<out.length;i+=4){peak=Math.max(peak,out[i]);if(out[i])count++;}obs.push({metres,alpha,count,peak});}
    const program=r.info.programs[0].program,ret={linked:gl.getProgramParameter(program,gl.LINK_STATUS),glError:gl.getError(),samples:obs};r.dispose();return ret;
   },{vs:s.vertexShader,fs:s.fragmentShader,radius});assert(report.driver.linked&&report.driver.glError===0);assert.equal(report.driver.samples[0].peak,0);for(const a of report.driver.samples.slice(1))assert(a.peak>0&&a.count>0&&a.count<32);
 }finally{await browser.close();}
}
console.log(JSON.stringify(report));
