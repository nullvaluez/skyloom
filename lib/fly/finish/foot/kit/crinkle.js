import { ClampToEdgeWrapping, DataTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RedFormat, Texture, UnsignedByteType } from 'three';

/**
 * The small wrinkles of nylon under pressure: cells blown up as cloth (art/finish/foot/look/crinkle.py, crinkle-pack.py), kept as how much the cloth leans, on the left half of the
 * picture from rib to rib, on the right half along the chord. Without the picture the cloth is smooth and everything else as it was.
 */
export const PICTURE = { cells: 6, across: 128, along: 768 }; // cells in it, points of each: as in crinkle-pack.py
const URL_ = '/finish/foot/crinkle.webp', { cells: CELLS, across: ACROSS, along: ALONG } = PICTURE;
const f = (x) => { const s = String(x); return /[.e]/.test(s) ? s : `${s}.`; };

export const flat = () => { const t = new DataTexture(new Uint8Array([128]), 1, 1, RedFormat, UnsignedByteType); t.needsUpdate = true; return t; };
/** -> a texture; decoded beside the main thread. */
export async function bringCrinkle(url = URL_) {
  const picture = await fetch(url).then((r) => { if (!r.ok) throw Error(`${url}: ${r.status}`); return r.blob(); });
  const t = new Texture(await createImageBitmap(picture, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }));
  Object.assign(t, { format: RedFormat, type: UnsignedByteType, colorSpace: NoColorSpace, flipY: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: ClampToEdgeWrapping, wrapT: ClampToEdgeWrapping, needsUpdate: true });
  return t;
}

/** crinkle(v, fold, h, px): how much the cloth leans there, away from the rib with the lines and toward the tail. v: share of the chord; fold: 0 at the rib with the lines, 1 at the other one; h: number of the half cell; px: m a pixel. */
export const CRINKLE = /* glsl */ `
uniform sampler2D uCrinkle;
vec2 crinkle(float v, float fold, float h, float px) {
  float pick = fract(h * .618034 + .13), k = floor(pick * ${f(CELLS)}), lod = max(0., log2(px * ${f(Number((ALONG / 2.52).toFixed(3)))}));
  vec2 q = vec2((k * ${f(ACROSS)} + .5 + clamp(fold, 0., 1.) * ${f(ACROSS - 1)}) / ${f(2 * CELLS * ACROSS)}, clamp(v + .014 * (fract(h * 3.7) - .5), 0., 1.) * ${f((ALONG - 1) / ALONG)} + ${f(0.5 / ALONG)});
  return (vec2(textureLod(uCrinkle, q, lod).r, textureLod(uCrinkle, q + vec2(.5, 0.), lod).r) - ${f(Number((128 / 255).toFixed(6)))}) * ${f(Number((255 / 127).toFixed(6)))};
}`;
