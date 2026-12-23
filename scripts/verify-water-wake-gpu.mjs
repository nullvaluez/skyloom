// node scripts/verify-water-wake-gpu.mjs
// Read the real WebGL2 surface response in metres from a fixed patch.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bindSwell } from '../lib/fly/ocean-swell.js';
import { sampleOcean } from '../lib/fly/ocean-waves.js';
import { GRID_SIZE } from '../lib/fly/water-grid.js';
import { chromium } from 'playwright';
import { installUrlFlags } from '../lib/fly/fly-pins.js';
globalThis.window={location:{search:'?flags=WATER_DYNAMICS,PHOTO_SURFACES'}};
installUrlFlags();
const { COASTAL_WATER_GLSL, advanceSea, COASTAL_WATER_UNIFORMS:u } = await import('../lib/fly/coastal-water.js');
delete globalThis.window;
const fields=readFileSync(new URL('../public/materials/water/wave-fields-v1.rgba',import.meta.url));
assert.equal(fields.length,256*66*4);
bindSwell(fields);
u.uWaveBands.value.z=1;
for(let i=0;i<600;i++) advanceSea(1/60);
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu']})
 .catch(()=>chromium.launch({headless:true,executablePath:process.env.FLY_CHROMIUM||undefined,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}));
try {
 const page=await browser.newPage();
 const result=await page.evaluate(({source,waves,driftB,driftC,fields,size})=>{
  const canvas=document.createElement('canvas');
  canvas.width=256; canvas.height=128;
  const gl=canvas.getContext('webgl2',{antialias:false});
  const prog=gl.createProgram();
  function attach(type,src){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,src);
    gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(prog,shader);
  }
  attach(gl.VERTEX_SHADER,`#version 300 es
    void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0.,1.);}`);
  attach(gl.FRAGMENT_SHADER,`#version 300 es
    precision highp float;
    #define texture2D texture
    uniform float mask, shiftX, lit;
    #define OCEAN_FIELD_TOP 0.
    #define WATER_GRID_ATLAS
    uniform sampler2D uEarthAppearance;
    out vec4 pixel;
    ${source}
    void main(){
      if(lit>3.5) {
        SeaSample s=seaSample(vec2(12.),0.,.05);
        s.lace=1.;s.crest=8.;s.fine=4.;
        float nearCap=windFoam(s,.05);
        float distant=windFoam(s,1.);
        s.fine=0.;
        pixel=vec4(nearCap,distant,windFoam(s,.05),1.);
        return;
      }
      if(lit>2.5) {
        vec2 p=vec2(gl_FragCoord.x-.5,62.);
        float height=seaSample(p,0.,.05).height;
        pixel=vec4(.5+height*.25,0.,0.,1.);
        return;
      }
      if(lit>1.5) {
        vec4 sampleGrid=readWaterGrid(vec2(gl_FragCoord.x-.5,32.),mask);
        pixel=vec4(.5+sampleGrid.w*16.,.5+sampleGrid.x,0.,1.);
        return;
      }
      vec2 p=(gl_FragCoord.xy-vec2(128.,40.))*.125;
      SeaSample s=seaSample(p+vec2(shiftX,0.),1.,.125);
      float foam=disturbWater(s,p,.125,mask);
      if(lit>0.) {
        vec3 eye=normalize(vec3(0.,.4,1.));
        vec3 light=normalize(vec3(.8,.6,0.));
        pixel=vec4(coastalWater(vec3(p.x,0.,p.y),p,eye,light,light,1.,0.,0.,1.,.125,mask,vec4(0.)),1.);
      } else pixel=vec4(s.slope+.5,s.unresolved,foam);
    }`);
  gl.linkProgram(prog);
  if(!gl.getProgramParameter(prog,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog); gl.disable(gl.DITHER);
  const loc=name=>gl.getUniformLocation(prog,name);
  const v=(name,...args)=>gl.uniform4f(loc(name),...args);
  const draw=(count,mask=1,offset=0,lit=0)=>{
    gl.uniform1f(loc('mask'),mask);
    gl.uniform1f(loc('shiftX'),offset);
    gl.uniform1f(loc('lit'),lit);
    v('uWashBounds',0,0,1,count);
    gl.drawArrays(gl.TRIANGLES,0,3);
    const bytes=new Uint8Array(256*128*4);
    gl.readPixels(0,0,256,128,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
    return bytes;
  };
  const diff=(a,b)=>a.reduce((m,x,i)=>Math.max(m,Math.abs(x-b[i])),0);
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,size+256,size,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
  gl.texSubImage2D(gl.TEXTURE_2D,0,size,0,256,66,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(fields));
  v('uWaveBands',.022,.05,0,0);
  const fallback=draw(0);
  v('uWaveBands',.022,.05,1,0);
  const fieldEffect=diff(fallback,draw(0));
  v('uSeaState',1,0,5,.00092);
  v('uWashBox',-24,-24,24,24);
  v('uWashPath0',0,0,0,5); v('uWashPath1',0,15,.25,5.2);
  v('uWashPower0',12,27,2,1); v('uWashPower1',12,27,2,1);
  // Straddle zero with two millimetre values that cross a high-byte
  // boundary. Check the endpoints, the filtered midpoint and the mask.
  gl.texSubImage2D(gl.TEXTURE_2D,0,16,32,2,1,gl.RGBA,gl.UNSIGNED_BYTE,
    new Uint8Array([128,128,127,158,128,128,128,98]));
  v('uWaveGrid',-32,-32,.5,8);
  const levels=draw(0,1,0,2),masked=draw(0,0,0,2);
  const profile=[levels[0],levels[4],levels[8],masked[0]];
  v('uWaveGrid',0,0,0,0);
  const base=draw(0), wash=draw(1), land=draw(1,.4);
  let left=0,right=0,centre=0,ahead=0;
  for(let y=0;y<128;y++) for(let x=0;x<256;x++){
    const i=(y*256+x)*4;
    if(y<40) ahead=Math.max(ahead,Math.abs(base[i+2]-wash[i+2]),wash[i+3]);
    if(y<90) continue;
    if(x<124) left+=wash[i+3];
    else if(x>131) right+=wash[i+3];
    else centre+=wash[i+3];
  }
  const wrap=diff(wash,draw(1,1,4096));
  for(const [name,value] of waves)v(name,...value);
  v('uSeaDriftB',...driftB);
  gl.uniform2f(loc('uSeaDriftC'),...driftC);
  const sampled=draw(0,1,0,3);
  const elevations=[0,16,40,118,214,250].map(x=>(sampled[x*4]/255-.5)*4);
  const motion=diff(base,draw(0)),lighting=diff(draw(0,1,0,1),draw(1,1,0,1));
  v('uWashImpact',0,0,.25,1);v('uWashAxis',0,-1,1,1);
  const impact=draw(0),dry=draw(0,0);
  v('uWashImpact',0,0,1.2,1);
  const expired=diff(dry,draw(0));
  // A 9 g arc at 20 m/s exaggerated to put three joints into this patch.
  // Read unresolved variance without the background, so ordinary sea
  // noise cannot conceal a jump between the left and right lanes.
  const radius=20*20/(9*9.81);
  for(let i=0;i<5;i++){
    const angle=5*i/radius;
    v('uWashPath'+i,radius*(1-Math.cos(angle)),radius*Math.sin(angle),.25*i,1.8);
    v('uWashPower'+i,4,17,1.6,1);
  }
  const arc=draw(4);
  let centreStep=0;
  for(let i=1;i<4;i++){
    const angle=5*i/radius;
    const x=Math.round(128+8*radius*(1-Math.cos(angle)));
    const y=Math.round(40+8*radius*Math.sin(angle));
    const j=(y*256+x)*4+2;
    for(const step of [-4,4,-1024,1024])
      centreStep=Math.max(centreStep,Math.abs((arc[j]-dry[j])-(arc[j+step]-dry[j+step])));
  }
  v('uSeaState',1,0,10,.01);
  gl.uniform2f(loc('uSeaFoam'),2.5,2.5);
  const caps=Array.from(draw(0,1,0,4).slice(0,3));
  return {caps,elevations,profile,fieldEffect,left,right,centre,ahead,land:diff(base,land),wrap,motion,lighting,impact:diff(impact,dry),expired,centreStep,error:gl.getError()};
 },{size:GRID_SIZE,fields:Array.from(fields),source:COASTAL_WATER_GLSL,driftB:u.uSeaDriftB.value.toArray(),driftC:u.uSeaDriftC.value.toArray(),
    waves:Object.keys(u).filter(n=>/^u(Wave(Amplitude|Phase|Bands)|Swell|Gust)/.test(n)).map(n=>[n,u[n].value.toArray()])});
 console.log(result);
 assert.equal(result.error,0);
 assert.deepEqual(result.caps,[255,0,0],'only resolved short crests can generate wind foam');
 const xs=[0,16,40,118,214,250];
 result.elevations.forEach((y,i)=>assert.ok(Math.abs(y-sampleOcean(xs[i],62,{}).height)<.025,'CPU and shader elevation agree'));
 const [low,mid,high,dry]=result.profile;
 assert.ok(low<60 && high>195 && Math.abs(mid-127.5)<3 && Math.abs(dry-127.5)<1,'linear signed height at the GPU');
 assert.ok(result.fieldEffect>3,'Blender fields affect the rendered sea');
 assert.ok(result.right>result.left && result.left>0);
 assert.equal(result.centre+result.ahead+result.land+result.expired,0);
 assert.ok(result.centreStep<=2,'no centre seam at the segment joints');
 assert.ok(result.wrap<=1 && result.motion>2 && result.lighting>2 && result.impact>2);
 console.log('PASS lit sea, two bank-sensitive lanes, clear centre, mask, wind, wrap and impact expiry');
} finally { await browser.close(); }
