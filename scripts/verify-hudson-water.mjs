// Pass the production surface code a fully resident river. A fixed world
// sample must stay water as the aircraft crosses unrelated street pages.
// Run separately from the offline node suite. Requires Chrome + WebGL2.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { chromium } from 'playwright';
import { installUrlFlags } from '../lib/fly/fly-pins.js';

globalThis.window={location:{search:'?flags=SCENERY_DEPTH'}};
installUrlFlags();
register('./_node-resolve.mjs',import.meta.url);
const { WORLD_M:W, detailWindow, surfaceWindowStart }=await import('../lib/fly/world-detail.js');
const { packedEarthBand }=await import('../lib/fly/world-detail-material.js');
const { COASTAL_WATER_GLSL:sea }=await import('../lib/fly/coastal-water.js');
const { createSatelliteArchitectureMaterial }=await import('../lib/fly/satellite-architecture-material.js');
const { ShaderLib,UniformsUtils }=await import('three');
const { useFlyStore }=await import('../stores/fly-store.js');
delete globalThis.window;
useFlyStore.setState({mapStyle:'satellite',visuals:'enhanced'});
for(const distant of [false,true]){
  const m=createSatelliteArchitectureMaterial({distant});
  const s={uniforms:UniformsUtils.clone(ShaderLib.standard.uniforms),
    vertexShader:ShaderLib.standard.vertexShader,fragmentShader:ShaderLib.standard.fragmentShader};
  m.onBeforeCompile(s,{capabilities:{getMaxAnisotropy:()=>1}});
  for(const term of ['vec3 cityCuts=uCinema>.5?', 'vec3 cityTint=uCinema>.5?'])
    assert.ok(s.fragmentShader.includes(term),'near/far cladding and glass keep their color on Low');
  assert.ok(s.fragmentShader.includes('uLookFacade>.5 && face>.5 && uFlightFacadeReady>.5'),
    'photographic sampling still requires the expensive tier');
  m.dispose();
}

const point=(lon,lat)=>[W*lon/360,-W*Math.asinh(Math.tan(lat*Math.PI/180))/(2*Math.PI)];
const river=point(-74.016,40.7521);
const poses=Array.from({length:121},(_,i)=>{
  const t=i/120, yaw=t*4*Math.PI/180;
  const aircraft=point(-73.9805-.0184*t,40.7515+.0006*t);
  // Interpolate the two observed chase poses, rebasing the local origin.
  const aim=[Math.cos(yaw)*.988,Math.sin(yaw)*.988];
  const camera=aircraft.map((v,j)=>v+311*aim[j]);
  const street=detailWindow(...camera,-aim[0],-aim[1],-.116,16,8);
  const legacyCenter=camera.map((v,j)=>(v+W/2)/street.span-[street.west,street.north][j]-aim[j]*8*.23*(1-.116));
  const anchor=aircraft.map(v=>Math.round(v/256)*256);
  const local=p=>p.map((v,j)=>v-anchor[j]);
  const bands=[11,12,14].map(z=>{
    const span=W/2**z;
    const start=aircraft.map(p=>surfaceWindowStart(p,span)*span-W/2);
    const legacyCell=river.map((p,j)=>(p+W/2)/span-Math.floor((aircraft[j]+W/2)/span)+1);
    return {bounds:[...local(start),span,4],legacyCell};
  });
  return {bands,focus:local(aircraft),sample:local(river),legacyCenter};
});
const regional=sea.slice(sea.indexOf('uniform vec4 uSeaRegionMap;'),sea.indexOf('float seaHash('));
assert.ok(regional.includes('float shelf='));
const shader=`#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uEarthAppearance,refAtlas;
uniform vec2 uSurfaceFocus,probe,oldCenter,oldCell[3];
const float uPainterly=0.,uEarthTime=10.,uCinema=1.;
vec4 earthKinds(float id){return vec4(0.);}
vec3 earthNaturalKinds(float id){return vec3(0.);}
float worldClassCoverage(float id){return 0.;}
${regional}
${[0,1,2].map(i=>packedEarthBand(i,4,[0,0],1)).join('\n')}
out vec4 result;
void main(){
 float w,id,paint; vec4 kinds,p; vec3 natural;
 float old=0.,water=0.;
 // Previous shader's street-relative radius as a negative control.
 for(int i=0;i<3;i++){
   vec2 d=abs(oldCell[i]-oldCenter),edge=min(oldCell[i],4.-oldCell[i]);
   float rim=min(min(edge.x,edge.y),3.5-max(d.x,d.y));
   old=mix(old,1.,smoothstep(0.,.65,rim));
 }
 ${[0,1,2].map(i=>`{
   vec4 s=earthBand${i}(probe,vec3(0.),0.,w,id,paint,kinds,p,natural);
   water=mix(water,smoothstep(.68,.99,s.a),w);
 }`).join('\n')}
 float harbour=seaRegional(refAtlas,vec2(.25,.5)).a;
 float shelf=seaRegional(refAtlas,vec2(.75,.5)).a;
 result=vec4(old,water,harbour,shelf);
}`;
const browser=await chromium.launch({channel:process.env.FLY_BROWSER_CHANNEL||(process.platform==='win32'?'chrome':undefined),
  args:[process.platform==='win32'?'--use-angle=d3d11':'--use-angle=swiftshader','--ignore-gpu-blocklist']});
try{
  const page=await browser.newPage();
  const result=await page.evaluate(({shader,poses})=>{
    const canvas=document.createElement('canvas');
    canvas.width=poses.length;canvas.height=1;
    const gl=canvas.getContext('webgl2',{antialias:false,premultipliedAlpha:false});
    if(!gl)throw Error('WebGL2 unavailable');
    const prog=gl.createProgram();
    for(const [type,src] of [[gl.FRAGMENT_SHADER,shader],[gl.VERTEX_SHADER,`#version 300 es
      void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,0.,1.);}`]]){
      const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
      gl.attachShader(prog,s);
    }
    gl.linkProgram(prog);
    if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    const loc=name=>gl.getUniformLocation(prog,name);
    function texture(unit,w,h,levels,bytes){
      gl.activeTexture(gl.TEXTURE0+unit);
      gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
      gl.texStorage2D(gl.TEXTURE_2D,levels,gl.RGBA8,w,h);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST_MIPMAP_NEAREST);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
      gl.texSubImage2D(gl.TEXTURE_2D,levels-1,0,0,w>>(levels-1),h>>(levels-1),gl.RGBA,gl.UNSIGNED_BYTE,bytes);
    }
    texture(0,16,16,1,new Uint8Array(16*16*4).fill(255));
    texture(1,4,2,2,new Uint8Array([6,20,9,255,10,66,56,255]));
    gl.uniform1i(loc('refAtlas'),1);
    gl.uniform4f(loc('uSeaRegionMap'),0,0,1,1);
    gl.uniform4f(loc('uSeaRegionCam'),.5,.5,1,2);
    gl.uniform1f(loc('uSeaRegionGain'),1);
    poses.forEach(({focus,sample,bands,legacyCenter},index)=>{
      gl.uniform2fv(loc('uSurfaceFocus'),focus);gl.uniform2fv(loc('probe'),sample);
      gl.uniform2fv(loc('oldCenter'),legacyCenter);
      bands.forEach(({bounds,legacyCell},i)=>{
        gl.uniform4fv(loc('uEarthBounds'+i),bounds);
        gl.uniform2fv(loc('oldCell['+i+']'),legacyCell);
      });
      gl.viewport(index,0,1,1);gl.drawArrays(gl.TRIANGLES,0,3);
    });
    const data=new Uint8Array(canvas.width*4);
    gl.readPixels(0,0,canvas.width,1,gl.RGBA,gl.UNSIGNED_BYTE,data);
    if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL error reading surface probe');
    const channel=j=>data.filter((_,i)=>i%4===j);
    return {samples:canvas.width,oldMissing:channel(0).filter(v=>v===0).length,
      oldWeak:channel(0).filter(v=>v<128).length,full:channel(1).filter(v=>v===255).length,
      harbour:Math.max(...channel(2)),shallows:Math.min(...channel(3))};
  },{poses,shader});
  console.log(result);
  assert.ok(result.oldMissing>0 && result.oldWeak>20,'control should expose the disappearing water');
  assert.equal(result.full,poses.length,'all three bands loaded, fixed open-water sample');
  assert.equal(result.harbour,0,'green capture cannot override the water body');
  assert.ok(result.shallows>120,'shallow turquoise tint is retained');
}finally{await browser.close();}
