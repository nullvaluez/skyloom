import fs from 'node:fs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {PHOTO_FIELD_GLSL,photoCloudDensity,loadPhotoWeather} from '../lib/fly/photo-cloud-field.js';
import {loadCinemaCloudVolume,sampleCinemaCloudVolume} from '../lib/fly/cinema-cloud-volume.js';
import {cinemaBankData} from '../lib/fly/cinema-cloud.js';
const shape=fs.readFileSync('public/materials/photo-clouds/cumulus.rgba'),near=fs.readFileSync('public/materials/photo-clouds/neighbours.rg');
const noise=fs.readFileSync('public/materials/cinema-v1/cloud-density.rg'),atlas=fs.readFileSync('public/materials/photo-clouds/weather.rgba');
const old=globalThis.fetch;globalThis.fetch=async url=>{const d=fs.readFileSync('public'+url);return{ok:true,arrayBuffer:async()=>d.buffer.slice(d.byteOffset,d.byteOffset+d.length)};};
await Promise.all([loadPhotoWeather(),loadCinemaCloudVolume()]);globalThis.fetch=old;
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11']});
try{
 const page=await browser.newPage();const result=await page.evaluate(({src,vol,wx,sv,ids,seeds})=>{
  const c=document.createElement('canvas');c.width=128;c.height=96;const g=c.getContext('webgl2');
  if(!g.getExtension('EXT_color_buffer_float'))throw Error('RGBA32F WebGL2 required');
  const compile=(ty,s)=>{const h=g.createShader(ty);g.shaderSource(h,s);g.compileShader(h);if(!g.getShaderParameter(h,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(h));return h;};
  const p=g.createProgram();g.attachShader(p,compile(g.VERTEX_SHADER,'#version 300 es\nvoid main(){vec2 q=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(q*2.-1.,0.,1.);}'));
  g.attachShader(p,compile(g.FRAGMENT_SHADER,'#version 300 es\nprecision highp float;precision highp sampler3D;uniform sampler3D cinemaNoiseVolume;uniform float coverage,cinemaNoiseReady,thickness;out vec4 pixel;'+src+`
void main(){vec2 id=gl_FragCoord.xy-.5;float h=-.37+mod(id.x*23.+id.y*19.,127.)/126.*1.26;
 vec3 q=vec3((id.x*1024.+id.y*173.)/1024.,h*2400./1024.,(id.y*1367.+id.x*43.)/1024.);
 float d=cinemaDensity(q,0.,h),r=cinemaDensity(q+vec3(128.,0.,-128.),0.,h),m=cinemaDensity(q,190.,h);
 pixel=vec4(d,r,m,1.);}`));g.linkProgram(p);if(!g.getProgramParameter(p,g.LINK_STATUS))throw Error(g.getProgramInfoLog(p));g.useProgram(p);
  const bytes=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
  const t=g.createTexture();g.activeTexture(g.TEXTURE1);g.bindTexture(g.TEXTURE_2D,t);g.texImage2D(g.TEXTURE_2D,0,g.RGBA8,512,512,0,g.RGBA,g.UNSIGNED_BYTE,bytes(wx));
  for(const a of [g.TEXTURE_MIN_FILTER,g.TEXTURE_MAG_FILTER])g.texParameteri(g.TEXTURE_2D,a,g.LINEAR);
  for(const a of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T])g.texParameteri(g.TEXTURE_2D,a,g.REPEAT);g.uniform1i(g.getUniformLocation(p,'uPhotoWeather'),1);
  g.activeTexture(g.TEXTURE2);const vv=g.createTexture();g.bindTexture(g.TEXTURE_3D,vv);g.texImage3D(g.TEXTURE_3D,0,g.RGBA8,128,48,128,0,g.RGBA,g.UNSIGNED_BYTE,bytes(sv));g.texParameteri(g.TEXTURE_3D,g.TEXTURE_MIN_FILTER,g.LINEAR);g.texParameteri(g.TEXTURE_3D,g.TEXTURE_MAG_FILTER,g.LINEAR);g.texParameteri(g.TEXTURE_3D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);g.uniform1i(g.getUniformLocation(p,'uPhotoCumulus'),2);
  const table=(unit,w,h,internal,format,type,v,name)=>{g.activeTexture(g.TEXTURE0+unit);g.bindTexture(g.TEXTURE_2D,g.createTexture());g.texImage2D(g.TEXTURE_2D,0,internal,w,h,0,format,type,v);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.NEAREST);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.NEAREST);g.uniform1i(g.getUniformLocation(p,name),unit);};
  table(3,512,512,g.RG8,g.RG,g.UNSIGNED_BYTE,bytes(ids),'uPhotoNeighbours');table(4,16,16,g.RGBA32F,g.RGBA,g.FLOAT,new Float32Array(seeds),'uPhotoBanks');g.uniform1f(g.getUniformLocation(p,'thickness'),2400);
  g.activeTexture(g.TEXTURE0);const n=g.createTexture();g.bindTexture(g.TEXTURE_3D,n);g.texImage3D(g.TEXTURE_3D,0,g.RG8,64,64,64,0,g.RG,g.UNSIGNED_BYTE,bytes(vol));g.generateMipmap(g.TEXTURE_3D);
  for(const a of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T,g.TEXTURE_WRAP_R])g.texParameteri(g.TEXTURE_3D,a,g.REPEAT);g.texParameteri(g.TEXTURE_3D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);g.texParameteri(g.TEXTURE_3D,g.TEXTURE_MAG_FILTER,g.LINEAR);
  const fb=g.createFramebuffer(),out=g.createTexture();g.bindTexture(g.TEXTURE_2D,out);g.texImage2D(g.TEXTURE_2D,0,g.RGBA32F,128,96,0,g.RGBA,g.FLOAT,null);g.bindFramebuffer(g.FRAMEBUFFER,fb);g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,out,0);if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)throw Error('incomplete framebuffer');
  g.uniform1f(g.getUniformLocation(p,'cinemaNoiseReady'),1);g.uniform1f(g.getUniformLocation(p,'coverage'),.608);g.drawArrays(g.TRIANGLES,0,3);
  const f=new Float32Array(128*96*4);g.readPixels(0,0,128,96,g.RGBA,g.FLOAT,f);return{rgba:Array.from(f),renderer:g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),error:g.getError()};
 },{src:PHOTO_FIELD_GLSL,vol:noise.toString('base64'),wx:atlas.toString('base64'),sv:shape.toString('base64'),ids:near.toString('base64'),seeds:Array.from(cinemaBankData())});
 const {rgba,renderer,error}=result,errors=[];let wrap=0,hits=0,cpuHits=0,subBaseHits=0,cpuSubBaseHits=0;
 for(let j=0;j<96;j++)for(let i=0;i<128;i++){const k=4*(i+128*j),h=-.37+((i*23+j*19)%127)/126*1.26;
  const d=photoCloudDensity(i*1024+j*173,1500+h*2400,j*1367+i*43,{base:1500,thickness:2400,coverage:.608},sampleCinemaCloudVolume);
  errors.push(Math.abs(d-rgba[k]));wrap=Math.max(wrap,Math.abs(rgba[k+1]-rgba[k]));if(rgba[k]>.015){hits++;if(h<-.01)subBaseHits++;}if(d>.015){cpuHits++;if(h<-.01)cpuSubBaseHits++;}
 }
 errors.sort((a,b)=>a-b);const stat={error,renderer,samples:errors.length,hits,cpuHits,subBaseHits,cpuSubBaseHits,maxCPUError:errors.at(-1),p99CPUError:errors[Math.floor(errors.length*.99)],maxWrapError:wrap};
 // Occupancy is controlled by the weather field and may change between art
 // iterations. Compare occupancy on GPU with an independent CPU evaluation
 // of these coordinates. The separate sky-cover test measures weather truth.
 const pass=error===0&&stat.maxCPUError<.025&&stat.p99CPUError<.013&&wrap<.003&&cpuSubBaseHits>35&&cpuHits>350&&cpuHits<.8*errors.length&&Math.abs(cpuHits-hits)<6&&Math.abs(cpuSubBaseHits-subBaseHits)<4;
 const out=process.argv[2];if(out)fs.writeFileSync(out,JSON.stringify({status:pass?'PASS':'FAIL',...stat},null,2)+'\n');console.log(stat);assert.ok(pass,JSON.stringify(stat));
}finally{await browser.close();}
