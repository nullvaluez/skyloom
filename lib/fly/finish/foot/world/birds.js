import { DoubleSide, Float32BufferAttribute, InstancedBufferGeometry, Mesh, MeshStandardMaterial, Vector4 } from 'three';
import { getTrueScaleK } from '../../../true-scale.js';
import { asPicture, linked } from '../../pace/when-linked.js';
import { clamp, lag, mix, smooth, wrap } from '../calc.js';
import { singing } from './heard.js';

/**
 * A flock on the ground: birds that peck and hop while one stands still, and go up all at once when one comes too near. Which ones they are goes by
 * country, season and place. One draw; the wings of whoever sits lie on his back and open as he leaves.
 */
const MOST = 14, FLY = 9.5, AGAIN = [22, 65]; // birds; m/s; s until others come
/** Of a kind: length m, how near one may come (m), how many, how they get about on foot, beats a second. */
export const BIRDS = { sparrow: { long: 0.15, near: 6.5, n: [5, 12], hops: 1, beats: 15 }, junco: { long: 0.155, near: 6, n: [4, 10], hops: 1, beats: 15 }, robin: { long: 0.25, near: 8, n: [1, 4], hops: 0.6, beats: 10 }, crow: { long: 0.46, near: 17, n: [2, 7], hops: 0, beats: 4.6 }, pigeon: { long: 0.33, near: 4, n: [6, 14], hops: 0, beats: 7.5 }, gull: { long: 0.45, near: 11, n: [3, 9], hops: 0, beats: 3.6 }, starling: { long: 0.21, near: 8.5, n: [6, 14], hops: 0, beats: 12 } };
const NAMES = Object.keys(BIRDS);

/** Who would sit here, by lot; null: nobody. place: heard.js' words. */
export function flockHere(p, dice) {
  if (p.day < 0.4 || p.rain > 0.55 || p.roof > 0.5 || p.wind > 14) return null;
  const america = p.lon > -168 && p.lon < -52, temperate = Math.abs(p.lat) > 26, winter = 1 - singing(p.date, p.lat), homes = p.town * (1 - p.dense), list = [
    ['pigeon', 2.2 * p.dense], ['gull', 2.5 * p.shore * (p.high < 120 ? 1 : 0.1)], ['sparrow', 0.9 * homes + 0.5 * p.dense], ['crow', temperate ? 0.35 + 0.9 * p.field * (0.4 + 0.6 * winter) : 0.1], ['junco', america && temperate && winter > 0.6 ? 0.9 * homes + 0.5 * p.wood : 0], ['robin', temperate ? (0.25 + 0.9 * (1 - winter)) * Math.max(homes, 0.6 * p.field) * smooth(-2, 6, p.airC) : 0], ['starling', temperate ? 0.5 * Math.max(homes, p.field) : 0]];
  let r = dice * list.reduce((s, q) => s + q[1], 0); return list.find((q) => (r -= q[1]) < 0)?.[0] ?? null;
}

/** Length 1, the bill to -z. position: as it sits, aFly: as it flies, aPart: 0 back, 1 head, 2 bill, 3 tail, 4 leg, 5 wing (aSpan: 0 at the shoulder, 1 at the tip, its sign the side). */
function shape() {
  const at = [], fly = [], part = [], span = [], put = (tri, p, s = [0, 0, 0], f = tri) => tri.forEach((v, i) => { at.push(...v); fly.push(...f[i]); part.push(p); span.push(s[i]); });
  const egg = (c, r, p, tilt = 0, seg = 9, rings = 7) => { const v = (i, j) => { const a = (i / seg) * 2 * Math.PI, b = (j / rings - 0.5) * Math.PI, x = Math.cos(b) * Math.cos(a) * r[0], y = Math.cos(b) * Math.sin(a) * r[1], z = Math.sin(b) * r[2] * 1, s = Math.sin(tilt), k = Math.cos(tilt); return [c[0] + x, c[1] + y * k - z * s, c[2] + y * s + z * k]; }; for (let i = 0; i < seg; i++) for (let j = 0; j < rings; j++) { const [a, b, d, e] = [v(i, j), v(i + 1, j), v(i + 1, j + 1), v(i, j + 1)]; put([a, b, d], p); put([a, d, e], p); } };
  egg([0, 0.02, 0.01], [0.125, 0.13, 0.30], 0, 0.22); egg([0, 0.145, -0.255], [0.088, 0.090, 0.105], 1); for (let i = 0; i < 5; i++) { const a = (i / 5) * 2 * Math.PI, b = ((i + 1) / 5) * 2 * Math.PI, r = 0.026; put([[Math.cos(a) * r, 0.14 + Math.sin(a) * r, -0.345], [0, 0.128, -0.445], [Math.cos(b) * r, 0.14 + Math.sin(b) * r, -0.345]], 2); }
  for (const y of [0.0, 0.012]) { const a = [-0.055, -0.045 + y, 0.24], b = [0.055, -0.045 + y, 0.24], c = [0.075, -0.09 + y * 0.4, 0.53], d = [-0.075, -0.09 + y * 0.4, 0.53], w = (q) => [q[0] * 2.1, q[1] + 0.05, q[2]]; put([a, b, c], 3, undefined, [a, b, w(c)]); put([a, c, d], 3, undefined, [a, w(c), w(d)]); }
  for (const s of [-1, 1]) { const x = s * 0.05, w = 0.008, up = (q) => [q[0], -0.09 + (q[1] + 0.09) * 0.25, q[2] + 0.12]; const quad = (a, b, c, d) => { put([a, b, c], 4, undefined, [a, b, c].map(up)); put([a, c, d], 4, undefined, [a, c, d].map(up)); }; quad([x - w, -0.08, 0.02], [x + w, -0.08, 0.02], [x + w, -0.262, 0.0], [x - w, -0.262, 0.0]); quad([x, -0.08, 0.02 - w], [x, -0.08, 0.02 + w], [x, -0.262, w], [x, -0.262, -w]); quad([x - 0.03, -0.262, -0.07], [x + 0.03, -0.262, -0.07], [x + 0.01, -0.262, 0.045], [x - 0.01, -0.262, 0.045]);
    // A wing of 6 x 3 pieces: folded over the flank, or out with a swept tip.
    const U = 6, V = 3, sit = (u, v) => { const z = -0.15 + 0.52 * u, y = 0.105 - 0.15 * v * (1 - 0.55 * u) - 0.05 * u - 0.03 * u * u, fat = 0.135 * Math.sqrt(Math.max(0.03, 1 - ((z - 0.02) / 0.36) ** 2)); return [s * (fat * Math.sqrt(Math.max(0.05, 1 - ((y - 0.02) / 0.19) ** 2)) + 0.012), y, z]; }, out = (u, v) => { const chord = 0.25 * (1 - 0.25 * u) * Math.sqrt(1 - 0.72 * u ** 3), lead = -0.13 - 0.10 * Math.sin(Math.PI * Math.min(1, u * 1.25)) + 0.16 * Math.max(0, u - 0.55); return [s * (0.07 + 0.83 * u), 0.085 + 0.02 * Math.sin(Math.PI * v) * (1 - u), lead + chord * v]; };
    for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) { const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => [a / U, b / V]), A = q.map(([u, v]) => sit(u, v)), F = q.map(([u, v]) => out(u, v)), S = q.map(([u]) => s * Math.max(u, 1e-3)); put([A[0], A[1], A[2]], 5, [S[0], S[1], S[2]], [F[0], F[1], F[2]]); put([A[0], A[2], A[3]], 5, [S[0], S[2], S[3]], [F[0], F[2], F[3]]); }
  }
  const g = new InstancedBufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(at, 3)); g.setAttribute('aFly', new Float32BufferAttribute(fly, 3)); g.setAttribute('aPart', new Float32BufferAttribute(part, 1)); g.setAttribute('aSpan', new Float32BufferAttribute(span, 1)); g.instanceCount = MOST; return g;
}
const VERTEX = /* glsl */ `
attribute vec3 aFly; attribute float aPart, aSpan; uniform vec4 uBird[${MOST * 3}]; uniform float uBirdMetre; varying vec3 vBird; flat varying ivec2 vBirdIs; varying float vBirdThere, vBirdSpan; // place and course; pitch, how far it flies, beat, length; kind, head down, there, -
vec3 birdAt(vec3 p, vec3 f, float span, float part, vec4 b, vec4 c) {
  if (part > 4.5) { float a = (.62 * sin(b.z) + .12 - .35 * abs(span) * cos(b.z)) * sign(span), x = f.x - sign(span) * .07; f = vec3(sign(span) * .07 + x * cos(a), f.y + x * sin(a), f.z); }
  vec3 q = mix(p, f, b.y); if (part < 4.5 && part > .5 && part < 2.5) { vec3 j = vec3(0., .09, -.17), d = q - j; float s = sin(c.y), k = cos(c.y); q = j + vec3(d.x, d.y * k + d.z * s, d.z * k - d.y * s); }
  float s = sin(b.x), k = cos(b.x); if (part != 4. || b.y > .5) q = vec3(q.x, q.y * k - q.z * s, q.z * k + q.y * s); return q * b.w; }`;

export function createBirds({ gl, runtime, scene, foot, dice = Math.random }) {
  const data = Array.from({ length: MOST * 3 }, () => new Vector4()), uniforms = { uBird: { value: data }, uBirdMetre: { value: 1 } }, material = new MeshStandardMaterial({ roughness: 0.75, metalness: 0, side: DoubleSide }); let mesh = null, ready = false, kind = null, wait = 2, place = null;
  material.name = 'foot-birds'; material.defines.FLY_MOVES = '';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n#include <fly_image>\n${VERTEX}`).replace('#include <begin_vertex>', `vec4 b0 = uBird[gl_InstanceID * 3], b1 = uBird[gl_InstanceID * 3 + 1], b2 = uBird[gl_InstanceID * 3 + 2]; vec3 q = birdAt(position, aFly, aSpan, aPart, b1, b2); float s_ = sin(b0.w), c_ = cos(b0.w); vec3 transformed = b2.z > 0. ? b0.xyz + vec3(c_ * q.x - s_ * q.z, q.y, s_ * q.x + c_ * q.z) * vec3(uBirdMetre, 1., uBirdMetre) : vec3(0., -1e6, 0.); vBird = position; vBirdIs = ivec2(int(b2.x), int(aPart)); vBirdThere = b2.z; vBirdSpan = abs(aSpan);`).replace('#include <project_vertex>', '#include <project_vertex>\nflyMoved(vec3(0.));');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\n#include <fly_image>\nvarying vec3 vBird; flat varying ivec2 vBirdIs; varying float vBirdThere, vBirdSpan;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nflyFadeIn(vBirdThere);')
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
{ int k = vBirdIs.x, p = vBirdIs.y; vec3 c; float under = smoothstep(.03, -.05, vBird.y), streak = .75 + .5 * fract(sin(dot(floor(vBird.xz * vec2(60., 22.)), vec2(12.99, 78.23))) * 43758.5);
  if (k == 0) c = p == 1 ? mix(vec3(.10, .055, .032), vec3(.19, .17, .15), smoothstep(.17, .11, vBird.y)) : p == 5 || p == 3 ? vec3(.115, .066, .034) * streak : mix(vec3(.12, .072, .040) * streak, vec3(.27, .24, .20), under);
  else if (k == 1) c = mix(vec3(.050, .052, .058), vec3(.58, .57, .55), p == 0 ? smoothstep(.0, -.05, vBird.y) : 0.);
  else if (k == 2) c = p == 1 ? vec3(.035, .034, .034) : mix(vec3(.075, .070, .062), vec3(.36, .110, .028), p == 0 ? smoothstep(.05, -.02, vBird.y) * smoothstep(.22, .10, vBird.z) : 0.);
  else if (k == 3) c = vec3(.0095, .0095, .0115);
  else if (k == 4) c = p == 1 ? vec3(.060, .072, .090) : p == 5 ? mix(vec3(.24, .255, .28), vec3(.03), step(.55, vBirdSpan) * step(vBirdSpan, .66) + step(.86, vBirdSpan)) : mix(vec3(.15, .165, .185), vec3(.060, .095, .075), smoothstep(-.08, -.18, vBird.z));
  else if (k == 5) c = p == 5 ? mix(vec3(.30, .315, .34), vec3(.018), smoothstep(.80, .86, vBirdSpan)) : vec3(.70, .70, .68);
  else c = vec3(.018, .019, .018) * (.7 + .9 * step(.82, fract(sin(dot(floor(vBird * 70.), vec3(12.99, 78.23, 37.7))) * 43758.5)) * 2.4);
  if (p == 2) c = k == 5 ? vec3(.42, .27, .02) : k == 2 ? vec3(.33, .21, .03) : k == 1 ? vec3(.40, .28, .24) : vec3(.035); if (p == 4) c = k == 4 ? vec3(.30, .06, .05) : k == 5 ? vec3(.33, .22, .12) : vec3(.045, .035, .030); diffuseColor.rgb = c; }`);
  };
  material.customProgramCacheKey = () => 'foot-birds-1';
  const flock = []; let up = false, greeted = false, tries = 9; // looks for a place where they may sit before him
  const land = (x, z) => foot.stands?.(x, z)?.y ?? foot.pos.y;
  /** at: he comes down there and looks that way ({ x, z, yaw }): they sit before him already. */
  function comes(k, cut, at = null) {
    const name = flockHere(place, dice()); if (!name) return false; const B = BIRDS[name], a = at ? at.yaw + (dice() - 0.5) * 1.1 : 2 * Math.PI * dice(), d = at ? 9 + 9 * dice() : B.near * 1.35 + 5 + 17 * dice(), from_ = at ?? foot.pos, cx = from_.x + Math.sin(a) * d * k, cz = from_.z - Math.cos(a) * d * k, on = foot.stands?.(cx, cz); if (!on || on.over || !['grass', 'concrete', 'tar', 'sand', 'snow', 'leaves', 'gravel'].includes(on.kind)) return false;
    const soil = runtime.landKindAt?.(cx, cz); if (soil === 'water') return false; if (name !== 'pigeon' && name !== 'gull' && soil === 'asphalt') return false;
    kind = name; up = false; const n = Math.min(MOST, Math.round(mix(B.n[0], B.n[1], dice()))), from = 2 * Math.PI * dice(), wide = B.long * (6 + 14 * dice());
    for (let i = 0; i < n; i++) { const b = 2 * Math.PI * dice(), r = wide * Math.sqrt(dice()), x = cx + Math.sin(b) * r * k, z = cz + Math.cos(b) * r * k, y = land(x, z), far = 45 + 10 * dice(); flock.push({ to: { x, y, z }, x: cut ? x : x + Math.sin(from) * far * k, y: cut ? y : y + 14 + 5 * dice(), z: cut ? z : z - Math.cos(from) * far * k, yaw: 2 * Math.PI * dice(), pitch: 0, fly: cut ? 0 : 1, beat: 6 * dice(), there: cut && !at ? 1 : 0, does: cut ? 'sits' : 'lands', wait: dice() * 1.5, peck: 0, down: 0, size: B.long * (0.93 + 0.14 * dice()), v: { x: 0, y: 0, z: 0 }, late: 0 }); }
    return true;
  }
  function goes(b, dt, k) {
    const B = BIRDS[kind]; b.beat += dt * B.beats * 2 * Math.PI * (b.fly > 0.1 ? 1 : 0);
    if (b.does === 'sits') {
      b.fly = Math.max(0, b.fly - 4 * dt); b.wait -= dt; b.there = Math.min(1, b.there + 2.5 * dt);
      if (b.wait < 0) { const r = dice(); if (r < 0.5) { b.peck = 0.35 + 0.5 * dice(); b.wait = b.peck + 0.2 + 0.7 * dice(); } else { b.yaw += (dice() - 0.5) * 2.2; b.go = B.hops ? 0.16 : 0.5 + 0.7 * dice(); b.wait = b.go + 0.15 + 1.4 * dice(); } }
      b.peck = Math.max(0, b.peck - dt); b.down = lag(b.down, b.peck > 0 ? 1.15 + 0.35 * Math.sin(b.beat + b.peck * 34) : 0, 14, dt);
      if (b.go > 0) { b.go -= dt; const s = (B.hops ? 1.25 : 0.42) * B.long * 5 * dt * (B.hops ? 1 : 0.7); b.x += Math.sin(b.yaw) * s * k; b.z -= Math.cos(b.yaw) * s * k; b.ground = null; }
      b.y = (b.ground ??= land(b.x, b.z)) + b.size * 0.262 + (B.hops && b.go > 0 ? b.size * 0.35 * B.hops * Math.abs(Math.sin(b.go * 20)) : 0); b.pitch = lag(b.pitch, 0.10 - 0.42 * (b.peck > 0 ? 1 : 0), 12, dt); return true;
    }
    if (b.late > 0) { b.late -= dt; return true; }
    const dx = (b.to.x - b.x) / k, dy = b.to.y + (b.does === 'lands' ? b.size * 0.3 : 0) - b.y, dz = (b.to.z - b.z) / k, d = Math.hypot(dx, dy, dz) || 1, want = b.does === 'lands' ? FLY * clamp(d / 7, 0.16, 1) : FLY; for (const [a, q] of [['x', dx], ['y', dy], ['z', dz]]) b.v[a] = lag(b.v[a], (q / d) * want, b.does === 'lands' ? 2.6 : 3.2, dt);
    b.fly = Math.min(1, b.fly + 9 * dt); b.x += b.v.x * dt * k; b.y += b.v.y * dt; b.z += b.v.z * dt * k; const flat = Math.hypot(b.v.x, b.v.z), yaw = Math.atan2(b.v.x, -b.v.z); b.yaw += clamp(wrap(yaw - b.yaw), -7 * dt, 7 * dt); b.pitch = lag(b.pitch, clamp(Math.atan2(b.v.y, flat), -0.5, 1) + (b.does === 'lands' ? 0.5 * smooth(6, 1, d) : 0.12), 6, dt); b.down = lag(b.down, 0, 8, dt); b.there = b.does === 'lands' ? Math.min(1, b.there + 2.5 * dt) : b.there;
    if (b.does === 'lands' && d < 0.12 + b.size * 0.3) { b.does = 'sits'; b.wait = 0.4 + dice(); b.ground = null; } if (b.does === 'leaves' && d < 6) { b.there -= 2.5 * dt; if (b.there <= 0) return false; } return true;
  }
  /** True when they can be drawn. */
  function made(camera) {
    if (!mesh) { mesh = new Mesh(shape(), material); mesh.geometry.computeVertexNormals(); Object.assign(mesh, { name: 'foot-birds-life', frustumCulled: false, matrixAutoUpdate: false, visible: false, receiveShadow: true }); mesh.userData.paceRange = true; scene.add(mesh); }
    return (ready ||= linked(gl, mesh, camera, asPicture(), scene));
  }
  const rest = () => { flock.length = 0; kind = null; if (mesh) mesh.visible = false; };
  return {
    flock, get kind() { return kind; }, ahead: [made],
    /** others: { x, z, far } of whoever else comes near (folk.js), or null. says(name, spot): somebody hears it.
     *  awaits: where he will stand, as long as he hangs under the cloth (arrive.js); lands: his feet touch now. */
    update({ camera, place: here, down, dt, cut = false, others = null, says = null, awaits = null, lands = false }) {
      place = here; if (!(down > 0)) { if (flock.length) rest(); return; }
      if (!made(camera)) return; const k = foot.k ?? 1, anchor = runtime.origin?.anchor; if (!anchor) return; uniforms.uBirdMetre.value = getTrueScaleK();
      if (awaits && here.known && tries > 0 && !(greeted && kind)) { tries--; if (!greeted) rest(); greeted = comes(k, true, awaits); if (greeted) wait = mix(AGAIN[0], AGAIN[1], dice()); } if (!awaits && !(down < 1)) { tries = 9; greeted = false; }
      if (!flock.length) { mesh.visible = false; wait -= dt; if (wait > 0 || down < 0.6 || !here.known) return; wait = comes(k, cut) ? mix(AGAIN[0], AGAIN[1], dice()) : 2.5; if (!flock.length) return; }
      const B = BIRDS[kind], speed = Math.hypot(foot.vel?.x ?? 0, foot.vel?.z ?? 0), near = awaits ? (foot.agl < 4 ? 4 : 0) : B.near * (0.75 + 0.22 * Math.min(4, speed)); // who still floats is no enemy: they go up as his feet touch
      if (!up && flock.some((b) => b.does === 'sits' && ((lands && Math.hypot(b.x - foot.pos.x, b.z - foot.pos.z) / k < 34) || Math.hypot(b.x - foot.pos.x, b.z - foot.pos.z) / k < near || (others && Math.hypot(b.x - others.x, b.z - others.z) / k < 0.6 * B.near)))) {
        up = true; const away = Math.atan2(flock[0].x - foot.pos.x, -(flock[0].z - foot.pos.z)) + (dice() - 0.5) * 0.9; says?.('wings', { x: flock[0].x, y: flock[0].y, z: flock[0].z }, B.long > 0.3);
        for (const b of flock) { const a = away + (dice() - 0.5) * 0.7, d = 62 + 34 * dice(); b.does = 'leaves'; b.late = 0.32 * dice(); b.peck = b.go = 0; b.to = { x: b.x + Math.sin(a) * d * k, y: b.y + 9 + 9 * dice(), z: b.z - Math.cos(a) * d * k }; b.v = { x: Math.sin(a) * 1.5, y: 3.4, z: -Math.cos(a) * 1.5 }; b.yaw = a + (dice() - 0.5) * 0.5; }
      }
      for (let i = flock.length - 1; i >= 0; i--) if (!goes(flock[i], Math.min(dt, 0.1), k)) flock.splice(i, 1);
      for (let i = 0; i < MOST; i++) { const b = flock[i], o = i * 3; if (!b) { data[o + 2].z = 0; continue; } data[o].set(b.x - anchor.x, b.y, b.z - anchor.z, b.yaw); data[o + 1].set(b.pitch, b.fly * b.fly * (3 - 2 * b.fly), b.beat % (2 * Math.PI), b.size); data[o + 2].set(NAMES.indexOf(kind), b.down, clamp(b.there, 0, 1), 0); }
      mesh.visible = flock.length > 0;
    },
    rest, dispose() { rest(); if (mesh) { mesh.removeFromParent(); mesh.geometry.dispose(); } material.dispose(); },
  };
}
