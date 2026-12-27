import { BufferAttribute, BufferGeometry, Color, DataTexture, DoubleSide, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, RGBAIntegerFormat, ShortType, Sphere, Vector3, Vector4 } from 'three';
import { applyBend } from '../../toy-world/world-bend.js';
import { clamp, smooth } from '../flight/core.js';
import { MOVER } from '../image/movers.js';
import { CHUTE, CHUTES } from './chute.js';
import { asPicture, linked } from '../pace/when-linked.js';

// What art/finish/landing/chute.mjs has written: nodes of the cloth and lines, four films one after the other.
const GORES = 20, COLS = 40, ROWS = 13, LINK = 3, HUNG = COLS * ROWS, K = HUNG + GORES * LINK, CROWN = K + 4, BAG = K + 5, PILOT = K + 6, NODES = K + 7;
const FILMS = { open: [0, 103, 60], fly: [103, 204, 30], fall: [307, 160, 30], rest: [467, 60, 15] };
const FRAMES = 527, SPAN = 5.4, REACH = 13.6; // m across it was made for; from the tail to the middle of the cloth
const PACE = 26; // m/s it was made at: the loop goes by the way rolled
const URL = '/finish/landing/chute/chute.bin';

/** The films as a texture; undone in small bites, so that no picture waits for it. */
async function load() {
  const raw = new Uint8Array(await new Response((await fetch(URL)).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const each = NODES * 3, half = FRAMES * each, data = new Int16Array(FRAMES * NODES * 4), was = new Int16Array(each);
  for (let f = 0; f < FRAMES; f++) {
    for (let i = 0, o = f * each, to = f * NODES * 4; i < each; i++, o++) { const z = raw[o] | (raw[half + o] << 8); was[i] += (z >>> 1) ^ -(z & 1); data[to + ((i / 3) | 0) * 4 + (i % 3)] = was[i]; }
    if (f % 40 === 39) await new Promise((go) => { setTimeout(go, 0); });
  }
  const film = new DataTexture(data, NODES, FRAMES, RGBAIntegerFormat, ShortType);
  film.internalFormat = 'RGBA16I';
  film.needsUpdate = true;
  return film;
}

/** One mesh: six rings of cloth with their slots, the lines as ribbons that face the eye, the pilot chute. aPart: 0 cloth (gore, across, row), 1 line (node, node, end; side, half width), 2 pilot chute (angle, ring). */
function shape() {
  const at = [], part = [], index = [];
  const grid = (w, h, first) => { for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) { const a = first + y * w + x; index.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); } };
  for (let ring = 0; ring < 6; ring++) for (let g = 0; g < GORES; g++) {
    const first = at.length / 3;
    for (const v of [ring * 2 + 0.05, ring * 2 + 1, ring * 2 + (ring < 5 ? 1.82 : 2)]) for (let t = 0; t < 5; t++) { at.push(g, t / 4, v); part.push(0, ring, 0); }
    grid(5, 3, first);
  }
  const line = (a, b, wide) => { const n = at.length / 3; for (const [end, side] of [[0, -1], [0, 1], [1, -1], [1, 1]]) { at.push(a, b, end); part.push(1, side, wide); } index.push(n, n + 1, n + 2, n + 2, n + 1, n + 3); };
  for (let i = 0; i < GORES; i++) { let was = K; for (let j = LINK - 1; j >= -1; j--) { const to = j < 0 ? i * 2 * ROWS + ROWS - 1 : HUNG + i * LINK + j; line(was, to, 0.009); was = to; } }
  line(-1, K + 1, 0.032); line(K + 1, K + 2, 0.032); line(K + 2, K + 3, 0.032); line(K + 3, K, 0.032); line(CROWN, BAG, 0.13); line(BAG, PILOT, 0.014);
  const first = at.length / 3;
  for (let r = 0; r < 4; r++) for (let a = 0; a <= 10; a++) { at.push(a / 10, r / 3, 0); part.push(2, 0, 0); }
  grid(11, 4, first);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(at.length), 3));
  g.setAttribute('aPart', new BufferAttribute(new Float32Array(part), 3));
  g.setIndex(index);
  g.boundingSphere = new Sphere(new Vector3(), 60);
  return g;
}

const HEAD = /* glsl */ `
precision highp isampler2D;
uniform isampler2D uFilm; uniform vec4 uA, uB; uniform mat4 uMA, uMB; uniform float uMix, uFloor, uFine, uFold, uSize; uniform vec3 uEye;
attribute vec3 aPart; varying vec4 vCloth;
vec3 chNode(int i, vec4 f) { return mix(vec3(texelFetch(uFilm, ivec2(i, int(f.x)), 0).xyz), vec3(texelFetch(uFilm, ivec2(i, int(f.y)), 0).xyz), f.z) / 1600.; }
vec3 chAt(int i) {
  vec3 p = (uMA * vec4(i < 0 ? vec3(0.) : chNode(i, uA), 1.)).xyz;
  if (uMix > 0.) p = mix(p, (uMB * vec4(i < 0 ? chNode(${K + 1}, uB) : chNode(i, uB), 1.)).xyz, uMix);
  p.y = max(p.y, uFloor); return p;
}
// One row of a gore between two lines: a bow through three nodes. Cloth that has more width than room there lies in a fold.
vec3 chRow(float g, float t, int r) {
  int a = int(g) * ${2 * ROWS} + r, c = int(mod(g + 1., ${GORES}.)) * ${2 * ROWS} + r;
  vec3 p = chAt(a), q = chAt(a + ${ROWS}), o = chAt(c), b = (1. - t) * (1. - 2. * t) * p + 4. * t * (1. - t) * q + t * (2. * t - 1.) * o;
  if (uFold > 0.) { float w = uSize * (.113 + .094 * float(r)); b.y += uFold * .4 * w * sqrt(clamp(1. - (distance(p, q) + distance(q, o)) / w, 0., 1.)) * sin(3.14159 * t) * (.62 + .38 * sin(g * 2.4 + float(r) * .8)); }
  return b;
}
vec3 chCloth(float g, float t, float v) { int r = int(min(floor(v), ${ROWS - 2}.)); return mix(chRow(g, t, r), chRow(g, t, r + 1), v - float(r)); }`;
const PLACE = /* glsl */ `
vec3 chP, chN; vCloth = vec4(position.x, position.y, position.z, aPart.x * 10. + aPart.y);
if (aPart.x < .5) {
  chP = chCloth(position.x, position.y, position.z);
  chN = cross(chCloth(position.x, position.y, min(12., position.z + .7)) - chCloth(position.x, position.y, max(0., position.z - .7)), chCloth(position.x, min(1., position.y + .25), position.z) - chCloth(position.x, max(0., position.y - .25), position.z));
} else if (aPart.x < 1.5) {
  vec3 a = chAt(int(position.x)), b = chAt(int(position.y)), way = b - a; chP = position.z > .5 ? b : a;
  chN = uEye - chP; float far = length(chN); vec3 side = cross(way, chN);
  chP += side / max(length(side), 1e-5) * aPart.y * max(aPart.z, uFine * far); vCloth.w = aPart.z > .1 ? 11. : 10.;
} else {
  vec3 p = chAt(${PILOT}), z = normalize(p - chAt(${BAG}) + vec3(1e-4)), x = normalize(cross(vec3(0., 1., .01), z)), y = cross(z, x);
  float o = position.x * 6.2832, q = position.y * 1.35; vec3 out_ = cos(o) * x + sin(o) * y;
  chN = out_ * sin(q) + z * cos(q); chP = p + (out_ * sin(q) + z * (cos(q) - .6)) * .46 * smoothstep(0., .5, length(p)); vCloth.w = 20.;
}
chN /= max(length(chN), 1e-6);`;

function dress(uniforms) {
  const m = new MeshStandardMaterial({ roughness: 0.86, metalness: 0, side: DoubleSide });
  m.name = 'brake-chute';
  m.defines = { ...m.defines, FLY_MOVER: 'uMover' }; // image/movers.js: the picture knows it moves with the aircraft, and stands once it is let go
  applyBend(m);
  const bend = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    bend(s, r);
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}`).replace('#include <beginnormal_vertex>', `${PLACE}\nvec3 objectNormal = chN;`).replace('#include <begin_vertex>', 'vec3 transformed = chP;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', 'uniform int uMover;\n#include <common>\nuniform vec3 uPaint[2], uLamp; uniform float uGone; varying vec4 vCloth; float chThin;')
      .replace('#include <map_fragment>', /* glsl */ `
if (uGone > 0. && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) < uGone) discard;
chThin = 0.;
if (vCloth.w < 9.5) { // cloth: every other gore, a crown of one colour, tapes along the seams and hems, where no light comes through
  float seam = min(vCloth.y, 1. - vCloth.y), e = fwidth(vCloth.y), row = fract(vCloth.z * .5), hem = min(row, .91 - row), tape = max(1. - smoothstep(.035, .035 + e, seam), 1. - smoothstep(.05, .05 + fwidth(vCloth.z), hem));
  diffuseColor.rgb = mix(uPaint[int(mod(vCloth.x + .5, 2.))], uPaint[1], step(vCloth.w, .5)) * mix(1., .78, tape);
  float fold = sin(vCloth.y * 25.1 + sin(vCloth.z * 1.7 + vCloth.x * 2.) * 2.) * (.5 + .5 * sin(vCloth.z * 2.3 + vCloth.x * 5.));
  diffuseColor.rgb *= 1. + .05 * fold * (1. - smoothstep(.1, .5, e)); chThin = mix(1., .3, tape);
} else { diffuseColor.rgb = vCloth.w < 10.5 ? vec3(.78, .76, .68) : vCloth.w < 15. ? vec3(.1, .11, .06) : uPaint[0]; chThin = vCloth.w < 10.5 ? 1. : vCloth.w < 15. ? 0. : .7; }`)
      .replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
reflectedLight.directDiffuse += directionalLights[0].color * RECIPROCAL_PI * saturate(-dot(normal, directionalLights[0].direction)) * chThin * .8 * diffuseColor.rgb * sqrt(diffuseColor.rgb);
#endif
reflectedLight.directDiffuse += uLamp * diffuseColor.rgb * (.35 + .65 * chThin);`);
  };
  m.customProgramCacheKey = () => `finish-chute-4|${key}`;
  return m;
}

/** A soft patch on the runway under it, drawn out by a low sun. */
function patch() {
  const at = [0, 0, 0], tint = [0, 0, 0, 1], index = [];
  for (const [r, a] of [[0.62, 0.82], [1.12, 0]]) for (let i = 0; i < 28; i++) { const o = (i / 28) * 2 * Math.PI; at.push(Math.cos(o) * r, 0, Math.sin(o) * r); tint.push(0, 0, 0, a); }
  for (let i = 0; i < 28; i++) { const j = (i + 1) % 28; index.push(0, 1 + j, 1 + i, 1 + i, 1 + j, 29 + i, 29 + i, 1 + j, 29 + j); }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(tint), 4)); g.setIndex(index);
  const m = new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.name = 'brake-chute-shade'; applyBend(m);
  const mesh = new Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.matrixAutoUpdate = false;
  return mesh;
}

const X = new Vector3(), Y = new Vector3(), Z = new Vector3(), hook = new Vector3(), body = new Vector3(), basis = new Matrix4(), UP = new Vector3(0, 1, 0);
/** Sets f to two pictures of a film and the way between them. */
function picture(f, name, sec, loop) {
  const [first, n, hz] = FILMS[name], x = loop ? (((sec * hz) % n) + n) % n : clamp(sec * hz, 0, n - 1), i = Math.floor(x);
  f.set(first + i, first + (loop ? (i + 1) % n : Math.min(n - 1, i + 1)), x - i, 0);
}

/** What one sees of the parachute (chute.js says when): goes by the clock of the flight and the two moments a recording keeps, so a replay shows what was. */
export function createCloth({ gl, parent, runtime }) {
  const u = { uFilm: { value: null }, uA: { value: new Vector4() }, uB: { value: new Vector4() }, uMA: { value: new Matrix4() }, uMB: { value: new Matrix4() }, uMix: { value: 0 }, uFloor: { value: -99 }, uFine: { value: 0.0004 }, uEye: { value: new Vector3() }, uGone: { value: 0 }, uFold: { value: 0 }, uMover: { value: MOVER.PLAYER }, uSize: { value: 1 }, uLamp: { value: new Color(0) }, uPaint: { value: [new Vector3(), new Vector3()] } };
  let mesh = null, shade = null, state = 'none', worn = null, dead = false;
  const canopy = { on: 0, x: 0, y: 0, z: 0, r: 0 };
  const hide = () => { canopy.on = 0; if (mesh) mesh.visible = shade.visible = false; };
  const ask = () => {
    state = 'asked';
    load().then((film) => {
      if (dead) return film.dispose();
      u.uFilm.value = film;
      gl.initTexture(film);
      mesh = new Mesh(shape(), dress(u)); mesh.name = 'brake-chute'; mesh.frustumCulled = false;
      shade = patch();
      parent.add(mesh, shade);
      hide();
      state = 'links';
    }).catch(() => { state = 'none'; });
  };
  return {
    canopy,
    update(scene, camera, height) {
      const s = runtime.flightState, L = runtime.landing, id = runtime.flight?.cfg.aircraftId, kind = CHUTES[id];
      if (L) L.canopy = canopy;
      if (!s || !kind) return hide();
      if (state === 'none' && L && L.phase !== 'none') ask();
      if (state === 'links' && [mesh, shade].map((o) => linked(gl, o, camera, asPicture(), scene)).every(Boolean)) state = 'ready'; // both long before the cloth is wanted
      if (state !== 'ready') return hide();
      const marks = runtime.replay?.marks ?? [];
      let out = null, drop = null;
      for (let i = marks.length - 1; i >= 0 && !out; i--) { const e = marks[i]; if (e.t > s.t + 1e-3) continue; if (e.type === 'chute-drop') drop ??= e; else if (e.type === 'chute') out = e; }
      if (!out) return hide();
      if (worn !== id) { worn = id; kind.paint.forEach((c, i) => u.uPaint.value[i].fromArray(c)); }
      const size = kind.span / SPAN, since = s.t - out.t, { k } = s;
      out.x ??= s.pos.x; out.z ??= s.pos.z; // where it went out: its loop goes by the way since then
      // The line leaves the tail; the cloth stands where the air carries it, never far from straight behind, its lip just over the runway.
      const [tx, ty, tz] = kind.tail;
      hook.set(tx, ty, tz).applyQuaternion(s.q);
      body.set(0, 0, 1).applyQuaternion(s.q).setY(0).normalize();
      Z.copy(s.airVel).multiplyScalar(-1).setY(0);
      if (Z.lengthSq() < 4) Z.copy(body); else Z.normalize();
      const off = Math.atan2(body.z * Z.x - body.x * Z.z, body.dot(Z)); // + toward x
      Z.copy(body).applyAxisAngle(UP, clamp(off, -0.2, 0.2));
      const tail = s.pos.y + hook.y - s.ground, wide = kind.span / 2, lip = 0.45 * smooth(9, 32, s.tas) - 0.12;
      Z.y = clamp((wide + lip - tail) / (REACH * size), -0.3, 0.3) * smooth(0.5, 1.4, since); Z.normalize();
      X.crossVectors(UP, Z).normalize(); Y.crossVectors(Z, X);
      const way = Math.hypot(s.pos.x - out.x, s.pos.z - out.z) / k / size;
      const { uA, uB, uMA, uMB } = u;
      if (!drop) {
        mesh.position.set(s.pos.x + hook.x * k, s.pos.y + hook.y, s.pos.z + hook.z * k);
        uMA.value.makeBasis(X, Y, Z).scale(body.setScalar(size));
        uMB.value.copy(uMA.value);
        picture(uA.value, 'open', since, false); picture(uB.value, 'fly', way / PACE, true);
        u.uMix.value = smooth(1.3, 1.7, since); u.uFloor.value = s.ground + 0.03 - mesh.position.y; u.uGone.value = u.uFold.value = 0;
      } else {
        // Let go: it stands on the runway from now on, where the aircraft was.
        const t = s.t - drop.t, p = (drop.pose ??= { x: s.pos.x + hook.x * k, y: s.pos.y + hook.y, z: s.pos.z + hook.z * k, ground: s.ground, axes: new Matrix4().makeBasis(X, Y, Z).scale(new Vector3().setScalar(size)), dx: -Z.x, dz: -Z.z, v: s.tas, way });
        mesh.position.set(p.x, p.y, p.z);
        const ran = p.v * Math.min(t, 0.25);
        uMA.value.copy(p.axes).setPosition(p.dx * ran, 0, p.dz * ran);
        // It lies there as long as the aircraft stands. The power of the next take-off blows it away, past whoever looks from behind.
        if (t > 2.5 && (s.throttle > 0.7 || s.tas > 5)) drop.end ??= s.t;
        const gone = Math.max(0, s.t - (drop.end ?? Infinity)), blown = 7 * gone * gone;
        if (gone > 2.4) return hide();
        const more = Math.max(0, p.v - CHUTE.drop) * 0.35 * (1 - Math.exp(-t / 0.35));
        X.set(-p.dz, 0, p.dx); Z.set(-p.dx, 0, -p.dz); // flat on the ground
        uMB.value.copy(basis.makeBasis(X, UP, Z).scale(body.setScalar(size))).setPosition(p.dx * (more - blown), p.ground - p.y + 0.25 * gone, p.dz * (more - blown));
        const long = FILMS.fall[1] / FILMS.fall[2];
        picture(uA.value, 'fly', (p.way + t * p.v) / PACE, true);
        if (t < long - 0.02) picture(uB.value, 'fall', t, false);
        else { uMA.value.copy(uMB.value); picture(uA.value, 'fall', 99, false); picture(uB.value, 'rest', t - long, true); }
        u.uMix.value = t < long - 0.02 ? smooth(0, 0.25, t) : smooth(0, 0.6, t - long);
        u.uFloor.value = p.ground + 0.012 - p.y; u.uFold.value = smooth(0.7, 2.6, t);
        u.uGone.value = smooth(1.2, 2.4, gone);
      }
      mesh.scale.set(k, 1, k); u.uMover.value = drop ? 0 : MOVER.PLAYER; u.uSize.value = size;
      const e = u.uEye.value.setFromMatrixPosition(camera.matrixWorld);
      parent.worldToLocal(e); // the camera flies round an anchor, the world hangs at its own place
      e.set((e.x - mesh.position.x) / k, e.y - mesh.position.y, (e.z - mesh.position.z) / k);
      u.uFine.value = (0.62 * 2 * Math.tan((camera.fov * Math.PI) / 360)) / height;
      const lights = Math.sin(s.t * 6.6) > 0.93 ? 0.05 : 0, dark = 1 - smooth(-0.08, 0.05, runtime.sun?.sinEl ?? 1);
      u.uLamp.value.setRGB(0.012 + lights, 0.011 + 0.1 * lights, 0.01 + 0.08 * lights).multiplyScalar(dark);
      mesh.visible = !s.view.inside;
      // Its middle, for the camera, and its shadow.
      const b = drop ? uMB.value.elements : uMA.value.elements, far = 12.6 + 1.2, open = drop ? 1 - 0.55 * smooth(0.5, 2.6, s.t - drop.t) : smooth(0.9, 1.25, since);
      Object.assign(canopy, { on: drop ? 1 - smooth(1.9, 2.6, s.t - drop.t) : smooth(0, 0.8, since), x: mesh.position.x + (b[8] * far + b[12]) * k, y: mesh.position.y + b[9] * far + b[13] + (drop ? wide * open : 0), z: mesh.position.z + (b[10] * far + b[14]) * k, r: wide });
      const sun = runtime.sky?.light?.sunDir ?? [0, 1, 0], el = Math.max(0.09, sun[1]), floor = drop ? drop.pose.ground : s.ground, flat = Math.hypot(sun[0], sun[2]) || 1, lift = Math.max(0, canopy.y - floor), long = Math.min(5, 1 / el);
      shade.visible = mesh.visible && sun[1] > 0.02 && open > 0.02 && u.uGone.value === 0;
      if (shade.visible) {
        const cx = sun[0] / flat, cz = sun[2] / flat, shift = Math.min(40, (lift * flat) / el), w = wide * open;
        shade.material.opacity = 0.5 * smooth(0.02, 0.2, sun[1]) * (runtime.sky?.sunEye ?? 1);
        shade.matrix.makeBasis(X.set(cx * w * long * k, 0, cz * w * long * k), UP, Z.set(-cz * w * k, 0, cx * w * k)).setPosition(canopy.x - cx * shift * k, floor + 0.03, canopy.z - cz * shift * k);
      }
    },
    dispose() { dead = true; hide(); if (L_().canopy === canopy) delete L_().canopy; for (const m of [mesh, shade]) { m?.removeFromParent(); m?.geometry.dispose(); m?.material.dispose(); } u.uFilm.value?.dispose(); },
  };
  function L_() { return runtime.landing ?? {}; }
}
