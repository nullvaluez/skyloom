/**
 * ONE WORLD LIGHT: the light core's GLSL and the anchored edit that puts it in
 * a three lit program (MeshStandard / MeshPhysical, and Lambert / Phong).
 *
 * What the edit does to the program three built (after the material's own
 * onBeforeCompile, so every content edit is already in):
 *   - lights_fragment_begin is replaced: the same geometry setup, then the SUN
 *     and the MOON as two direct lights from LIGHT_UNIFORMS, the sun through
 *     the shadow atlas. three's punctual / hemisphere / ambient loops are gone,
 *     so a scene light can no longer add to a core surface.
 *   - after lights_fragment_maps the diffuse irradiance is the law's: the sky
 *     the player sees, weighted by how much of it the normal faces and by the
 *     surface's own sky visibility, plus the ground bounce from below. The
 *     environment map stays, for specular only (FLY_ONE_WORLD.md ruling).
 *   - foliage gets wrapped diffuse, light through the leaf, and the crown's
 *     shadow on its own far side.
 *   - the sun is shadowed by the atlas and by the cloud layer's shadow map
 *     (lcCloudSun); the moon and the sky light are not.
 * Everything after lighting (night windows, water, emissive) stays the
 * content's. Every anchor is asserted: a miss leaves the program untouched and
 * is recorded (CORE_MISSES), never a half-patched shader.
 *
 * Frames: the core lights in VIEW space (three's), which is the TRUE frame
 * rotated (lib/fly/true-scale.js); a TRUE direction d is in view space
 * mat3(viewMatrix) * (d.x, d.y / k0, d.z) with k0 = |viewMatrix[1].xyz|, so the
 * main camera and a reflection camera both light with the right sun. Shadows
 * are looked up with the UNBENT scene position (vLcWorld): casters are drawn
 * unbent too, so the pair agrees everywhere the bend is.
 */

import { LIGHT_CONFIG } from './config.js';

/** Marker the probe and the gates look for in a compiled program. */
export const CORE_MARKER = 'ONE WORLD LIGHT CORE';
/** Program-cache token a core material appends to its key. */
export const CORE_KEY = 'ow-light-core-v3';

export const CORE_VERTEX_DECL = /* glsl */ `
// ${CORE_MARKER} (vertex)
varying vec3 vLcWorld;
`;

export const CORE_VERTEX_MAIN = /* glsl */ `
  {
    vec4 lcW = vec4( transformed, 1.0 );
    #ifdef USE_BATCHING
      lcW = batchingMatrix * lcW;
    #endif
    #ifdef USE_INSTANCING
      lcW = instanceMatrix * lcW;
    #endif
    vLcWorld = ( modelMatrix * lcW ).xyz;
  }
`;

const f = (x) => Number(x).toFixed(4);
const cs = LIGHT_CONFIG.cloudShadow;

export const CORE_FRAGMENT_DECL = /* glsl */ `
// ${CORE_MARKER} (lib/fly/light/core-glsl.js)
uniform vec3 uLcSunDir, uLcSunE, uLcMoonDir, uLcMoonE, uLcSkyE, uLcBounceE;
uniform vec4 uLcParams, uLcTime, uLcFoliage;
uniform mat4 uLcShadowMat[ 3 ];
uniform vec4 uLcShadowInfo, uLcShadowOffset;
uniform vec3 uLcShadowTexel;
uniform sampler2DShadow uLcShadowMap;
uniform sampler2D uLcCloudMap;
uniform vec4 uLcCloudXf, uLcCloudInfo;
varying vec3 vLcWorld;

float lcK() { return length( viewMatrix[ 1 ].xyz ); }
// TRUE world direction -> view space.
vec3 lcToView( vec3 d ) { return normalize( mat3( viewMatrix ) * vec3( d.x, d.y / lcK(), d.z ) ); }
// View-space (TRUE) normal -> a scene-space displacement direction.
vec3 lcViewToScene( vec3 n ) {
  vec3 w = ( vec4( n, 0.0 ) * viewMatrix ).xyz; // S * R' * n
  float k = lcK();
  return normalize( vec3( w.x, w.y / ( k * k ), w.z ) );
}
vec2 lcTileOrigin( int i ) { return i == 0 ? vec2( 0.0 ) : i == 1 ? vec2( 0.5, 0.0 ) : vec2( 0.0, 0.5 ); }
float lcShadowPcf( int i, vec3 c ) {
  vec2 uv = lcTileOrigin( i ) + clamp( c.xy, vec2( 0.0 ), vec2( 1.0 ) ) * 0.5;
  float t = uLcShadowInfo.y;
  vec2 lo = lcTileOrigin( i ) + vec2( t ), hi = lcTileOrigin( i ) + vec2( 0.5 - t );
  float z = c.z + uLcShadowInfo.w;
  float s = 0.0;
  for ( int y = -1; y <= 1; y ++ ) for ( int x = -1; x <= 1; x ++ ) {
    s += texture( uLcShadowMap, vec3( clamp( uv + vec2( float( x ), float( y ) ) * t, lo, hi ), z ) );
  }
  return s * ( 1.0 / 9.0 );
}
// The cloud layer's shadow on the sun (lib/fly/light/cloud-pass.js): the
// optical depth stored where this point's ray to the sun crosses the layer's
// middle plane, as the reference's transmittance plus forward glow.
float lcCloudSun( vec3 pScene, vec3 l ) {
  if ( uLcCloudInfo.x < 0.5 || l.y < 0.02 ) return 1.0;
  vec3 p = vec3( pScene.x / uLcCloudInfo.y, pScene.y, pScene.z / uLcCloudInfo.y );
  if ( p.y >= uLcCloudInfo.z ) return 1.0;
  vec2 c = p.xz + l.xz * ( ( uLcCloudXf.w - p.y ) / l.y );
  vec2 uv = ( c - uLcCloudXf.xy ) * uLcCloudXf.z + 0.5;
  vec2 e2 = abs( uv - 0.5 ) * 2.0;
  float edge = max( e2.x, e2.y );
  if ( edge >= 1.0 ) return 1.0;
  float od = max( texture( uLcCloudMap, uv ).r, 0.0 );
  float t = exp( - od );
  float vis = t + ( 1.0 - t ) * ${f(cs.glow[0])} / ( 1.0 + ${f(cs.glow[1])} * od + ${f(cs.glow[2])} * od * od );
  vis = mix( vis, 1.0, smoothstep( ${f(cs.edgeFade)}, 1.0, edge ) );
  return mix( 1.0, vis, uLcCloudInfo.w );
}
// Sun visibility through the atlas: the nearest cascade that holds the
// receiver, cross-faded into the next over its edge band; lit past the last.
float lcShadow( vec3 pScene, vec3 nScene, vec3 lScene, float bias ) {
  if ( uLcShadowInfo.x < 0.5 ) return 1.0;
  float vis = 0.0, rem = 1.0;
  for ( int i = 0; i < 3; i ++ ) {
    float tx = uLcShadowTexel[ i ];
    vec3 p = pScene + nScene * ( tx * uLcShadowOffset.x + bias ) + lScene * ( tx * uLcShadowOffset.y );
    vec3 c = ( uLcShadowMat[ i ] * vec4( p, 1.0 ) ).xyz;
    vec2 e2 = min( c.xy, 1.0 - c.xy );
    float e = min( e2.x, e2.y );
    if ( e <= 0.0 || c.z <= 0.0 || c.z >= 1.0 ) continue;
    float w = smoothstep( 0.0, uLcShadowInfo.z, e );
    vis += rem * w * lcShadowPcf( i, c );
    rem *= 1.0 - w;
    if ( rem < 0.001 ) break;
  }
  return vis + rem;
}
`;

/** The replacement for three's lights_fragment_begin (geometry setup kept verbatim). */
export function coreLightsBegin(kind, { skyVis, shadowBias }) {
  const foliage = kind === 'foliage';
  const fol = LIGHT_CONFIG.foliage;
  return /* glsl */ `
// ${CORE_MARKER}: lights (${kind})
vec3 geometryPosition = - vViewPosition;
vec3 geometryNormal = normal;
vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );
vec3 geometryClearcoatNormal = vec3( 0.0 );
#ifdef USE_CLEARCOAT
  geometryClearcoatNormal = clearcoatNormal;
#endif
${skyVis ? '' : 'float lcSkyVis = 1.0;'}
${shadowBias ? '' : 'float lcShadowBias = 0.0;'}
#ifdef STANDARD
  #define LC_ALBEDO material.diffuseContribution
#else
  #define LC_ALBEDO material.diffuseColor
#endif
IncidentLight directLight;
vec3 lcSunV = lcToView( uLcSunDir );
vec3 lcUpV = lcToView( vec3( 0.0, 1.0, 0.0 ) );
vec3 lcSunScene = normalize( vec3( uLcSunDir.x, uLcSunDir.y / lcK(), uLcSunDir.z ) );
float lcSun = 0.0;
if ( max( uLcSunE.r, max( uLcSunE.g, uLcSunE.b ) ) > 0.0 ) {
  lcSun = lcShadow( vLcWorld, lcViewToScene( geometryNormal ), lcSunScene, lcShadowBias ) * lcCloudSun( vLcWorld, uLcSunDir );
}
#if defined( RE_Direct )
${
  foliage
    ? `  {
    // Leaves: wrapped diffuse, and light through the leaf toward a viewer
    // facing the sun. The crown shadows its own far side: there the sun
    // arrives only through the leaves in front, dimmed and greened (the
    // reference's foliage_d: arrive = mix( through, 1, sun visibility )).
    float ndl = dot( geometryNormal, lcSunV );
    float wrap = max( ndl * ( 1.0 - uLcParams.y ) + uLcParams.y, 0.0 );
    float vs = max( dot( - geometryViewDir, lcSunV ), 0.0 );
    float lcCrown = lcSun * smoothstep( ${f(fol.crownShadow[0])}, ${f(fol.crownShadow[1])}, ndl );
    vec3 arrive = mix( vec3( ${fol.through.map(f).join(', ')} ), vec3( 1.0 ), lcCrown );
    float back = ( uLcParams.z + ( 1.0 - uLcParams.z ) * max( - ndl, 0.0 ) ) * ( 0.18 + uLcParams.w * vs * vs * vs );
    reflectedLight.directDiffuse += uLcSunE * arrive * ( wrap + back * uLcFoliage.rgb ) * BRDF_Lambert( LC_ALBEDO );
  }`
    : `  directLight.color = uLcSunE * lcSun;
  directLight.direction = lcSunV;
  directLight.visible = true;
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );`
}
  directLight.color = uLcMoonE;
  directLight.direction = lcToView( uLcMoonDir );
  directLight.visible = true;
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
#if defined( RE_IndirectDiffuse )
  vec3 iblIrradiance = vec3( 0.0 );
  vec3 irradiance = vec3( 0.0 );
#endif
#if defined( RE_IndirectSpecular )
  vec3 radiance = vec3( 0.0 );
  vec3 clearcoatRadiance = vec3( 0.0 );
#endif
`;
}

/** After lights_fragment_maps: the law's diffuse irradiance (IBL keeps specular). */
export function coreLightsAmbient(kind) {
  const floor = kind === 'foliage' ? 'max( uLcParams.x, 0.3 )' : 'uLcParams.x';
  return /* glsl */ `
#if defined( RE_IndirectDiffuse )
{
  float lcU = dot( geometryNormal, lcUpV );
  float lcSkyW = mix( ${floor}, 1.0, 0.5 + 0.5 * lcU );
  vec3 lcAmb = uLcSkyE * lcSkyW * lcSkyVis + uLcBounceE * ( 0.5 - 0.5 * lcU );
  #if defined( STANDARD ) || defined( LAMBERT ) || defined( PHONG )
    iblIrradiance = lcAmb;
  #else
    irradiance += lcAmb;
  #endif
}
#endif
`;
}

export const CORE_MISSES = {};

function once(src, from, to, what) {
  const at = src.indexOf(from);
  if (at < 0) throw new Error(`${what}: anchor missing`);
  if (src.indexOf(from, at + from.length) >= 0) throw new Error(`${what}: anchor repeated`);
  return src.slice(0, at) + to + src.slice(at + from.length);
}

/**
 * Edit a program's text (the `shader` object three hands onBeforeCompile).
 * Returns true when patched; false (text untouched, reason recorded) on a miss.
 */
export function patchLightCore(shader, kind, name = 'material') {
  try {
    let v = shader.vertexShader;
    let f = shader.fragmentShader;
    if (f.includes(CORE_MARKER)) return true;
    v = once(v, 'void main() {', `${CORE_VERTEX_DECL}void main() {`, 'vertex main');
    const end = v.lastIndexOf('}');
    if (end < 0) throw new Error('vertex end: missing');
    v = v.slice(0, end) + CORE_VERTEX_MAIN + v.slice(end);
    const begin = f.indexOf('#include <lights_fragment_begin>');
    if (begin < 0) throw new Error('lights_fragment_begin: anchor missing');
    const before = f.slice(0, begin);
    const skyVis = /float\s+lcSkyVis\b/.test(before);
    const shadowBias = /float\s+lcShadowBias\b/.test(before);
    f = once(f, 'void main() {', `${CORE_FRAGMENT_DECL}void main() {`, 'fragment main');
    f = once(f, '#include <lights_fragment_begin>', coreLightsBegin(kind, { skyVis, shadowBias }), 'lights_fragment_begin');
    f = once(f, '#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${coreLightsAmbient(kind)}`, 'lights_fragment_maps');
    shader.vertexShader = v;
    shader.fragmentShader = f;
    CORE_MISSES[name] = null;
    return true;
  } catch (err) {
    CORE_MISSES[name] = String(err?.message ?? err);
    return false;
  }
}
