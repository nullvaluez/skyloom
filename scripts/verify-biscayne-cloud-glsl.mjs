// Link the actual assembled Enhanced materials on the host GPU without
// running the world or mistaking a pass waiting for compilation for a draw.
// node scripts/verify-biscayne-cloud-glsl.mjs path/to/output.json [--legacy-relief]
import {register} from 'node:module';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {resolve,dirname} from 'node:path';
import fs from 'node:fs';
import {chromium} from 'playwright';
for(const n of ['_node-resolve','_alias-loader','_r25-c-jsx-loader'])register('./'+n+'.mjs',import.meta.url);
const withRelief=process.argv.includes('--legacy-relief');
const withPhoto=process.argv.includes('--photo');
const flags=['BAY_LIGHT','BAY_SURFACES','BAY_CLOUDS',...(withRelief?['FLIGHT_RELIEF']:[]),...['PHOTO_LIGHT','PHOTO_SURFACES','PHOTO_CLOUDS'].map(k=>(withPhoto?'':'-')+k)];
globalThis.window={location:{search:'?flags='+flags.join(','),href:'http://localhost/'}};
const {installUrlFlags}=await import('../lib/fly/fly-pins.js');installUrlFlags();
const inert=new Proxy(function(){},{get:(_t,k)=>k===Symbol.toPrimitive?()=>0:inert,apply:()=>inert,construct:()=>inert});
globalThis.OffscreenCanvas=class{getContext(){return inert;}};
// Shader linking only uses the sampler declaration. The dormant relief
// material asks Three to create an image for its lookup texture at assembly.
if(withRelief)globalThis.document={createElementNS:()=>({addEventListener(){},removeEventListener(){}})};
const {PerspectiveCamera}=await import('three');
const {ImmersiveCloudPass}=await import('../lib/fly/immersive-cloud-pass.js');
const p=new ImmersiveCloudPass(new PerspectiveCamera(),{});p.ensureR25();
const materials=['march','filter','composite'].map(k=>{const m=p.r25[k];return{k,defs:m.defines,vs:m.vertexShader,fs:m.fragmentShader};});
const [march,,composite]=materials;
assert.equal(march.fs.includes('d*=reliefLocalWeight(t*metricRay);'),withRelief);
assert.equal(composite.fs.includes('casterVisibility*=reliefLocalWeight(length(bayCast-bayEye));'),withRelief);
assert.ok(composite.fs.includes('uniform vec4 uBayNearbySun;'));
assert.equal(march.fs.includes('photoWaterLight(p,d,'),withPhoto);
if(withPhoto&&process.argv.includes('--pmrem')){
  const {CINEMA_GLSL}=await import('../lib/fly/cinema-frame.js'),{PHOTO_ENV_CLOUD_GLSL}=await import('../lib/fly/photo-cloud-environment.js');
  const {PHOTO_GROUND_GLSL}=await import('../lib/fly/photo-ground-environment.js'),{PHOTO_CITY_GLSL}=await import('../lib/fly/photo-city-environment.js');
  const source='varying vec3 direction;'+CINEMA_GLSL+PHOTO_GROUND_GLSL+PHOTO_CITY_GLSL+PHOTO_ENV_CLOUD_GLSL+'\nvoid main(){vec3 ray=normalize(direction);vec3 c=cinemaSky(ray);c=photoTerrainEnvironment(ray,c);c=photoCloudEnvironment(ray,c);c=photoCityEnvironment(ray,c);gl_FragColor=vec4(c,1.);}';
  materials.push({k:'cloud-aware PMREM source',defs:{},vs:'varying vec3 direction;void main(){direction=position;gl_Position=vec4(position.xy,0.,1.);}',fs:source});
}
// Export the *assembled* source for a diagnostic shutter in an existing
// Enhanced scene. These experimental frames are distinct from rebuilt media.
const dump=process.argv.find(x=>x.startsWith('--dump-march='))?.slice(13);
if(dump){const text=materials.find(x=>x.k==='march').fs;fs.mkdirSync(dirname(resolve(dump)),{recursive:true});fs.writeFileSync(resolve(dump),text);console.log(createHash('sha256').update(text).digest('hex'),dump);process.exit(0);}
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11']});
try{
  const page=await browser.newPage();
  const result=await page.evaluate(inputs=>{
    const gl=document.createElement('canvas').getContext('webgl2');
    const head='#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;precision highp sampler3D;\n#define texture2D texture\n#define textureCube texture\n';
    const shader=(t,src)=>{const s=gl.createShader(t);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;};
    const programs=inputs.map(m=>{
      const defs=Object.entries(m.defs||{}).map(([k,v])=>'#define '+k+' '+v+'\n').join('');
      const vs=shader(gl.VERTEX_SHADER,head+defs+'#define varying out\nin vec3 position;in vec2 uv;\n'+m.vs);
      const fs=shader(gl.FRAGMENT_SHADER,head+defs+'#define varying in\nout vec4 fragmentColor;\n#define gl_FragColor fragmentColor\n'+m.fs);
      const p=gl.createProgram();gl.attachShader(p,vs);gl.attachShader(p,fs);gl.linkProgram(p);
      if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(m.k+' '+gl.getProgramInfoLog(p));
      return {material:m.k,activeUniforms:gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS),linked:true};
    });
    return{gpu:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),glError:gl.getError(),programs};
  },materials);
  assert.equal(result.glError,0);
  result.flags=flags;
  for(let i=0;i<materials.length;i++){
    result.programs[i].fragmentSHA256=createHash('sha256').update(materials[i].fs).digest('hex');
    result.programs[i].vertexSHA256=createHash('sha256').update(materials[i].vs).digest('hex');
    result.programs[i].defines=materials[i].defs;
  }
  const file=resolve(process.argv[2]||'.graphics-review/biscayne-lighting-v2/checks/final-assembled-cloud-glsl.json');
  fs.mkdirSync(dirname(file),{recursive:true});fs.writeFileSync(file,JSON.stringify(result,null,2)+'\n');console.log(result);
}finally{await browser.close();}
