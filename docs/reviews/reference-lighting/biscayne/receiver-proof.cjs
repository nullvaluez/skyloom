// Read-only diagnostic on a parked capture frame. Render one temporary
// receiver probe using that frame's real scene depth, uniforms and the
// material's own normal / irradiance expressions. The native game frame,
// stick trace, simulation clock, and normal cloud target are left alone.
function measureAircraftReceiver(){
  const q=window.__bayTake,c=q?.cloud,r=q?.renderer,m=c?.r25?.composite;
  if(!m?.uniforms?.uBayNearbySun||m.uniforms.uBayNearbySun.value.w<0)return null;
  const fs=m.fragmentShader,fn=(sig)=>{
    const at=fs.indexOf(sig);if(at<0)throw Error('Missing receiver diagnostic function '+sig);
    const start=fs.indexOf('{',at);let j=start+1,n=1;
    while(n&&j<fs.length){if(fs[j]==='{')n++;if(fs[j]==='}')n--;j++;}
    return fs.slice(at,j);
  };
  const i=fs.indexOf('vec3 n=cross(bayDX,bayDY);'),j=fs.indexOf('baySurfaceLight=mix(baySurfaceLight,directFraction,bayProbe);',i);
  if(i<0||j<0)throw Error('Could not locate actual local receiver lighting expression');
  const distance=fs.includes('float tsSceneDistanceAt(')?'tsSceneDistanceAt':'distanceAt',normal=fs.slice(i,j);
  const fragment=`varying vec2 vUv; uniform sampler2D sceneDepth;uniform mat4 inverseProjection,cameraWorld;
   uniform vec2 bendCenter;uniform float bendK,metricScale,reverseDepth,day,cloudMix;
   uniform vec3 eye,uCinemaKey,uCinemaKeyColor,uCinemaFill; uniform vec4 uCinemaAir,uBayNearbySun;
   ${fn('float cloudDepthAt(')} ${fn('vec3 metric(')} ${fn('vec3 viewAt(')}
   ${fn('vec3 rayAt(')} ${fn('float '+distance+'(')}
   void main(){
    vec3 p=metric(eye+rayAt(vUv)*${distance}(vUv));vec3 bayDX=dFdx(p),bayDY=dFdy(p);
    vec3 toPixel=p-metric(eye);float bayMetres=length(toPixel);vec3 bayView=toPixel/max(bayMetres,1.);
    vec3 shadowDir=uCinemaKey;
    ${normal}
    // Flight is at 1,650 m above the open bay. Restrict to the actual
    // depth samples within 12 m of the Skylark and omit edge quads.
    if(length(p-uBayNearbySun.xyz)>12.||continuous<.5){gl_FragColor=vec4(0.);return;}
    float incidence=dot(n,shadowDir);
    // Encode the hemisphere before quantization; a barely positive dot
    // must not be grouped with the truly away-facing half.
    gl_FragColor=vec4(incidence<=0.?0.:incidence>.5?1.:.5,directFraction,day*cloudMix*directFraction*(1.-uBayNearbySun.w),1.);
   }`;
  const w=r.domElement.width,h=r.domElement.height,t=new c.target.constructor(w,h,{depthBuffer:false,stencilBuffer:false});
  const mat=new m.constructor({vertexShader:m.vertexShader,fragmentShader:fragment,uniforms:m.uniforms,depthTest:false,depthWrite:false,toneMapped:false});
  const previous=r.getRenderTarget(),previousMat=c.fullscreenMaterial,bytes=new Uint8Array(w*h*4);
  try{r.setRenderTarget(t);c.fullscreenMaterial=mat;r.render(c.scene,c.camera);r.readRenderTargetPixels(t,0,0,w,h,bytes);}
  finally{c.fullscreenMaterial=previousMat;r.setRenderTarget(previous);mat.dispose();t.dispose();}
  const groups={sunFacing:{n:0,f:0,delta:0},awayFacing:{n:0,f:0,delta:0},side:{n:0,f:0,delta:0}};
  for(let a=0;a<bytes.length;a+=4){if(!bytes[a+3])continue;
    const group=bytes[a]>220?groups.sunFacing:!bytes[a]?groups.awayFacing:groups.side;
    group.n++;group.f+=bytes[a+1]/255;group.delta+=bytes[a+2]/255;}
  for(const g of Object.values(groups)){g.meanSolarFraction=g.f/Math.max(g.n,1);g.meanLocalAttenuation=g.delta/Math.max(g.n,1);delete g.f;delete g.delta;}
  return{method:'Separate shader using the actual captured depth, live aircraft sunlight and the linked program’s direct-fraction calculation. Interior pixels within 12 m of the Skylark. Sun-facing N·L>.5, away-facing N·L≤0. meanLocalAttenuation is the estimated solar fraction × occlusion in linear light before atmospheric visibility, channel weights and tone mapping. It is not a display pixel difference.',probeT:m.uniforms.uBayNearbySun.value.w,worldBuffer:[w,h],groups};
}
module.exports={measureAircraftReceiver};
