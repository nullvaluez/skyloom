import { BufferAttribute, BufferGeometry, ClampToEdgeWrapping, CustomBlending, DataTexture, DoubleSide, DynamicDrawUsage, FloatType, Matrix4, Mesh, MeshBasicMaterial, MeshDepthMaterial, MeshStandardMaterial, NearestFilter, OneFactor, OneMinusSrcAlphaFactor, RGBADepthPacking, RGBAFormat, RGBAIntegerFormat, ShaderChunk, UnsignedIntType, ZeroFactor } from 'three';
import { CINEMA_GLSL, CINEMA_UNIFORMS } from '../../cinema-frame.js';
import { applyBend } from '../../toy-world/world-bend.js';
import '../image/api.js';
import { SKY_RADIANCE_GLSL, SKY_UNIFORMS } from '../sky/uniforms.js';
import { LETTERS_GLSL } from './letters.js';
import { MAST_GLSL } from './mast-light.js';
import { WIDE } from './near-kit.js';

/**
 * Everything of an airport that stands near the eye, with its moving parts, in one draw and one more for the glass:
 * bridges, tugs, loaders, people. No vertex is stored twice: an index says "thing 5, corner 812" and the shader takes
 * the corner from the kit and the place of the part it belongs to from a small table, one row a thing. A thing that moves
 * sends its row; things come and go by writing their stretch of the index.
 */
const PARTS = 10, ROW = 2 + PARTS * 3, MOST = 192, DARKLY = 0x10000;
const turn = new Matrix4(), both = new Matrix4();

const FIND = /* glsl */ `
uniform highp usampler2D uNear; uniform highp sampler2D uNearRows;
vec4 nearA, nearB; vec3 nearP, nearN; uvec3 nearC0, nearC1; vec2 nearScale;
void nearCorner() {
  int who = gl_VertexID >> 16; nearA = texelFetch(uNearRows, ivec2(0, who), 0); nearB = texelFetch(uNearRows, ivec2(1, who), 0);
  int c = (int(nearA.x) + (gl_VertexID & 65535)) * 6, t = c / 4; uvec4 k0 = texelFetch(uNear, ivec2(t % ${WIDE}, t / ${WIDE}), 0), k1 = texelFetch(uNear, ivec2((t + 1) % ${WIDE}, (t + 1) / ${WIDE}), 0);
  if ((c & 2) == 0) { nearC0 = k0.xyz; nearC1 = uvec3(k0.w, k1.xy); } else { nearC0 = uvec3(k0.zw, k1.x); nearC1 = k1.yzw; }
  vec4 p = vec4(vec3(ivec3(int(nearC0.x << 16u) >> 16, int(nearC0.x) >> 16, int(nearC0.y << 16u) >> 16)) * .001, 1.); vec3 n = vec3(ivec3(int(nearC0.z << 24u) >> 24, int(nearC0.z << 16u) >> 24, int(nearC0.z << 8u) >> 24));
  int at = 2 + int((nearC0.y >> 16u) & 255u) * 3; vec4 a = texelFetch(uNearRows, ivec2(at, who), 0), b = texelFetch(uNearRows, ivec2(at + 1, who), 0), d = texelFetch(uNearRows, ivec2(at + 2, who), 0);
  vec3 s = a.xyz * a.xyz + b.xyz * b.xyz + d.xyz * d.xyz + 1e-9; nearP = vec3(dot(a, p), dot(b, p), dot(d, p));
  nearScale = sqrt(vec2(abs(n.x) > 60. ? s.z : s.x, abs(n.y) > 60. ? s.z : s.y)); n /= s; nearN = normalize(vec3(dot(a.xyz, n), dot(b.xyz, n), dot(d.xyz, n)));
}`;
const OUT = /* glsl */ `
varying vec3 vAt, vOut, vTone; varying vec2 vFace; varying float vOpen; flat varying ivec2 vSort; flat varying vec4 vOwn; flat varying vec2 vRough;`;
const GIVE = /* glsl */ `
vAt = nearP; vOut = nearN; vTone = vec3(uvec3(nearC1.x, nearC1.x >> 8u, nearC1.x >> 16u) & 255u) / 255.; vTone *= vTone; vFace = vec2(ivec2(int(nearC1.z << 16u) >> 16, int(nearC1.z) >> 16)) * .001 * nearScale;
vOpen = float(nearC0.z >> 24u) / 255.; vSort = ivec2(int(nearC0.y >> 24u), int(nearC1.x >> 24u)); vRough = vec2(uvec2(nearC1.y, nearC1.y >> 8u) & 255u) / 255.; vOwn = vec4(nearA.w, nearB.xyz);
if ((vSort.y & 2) != 0) { vec3 t = vec3(floor(nearA.y / 65536.), floor(mod(nearA.y, 65536.) / 256.), mod(nearA.y, 256.)) / 255.; vTone *= t * t * 1.6; }`;

/** By material (art/finish/airports/shape.mjs MAT). seed, clock and state of the thing: vOwn = letters, seed, how far it is there, lamps (1 beacon + 2 headlamps). */
const PAINT = /* glsl */ `
#include <fly_image>
${CINEMA_GLSL}
uniform vec4 uWeather, uBox, uBox2; uniform sampler2D uTone; uniform vec3 uEye, uFlood; uniform float uLap;
${MAST_GLSL}
${LETTERS_GLSL}
${OUT}
float nRough, nMetal, nGloss; vec3 nBump = vec3(0.), nGlow = vec3(0.);
float hash1(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise1(vec2 p) { vec2 i = floor(p), f = p - i; f *= f * (3. - 2. * f); return mix(mix(hash1(i), hash1(i + vec2(1., 0.)), f.x), mix(hash1(i + vec2(0., 1.)), hash1(i + 1.), f.x), f.y); }
vec3 thing() {
  vec3 c = vTone; vec2 q = vFace, w = max(fwidth(q), vec2(.0005)); int m = vSort.x; bool in_ = (vSort.y & 1) != 0; float night = uWeather.z / .8, px = max(w.x, w.y);
  vec3 dx = dFdx(vAt), dy = dFdy(vAt); vec2 ux = dFdx(q), uy = dFdy(q); float det = ux.x * uy.y - ux.y * uy.x; vec3 along = normalize((dx * uy.y - dy * ux.y) * sign(det) + 1e-9), up = normalize((dy * ux.x - dx * uy.x) * sign(det) + 1e-9);
  nRough = vRough.x; nMetal = vRough.y; nGloss = 1. - nRough;
  if (m == 0 || m == 4) { // paint: dust low down and in the corners, runs under edges
    if (m == 4) { float p = fract(q.x / .152), f = smoothstep(.070, .012, px); float e = smoothstep(.12, .22, p) - smoothstep(.62, .72, p); nBump = along * (smoothstep(.10, .17, p) * smoothstep(.24, .17, p) - smoothstep(.60, .67, p) * smoothstep(.74, .67, p)) * -.75 * f; c *= mix(1., .84 + .20 * e, f); }
    float dirt = in_ ? 0. : smoothstep(.55, .05, vOpen) * .45 + .10 * smoothstep(.45, .85, noise1(q * vec2(7., 1.7) + vOwn.y * 31.)); c = mix(c, c * vec3(.50, .46, .40), dirt); nRough = mix(nRough, .8, dirt);
  } else if (m == 5) { float d = fract((q.x + q.y) / .24); float s = smoothstep(0., px / .24 * 1.5 + .01, abs(d - .5) - .25); c = mix(vec3(.62, .36, .02), vec3(.03), s); }
  else if (m == 11) { if (in_) c *= mix(3.4, 1.3, night / .8 * .8); vec2 g = q / .055; float f = smoothstep(.02, .004, px); vec2 r = fract(g) - .5; float rib = smoothstep(.36, .20, abs(mod(floor(g.x) + floor(g.y), 2.) < .5 ? r.x : r.y)); c *= in_ ? .9 + .2 * noise1(q * 60.) * f : mix(1., .80 + .34 * rib, f); }
  else if (m == 17) { float s = fract(q.y / .05); float f = smoothstep(.025, .006, px); c = mix(c, c * (s > .5 ? 3.2 : .5), f); nBump = up * (s > .5 ? .5 : -.4) * f; }
  else if (m == 10) { c *= .85 + .3 * noise1(q * 9.); }
  else if (m == 12 || m == 16) { c *= .82 + .36 * noise1(q * vec2(14., 9.) + vOwn.y * 17.); }
  else if (m == 18) { c = vec3(.50); nGlow += vec3(.10) * night; }
  else if (m == 19) { float s = fract((q.y - uLap * .32 * step(.5, vOwn.w)) / .30); c *= 1. + 1.6 * smoothstep(.10, .02, abs(s - .5)) * smoothstep(.12, .02, px); }
  else if (m == 6) { nGlow = vec3(1., .90, .74) * mix(.9, 2.6, night); c = vec3(.7); }
  else if (m == 7) { float on = vOwn.w == 0. ? 0. : step(fract(uLap * 1.25 + vOwn.y * 7.), .16); if (vOwn.w > 3.5) on = .7; nGlow = vec3(1., .42, .05) * (mix(.10, .06, night) + on * mix(1.2, 5., night)); }
  else if (m == 8) { nGlow = vec3(1., .05, .03) * mix(.03, vOwn.w >= 2. ? .8 : .05, night); }
  else if (m == 9) { nGlow = vec3(1., .92, .78) * (vOwn.w >= 2. ? mix(.5, 6., night) : .04); }
  else if (m == 14) { nGlow = vec3(.10, .55, .75) * (.10 + .30 * step(.5, noise1(floor(q * 40.)))) * mix(.8, .35, night); }
  else if (m == 15) { float ink = letters(vOwn.x, q, 1.03); vec3 board = vec3(.012, .035, .085); c = mix(board, vec3(.72), ink); nGlow = (board * .9 + vec3(1., .97, .90) * ink * .9) * mix(.35, .85, night); nRough = .3; }
  else if (m == 20) { nGlow = vec3(1., .83, .60) * .34 * night * (.75 + .5 * noise1(floor(q * vec2(.8, 1.)))); nRough = .12; }
  if (in_ && m != 6) { nGlow += c * vec3(1., .86, .67) * mix(.16, 1.05, night) * (.35 + .65 * vOpen); }
  return c;
}`;

/** corner(): what replaces three's vertex steps in all three materials. */
const corner = (s, more) => s.replace('#include <common>', `#include <common>\n${FIND}\n${more ? OUT : ''}`).replace('#include <beginnormal_vertex>', 'nearCorner(); vec3 objectNormal = nearN;').replace('#include <begin_vertex>', more ? `vec3 transformed = nearP;${GIVE}` : 'nearCorner(); vec3 transformed = nearP;');

function solidMaterial(uniforms) {
  const m = new MeshStandardMaterial({ side: DoubleSide });
  applyBend(m);
  const bend = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    bend(s, r);
    Object.assign(s.uniforms, uniforms, CINEMA_UNIFORMS);
    s.vertexShader = corner(s.vertexShader, true);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${PAINT}`)
      .replace('#include <map_fragment>', 'flyFadeIn(vOwn.z); diffuseColor.rgb = thing() * mix(1., .74, (vSort.y & 1) != 0 ? 0. : uWeather.x * step(.2, vOut.y));')
      .replace('#include <roughnessmap_fragment>', 'float wetTop = (vSort.y & 1) != 0 ? 0. : uWeather.x * smoothstep(-.2, .6, vOut.y); float roughnessFactor = clamp(mix(nRough, min(nRough, .18), wetTop), .06, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = nMetal;')
      .replace('#include <normal_fragment_begin>', ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')) // the outside is where the normal says
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + mat3(viewMatrix) * nBump); flySkyShare = (vSort.y & 1) != 0 ? .55 + .45 * vOpen : vOpen; // a tunnel of glass has the sky on both sides')
      .replace('#include <emissivemap_fragment>', /* glsl */ `vec3 mastShine = vec3(0.), mast = (vSort.y & 1) != 0 ? vec3(0.) : mastLight(vAt, normalize(vOut + nBump), uEye, mix(nGloss, .8, wetTop), mastShine) * mix(vOpen, 1., .25);
totalEmissiveRadiance += nGlow + diffuseColor.rgb * mast * .55 + mastShine * mix(vec3(.045), diffuseColor.rgb, nMetal) * vOpen;`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse += diffuseColor.rgb * mast * .45; reflectedLight.indirectSpecular *= smoothstep(.05, .7, vOpen);');
  };
  m.customProgramCacheKey = () => `finish-airport-near-1|${key}`;
  return m;
}
function glassMaterial(uniforms) {
  const m = new MeshBasicMaterial({ side: DoubleSide, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor });
  applyBend(m);
  const bend = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    bend(s, r);
    Object.assign(s.uniforms, uniforms, CINEMA_UNIFORMS, SKY_UNIFORMS);
    s.vertexShader = corner(s.vertexShader, true);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n#include <fly_image>\n${CINEMA_GLSL}\n${SKY_RADIANCE_GLSL}\nuniform vec4 uWeather, uBox, uBox2; uniform sampler2D uTone; uniform vec3 uEye, uFlood;\n${MAST_GLSL}\n${OUT}`)
      .replace('#include <opaque_fragment>', /* glsl */ `vec3 look = normalize(vAt - uEye), n = normalize(vOut); if (dot(n, look) > 0.) n = -n;
float f = .055 + .945 * pow(1. - clamp(-dot(look, n), 0., 1.), 5.), clear = mix(.20, .10, uWeather.z / .8); vec3 shine, on = mastLight(vAt, n, uEye, .92, shine);
gl_FragColor = vec4((skyRadiance(reflect(look, n), .04) * f + shine * .06 + on * .004 + vec3(.012, .019, .020) * (1. - uWeather.z)) * vOwn.z, mix(clear, 1., f) * vOwn.z);`);
  };
  m.customProgramCacheKey = () => `finish-airport-near-glass-1|${key}`;
  return m;
}
function depthMaterial(uniforms) {
  const m = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, side: DoubleSide });
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, uniforms); s.vertexShader = corner(s.vertexShader, false); };
  m.customProgramCacheKey = () => 'finish-airport-near-1|depth';
  return m;
}

const plain = (t) => Object.assign(t, { minFilter: NearestFilter, magFilter: NearestFilter, wrapS: ClampToEdgeWrapping, wrapT: ClampToEdgeWrapping, generateMipmaps: false, needsUpdate: true });
/** The kit's corners on the card; one for all airports. */
export function nearTexture(kit) { const t = plain(new DataTexture(kit.corners, WIDE, kit.rows, RGBAIntegerFormat, UnsignedIntType)); t.internalFormat = 'RGBA32UI'; return t; }

/** A growing index of which stretches are taken and given back; what is given back draws nothing. */
class Stretches {
  constructor(mesh, room) { this.mesh = mesh; this.holes = []; this.end = 0; this.make(room); }
  make(room) { const a = new BufferAttribute(new Uint32Array(room), 1).setUsage(DynamicDrawUsage); if (this.index) a.array.set(this.index.array); this.index = a; this.mesh.geometry.setIndex(a); this.mesh.geometry.setDrawRange(0, this.end); }
  take(source, from, count, who) {
    let k = this.holes.findIndex((h) => h[1] >= count), start;
    if (k >= 0) { start = this.holes[k][0]; if (this.holes[k][1] === count) this.holes.splice(k, 1); else { this.holes[k][0] += count; this.holes[k][1] -= count; } } else { start = this.end; this.end += count; while (this.end > this.index.array.length) this.make(this.index.array.length * 2); }
    const a = this.index.array, high = who * DARKLY;
    for (let i = 0; i < count; i++) a[start + i] = high + source[from + i];
    this.index.addUpdateRange(start, count); this.index.needsUpdate = true; this.mesh.geometry.setDrawRange(0, this.end);
    return [start, count];
  }
  give([start, count]) {
    this.index.array.fill(0, start, start + count); this.index.addUpdateRange(start, count); this.index.needsUpdate = true;
    this.holes.push([start, count]); this.holes.sort((a, b) => a[0] - b[0]);
    for (let i = this.holes.length - 1; i > 0; i--) if (this.holes[i - 1][0] + this.holes[i - 1][1] === this.holes[i][0]) { this.holes[i - 1][1] += this.holes[i][1]; this.holes.splice(i, 1); }
    const last = this.holes.at(-1); if (last && last[0] + last[1] === this.end) { this.end = last[0]; this.holes.pop(); this.mesh.geometry.setDrawRange(0, this.end); }
  }
}

/** One of the kit's models in the world. at(...) first; part(id, matrix) moves a part within it. */
class Thing {
  constructor(stage, slot, name, model) { Object.assign(this, { stage, slot, name, model, root: new Matrix4(), parts: new Map(), lamps: 0, shown: 1, x: 0, z: 0 }); }
  /** heading: radians, 0 east, a quarter turn south; pitch: nose up. */
  at(x, y, z, heading, pitch = 0) { this.x = x; this.z = z; this.root.makeRotationY(Math.atan2(-Math.cos(heading), -Math.sin(heading))); if (pitch) this.root.multiply(turn.makeRotationX(pitch)); this.root.setPosition(x, y, z); this.stale = true; return this; }
  part(id, matrix) { this.parts.set(id, matrix); this.stale = true; return this; }
  set(values) { for (const k in values) if (this[k] !== values[k]) { this[k] = values[k]; this.stale = true; } return this; }
  write(rows) {
    const o = this.slot * ROW * 4;
    rows.set([this.model.base, this.tint ?? 0xc8c8c8, 0, this.letters ?? 0, this.seed ?? 0, this.shown, this.lamps, 0], o);
    for (let p = 0; p < PARTS; p++) { const m = this.parts.has(p) ? both.multiplyMatrices(this.root, this.parts.get(p)).elements : this.root.elements, q = o + 8 + p * 12; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) rows[q + r * 4 + c] = m[c * 4 + r]; }
  }
}

export class NearThings {
  /** kit: near-kit.js, texture: nearTexture(kit), uniforms: the field's (meshes.js) with uLap and uLetters. */
  constructor(kit, texture, uniforms) {
    this.kit = kit; this.things = new Set(); this.free = Array.from({ length: MOST }, (_, i) => MOST - 1 - i); this.rows = new Float32Array(MOST * ROW * 4); this.table = plain(new DataTexture(this.rows, ROW, MOST, RGBAFormat, FloatType));
    const own = { ...uniforms, uNear: { value: texture }, uNearRows: { value: this.table } }, mesh = (material, name) => { const m = new Mesh(new BufferGeometry(), material); m.name = name; m.frustumCulled = false; m.matrixAutoUpdate = false; return m; };
    this.solid = mesh(solidMaterial(own), 'airport-near'); this.solid.castShadow = this.solid.receiveShadow = true; this.solid.customDepthMaterial = depthMaterial(own); this.solid.userData.flySunLimit = 0.3;
    this.glass = mesh(glassMaterial(own), 'airport-near-glass'); this.glass.renderOrder = 22;
    this.a = new Stretches(this.solid, 240000); this.b = new Stretches(this.glass, 12000);
  }
  has(name) { return !!this.kit.models[name]; }
  add(name, values = {}) {
    const model = this.kit.models[name], slot = this.free.pop(); if (!model || slot === undefined) return null;
    const t = new Thing(this, slot, name, model); Object.assign(t, values); t.stale = true;
    t.solid = this.a.take(this.kit.index, model.first, model.solid, slot); if (model.glass) t.glass = this.b.take(this.kit.index, model.first + model.solid, model.glass, slot);
    this.things.add(t); return t;
  }
  remove(t) { if (!this.things.delete(t)) return; this.a.give(t.solid); if (t.glass) this.b.give(t.glass); this.free.push(t.slot); }
  /** Sends the rows that changed. */
  flush() { for (const t of this.things) if (t.stale) { t.write(this.rows); t.stale = false; this.table.addUpdateRange(t.slot * ROW * 4, ROW * 4); this.table.needsUpdate = true; } this.solid.visible = this.a.end > 0; this.glass.visible = this.b.end > 0; }
  dispose() { for (const m of [this.solid, this.glass]) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); m.customDepthMaterial?.dispose(); } this.table.dispose(); }
}
