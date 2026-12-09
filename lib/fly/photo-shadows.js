// Recover a bounded estimate of blocker separation with three comparison
// samples from the existing orthographic depth map. All distances are metres.
// This is contact-hardening PCF. It does not allocate a second depth map.
export const PHOTO_SHADOW_GLSL=`
#if defined(USE_SHADOWMAP) && defined(SHADOWMAP_TYPE_PCF) && NUM_DIR_LIGHT_SHADOWS > 0
uniform vec2 uPhotoShadowScale[CSM_CASCADES]; // metres/texel, 1/(far-near)
float photoSolarRadius(sampler2DShadow map,vec4 coord,vec2 size,vec2 scale){
 if(scale.x<=0.)return 1.4;
 vec3 p=coord.xyz/coord.w;
 if(any(lessThan(p,vec3(0.)))||any(greaterThan(p,vec3(1.))))return .78;
 float dz=scale.y;
 #ifndef USE_REVERSED_DEPTH_BUFFER
 dz=-dz;
 #endif
 float a=1.-texture(map,vec3(p.xy,p.z+.9*dz));
 float b=1.-texture(map,vec3(p.xy+vec2(.75,0.)/size,p.z+12.*dz));
 float c=1.-texture(map,vec3(p.xy+vec2(0.,-.9)/size,p.z+92.*dz));
 float width=.00465*(a+19.*b+148.*c)/max(.004,scale.x);
 return clamp(sqrt(.60+width*width),.775,3.2);
}
#define PHOTO_SHADOW_RADIUS(i,base) photoSolarRadius(directionalShadowMap[i],vDirectionalShadowCoord[i],directionalLightShadow.shadowMapSize,uPhotoShadowScale[i])
#else
#define PHOTO_SHADOW_RADIUS(i,base) base
#endif
`;
// Three's CSM expands the directional loop on the CPU, so the sampler index
// must be an integer literal in the final source, including on mobile WebGL.
export function photoDirectionalCalls(chunk){
  const radius='directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ]';
  if(chunk.split(radius).length!==4)throw Error('Physical sun shadow cascade anchors changed');
  return chunk.replaceAll(radius,'PHOTO_SHADOW_RADIUS( UNROLLED_LOOP_INDEX, directionalLightShadow.shadowRadius ), vDirectionalShadowCoord[ i ]');
}
export function shadowBiasForCascade(metresPerTexel,span){
  const offset=Math.max(.004,Math.min(.72,metresPerTexel*.29));
  return {depth:-offset/Math.max(1,span),normal:Math.max(.012,Math.min(.75,metresPerTexel*.57))};
}
// Three fits all cascade centers on its shared map size. The 1536 near map
// has a half-texel phase on every other 1024-grid step unless we snap it on
// its own projection too. Return the small translation in scene units.
export function cascadeSnapDelta(center,texel){
  return (Math.floor(center/texel+.500001)-center/texel)*texel;
}
