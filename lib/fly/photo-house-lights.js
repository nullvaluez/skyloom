// A representative small residential exterior luminaire. The original
// instanced geometry/anchors are shared with the stock night renderer.
export const PHOTO_LAMP_RADIUS_M=.22;
export const PHOTO_LAMP_FILTER_PX=.68;
const sin=d=>Math.sin(d*Math.PI/180),low=sin(-5.5),high=sin(.75);
export function photoHouseTwilight(sunY){
  // Outdoor lighting enters gradually over civil twilight. An illuminated
  // fixture has negligible field contrast in a scene with direct sunlight.
  const t=Math.max(0,Math.min(1,((Number.isFinite(sunY)?sunY:1)-low)/(high-low)));
  return 1-t*t*(3-2*t);
}
export function applyPhotoHouseLights(material){
  const previous=material.onBeforeCompile,key=material.customProgramCacheKey;
  const raster={value:1};material.userData.photoLampRaster=raster;
  material.onBeforeCompile=function(shader,renderer){
    previous.call(this,shader,renderer);shader.uniforms.uPhotoLampRows=raster;
    const vs=shader.vertexShader,fs=shader.fragmentShader,begin='#include <begin_vertex>',colour='#include <color_fragment>';
    if(vs.split(begin).length!==2||fs.split(colour).length!==2)throw Error('PHOTO_SURFACES house light shader anchor');
    shader.vertexShader=vs.replace('#include <common>','#include <common>\nuniform float uPhotoLampRows;varying float vPhotoLampArea;').replace(begin,begin+`
vPhotoLampArea=1.;
#ifdef USE_INSTANCING
  vec4 lampEye=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
  float lampMpp=2.*max(0.,-lampEye.z)/max(1.,projectionMatrix[1][1]*uPhotoLampRows);
  float lampRadius=max(.0001,length(instanceMatrix[0].xyz));
  float lampFilter=${PHOTO_LAMP_FILTER_PX.toFixed(2)}*lampMpp;
  // Convolve the luminous aperture with a small pixel footprint. The same
  // flux now occupies the larger area. This also works through zoom and DPR.
  float lampArea=1.+lampFilter*lampFilter/(lampRadius*lampRadius);
  transformed*=sqrt(lampArea);vPhotoLampArea=1./lampArea;
#endif`);
    shader.fragmentShader=fs.replace('#include <common>','#include <common>\nvarying float vPhotoLampArea;').replace(colour,colour+'\ndiffuseColor.rgb*=vPhotoLampArea;');
  };
  material.customProgramCacheKey=()=>key.call(material)+'|photo-house-flux-v1';
}
