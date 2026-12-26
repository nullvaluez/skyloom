import { AddEquation, Color, CustomBlending, OneFactor, ZeroFactor } from 'three';
import { FRAME_GLSL, createFrameBlock, frameData } from './frame-block.js';
import { AMBIENT_GLSL } from './chunk.js';
import { gateSun, installSunSampler } from '../light/gate.js';

/**
 * Every shader of the main canvas passes here as final text, just before the
 * driver gets it. The hangar's canvas is another context and stays as it is.
 */
// three ends its precision lines with this one. Raw shaders do not have it and pass untouched.
const AFTER = '#define HIGH_PRECISION\n';
// Many samples from different places meet in one output pixel. So whatever filters by the size of a pixel, a mip level or a
// line drawn as wide as fwidth says, is told the size that is left to see: finer than the output's own, by view.js `sampling`.
const TEXTURE = `#define FLY_FRAGMENT 1
float flyHash=0.; // 16 where this surface shows only by its share of the pixel (chunk.js, flyHashed)
vec4 flyTex2D(sampler2D s,vec2 uv){return texture(s,uv,flyF.time.w);}
vec4 flyTex2D(sampler2D s,vec2 uv,float b){return texture(s,uv,b+flyF.time.w);}
#define texture2D flyTex2D
#define dFdx(p) (dFdx(p)*flyF.flags.z)
#define dFdy(p) (dFdy(p)*flyF.flags.z)
#define fwidth(p) (fwidth(p)*flyF.flags.z)
#define flyFragXY (gl_FragCoord.xy+flyF.dither.xy)
${AMBIENT_GLSL}
// Inside a cloud there is no blue above, no gold on the horizon and no dark land below: an aircraft stands in one grey light from all sides, a little more of it from above and from the sun's side.
vec3 flyMist(vec3 w){return flyF.mist.rgb*(.84+.30*w.y+.12*dot(w.xz,flyF.sunDir.xz));}
vec3 flyTrue(vec3 n,mat4 v){vec3 w=(vec4(n,0.)*v).xyz;w.y/=length(v[1].xyz);return normalize(w);} // n in view space; under TRUE_SCALE the up column of v is longer than 1
vec3 flyShade(vec3 n,mat4 v,float mover){
  vec3 w=flyTrue(n,v);float m=clamp(mover,0.,1.);
  return mix(flyAmbient(w)*flySkyShare*mix(1.,flyF.amb[0].w,m),flyMist(w),flyF.mist.w*m);
}
`;
// Every lit material, whoever wrote it and whichever copy of three's light loop it uses, gets its light in the shade here.
const LIT = [
  ['vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );', `#ifndef FLY_MOVER
#define FLY_MOVER 0
#endif
#ifndef FLY_SHADE_AS
#define FLY_SHADE_AS FLY_MOVER
#endif
	vec3 irradiance = getAmbientLightIrradiance( ambientLightColor ) + flyShade( geometryNormal, viewMatrix, float( FLY_SHADE_AS ) );`],
  ['iblIrradiance += getIBLIrradiance( geometryNormal );', 'if ( flyF.flags.x > 0. ) iblIrradiance += flyF.flags.x * getIBLIrradiance( geometryNormal );'],
  ['radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );', `radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
	radiance = mix( radiance, flyMist( flyTrue( reflect( - geometryViewDir, geometryNormal ), viewMatrix ) ) * .3183, flyF.mist.w * clamp( float( FLY_SHADE_AS ), 0., 1. ) );`],
  ['clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );', `clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );
	clearcoatRadiance = mix( clearcoatRadiance, flyMist( flyTrue( reflect( - geometryViewDir, geometryClearcoatNormal ), viewMatrix ) ) * .3183, flyF.mist.w * clamp( float( FLY_SHADE_AS ), 0., 1. ) );`],
];
// Screen-door patterns that would stand still. Shifted by whole pixels they visit all their steps, and the history averages them.
const DITHERS = [
  [/\b(wbBayer4|wfDither|interleavedGradientNoise)\(\s*gl_FragCoord\.xy\s*\)/g, '$1(flyFragXY)'],
  [/\bcloudSampleJitter\(\s*gl_FragCoord\.xy\s*,/g, 'cloudSampleJitter(flyFragXY,'],
  [/dot\(\s*gl_FragCoord\.xy\s*,\s*vec2\(\s*0?\.06711056/g, 'dot(flyFragXY,vec2(.06711056'],
  [/dot\(\s*floor\(\s*gl_FragCoord\.xy\s*\)\s*,\s*vec2\(\s*0?\.754877666/g, 'dot(floor(flyFragXY),vec2(.754877666'],
];

export function gateShader(text) {
  let i = text.indexOf(AFTER);
  if (i < 0) return text;
  let out = text;
  const fragment = text.includes('#define varying in\n');
  if (fragment) {
    out = out.replace('#define texture2D texture\n', '');
    for (const [from, to] of DITHERS) out = out.replace(from, to);
    for (const [from, to] of LIT) out = out.replace(from, to);
    out = gateSun(out);
    i = out.indexOf(AFTER);
  }
  i += AFTER.length;
  return `${out.slice(0, i)}#define FLY_IMAGE 1\n${FRAME_GLSL}\n${fragment ? TEXTURE : ''}${out.slice(i)}`;
}

let renderer = null, locked = false;
/** Once, before the first material compiles (FlyCanvas onCreated). */
export function installImageRenderer(gl) {
  renderer = gl;
  const ctx = gl.getContext();
  const source = ctx.shaderSource.bind(ctx), blend = ctx.blendFuncSeparate.bind(ctx);
  ctx.shaderSource = (shader, text) => source(shader, gateShader(text));
  // Transparent things must not write over the tag in the scene's alpha.
  ctx.blendFuncSeparate = (a, b, c, d) => (locked ? blend(a, b, ctx.ZERO, ctx.ONE) : blend(a, b, c, d));
  ctx.blendFunc = (a, b) => ctx.blendFuncSeparate(a, b, a, b);
  installSunSampler(gl);
  createFrameBlock(ctx);
  gl.domElement.addEventListener('webglcontextrestored', () => createFrameBlock(ctx));
  frameData.flags[1] = 8.3e-4;
}

const BLACK = new Color(0, 0, 0);
/** Keep the alpha of the bound target while blending. three caches its blend state: a mode no material uses makes it forget. */
export function lockAlpha(on) {
  renderer.state.setBlending(CustomBlending, AddEquation, ZeroFactor, OneFactor, AddEquation, ZeroFactor, OneFactor, BLACK, 0);
  locked = on;
}
