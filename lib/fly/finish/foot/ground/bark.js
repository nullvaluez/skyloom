import { openTexturePack } from '../../texture-pack.js';

/**
 * Bark for whoever stands before a tree. The leaf atlas of NATURE has 128 texels for the whole way round a trunk: from two metres that is a mosaic. So the near trees wear
 * pictures of their own within some 25 m, as deep as they are (art/finish/foot/bark/bark.py): furrowed, birch, pine, smooth, in the order the trunks were sewn (art/finish/nature/trees.py).
 * Loaded when somebody is out and low for the first time; until then, and in the aircraft, uBarkNear is 0 and nothing is read.
 */
export const BARK = { wide: 0.5, tall: 1, light: 2.6, deep: [0.0184, 0.0038, 0.0206, 0.0046] }; // m a picture covers round and along the trunk; what its brightest colour is worth; m from the top of a ridge to the ground of a furrow (work/bark.json)
export const BARK_UNIFORMS = { uBarkTone: { value: null }, uBarkForm: { value: null }, uBarkNear: { value: 0 } };
const LAYERS = ['furrowed', 'birch', 'pine', 'smooth'];
export async function openBark(gl) {
  const pack = await openTexturePack('/finish/foot/bark/pack.json', gl, { whole: true }); await pack.request();
  LAYERS.forEach((name, i) => { if (pack.layer(name) !== i) throw new Error(`bark: ${name} is layer ${pack.layer(name)}`); });
  BARK_UNIFORMS.uBarkTone.value = pack.maps.tone; BARK_UNIFORMS.uBarkForm.value = pack.maps.form;
}

const f = (v) => v.toFixed(4);
/** For modelVertex() of nature/tree-material.js, where P is a place on the tree in true metres and nothing has moved it yet. */
export const BARK_VERTEX = {
  pars: 'uniform float uBarkNear; varying vec2 vBarkAt;', // m along the wood, scene units a metre
  main: `
  vBarkAt = vec2(length(vec3(P.x, P.y + 3., P.z)), wfK); // from a point under the tree: it goes up a trunk and out along a limb without a break
  if (bark && uBarkNear > 0.) { float low = max(0., 1. - P.y / .6); P.xz += normalize(aOpen.xz * 2. - 1. + 1e-4) * min(.09, .4 * length(P.xz)) * low * low * uBarkNear; } // it widens into the ground, it does not stand on it like a pencil`,
};
export const BARK_FRAGMENT = {
  pars: `precision highp sampler2DArray; uniform sampler2DArray uBarkTone, uBarkForm; uniform float uBarkNear; varying vec2 vBarkAt; const float BARK_DEEP[4] = float[4](${BARK.deep.map(f).join(', ')});`,
  /** px, py: how vViewPosition runs over the picture; leaves natLeafN, barkIs (its paint, 1 = that of the tree) and barkNear. */
  main: `
  vec2 bq = vec2((fract(vNatUv.x * 16.) - .05) / .9, vBarkAt.x), bx = dFdx(bq), by = dFdy(bq); float barkNear = vNatKind.x < .5 ? uBarkNear * (1. - smoothstep(16., 26., length(vViewPosition))) : 0.; vec3 barkIs = vec3(1.);
  if (barkNear > .004) {
    int kind = int(vNatUv.x * 16.) & 3; float det = bx.x * by.y - by.x * bx.y, away = length(vViewPosition); det = abs(det) < 1e-12 ? 1e-12 : det;
    vec3 T = (py * bx.y - px * by.y) / det, B = (px * by.x - py * bx.x) / det, N = natOpen, V = vViewPosition / away; float round_ = max(length(T) / vBarkAt.y, .02); T = normalize(T); B = normalize(B - T * dot(B, T));
    float times = max(log2(round_ / ${f(BARK.wide)}), 0.), whole = floor(times), other = smoothstep(.3, .7, times - whole); vec2 size = vec2(exp2(whole), -1. / ${f(BARK.tall)}), gx = bx * size, gy = by * size, luck = vec2(vNatFade.z * 7.3, vNatFade.z * 3.1), at = bq * size + luck;
    // The eye looks into the furrows: eight steps down along its ray, where one is near enough to see it.
    float deep = BARK_DEEP[kind] * (1. - smoothstep(4., 8., away)); if (deep > .0004) {
      float flat_ = max(dot(V, N), .28); vec2 go = -vec2(dot(V, T) / round_, dot(V, B)) * size / flat_ * deep / 8.; float z = 0., was = 0.;
      for (int i = 0; i < 8; i++) { float under = 1. - textureGrad(uBarkTone, vec3(at, float(kind)), gx, gy).a - z; if (under <= 0.) { at -= go * clamp(-under / max(was - under, 1e-3), 0., 1.); break; } was = under; z += .125; at += go; }
    }
    vec4 tone = textureGrad(uBarkTone, vec3(at, float(kind)), gx, gy); vec2 form = textureGrad(uBarkForm, vec3(at, float(kind)), gx, gy).rg * 2. - 1.;
    if (other > 0.) { vec2 twice = vec2(2., 1.); vec4 tone2 = textureGrad(uBarkTone, vec3(at * twice, float(kind)), gx * twice, gy * twice); tone = mix(tone, tone2, other); form = mix(form, textureGrad(uBarkForm, vec3(at * twice, float(kind)), gx * twice, gy * twice).rg * 2. - 1., other); }
    natLeafN = normalize(mix(N, normalize(N * sqrt(max(.08, 1. - dot(form, form))) + T * form.x + B * form.y), barkNear)); barkIs = tone.rgb * ${f(BARK.light)}; if (kind == 1) barkIs *= 1.7; // a wood of birches must not stand like a fence of chalk, one birch before one's eyes may be white
    // Moss where the sun never comes, on the first two metres; and the foot is dark with splashed earth.
    float up = vBarkAt.x - 3.; barkIs = mix(barkIs, vec3(.42, .62, .16) * (.55 + .75 * tone.a), .62 * smoothstep(.10, .85, -natOpenW.z) * smoothstep(2.3, .1, up) * smoothstep(.15, .6, tone.a)); barkIs *= mix(.62, 1., smoothstep(-.05, .45, up));
  }`,
};
