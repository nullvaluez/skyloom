/**
 * NATURE: falling water. Thirty great falls (falls-table.js), each a ribbon
 * that keeps to the drawn rock between its lip and its foot, and a cloud of
 * spray where it lands. Everything that moves is worked out in the shader; one
 * draw holds the falls within reach, and there is none where no fall is near.
 */
import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, ShaderMaterial, Sphere, Vector3 } from 'three';
import '../image/chunk.js';
import { CINEMA_UNIFORMS } from '../../cinema-frame.js';
import { shareBendUniforms } from '../../toy-world/world-bend.js';
import { TERRAIN_SHADOW_UNIFORMS, terrainShadowGLSL, terrainShadowMode } from '../../terrain-shadow.js';
import { AIR_GLSL } from '../landmarks/air.js';

const ROWS = 40, COLS = 5, PUFFS = 22, ASK = 48, R = 6378137;
export const REACH_M = 14000;
const mercator = (lat, lon) => [(R * lon * Math.PI) / 180, -R * Math.asinh(Math.tan((lat * Math.PI) / 180))];

/** Where a row of the table lies in the scene, once. */
export const placeFall = ([name, la, lo, fa, fo, width, height]) => { const [x, z] = mercator(la, lo), [fx, fz] = mercator(fa, fo); return { name, x, z, fx, fz, width, height, k: Math.cosh(z / R) }; };

/** The ground along the way from a little behind the lip to a little past the foot, NaN where none is drawn. */
export const askGround = (f, groundAt) => Float32Array.from({ length: ASK }, (_, i) => { const t = -0.08 + (1.16 * i) / (ASK - 1); return groundAt(f.x + (f.fx - f.x) * t, f.z + (f.fz - f.z) * t) ?? NaN; });

/** Points down the rock at even heights: where the ground first comes down to each. [along 0..1, height][] or null. */
function wayDown(f, ground) {
  let top = -Infinity, at = 0; const n = ASK;
  for (let i = 0; i < n * 0.45; i++) if (ground[i] > top) { top = ground[i]; at = i; }
  let low = Infinity, foot = at; for (let i = at; i < n; i++) if (ground[i] < low - 0.5) { low = ground[i]; foot = i; }
  if (!Number.isFinite(top) || !Number.isFinite(low) || top - low < 15) return null;
  low = Math.max(low, top - f.height * 1.12);
  const out = [];
  for (let r = 0, i = at; r <= ROWS; r++) {
    const y = top - (top - low) * (r / ROWS); while (i < foot && ground[i + 1] > y) i++;
    const a = ground[i], b = ground[Math.min(n - 1, i + 1)], q = a > b ? Math.min(1, Math.max(0, (a - y) / (a - b))) : 0;
    out.push([-0.08 + (1.16 * (i + q)) / (n - 1), y]);
  }
  return out;
}

/** One geometry for the falls near by, relative to (ax, az). list: [{ f, ground }] */
export function buildFalls(list, ax, az) {
  const pos = [], a = [], b = [], index = [];
  for (const { f, ground } of list) {
    const way = wayDown(f, ground); if (!way) continue;
    const dx = f.fx - f.x, dz = f.fz - f.z, run = Math.hypot(dx, dz) || 1, ox = dx / run, oz = dz / run, drop = way[0][1] - way[ROWS][1], seed = (f.x % 97) / 97, base = pos.length / 3;
    way.forEach(([t, y], r) => {
      const s = way[0][1] - y, half = (f.width / 2) * (1.3 + 0.3 * Math.min(1, s / 30)) + s * 0.055 * Math.min(1, 40 / f.width), off = 2.2 + Math.min(4, s * 0.03);
      for (let c = 0; c < COLS; c++) {
        const u = (c / (COLS - 1)) * 2 - 1, belly = off + (1 - u * u) * Math.min(3, half * 0.3);
        pos.push(f.x + dx * t + (ox * belly - oz * u * half) * f.k - ax, y + 0.6, f.z + dz * t + (oz * belly + ox * u * half) * f.k - az);
        a.push(u, s, half, seed); b.push(drop, 0, 0, 0);
        if (r < ROWS && c < COLS - 1) { const i = base + r * COLS + c; index.push(i, i + COLS, i + 1, i + 1, i + COLS, i + COLS + 1); }
      }
    });
    const [t1, y1] = way[ROWS], size = Math.min(70, 8 + drop * 0.12 + f.width * 0.35);
    for (let p = 0; p < PUFFS; p++) {
      const i = pos.length / 3, own = (p * 0.618034 + seed) % 1, side = ((p * 0.754878) % 1) * 2 - 1;
      const x = f.x + dx * t1 + (ox * (4 + 14 * own) - oz * side * f.width * 0.5) * f.k - ax, z = f.z + dz * t1 + (oz * (4 + 14 * own) + ox * side * f.width * 0.5) * f.k - az;
      for (const [cx, cy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(x, y1 + 2, z); a.push(cx, cy, size * (0.6 + 0.8 * own), own); b.push(drop, 1, ox, oz); }
      index.push(i, i + 1, i + 2, i, i + 2, i + 3);
    }
  }
  if (!pos.length) return null;
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('aA', new BufferAttribute(new Float32Array(a), 4)); g.setAttribute('aB', new BufferAttribute(new Float32Array(b), 4)); g.setIndex(index);
  g.boundingSphere = new Sphere(new Vector3(), Infinity);
  return g;
}

export function createFallsMesh() {
  const mode = terrainShadowMode(), uniforms = { ...CINEMA_UNIFORMS, ...(mode ? TERRAIN_SHADOW_UNIFORMS : null), uTime: { value: 0 }, uFlow: { value: 1 }, uIce: { value: 0 }, uK: { value: 1 } };
  shareBendUniforms(uniforms);
  const material = new ShaderMaterial({
    name: 'nature-falls', uniforms, transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true,
    vertexShader: /* glsl */ `
#include <common>
#include <fly_image>
${AIR_GLSL}
${mode ? terrainShadowGLSL(mode) : ''}
uniform float uBendK, uTime, uK, uIce; uniform vec2 uBendCenter;
attribute vec4 aA, aB; varying vec4 vA; varying vec4 vB; varying vec3 vAir, vThrough; varying float vSun;
void main() {
  vA = aA; vB = aB;
  vec4 w = modelMatrix * vec4(position, 1.);
  vSun = ${mode ? 'terrainShadowLit(w.xyz, vec3(0., 1., 0.))' : '1.'};
  if (aB.y > .5) { // spray: it rolls out from the foot, rises and thins
    float life = fract(uTime * .055 + aA.w * 7.), grow = .45 + 1.5 * life;
    w.xz += aB.zw * (3. + 60. * life) * uK; w.y += (.15 + .75 * life) * aA.z * .9;
    vB.z = smoothstep(0., .12, life) * (1. - smoothstep(.45, 1., life)) * (1. - .85 * uIce);
    float d = distance(w.xz, uBendCenter); w.y -= d * d * uBendK;
    vec4 at = viewMatrix * w; float k = length(viewMatrix[1].xyz); at.xy += aA.xy * aA.z * grow * k * vec2(1.25, .8);
    lmAir(normalize((w.xyz - cameraPosition) * vec3(1., k, 1.)), length(at.xyz) / k, vAir, vThrough); gl_Position = projectionMatrix * at; return;
  }
  float d = distance(w.xz, uBendCenter); w.y -= d * d * uBendK;
  vec4 at = viewMatrix * w; float k = length(viewMatrix[1].xyz);
  lmAir(normalize((w.xyz - cameraPosition) * vec3(1., k, 1.)), length(at.xyz) / k, vAir, vThrough);
  gl_Position = projectionMatrix * at;
}`,
    fragmentShader: /* glsl */ `
#include <common>
#include <fly_image>
uniform float uTime, uFlow, uIce; varying vec4 vA, vB; varying vec3 vAir, vThrough; varying float vSun;
float hash1(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float value(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(hash1(i), hash1(i + vec2(1., 0.)), f.x), mix(hash1(i + vec2(0., 1.)), hash1(i + 1.), f.x), f.y); }
void main() {
  float cover;
  if (vB.y > .5) {
    float r = length(vA.xy), n = value(vA.xy * 1.7 + vA.w * 40. - uTime * .05) * .6 + value(vA.xy * 3.9 + vA.w * 90.) * .4;
    cover = vB.z * uFlow * .09 * smoothstep(1., .05, r + (n - .5) * 1.1);
  } else {
    // Seconds since the lip: a free fall that air stops at 28 m/s. A parcel of water keeps its number all the way down.
    float s = vA.y, t = s < 40. ? sqrt(max(0., s) * .204) : 2.857 + (s - 40.) / 28., x = vA.x * vA.z, down = s / vB.x, own = t - uTime * (1. - uIce);
    float big = value(vec2(x * .22 + vA.w * 50., own * .9)), mid = value(vec2(x * .8 - vA.w * 30., own * 2.7)), fine = value(vec2(x * 2.4, own * 6.5));
    float water = big * .5 + mid * .32 + fine * .18, edge = 1. - smoothstep(.30, 1., abs(vA.x) + (mid - .5) * .55);
    // Whole at the lip, torn into rockets on the way, a veil at the foot.
    float need = mix(.10, .56, smoothstep(0., .55, down)) - .22 * (uFlow - .6) - .25 * uIce;
    cover = edge * smoothstep(need, need + .30, water) * mix(.97, .74, down) * smoothstep(0., .02, down + .004);
  }
  if (cover < .004) discard;
#ifdef FLY_IMAGE
  vec3 light = flyF.sunE.rgb * vSun * .62 + (flyF.amb[0].rgb + flyF.amb[4].rgb) * .62;
#else
  vec3 light = vec3(2.6);
#endif
  vec3 white = mix(vec3(.80, .83, .86), vec3(.62, .74, .82), uIce);
  gl_FragColor = vec4(white * RECIPROCAL_PI * light * vThrough + vAir, cover);
}`,
  });
  const mesh = new Mesh(new BufferGeometry(), material); mesh.name = 'nature-falls'; mesh.frustumCulled = false; mesh.visible = false;
  return mesh;
}
