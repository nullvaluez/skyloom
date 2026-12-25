import { DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshDepthMaterial, MeshStandardMaterial } from 'three';
import { CINEMA_UNIFORMS } from '../../cinema-frame.js';
import { hdrGuardSurface } from '../../hdr-guard.js';
import { applyBendAnchorSat } from '../../toy-world/world-bend.js';
import { SKY_UNIFORMS } from '../sky/uniforms.js';
import { KIT_BYTES, KIT_CELLS, PIECES } from './kit.js';
import { FAR_FROM_M, kitFarModels, kitModels } from './kit-models.js';
import { CITY_UNIFORMS } from './uniforms.js';

/**
 * Draws what stands on the roofs: one instanced draw a kind of piece. The
 * workers list the pieces of a tile (worker/furnish.js); round the player whole
 * runs of them are copied into the instance buffers, one kind a frame, each kind
 * out to its own distance, where it grows out of the roof instead of appearing.
 * The costly kinds have a second draw of boxes from FAR_FROM_M on.
 */
const MARGIN_M = 90; // how far the player may get before a kind is copied again
const SLICE = 6000; // pieces laid out in one frame
const SETTLED = 40; // frames
const BOX_SHADOW_M = 950; // LIGHT's third map ends here (finish/light/sun-glsl.js SUN_CELLS): it holds the boxes, the two finer ones the pieces themselves
const CASTS = new Set(['stairs', 'lift', 'tank', 'panels', 'chiller', 'cooler', 'handler', 'chimney', 'garden', 'crane']);

const uniforms = { uKitK: { value: 1 }, uKitEye: { value: [0, 0] } };
const DECL = /* glsl */ `
attribute vec3 iPos;   // on the deck, scene units from the mesh's origin
attribute vec4 iTurn;  // turn / 256, size in 1/100, a number of its own, metres / 32 at which it ends
#define iTurn (iTurn * 255.) // bytes come normalised, or the program is built twice
attribute vec4 iTint;  // the building's paint, linear; 1: a box that only casts, its piece itself is drawn
uniform float uKitK;   // scene units a true metre
uniform vec2 uKitEye;
`;
const PLACE = /* glsl */ `
float kTurn = iTurn.x * .0245436926, kEnd = iTurn.w * 32.;
vec2 kAxis = vec2(cos(kTurn), sin(kTurn));
float kSize = iTurn.y * .01 * (1. - smoothstep(.80 * kEnd, kEnd, distance(iPos.xz, uKitEye) / uKitK));
vec3 kLocal = position * kSize;
vec3 transformed = iPos + vec3((kLocal.x * kAxis.x - kLocal.z * kAxis.y) * uKitK, kLocal.y, (kLocal.x * kAxis.y + kLocal.z * kAxis.x) * uKitK);
`;
const SURFACE = /* glsl */ `
float kF = floor(vFinish.z + .5), kPx = max(fwidth(vFinish.x), fwidth(vFinish.y)); // metres a pixel
vec3 kBase = mix(vPaint.rgb, vPaint.rgb * vKit.rgb, vPaint.a);
float kRough = .8, kMetal = 0.; vec3 kLamp = vec3(0.);
if (kF == 1.) { // louvres, one every 14 cm
  kBase *= mix(.72, mix(.45, 1.08, smoothstep(.25, .6, fract(vFinish.y / .14))), 1. - smoothstep(.04, .12, kPx)); kRough = .55;
} else if (kF == 2.) { // a fan under its grille: uv runs -1..1
  float r = length(vFinish.xy), a = atan(vFinish.y, vFinish.x) + vKit.w * 6.28;
  float blades = mix(.6, smoothstep(.15, .55, abs(fract(a * .7958 + r * .5) - .5) * 2.), 1. - smoothstep(.10, .35, kPx));
  kBase *= mix(1.6, mix(.35, 1.5, blades), step(.22, r)) * step(r, 1.02);
} else if (kF == 3.) { // solar cells
  vec2 g = abs(fract(vFinish.xy / vec2(1.13, .69)) - .5);
  kBase = mix(kBase, vec3(.42), (1. - smoothstep(.015, .04, kPx)) * step(.485, max(g.x, g.y))); kRough = .18;
} else if (kF == 4.) { // boards or staves
  float b = floor(vFinish.x / .16);
  kBase *= mix(1., mix(.72, 1.25, kHash(b + vKit.w * 91.)) * mix(1., .55, step(.91, fract(vFinish.x / .16))), 1. - smoothstep(.05, .16, kPx));
  if (vFinish.y > .2 && vFinish.y < 3.2 && vPaint.a < .5 && kSide > .5) kBase *= mix(1., .4, (1. - smoothstep(.08, .3, kPx)) * step(.93, fract(vFinish.y / .62))); // iron hoops
} else if (kF == 5.) { // glass
  vec2 g = abs(fract(vFinish.xy / vec2(.68, .5)) - .5);
  kBase = mix(kBase, vec3(.6), (1. - smoothstep(.03, .1, kPx)) * step(.455, max(g.x, g.y))); kRough = .08;
  kLamp = vec3(1., .72, .42) * .55 * uKitNight * step(kHash(vKit.w * 37.), .38);
} else if (kF == 6.) { kLamp = vPaint.rgb * 2.2 * uKitNight; }
else if (kF == 7.) { // the landing circle and its H
  vec2 p = vFinish.xy; float r = length(p), w = .5 * fwidth(r) + .004;
  float ring = smoothstep(w, -w, abs(r - .80) - .03), h = max(max(step(abs(abs(p.x) - .2), .055) * step(abs(p.y), .36), step(abs(p.x), .2) * step(abs(p.y), .055)), ring);
  kBase = mix(mix(kBase, vec3(.05, .16, .09), step(.5, vKit.w)), vec3(.72, .71, .66), h * .85);
} else if (kF == 8.) kBase *= mix(.55, 1.45, kHash2(floor(vFinish.xy * 2.3) + floor(vKitAt.xz * 1.7) + vKit.w)); // leaves
else if (kF == 9.) { vec2 g = abs(fract(vFinish.xy / vec2(1.)) - .5); kBase *= mix(1., .62, (1. - smoothstep(.04, .15, kPx)) * step(.47, max(g.x, g.y))); }
kBase *= mix(.82, 1.12, vKit.w);
kBase = mix(kBase, vec3(.74, .79, .87), .9 * smoothstep(.15, .5, uCitySnow) * smoothstep(.35, .1, kSide)); // snow on every lid
diffuseColor.rgb = max(kBase * (1. - .25 * uSkyWet), vec3(.004));
`;
function once(text, from, to) {
  if (text.split(from).length !== 2) throw new Error(`city kit: anchor ${from}`);
  return text.replace(from, () => to);
}
/** The pieces' one material, lit like everything else. Exported for the review bench. */
export function createKitMaterial() {
  const m = new MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: 0.6 });
  applyBendAnchorSat(m);
  const bend = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (shader, renderer) => {
    bend(shader, renderer);
    Object.assign(shader.uniforms, uniforms, { uSkyWet: SKY_UNIFORMS.uSkyWet, uCinemaSun: CINEMA_UNIFORMS.uCinemaSun, uCitySnow: CITY_UNIFORMS.uCitySnow });
    let v = shader.vertexShader, f = shader.fragmentShader;
    v = once(v, '#include <common>', `#include <common>${DECL}attribute vec4 aPaint;\nattribute vec3 aFinish;\nvarying vec4 vPaint, vKit;\nvarying vec3 vFinish, vKitAt;\nvarying float kSide;`);
    v = once(v, '#include <beginnormal_vertex>', 'float nTurn = iTurn.x * .0245436926; vec2 nAxis = vec2(cos(nTurn), sin(nTurn));\nvec3 objectNormal = vec3((normal.x * nAxis.x - normal.z * nAxis.y) / uKitK, normal.y, (normal.x * nAxis.y + normal.z * nAxis.x) / uKitK);');
    v = once(v, '#include <begin_vertex>', `${PLACE}if (iTint.w > .5) transformed = iPos;\nvPaint = aPaint; vFinish = aFinish; vKit = vec4(iTint.rgb, iTurn.z / 255.); vKitAt = kLocal; kSide = 1. - abs(normal.y);`);
    f = once(f, '#include <common>', `#include <common>\nuniform float uSkyWet, uCitySnow;\nuniform vec3 uCinemaSun;\nvarying vec4 vPaint, vKit;\nvarying vec3 vFinish, vKitAt;\nvarying float kSide;\n#define uKitNight (1. - smoothstep(-.06, .05, uCinemaSun.y))\nfloat kHash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }\nfloat kHash2(vec2 p) { vec3 q = fract(p.xyx * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }`);
    f = once(f, '#include <color_fragment>', SURFACE);
    f = once(f, '#include <roughnessmap_fragment>', 'float roughnessFactor = mix(kRough, .4, uSkyWet * .6);');
    f = once(f, '#include <opaque_fragment>', 'outgoingLight += kLamp;\n#include <opaque_fragment>');
    shader.vertexShader = v;
    shader.fragmentShader = f;
  };
  m.customProgramCacheKey = () => `finish-kit-2|${key}`;
  return hdrGuardSurface(m);
}
export function createKitDepth() {
  const m = new MeshDepthMaterial();
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = once(once(shader.vertexShader, '#include <common>', `#include <common>${DECL}`), '#include <begin_vertex>', PLACE);
  };
  m.customProgramCacheKey = () => 'finish-kit-depth-1';
  return m;
}

/** Adds the pieces to `parent` (absolute scene coordinates). update(engine, x, z, k) once a frame; x, z the player, k scene units a metre. */
export function createCityKit(parent, runtime) {
  const material = createKitMaterial(), depth = createKitDepth();
  const draw = (model, name, casts) => {
    const g = new InstancedBufferGeometry();
    for (const [key, a] of Object.entries(model.attributes)) g.setAttribute(key, a);
    g.instanceCount = 0;
    const mesh = new Mesh(g, material), d = { g, mesh, room: 0, near: 0, count: 0 };
    mesh.name = `city-kit-${name}`;
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.castShadow = casts;
    mesh.customDepthMaterial = depth;
    mesh.visible = false;
    // Shadows only of what is close: the nearest cells are copied first.
    mesh.onBeforeShadow = () => { g.instanceCount = d.near; };
    mesh.onAfterShadow = () => { g.instanceCount = d.count; };
    mesh.userData.paceRange = true; // these hooks only change how many are drawn (pace/submit.js)
    parent.add(mesh);
    return d;
  };
  const boxes = kitFarModels(), kinds = kitModels().map((model, i) => {
    const { name } = PIECES[i], casts = CASTS.has(name), kind = { near: draw(model, name, casts), far: boxes[i] && draw(boxes[i], `${name}-far`, casts) };
    if (kind.far) { kind.near.mesh.userData.flySunLimit = 0.25; kind.far.mesh.userData.flySunLimit = kind.far.mesh.userData.flySunFrom = 0.5; } // metres a texel, finish/light/casters.js
    return kind;
  });
  const room = (d, n) => {
    if (n <= d.room) return;
    d.room = Math.ceil(n * 1.4) + 64;
    const add = (name, array, size, norm = false) => { const a = new InstancedBufferAttribute(array, size, norm); a.setUsage(DynamicDrawUsage); d.g.setAttribute(name, a); };
    d.g.dispose(); // its old buffers
    add('iPos', new Float32Array(d.room * 3), 3); add('iTurn', new Uint8Array(d.room * 4), 4, true); add('iTint', new Uint8Array(d.room * 4), 4, true); add('aBendAnchor', new Float32Array(d.room * 2), 2);
  };
  /** Copies runs of pieces into a draw. casting: how many of the lists throw shadows; hidden: the first list only throws them. */
  const copy = (d, lists, casting, hidden, x, z) => {
    let n = 0, w = 0;
    for (const list of lists) for (const { from, to } of list) n += to - from;
    room(d, n);
    d.near = 0;
    if (n) {
      const { iPos, iTurn, iTint, aBendAnchor } = d.g.attributes;
      lists.forEach((list, l) => {
        for (const { b, from, to } of list) {
          iPos.array.set(b.P.subarray(from * 3, to * 3), w * 3); iTurn.array.set(b.T.subarray(from * 4, to * 4), w * 4);
          iTint.array.set(b.C.subarray(from * 4, to * 4), w * 4); aBendAnchor.array.set(b.A.subarray(from * 2, to * 2), w * 2);
          if (hidden && !l) for (let i = w; i < w + to - from; i++) iTint.array[i * 4 + 3] = 255;
          w += to - from;
        }
        if (l < casting) d.near = w;
      });
      for (const [a, size] of [[iPos, 3], [iTurn, 4], [iTint, 4], [aBendAnchor, 2]]) { a.clearUpdateRanges(); a.addUpdateRange(0, w * size); a.needsUpdate = true; }
    }
    d.count = d.g.instanceCount = w;
    d.mesh.position.set(ox, 0, oz);
    d.mesh.visible = w > 0;
  };
  const ends = PIECES.map((q) => Math.min(255, Math.round(q.far / 32)));
  let turn = 0, ox = NaN, oz = NaN, tiles = [], stamp = 0;
  let listed = -1, sum = 0;
  runtime.city.lamps = []; // of the signs, for the light in the streets: { x, y, z (scene, absolute, y in metres), color: [r, g, b] linear, strength: lit square metres times radiance }
  /** Lists the signs of the tiles that stand, once more whenever a tile has come, gone or settled. */
  const listLamps = () => {
    listed = stamp;
    runtime.city.lamps = tiles.flatMap(({ cx, cz, kit: { lamps }, drapeRuns }) => {
      const out = [];
      for (let i = 0; i < (lamps?.length ?? 0); i += 8) { const run = drapeRuns[lamps[i + 3]]; if (run && !run.gone) out.push({ x: cx + lamps[i], y: run.ground + lamps[i + 1], over: lamps[i + 1], z: cz + lamps[i + 2], color: [lamps[i + 4], lamps[i + 5], lamps[i + 6]], strength: lamps[i + 7] }); }
      return out;
    });
  };
  const stats = (runtime.city.stats.kit = { pieces: 0, ms: 0, worst: 0 }); // ms: what a frame costs on average, worst since somebody last set it to 0

  /** Lays a tile's pieces out as the instance buffers hold them, SLICE at a time; after that a kind is filled by copying whole runs. */
  function bake(c) {
    const { data, n } = c.kit, at = new Int16Array(data.buffer, data.byteOffset, data.byteLength >> 1), runs = c.drapeRuns, dx = c.cx - ox, dz = c.cz - oz;
    const b = (c.kit.baked ??= { P: new Float32Array(n * 3), T: new Uint8Array(n * 4), C: new Uint8Array(n * 4), A: new Float32Array(n * 2), at: 0, whole: false }), { P, T, C, A } = b;
    if (b.ox !== ox || b.oz !== oz) { b.ox = ox; b.oz = oz; b.whole = false; b.at = 0; } else if (b.at === n) b.at = 0;
    if (!b.at) b.of = c.mesh.geometry.attributes.position.version;
    const end = Math.min(n, b.at + SLICE);
    for (let p = b.at; p < end; p++) {
      const o = p * KIT_BYTES, h = o >> 1, run = runs[at[h + 3] & 65535];
      P[p * 3] = dx + at[h] / 16; P[p * 3 + 1] = run && !run.gone ? run.ground + at[h + 1] / 16 : -1e4; // gone: airfield-gaps.js
      P[p * 3 + 2] = dz + at[h + 2] / 16;
      A[p * 2] = dx + (run ? run.ax : 0); A[p * 2 + 1] = dz + (run ? run.az : 0);
      T[p * 4] = data[o + 9]; T[p * 4 + 1] = data[o + 10]; T[p * 4 + 2] = data[o + 11]; T[p * 4 + 3] = ends[data[o + 8]];
      C[p * 4] = data[o + 12]; C[p * 4 + 1] = data[o + 13]; C[p * 4 + 2] = data[o + 14];
    }
    b.at = end;
    if (end === n) { b.whole = true; stamp++; }
  }
  /** Has this tile pieces to lay out? The ground of a new tile moves for a while; it is followed once it has stood still. */
  const stale = (c) => {
    const b = c.kit.baked, now = c.mesh.geometry.attributes.position.version;
    if (!b || b.at < c.kit.n || b.ox !== ox || b.oz !== oz) return true;
    if (b.saw !== now) { b.saw = now; b.still = 0; }
    return b.of !== now && ++b.still > SETTLED;
  };
  const away = (c, x, z) => { const h = c.kit.span / 2; return Math.hypot(Math.max(Math.abs(c.cx - x) - h, 0), Math.max(Math.abs(c.cz - z) - h, 0)); };

  function fill(i, x, z, k) {
    const kind = kinds[i], far = (PIECES[i].far + MARGIN_M) * k, near = FAR_FROM_M * k, box = kind.far ? BOX_SHADOW_M * k : near, close = [], mid = [], rest = [];
    for (const c of tiles) {
      const { start, span, baked: b } = c.kit, first = i * KIT_CELLS * KIT_CELLS, s = span / KIT_CELLS, d0 = away(c, x, z);
      if (d0 >= far) continue;
      if (d0 >= box && d0 + span * 1.42 < far) { const from = start[first], to = start[first + KIT_CELLS * KIT_CELLS]; if (to > from) rest.push({ b, from, to }); continue; } // all of it
      for (let q = 0; q < KIT_CELLS * KIT_CELLS; q++) {
        const from = start[first + q], to = start[first + q + 1];
        if (from === to) continue;
        const x0 = c.cx - span / 2 + (q % KIT_CELLS) * s, z0 = c.cz - span / 2 + Math.floor(q / KIT_CELLS) * s;
        const d = Math.hypot(Math.max(x0 - x, 0, x - x0 - s), Math.max(z0 - z, 0, z - z0 - s));
        if (d >= far) continue;
        const list = d < near ? close : d < box ? mid : rest, last = list.at(-1);
        if (last && last.b === b && last.to === from) last.to = to; else list.push({ b, from, to });
      }
    }
    if (kind.far) { copy(kind.near, [close], 1); copy(kind.far, [close, mid, rest], 2, true); } else copy(kind.near, [close, rest], 1);
    stats.pieces = kinds.reduce((n, { near: a, far: b }) => n + (b ?? a).count, 0);
    kind.x = x; kind.z = z; kind.stamp = stamp;
  }
  return {
    update(engine, x, z, k) {
      const t0 = performance.now(), jump = !(Math.abs(x - ox) < 4000 && Math.abs(z - oz) < 4000);
      if (jump) { ox = Math.round(x); oz = Math.round(z); }
      // The tiles whose buildings are drawn, the nearest laid out first. A frame lays out one slice or fills one kind, and only when something has moved.
      const ready = [];
      let next = null, best = Infinity;
      for (const c of engine?.chunks?.values() ?? []) if (c.kit && c.mesh && c.drapeRuns) {
        if (stale(c)) { const d = away(c, x, z); if (d < best) { best = d; next = c; } }
        const b = c.kit.baked;
        if (b?.whole && b.ox === ox && b.oz === oz && c.state === 'ready' && c.mesh.visible && (c.mesh.userData.chunkBirthK ?? 1) > 0.6) ready.push(c); // never before its buildings stand
      }
      if (next) bake(next);
      if (ready.length !== tiles.length || ready.some((c, i) => c !== tiles[i])) { tiles = ready; stamp++; }
      uniforms.uKitK.value = k;
      if (listed !== stamp && ++sum > 30) { sum = 0; listLamps(); }
      if (jump) for (let i = 0; i < kinds.length; i++) fill(i, x, z, k);
      else for (let q = 0; q < kinds.length; q++) {
        const i = turn, kind = kinds[i]; turn = (turn + 1) % kinds.length;
        if (kind.stamp !== stamp || Math.hypot(x - kind.x, z - kind.z) > 0.6 * MARGIN_M * k) { fill(i, x, z, k); break; }
      }
      uniforms.uKitEye.value[0] = x - ox; uniforms.uKitEye.value[1] = z - oz;
      const ms = performance.now() - t0;
      stats.ms += (ms - stats.ms) * 0.03; stats.worst = Math.max(stats.worst, ms);
    },
    dispose() { for (const { near, far } of kinds) for (const d of [near, far]) if (d) { parent.remove(d.mesh); d.g.dispose(); } material.dispose(); depth.dispose(); },
  };
}
