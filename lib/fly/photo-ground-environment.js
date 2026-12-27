import {CanvasTexture,LinearFilter,SRGBColorSpace,Vector4} from 'three';
const WORLD=40075016.68558,N=64;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const PHOTO_GROUND_GLSL=`
uniform sampler2D uPhotoGroundMap;uniform vec4 uPhotoProbeBox;uniform vec3 uPhotoGroundExitance;
vec3 photoTerrainEnvironment(vec3 ray,vec3 sky){
 if(ray.y>=0.)return sky;
 float len=uPhotoProbeBox.z/max(.0005,-ray.y);
 vec2 uv=uPhotoProbeBox.xy+ray.xz*(len*uPhotoProbeBox.w);
 float edge=1.-smoothstep(.43,.50,max(abs(uv.x-.5),abs(uv.y-.5)));
 vec3 ortho=texture2D(uPhotoGroundMap,vec2(uv.x,1.-uv.y)).rgb;
 // Uncalibrated orthophotography is a low-frequency colour proxy. Bound its
 // reflectance and preserve differences between water, vegetation and roofs.
 vec3 albedo=clamp(ortho*.88+vec3(.012),vec3(.02),vec3(.59));
 vec3 L=mix(uPskyGround,albedo*uPhotoGroundExitance,edge);
 // The LUT contains actual wavelength-dependent path inscatter even on a
 // downward ray. Avoid a kilometre-scaled fictitious blue horizon strip.
 float horizon=smoothstep(.002,.075,-ray.y);
 return mix(sky,L,horizon*exp(-min(len,120000.)*.000014));
}
`;
export function geoUV(lon,lat){
  const y=clamp(lat,-85.0511,85.0511)*Math.PI/180;
  return [(lon+180)/360,(1-Math.asinh(Math.tan(y))/Math.PI)/2];
}
function decoded(x){return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;}
export function createPhotoGroundProbe(){
  const canvas=document.createElement('canvas');canvas.width=N;canvas.height=N;
  const ctx=canvas.getContext('2d',{willReadFrequently:true}), texture=new CanvasTexture(canvas);
  ctx.fillStyle='#696969';ctx.fillRect(0,0,N,N);
  texture.colorSpace=SRGBColorSpace;texture.generateMipmaps=false;texture.minFilter=LinearFilter;texture.name='resident-ground-radiance-input';
  const uniforms={uPhotoGroundMap:{value:texture},uPhotoProbeBox:{value:new Vector4(.5,.5,1,0)}};
  const stats={tiles:0,revision:0,meanAlbedo:[.14,.14,.14],ready:false};
  let last=-Infinity,signature='',cu=0,cv=0,span=0,disabled=false;
  function update(r,now){
    const f=r.flight,e=r.engine,root=e?.map?.rootTile;
    if(!root||!f||disabled)return;
    const geo=e.worldToGeo(f.pos),[u,v]=geoUV(geo.x,geo.y),k=1/Math.max(.08,Math.cos(geo.y*Math.PI/180));
    const agl=Math.max(2,(f.pos.y-(r.cinemaGeography?.groundVisualM??0)));
    if(span)uniforms.uPhotoProbeBox.value.set(.5+(u-cu)/span,.5+(v-cv)/span,agl,k/(WORLD*span));
    if(now-last<2.4)return;
    last=now;
    // Quantize span in map coordinates as well as position. Using an exact
    // altitude-derived window moves its whole pixel grid during a gentle
    // climb and needlessly re-bakes the environment while the ground is still.
    const ideal=clamp(agl*9,3500,65000)*k/WORLD;
    const extent=2**(Math.round(Math.log2(ideal)*8)/8),metres=extent*WORLD/k;
    // Snapping the sample window suppresses 1-pixel jumps as the airplane moves.
    const anchorU=Math.round(u/(extent/8))*extent/8,anchorV=Math.round(v/(extent/8))*extent/8;
    const left=anchorU-extent/2,top=anchorV-extent/2;
    const layers=[];
    function walk(t){
      if(!t?.isTile)return;
      const size=2**(-t.z),x=t.x*size,y=t.y*size;
      if(x>left+extent||y>top+extent||x+size<left||y+size<top)return;
      const m=t.model?.material, map=(Array.isArray(m)?m[0]:m)?.map, im=map?.image;
      if(t.loadState==='loaded'&&im?.width&&im?.height)layers.push([t.z,t.x,t.y,x,y,size,im,map.flipY===false]);
      if(size/extent*N>2&&t.children)for(const c of t.children)walk(c);
    }
    walk(root);
    if(!layers.length)return;
    layers.sort((a,b)=>a[0]-b[0]);
    const selected=layers.slice(0,130);
    const code=anchorU.toFixed(6)+'/'+anchorV.toFixed(6)+'/'+extent.toFixed(6)+'/'+selected.map(l=>l[0]+','+l[1]+','+l[2]).join('|');
    if(signature===code)return;
    ctx.fillStyle='#696969';ctx.fillRect(0,0,N,N);
    let count=0;
    for(const l of selected){
      const px=(l[3]-left)*N/extent,py=(l[4]-top)*N/extent,side=l[5]*N/extent;
      if(l[7])ctx.setTransform(1,0,0,-1,0,2*py+side); // came without a canvas, its last row first (raster-cache.js)
      try{ctx.drawImage(l[6],px,py,side,side);count++;}catch{/* Some textures are data-only. */}
      if(l[7])ctx.setTransform(1,0,0,1,0,0);
    }
    if(!count)return;
    let data;
    try{data=ctx.getImageData(0,0,N,N).data;}catch{
      // Leave a usable, origin-clean sampler after any host CORS failure.
      disabled=true;canvas.width=N;ctx.fillStyle='#696969';ctx.fillRect(0,0,N,N);
      texture.needsUpdate=true;stats.fallback='unreadable resident imagery';return;
    }
    const mean=[0,0,0];for(let j=0;j<data.length;j+=4)for(let i=0;i<3;i++)mean[i]+=clamp(decoded(data[j+i]/255)*.88+.012,.02,.59)/(N*N);
    cu=anchorU;cv=anchorV;span=extent;signature=code;texture.needsUpdate=true;
    uniforms.uPhotoProbeBox.value.set(.5+(u-cu)/span,.5+(v-cv)/span,agl,k/(WORLD*span));
    Object.assign(stats,{tiles:count,revision:stats.revision+1,meanAlbedo:mean,ready:true,extentM:metres});
  }
  return {uniforms,stats,update,dispose:()=>texture.dispose()};
}
