import { ShaderChunk } from 'three';

// Three r185's hardware PCF compares *one* receiver depth at five different
// UVs. A flat roof spans a range of depths in the sun's view. On the coarse
// city cascade a single texel spans metres, so the nearer samples of the
// same roof shadow it. Fix the comparison at its actual sample location;
// moving the whole receiver several metres would detach nearby cast shadows.
const lookup = /texture\( shadowMap, vec3\( shadowCoord\.xy \+ (vogelDiskSample\( \d, 5, phi \) \* radius), shadowCoord\.z \) \)/g;

export function bayRoofPcf(pars, allPlanes=false, trackVisibility=true) {
  // Keep the installed PCF kernel, bias convention (including reversed depth),
  // frustum check and shadow intensity. Replace only the five comparisons.
  const signature = 'float getShadow( sampler2DShadow';
  const start = pars.indexOf(signature);
  const end = pars.indexOf('#elif defined( SHADOWMAP_TYPE_VSM )', start);
  if (start < 0 || end < 0) throw Error('BAY_SURFACES: three PCF source missing');
  const pcf = pars.slice(start, end).trim();
  if (Array.from(pcf.matchAll(lookup)).length !== 5) throw Error('BAY_SURFACES: unexpected PCF tap count');
  const corrected = pcf.replace('float getShadow(', 'float bayRoofPcf(')
    .replace('vec4 shadowCoord )', 'vec4 shadowCoord, vec2 dzPerTexel )')
    .replace(lookup, 'bayPlaneTap(shadowMap,shadowMapSize,shadowCoord.xyz,$1,dzPerTexel)');
  return `
#if defined(USE_SHADOWMAP) && defined(SHADOWMAP_TYPE_PCF) && NUM_DIR_LIGHT_SHADOWS > 0
// The vertex shader already receives these orthographic light matrices. No
// additional upload, interpolator or shadow texture.
${allPlanes?'vec3 photoReceiverPlane[ NUM_DIR_LIGHT_SHADOWS ];':`uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
bool bayHorizontalRoof;`}
float bayPlaneTap(sampler2DShadow map, vec2 size, vec3 p, vec2 offsetUV, vec2 dz) {
  vec2 uv=p.xy+offsetUV;
  vec2 phase=fract(uv*size-.5);
  // The sampler linearly weights the four surrounding texel centres. Use
  // the plane depth at their nearest-to-light corner, including the subtexel
  // phase. This is bounded by one texel of slope after the per-tap correction.
  #ifdef USE_REVERSED_DEPTH_BUFFER
  vec2 nearCorner=step(vec2(0.),dz);
  #else
  vec2 nearCorner=step(dz,vec2(0.));
  #endif
  float z=p.z+dot(dz,offsetUV*size+nearCorner-phase);
  return texture(map,vec3(uv,z));
}
${corrected}
${allPlanes?`float photoDirectionalShadow(sampler2DShadow map,vec2 size,float intensity,float bias,float radius,vec4 p,vec3 plane) {
  // Plane in the actual light's (u,v,depth) space, including instancing,
  // world bend, true scale and the current caster/receiver depth convention.
  vec2 dz=-plane.xy/((abs(plane.z)<1e-15?1.:plane.z)*size);
  float visibility=abs(plane.z)<1e-15||max(abs(dz.x),abs(dz.y))>.003?
    getShadow(map,size,intensity,bias,radius,p):bayRoofPcf(map,size,intensity,bias,radius,p,dz);
  ${trackVisibility?'bayCityVisibility=min(bayCityVisibility,visibility);':''}
  return visibility;
}
#else
#define photoDirectionalShadow(m,s,i,b,r,p,plane) getShadow(m,s,i,b,r,p)`:`float bayDirectionalShadow(sampler2DShadow map,vec2 size,float intensity,float bias,float radius,vec4 p,mat4 m) {
  float visibility;
  if(!bayHorizontalRoof){
    visibility=getShadow(map,size,intensity,bias,radius,p);
  }else{
  // Columns X and Z transform the tangents of a flat roof into shadow
  // (u,v,depth). Their cross product gives its exact depth slope there.
  vec3 plane=cross(m[0].xyz,m[2].xyz);
  vec2 dz=-plane.xy/((abs(plane.z)<1e-16?1.:plane.z)*size);
  // Almost edge-on at the horizon: leave the original comparison rather
  // than bias across an unbounded span along the roof.
  visibility=abs(plane.z)<1e-16||max(abs(dz.x),abs(dz.y))>.003?getShadow(map,size,intensity,bias,radius,p):bayRoofPcf(map,size,intensity,bias,radius,p,dz);
  }
  // Only the bay lighting variant declares the shared visibility accumulator.
  ${trackVisibility?'bayCityVisibility=min(bayCityVisibility,visibility);':''}
  return visibility;
}
#else
#define bayDirectionalShadow(m,s,i,b,r,p,mat) getShadow(m,s,i,b,r,p)`}
#endif`;
}

/** Scope the correction to directional lights on the near architecture
 * material. All three CSM branches (fade, hard split and unsplit) are covered.
 * The global library chunks and every other material are left as installed. */
export function bayDirectionalCalls(chunk,allPlanes=false) {
  const original = /getShadow\( directionalShadowMap\[ i \]([^\n;]+?)vDirectionalShadowCoord\[ i \] \)/g;
  if (Array.from(chunk.matchAll(original)).length !== 3) throw Error('BAY_SURFACES: directional CSM call count changed');
  return chunk.replace(original,allPlanes?'photoDirectionalShadow( directionalShadowMap[ i ]$1vDirectionalShadowCoord[ i ], photoReceiverPlane[ i ] )':
    'bayDirectionalShadow( directionalShadowMap[ i ]$1vDirectionalShadowCoord[ i ], directionalShadowMatrix[ i ] )');
}

export function applyBayRoofShadows(shader,allPlanes=false,trackVisibility=true) {
  const pars = '#include <shadowmap_pars_fragment>', lights = '#include <lights_fragment_begin>';
  if (shader.fragmentShader.split(pars).length !== 2 || shader.fragmentShader.split(lights).length !== 2) {
    throw Error('BAY_SURFACES: missing or repeated shadow anchor');
  }
  shader.fragmentShader = shader.fragmentShader.replace(pars, () => pars + '\n' + bayRoofPcf(ShaderChunk.shadowmap_pars_fragment,allPlanes,trackVisibility));
  if(allPlanes){
    // Evaluate gradients once per cascade in uniform control flow, before
    // near/far dither discards or CSM splits. A view-space shading normal
    // can have pane bowing or true-scale corrections; shadow coords exactly
    // describe the receiving triangle that the depth pass rasterized.
    const main='void main() {';
    if(shader.fragmentShader.split(main).length!==2)throw Error('PHOTO_SURFACES shadow derivative anchor');
    shader.fragmentShader=shader.fragmentShader.replace(main,main+`
#if defined(USE_SHADOWMAP) && defined(SHADOWMAP_TYPE_PCF) && NUM_DIR_LIGHT_SHADOWS > 0
  for(int j=0;j<NUM_DIR_LIGHT_SHADOWS;j++){
    vec4 photoSC=vDirectionalShadowCoord[j];
    vec3 photoUVW=photoSC.xyz/photoSC.w;
    photoReceiverPlane[j]=cross(dFdx(photoUVW),dFdy(photoUVW));
  }
#endif`);
  }else shader.fragmentShader = shader.fragmentShader.replace(lights, `#if defined(USE_SHADOWMAP) && defined(SHADOWMAP_TYPE_PCF) && NUM_DIR_LIGHT_SHADOWS > 0
bayHorizontalRoof = vBuildingStyle.z<.5 && abs(dot(nonPerturbedNormal,normalize(viewMatrix[1].xyz)))>.999;
#endif
${lights}`);
  shader.bayDirectionalCalls = allPlanes?(chunk=>bayDirectionalCalls(chunk,true)):bayDirectionalCalls;
}
