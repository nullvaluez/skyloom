import {PHOTO_LIGHT_UNIFORMS} from './photo-light.js';

// Painted aluminum is a dielectric top surface. Keep exposed alloy and
// absorptive rubber separate. Preserve texture maps, livery and geometry.
export function photoFinish(src,canopy){
  const n=(src?.name??'').toLowerCase();
  const base={ior:1.5,envMapIntensity:1,specularIntensity:1,clearcoat:0,clearcoatRoughness:.22};
  if(canopy)return {...base,ior:1.5,roughness:n==='cabin'?.12:.074,metalness:0};
  if(/rubber|tire|tyre|exhaust soot|seat|cloth/.test(n))return {...base,roughness:.83,metalness:0};
  if(/chrome|bare aluminum|bare metal|^metal$|engine alloy|turbine/.test(n)||((src?.metalness??0)>.72&&!/paint|hull|trim|accent/.test(n)))
    return {...base,roughness:Math.min(.55,Math.max(.19,src?.roughness??.32)),metalness:.94};
  if(/hull|accent|trim|paint|fuselage|wing|livery/.test(n))return {...base,roughness:/trim/.test(n)?.40:.295,
    metalness:0,clearcoat:.28,clearcoatRoughness:/trim/.test(n)?.26:.16};
  return {...base,roughness:Math.max(.27,Math.min(.88,src?.roughness??.5)),metalness:Math.min(.22,src?.metalness??0)};
}
function slot(s,key,text){
  if(s.indexOf(key)<0||s.indexOf(key)!==s.lastIndexOf(key))throw Error('Physical aircraft shader missing '+key);
  return s.replace(key,key+'\n'+text);
}
export function patchPhotoAircraft(shader,hasAccess){
  Object.assign(shader.uniforms,{uPhotoAirframeSunRatio:PHOTO_LIGHT_UNIFORMS.uPhotoAirframeSunRatio});
  if(hasAccess){
    shader.vertexShader=slot(shader.vertexShader,'#include <common>','attribute float _bay_access; varying float vPhotoSkyAccess;');
    shader.vertexShader=slot(shader.vertexShader,'#include <begin_vertex>','vPhotoSkyAccess=_bay_access;');
  }
  shader.fragmentShader=slot(shader.fragmentShader,'#include <common>','uniform vec3 uPhotoAirframeSunRatio;'+(hasAccess?' varying float vPhotoSkyAccess;':''));
  shader.fragmentShader=slot(shader.fragmentShader,'#include <lights_fragment_end>',`
    reflectedLight.directDiffuse*=uPhotoAirframeSunRatio;
    reflectedLight.directSpecular*=uPhotoAirframeSunRatio;
    #ifdef USE_CLEARCOAT
      clearcoatSpecularDirect*=uPhotoAirframeSunRatio;
    #endif
    ${hasAccess?`float f=clamp(vPhotoSkyAccess,0.,1.);
    vec3 occlusion=f+(1.-f)*clamp(diffuseColor.rgb,0.,1.)*.32;
    reflectedLight.indirectDiffuse*=occlusion;
    float sf=computeSpecularOcclusion(saturate(dot(geometryNormal,geometryViewDir)),f,material.roughness);
    reflectedLight.indirectSpecular*=sf;
    #ifdef USE_CLEARCOAT
      clearcoatSpecularIndirect*=sf;
    #endif`:''}
  `);
}
