import { AddEquation, BufferAttribute, BufferGeometry, CustomBlending, Matrix4, OneFactor, OneMinusSrcAlphaFactor, Quaternion, Vector3 } from 'three';
import { cockpitFrame, inBand } from '../../cockpit/scene-pass.js';
import { SEATS } from '../../cockpit/seats.js';
import { fromScene } from '../../flight/camera/true-frame.js';
import { MOVER, addStage, picture, setMover } from '../../image/api.js';
import { Quad } from '../../image/quad.js';
import { frameData } from '../../image/frame-block.js';
import { asPicture, linked } from '../../pace/when-linked.js';
import { renderView } from '../../../render-view.js';
import { getTrueScaleK } from '../../../true-scale.js';
import { clamp, lag, mix, smooth } from '../calc.js';
import { createLens } from '../kit/lens.js';
import { createDrawing, loadSet } from './set.js';
import { goesOut } from './cut.js';
import { lookOf, shownFrom } from './looks.js';

/**
 * What stands round whoever leaves an aircraft: the cabin at its door, drawn through the door of the cockpit (cockpit/scene-pass.js) as one's own body is, so the world's picture stays
 * as it is and is seen through a real opening. It hangs on the aircraft as that is drawn in this picture. Who tells what happens is exit.js: runtime.foot.exit.
 */
const CABIN = [1, 0.965, 0.90], BRIGHT = { day: 0.40, night: 0.20, used: 0.45, sec: 0.9 }; // the lamps; how bright a lit wall stands in the finished picture; what is left of that once one's eyes have got used to the day outside, and how fast
const FAR = [26, 60]; // m from it the hole in the side of the aircraft closes for the eye
/** Over the whole picture: the blink; the haze of a cockpit that loses its air in a moment; and under the seat that flies its rocket, fire and torn smoke. */
const OVER = /* glsl */ `uniform float uDark, uHaze, uFire, uTime, uWide; uniform vec3 uDay;
float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
void main() {
  vec2 p = vec2((vUv.x - .5) * uWide, vUv.y); float puff = .55 * n(p * vec2(3., 2.4) + vec2(0., -uTime * 7.)) + .45 * n(p * vec2(8., 5.) + vec2(3., -uTime * 11.)), low = exp(-1.9 * length(p * vec2(.75, 1.) + vec2(0., .18)));
  float smoke = uFire * smoothstep(.30, .85, puff + .55 * low - .12) * smoothstep(1.05, .15, p.y) * .72, haze = uHaze * (.45 + .55 * n(p * 2.2 + uTime * 3.)), a = 1. - (1. - smoke) * (1. - haze);
  vec3 col = uDay * a * (.75 + .5 * puff) + vec3(1., .46, .13) * uDay * uFire * low * low * (2.2 + 1.8 * n(vec2(uTime * 31., 2.)));
  oColor = vec4(col * (1. - uDark), 1. - (1. - a) * (1. - uDark));
}`;
const PI = Math.PI, set3 = (v, a, k = 1) => v.set(a[0] * k, a[1] * k, a[2] * k);

export function createStage({ gl, runtime }) {
  const drawing = createDrawing({ gl }), lens = createLens(gl.capabilities.reversedDepthBuffer), { u } = drawing, sets = new Map(), origin = new Vector3(), turn = new Quaternion(), back = new Quaternion(), v = new Vector3(), was = new Matrix4(), I = new Matrix4();
  const gaps = new WeakMap(), SLICE = 24000; // cockpits whose door and pilot have been taken out: the same corners, fewer triangles; how many of their corners are looked at in one picture, for there are 760,000
  /** Is a place of the cabin (eye metres) taken by its pilot? Trunk, thighs, shins. */
  const LIMBS = [[[0, -0.16, 0.06], [0, -0.56, 0.07], 0.21], ...[-1, 1].flatMap((s) => [[[s * 0.10, -0.54, 0.02], [s * 0.145, -0.43, -0.44], 0.125], [[s * 0.145, -0.43, -0.44], [s * 0.13, -0.98, -0.80], 0.095]])], WORN = new Set([9, 10, 8, 5, 7, 15, 16, 20, 21, 22, 23, 30, 6]), HIS = new Set([15, 16, 30]); // by number in kit.py's list of stuffs: what he wears, belts and buckles too; and what nobody else is made of
  const his = (q) => LIMBS.some(([a, b, r]) => { let ab = 0, aq = 0; for (let i = 0; i < 3; i++) { ab += (b[i] - a[i]) ** 2; aq += (q[i] - a[i]) * (b[i] - a[i]); } const u = clamp(aq / ab, 0, 1); let d = 0; for (let i = 0; i < 3; i++) d += (q[i] - a[i] - u * (b[i] - a[i])) ** 2; return d < r * r; });
  /** A cockpit without what stands in a box of it (gap: its door) and without him who has got up. It is made a slice a picture while the eye is on its way; null until it is done. */
  function emptied(room, { gap }, slice) {
    let t = gaps.get(room); if (!t) gaps.set(room, (t = { i: 0, n: 0, kept: new Uint32Array(room.geometry[0].index.count), thin: null })); if (t.thin) return t.thin;
    const [from, to] = gap ?? [[9, 9, 9], [9, 9, 9]], solid = room.geometry[0], { array: p } = solid.attributes.position, { array: all } = solid.index, { centre: c, half: h } = room.info, { kept } = t, at = (i, a) => c[a] + (p[4 * i + a] / 32767) * h[a], inBox = (i) => [0, 1, 2].every((a) => { const x = at(i, a); return x > from[a] && x < to[a]; }), q = [0, 0, 0], { start, count } = solid.drawRange, stuff = solid.attributes.aAlb?.array, all_ = Math.min(count, all.length - start), end = Math.min(all_, t.i + slice);
    for (let i = start + t.i; i < start + end; i += 3) if (!(inBox(all[i]) && inBox(all[i + 1]) && inBox(all[i + 2])) && !(stuff && (HIS.has(stuff[4 * all[i] + 3]) || (WORN.has(stuff[4 * all[i] + 3]) && (q.forEach((_, a) => { q[a] = (at(all[i], a) + at(all[i + 1], a) + at(all[i + 2], a)) / 3; }), his(q)))))) { kept[t.n++] = all[i]; kept[t.n++] = all[i + 1]; kept[t.n++] = all[i + 2]; }
    if ((t.i = end) < all_) return null;
    const thin = (t.thin = new BufferGeometry()); for (const n in solid.attributes) thin.setAttribute(n, solid.attributes[n]); thin.setIndex(new BufferAttribute(kept.slice(0, t.n), 1)); thin.boundingSphere = solid.boundingSphere; t.kept = null; return thin;
  }
  /** Its scenes drawn like that, until the function it answers is called. */
  function without(room, look_) {
    const thin = emptied(room, look_, Infinity), [solid] = room.geometry, turned = []; for (const s of [room.colorScene, room.depthScene, room.shadowScene, room.mirrorScene]) for (const m of s.children) if (m.geometry === solid) { m.geometry = thin; turned.push(m); }
    return () => { for (const m of turned) m.geometry = solid; };
  }
  const HANDLE = { at: [0.052, -0.530, -0.185], tug: [0, 0.075, 0.03], y: [-0.24, -0.55, -0.80], z: [-0.30, 0.76, -0.50] }, LEVER = { turns: 2.7, long: 0.075, wrist: [0.080, -0.015, 0.075], y: [-0.62, 0.10, -0.78], z: [0.35, 0.92, -0.16] }, palm = { p: new Vector3(), q: new Quaternion(), s: new Vector3(), to: new Quaternion(), was: new Matrix4(), is: new Matrix4(), carrier: new Matrix4() }, feel = { squeeze: 0.6, tremble: 0, share: 1 };
  /** Hands and arms with bones of their own are parts of the cabin, and so is the hose of his mask. */
  const GONE = new Matrix4().makeScale(0, 0, 0), nobody = (room) => { const { value: parts } = room.uniforms.uPart; room.names.forEach((n, i) => { if (/^([lr]-|sway$)/.test(n)) parts[i].copy(GONE); }); };
  /** A hand with bones leaves what it holds for another place: k 0..1 of the way, at: where its wrist goes (eye metres), y where the fingers point, z where its back looks. A cabin whose hands have none keeps them where they are. */
  function reaches(room, name, k, at, y_, z_, dt) {
    const { hands, info } = room; if (!hands || !(k > 0)) return; const { value: parts } = room.uniforms.uPart, hand = name === 'l-palm' ? hands.left : hands.right;
    const { p, q: turn_, s, to, was, is, carrier } = palm, rest = info.parts[name], axes = (m, x, y, z) => m.makeBasis(v.fromArray(x), y, z), y = new Vector3(...y_).normalize(), z = new Vector3(...z_); z.addScaledVector(y, -z.dot(y)).normalize();
    axes(was, rest.x, new Vector3().fromArray(rest.y), new Vector3().fromArray(rest.z)).transpose(); axes(is, new Vector3().crossVectors(z, y).toArray(), y, z).multiply(was); to.setFromRotationMatrix(is);
    parts[hand.palm].decompose(p, turn_, s); p.copy(hand.wrist).applyMatrix4(parts[hand.palm]); for (const [i, c] of ['x', 'y', 'z'].entries()) p[c] = mix(p[c], at[i], k); p.z += 0.20 * k * (1 - k); // round the stick
    carrier.compose(p, turn_.slerp(to, k), s.set(1, 1, 1)).multiply(is.makeTranslation(-hand.wrist.x, -hand.wrist.y, -hand.wrist.z)); hand.take(k > 0.7 ? 'hook' : 'open', dt); hand.step(0, parts, carrier, feel);
  }
  /** Both hands go to the loop between his knees and pull it. */
  function pulls(room, k, tug, dt) { for (const s of [-1, 1]) reaches(room, s < 0 ? 'l-palm' : 'r-palm', k, HANDLE.at.map((c, i) => (i ? c : s * c) + tug * HANDLE.tug[i]), HANDLE.y.map((c, i) => (i ? c : s * c)), HANDLE.z.map((c, i) => (i ? c : s * c)), dt); }
  /** The lever on the wall at his left that lets the canopy go, k 0..1 thrown, and his hand on it, on 0..1. */
  function throws(room, k, on_, dt) {
    const p = room.info.parts.canopy, i = room.names.indexOf('canopy'); if (!p || i < 0) return; const [a, b, c] = p.at, turned = palm.is.makeRotationAxis(v.fromArray(p.z), LEVER.turns * k), knob = new Vector3(...p.x).multiplyScalar(LEVER.long).applyMatrix4(turned);
    room.uniforms.uPart.value[i].makeTranslation(a, b, c).multiply(turned).multiply(palm.was.makeTranslation(-a, -b, -c)); reaches(room, 'l-palm', on_, [a + knob.x + LEVER.wrist[0], b + knob.y + LEVER.wrist[1], c + knob.z + LEVER.wrist[2]], LEVER.y, LEVER.z, dt);
  }
  const sits = { body: new Quaternion(), head: new Quaternion(), eyeShift: new Vector3(), fovDeg: 60, pilot: null }; let cabin = null, gap = null; // one's own cockpit, seen by whoever stands up in it
  const over = new Quad('foot-exit-over', OVER, { uDark: { value: 0 }, uHaze: { value: 0 }, uFire: { value: 0 }, uTime: { value: 0 }, uWide: { value: 1.8 }, uDay: { value: new Vector3() } }, { transparent: true, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor });
  const undo = addStage({ name: 'foot exit over', order: 890, run({ target }) { const { uDark, uHaze, uFire } = over.uniforms; if (Math.max(uDark.value, uHaze.value, uFire.value) > 0.004 && overs()) over.render(gl, target); } }), overs = () => linked(gl, over.scene, over.camera, asPicture());
  let look = null, on = null, camera = null, used = 0, seconds = 0, count = 0, dead = false;

  /** The set of a type, asked for once; later ones find it there. */
  function bring(name) {
    if (!sets.has(name)) { const box = { set: null }; sets.set(name, box); loadSet(name).then((s) => { if (dead) s.dispose(); else box.set = s; }).catch((error) => { console.error('[foot] a way out', error); box.failed = true; }); }
    return sets.get(name);
  }
  /** Everything a type needs, ahead of time: files and programs. Asked every second while he could leave, so at the first J nobody waits. */
  function prepare(id) { overs(); stage.ready(id); }

  /** The light of this picture in the set's own frame. open: how much of the day comes in. */
  function lights(x, dt) {
    const { sunDir: d, sunE, amb: a, mist } = frameData, sunny = runtime.sky?.air?.sunEye ?? 1, e = picture.exposure, inside = mist[3];
    back.copy(turn).invert(); u.uToSun.value.set(d[0], d[1], d[2]).applyQuaternion(back).normalize(); u.uUp.value.set(0, 1, 0).applyQuaternion(back);
    set3(u.uSun.value, sunE, sunny * (1 - inside) * x.day);
    for (let c = 0; c < 3; c++) { // radiance; inside a cloud there is one grey light from all sides
      const side = (a[8 + c] + a[12 + c] + 2 * a[16 + c]) / 4, up = mix(a[c], mist[c], inside), low = mix(a[4 + c], 0.7 * mist[c], inside);
      u.uSky.value.setComponent(c, mix(up, side, 0.45) / PI); u.uLand.value.setComponent(c, low / PI); u.uRim.value.setComponent(c, mix(1.15 * side, mist[c], inside) / PI);
    }
    v.copy(u.uOut.value); const enters = Math.max(0, v.dot(u.uToSun.value)); for (let c = 0; c < 3; c++) u.uBack.value.setComponent(c, u.uSun.value.getComponent(c) * enters * 0.30 * [1, 0.94, 0.86][c]);
    used = lag(used, x.day, 1 / BRIGHT.sec, dt); const night = smooth(2, -5, picture.sunDeg), wall = mix(BRIGHT.day, BRIGHT.night, night) * mix(1, BRIGHT.used + 0.4 * night, used) * x.lamps * (look?.dim ? mix(...look.dim, used) : 1);
    set3(u.uLamp.value, CABIN, (wall * PI) / (0.56 * e));
    const s = u.uShine.value, glow = (i, r, g, b, k) => s[i].set((r * k) / e, (g * k) / e, (b * k) / e, 0.4);
    glow(0, ...CABIN, x.lamps * mix(2.6, 1.7, night)); glow(1, 1, 1, 1, 1.5); glow(2, 1, 1, 1, 0.43); glow(3, 1, 1, 1, x.light === 'red' ? 3.4 : 0.02); glow(4, 1, 1, 1, x.light === 'green' ? 3.2 : 0.02);
    u.uMistLit.value.copy(u.uLamp.value).multiplyScalar(0.52 / PI); u.uMistDay.value.set(0, 0, 0).addScaledVector(u.uSky.value, 1.6 * x.day).addScaledVector(u.uSun.value, 0.10 * enters * x.day);
  }

  /** What lies over the whole picture. It goes on when he sits again: the eye that is led out of the cabin starts in the dark. */
  function tint(x, cam, dt) {
    const o = over.uniforms, { amb: a } = frameData; o.uDark.value = x?.phase && x.phase !== 'seat' ? x.dark : Math.max(0, o.uDark.value - dt / 0.16); o.uHaze.value = x?.haze ?? 0; o.uFire.value = x?.fire ?? 0; o.uTime.value = seconds; o.uWide.value = cam.aspect; o.uDay.value.set(a[0] + a[16], a[1] + a[17], a[2] + a[18]).multiplyScalar(0.5 * 0.8 / PI);
    if (!on) seconds = (seconds + dt) % 600;
  }
  const see = (cam) => { lens.see(cam, runtime.origin.anchor, getTrueScaleK(), origin, turn, null, false); u.uViewProj.value.copy(lens.viewProj); u.uEye.value.copy(lens.eye); };
  const stage = {
    outside: true, drawing, prepare, get on() { return !!on; }, get eye() { return u.uEye.value; }, origin, turn,
    /** Is what this type needs there? True too where there is nothing to wait for. */
    ready(id) { const l = lookOf(id); if (!l.set) return true; const box = bring(l.set); if (box.set && drawing.set !== box.set) { drawing.wear(box.set, l.dyes); look = l; } return !!box.failed || (!!box.set && drawing.ready); },
    /** Once a picture, after the eye. x: runtime.foot.exit. */
    update(cam, dt) {
      const x = runtime.foot?.exit, l = x?.set ? lookOf(x.id) : null; on = null; runtime.foot.hole = null; camera = cam; count++; tint(x, cam, dt); const own = x?.phase && x.phase !== 'seat' && runtime.foot.mode === 'sill' && lookOf(x.id).cab ? runtime.cockpit?.interior : null; if (own) emptied(own, lookOf(x.id), SLICE);
      cabin = x?.cab ? runtime.cockpit?.interior ?? null : null;
      if (cabin) { const pose = renderView(runtime.flight), k = getTrueScaleK(), { anchor } = runtime.origin; sits.body.copy(pose.orientation); back.copy(sits.body).invert(); sits.head.copy(fromScene(cam.quaternion, k, turn)).premultiply(back); sits.eyeShift.set((cam.position.x + anchor.x - pose.pos.x) / k, cam.position.y - pose.pos.y, (cam.position.z + anchor.z - pose.pos.z) / k).applyQuaternion(back).sub(v.fromArray(SEATS[x.id].eye)); sits.fovDeg = cam.fov; gap = x.empty ? lookOf(x.id) : null; const back_ = gap && without(cabin, gap); cabin.update(gl, runtime, sits, cam.aspect, performance.now(), dt); if (x.throws > 0 || x.lever > 0) throws(cabin, x.lever, gap ? 0 : x.throws, dt); if (gap) nobody(cabin); else pulls(cabin, x.pulls, x.tug, dt); back_?.(); }
      if (!l?.set || !stage.ready(x.id) || !drawing.set) return;
      const pose = renderView(runtime.flight), k = getTrueScaleK();
      if (look !== l) { look = l; drawing.wear(bring(l.set).set, l.dyes); }
      turn.copy(pose.orientation); v.fromArray(l.at).applyQuaternion(turn); origin.set(pose.pos.x + v.x * k, pose.pos.y + v.y, pose.pos.z + v.z * k);
      // The opening, the leaf, what moves.
      const { info } = drawing.set, h = l.hole; u.uHole.value.fromArray(h.at); u.uOut.value.fromArray(h.out); u.uTop.value.fromArray(h.up); u.uWide.value.set(...h.half, h.r, h.deep); u.uHull.value.set(...l.hull, 0, 0); u.uGrow.value.set(...l.grow);
      let outer = 0; info.parts.forEach((p, i) => { const m = x.parts?.[p.name]; u.uPart.value[i].copy(m ?? I); if (l.outer.includes(p.name)) outer |= 1 << i; }); u.uOuter.value = outer; u.uFlies.value.set(info.parts.findIndex((p) => p.name === 'papers'), x.flies ?? 0);
      if (x.leaf) { u.uShut.value.set(1, h.half[1], h.half[0]); u.uLeaf.value.copy(x.leaf); } else u.uShut.value.set(0, 0, 0);
      see(cam); if (h.lends) u.uHole.value.addScaledVector(u.uOut.value, h.lends * smooth(9, 3.5, v.copy(u.uEye.value).sub(u.uHole.value).length()));
      v.copy(u.uEye.value).sub(u.uHole.value); const out = v.dot(u.uOut.value), far = v.length(), shown = shownFrom(out, runtime.foot.mode !== 'sill'); if (!shown) return; if (runtime.foot.mode === 'sill' || far < Math.max(...h.half) + 3) runtime.foot.hole = l; /* the hull's own skin is left out there (cut.js) */ u.uAway.value = shown === 'opening' ? 1 : 0;
      const gone = clamp(1 - x.there * (1 - smooth(...FAR, far)), 0, 1); if (gone >= 1) return;
      u.uGone.value.set(gone, 5.588238 * (count % 64), out > 0 ? 0 : 1); u.uOpen.value = x.day; u.uMoves.value = x.moves ?? 0;
      seconds = (seconds + dt) % 600; u.uMist.value.set(x.mist?.thick ?? 0, x.mist?.flown ?? 0, x.mist?.torn ?? 0, seconds); lights(x, dt); on = x;
    },
    /** Does he see a place of the land (scene units, m, scene units) from the door, or does his own aircraft stand before it? What is drawn over the whole picture asks (words.js): the ring he can reach ran across cabin and legs. */
    sees(px, py, pz) {
      const x = runtime.foot?.exit, k = getTrueScaleK(); if (!camera || runtime.foot?.mode !== 'sill' || !x?.phase || x.phase === 'seat') return true;
      if (on && look?.hole) return goesOut(look, u.uEye.value, v.set((px - origin.x) / k, py - origin.y, (pz - origin.z) / k).applyQuaternion(back.copy(turn).invert()));
      const { anchor } = runtime.origin; v.set((px - camera.position.x - anchor.x) / k, py - camera.position.y, (pz - camera.position.z - anchor.z) / k).applyQuaternion(back.copy(renderView(runtime.flight).orientation).invert()); return v.x < 0.22 * Math.min(0, v.y); // on the rail of a cockpit: beside the hull, not under it
    },
    /** After the Kit has taken the door of the cockpit for this picture: both go through it. */
    enter() { if (!on && !cabin) return; const inner = cockpitFrame.current; if (inner !== composed) composed.inner = inner; cockpitFrame.current = composed; },
    leave() { if (cockpitFrame.current === composed) cockpitFrame.current = null; },
    dispose() { dead = true; if (runtime.foot) runtime.foot.hole = null; undo(); over.dispose(); stage.leave(); for (const { set } of sets.values()) set?.dispose(); drawing.dispose(); },
  };
  const composed = {
    outside: true, inner: null,
    depth(gl_, target) {
      const back_ = cabin && gap ? without(cabin, gap) : null; cabin?.depth(gl_, target); back_?.();
      if (on && camera) { see(camera); setMover(MOVER.COCKPIT, lens.world, lens.forMover); inBand(gl, () => drawing.depth(target)); }
      composed.inner?.depth(gl_, target);
    },
    color(gl_, target) {
      const back_ = cabin && gap ? without(cabin, gap) : null; cabin?.color(gl_, target); back_?.();
      if (on && camera) { see(camera); inBand(gl, () => { drawing.color(target); if (u.uMist.value.x > 0.002) drawing.veil(target); }); }
      composed.inner?.color(gl_, target);
    },
  };
  return stage;
}
