import { Euler, Quaternion, Vector3 } from 'three';
import { inBand } from '../../cockpit/scene-pass.js';
import { MOVER, picture, setMover } from '../../image/api.js';
import { frameData } from '../../image/frame-block.js';
import { asPicture } from '../../pace/when-linked.js';
import { getTrueScaleK } from '../../../true-scale.js';
import { DEG, clamp, lag, mix, slew, smooth, soft, wrap } from '../calc.js';
import { WIDE, outward } from './arms.js';
import { createBody } from './body.js';
import { draw } from './cloth.js';
import { createFeet, tipped } from './feet.js';
import { createLens, facing, reach, rise } from './lens.js';
import { UP, UPRIGHT } from './pattern.js';
import { createLight } from './light.js';

/**
 * One's own body in this picture: how it lies in the air or hangs, what arms and legs are told, and that it is seen through the door of the cockpit with one's own eyes
 * only. It hangs on the eye: shoulders, hands and picture can never drift apart (lens.js).
 */
const FEET = 3.28084; // feet a metre
const LIES = { flat: -76 * DEG, track: -97 * DEG, dive: -166 * DEG, rolls: 0.30 }; // how the trunk is turned: flat on the air, along it, head first; and how much of a slide aside
const SITS = { lean: 14 * DEG, thigh: 98 * DEG, knee: 54 * DEG };
const LEGS = { flat: [-12, 46], track: [2, 5], hang: [22, 12], line: [-10, 20] }; // degrees forward, and how far the knee is bent
const HANGS = [0.84, UPRIGHT]; // s of the opening in which one is stood upright by the risers
const NECK = [62 * DEG, 28 * DEG], HANGING = 44 * DEG, COMES = 9; // farther than this nobody turns his head: on the ground (looking ahead, and down at his boots) and in the air; the shoulders come along, 1/s
/**
 * Where the eyes go when he looks far aside or back under the wing: he leans out, over his arm and its brake line, and never through them. m from the neck, over that and higher than they would be; how far aside
 * it begins and is done; so much higher on the way, m (told for a wide screen, as his hands are); and m higher in the fall, over his arms. Who looks straight down (sines of how far) bends over, his eyes before him between his arms, until he looks so
 * far aside that he has to lean out.
 */
const OUT = { far: 0.46, up: 0.10, aside: [5 * DEG, 50 * DEG], over: 0.28, way: [20 * DEG, 80 * DEG], falls: 0.06 }, BENDS = { far: 0.40, out: 0.50, over: 0.42, aside: [30 * DEG, 74 * DEG], down: [0.80, 0.97] };
const TRUNK = { wide: 0.30, from: [-0.10, 0.06] }; // m his eyes stay from the line of his own back, where they would be beside it and not before it: head first, looking up at his boots
const TRAILS = { back: 16 * DEG, from: [8, 60] }; // on the line of the hook the legs stream behind him, by m/s
const DEEP = { grass: 0.05, leaves: 0.03, snow: 0.05, sand: 0.012, gravel: 0.012 }; // m a sole stands below what lies round it
const SETTLES = 0.35, STEP = 0.35; // s from one way of holding himself to another; m a foot may stand higher or lower than he does
const SEEN = new Set(['fall', 'open', 'canopy', 'touch', 'walk']);
const euler = new Euler(), v = new Vector3(), lies = new Quaternion(), back = new Quaternion(), hang = new Quaternion(), spine = new Quaternion(), from = new Quaternion();

export function createSelf({ gl, runtime }) {
  const body = createBody({ gl }), light = createLight(body.u), lens = createLens(gl.capabilities.reversedDepthBuffer), feet = createFeet(), turn = new Quaternion(), face = { yaw: 0, down: 0 };
  const s = { dt: 0, t: 0, mode: 'fall', speed: 0, fall: { dive: 0, track: 0, wide: 0, side: 0 }, canopy: null, down: -1, outward: 0, legs: { thigh: 0, knee: 0 }, swing: 0, soles: null, roots: false, stride: 0, pace: 0, risers: false, hang: null, hung: false, aside: 0, wind: [0, 0, 0], line: 0 }, walks = { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, done: 0, long: 1, next: 1, sits: false, under: null }, under = { y: 0, kind: 'grass' };
  let there = 0, warm = false, eye = null, yaw = 0, count = 0, last = null, held = null, since = 1;
  const at = { x: 0, y: 0, z: 0, turn }, lean = { x: 0, y: 0, z: 0 }; // m his eyes are elsewhere than his neck alone would have them, x east, z south
  const legs = (a, b, k) => { s.legs.thigh = mix(a[0], b[0], k) * DEG; s.legs.knee = mix(a[1], b[1], k) * DEG; };
  /** About his own spine, to the right. */
  const about = (a) => spine.set(0, Math.sin(-a / 2), 0, Math.cos(a / 2));
  /** What holds him now: 'air', 'line' or 'ground'. From one to the other he turns, he does not leap. */
  function holds(by) { if (held !== by) { if (held && there > 0) { from.copy(turn); since = 0; } held = by; } }
  const settled = (dt) => { if (since < 1) { since = Math.min(1, since + dt / SETTLES); lies.copy(turn); turn.slerpQuaternions(from, lies, soft(since)); } };

  /** How the trunk is turned in the air, where the eyes are, and what the legs do. */
  function airborne(foot, wing, dt) {
    const { fall, canopy: c } = foot, open = foot.mode === 'fall' ? 0 : smooth(...HANGS, c.film); holds('air');
    // Shoulders and eyes come after the look, and all that follows from how far aside it is follows from that: so there is no look, however thrown, that takes the eyes through him.
    s.aside = wrap(s.aside + wrap(wrap(face.yaw - foot.yaw) - s.aside) * (1 - Math.exp(-COMES * dt)));
    const twist = s.aside - clamp(s.aside, -HANGING, HANGING);
    if (open < 1) {
      turn.setFromEuler(euler.set(mix(mix(LIES.flat, LIES.track, fall.track), LIES.dive, fall.dive), -foot.yaw - twist, -LIES.rolls * fall.side * (1 - fall.dive), 'YXZ'));
      const straight = Math.max(fall.track, fall.dive); legs(LEGS.flat, LEGS.track, straight); if (open > 0) { turn.slerp(lies.copy(wing).multiply(about(twist)), open); s.legs.thigh = mix(s.legs.thigh, LEGS.hang[0] * DEG, open); s.legs.knee = mix(s.legs.knee, LEGS.hang[1] * DEG, open); }
    } else { turn.copy(wing).multiply(about(twist)); legs(LEGS.hang, LEGS.hang, 0); }
    const wide = Math.abs(s.aside), arm = wide + WIDE - s.outward, share = smooth(...OUT.aside, wide), bends = open * smooth(...BENDS.down, face.down), out = smooth(...BENDS.aside, arm), way_ = smooth(...OUT.way, arm), h = reach(face.down);
    const far = mix(mix(h, OUT.far, share * open), mix(BENDS.far, BENDS.out, out), bends), way = foot.yaw + s.aside * mix(1, out, bends);
    lean.x = far * Math.sin(way) - h * Math.sin(face.yaw); lean.z = h * Math.cos(face.yaw) - far * Math.cos(way); lean.y = mix(share, out, bends) * mix(OUT.falls, OUT.up, open) + open * mix(OUT.over, BENDS.over, bends) * 4 * way_ * (1 - way_);
    const { sits = 0 } = foot.exit ?? {}; if (sits > 0) { turn.slerp(lies.setFromEuler(euler.set(SITS.lean, -foot.yaw - twist, 0, 'YXZ')), sits); s.legs.thigh = mix(s.legs.thigh, SITS.thigh, sits); s.legs.knee = mix(s.legs.knee, SITS.knee, sits); } // out of an ejection seat, for as long as it is under him
    if (open < 1 && sits < 1) clear(way, far);
    s.hung = open === 1; s.swing = foot.mode === 'fall' ? 0 : -1.1 * (c.sway ?? 0) * open; yaw = foot.yaw + twist;
    settled(dt); s.hang = foot.mode === 'fall' ? null : hang.copy(turn).invert().multiply(wing); // risers and lines go where the wing is, not where he lies
  }
  /** Lying in the air he may look along his own back, or head first up it: his eyes go out of it on the side he looks to. way, far: where they are over the land, rad and m from the neck. */
  function clear(way, far) {
    const sx = Math.sin(way), sz = -Math.cos(way), y = rise(face.down) + lean.y; v.set(0, -1, 0).applyQuaternion(turn); // down his back
    const along = far * sx * v.x + y * v.y + far * sz * v.z, need = TRUNK.wide * smooth(...TRUNK.from, along); if (need <= 0) return;
    let x = far * sx - along * v.x, up = y - along * v.y, z = far * sz - along * v.z; const d = Math.sin(face.yaw) * v.x - Math.cos(face.yaw) * v.z, out = Math.hypot(x, up, z); if (out >= need) return;
    x += 0.2 * (Math.sin(face.yaw) - d * v.x); up -= 0.2 * d * v.y; z += 0.2 * (-Math.cos(face.yaw) - d * v.z); const l = Math.hypot(x, up, z) || 1, more = need - out; lean.x += (x / l) * more; lean.y += (up / l) * more; lean.z += (z / l) * more;
  }
  /** At the door of his own aircraft: he stands as that says (exit/holds.js), and his hands are where they hold on. */
  function aboard({ exit: { holds: h } }, dt) { holds('door'); turn.copy(h.turn); yaw = h.yaw; s.legs.thigh = h.thigh; s.legs.knee = h.knee; s.swing = 0; upright(dt); settled(dt); return false; }
  /** On the line of the hook: he looks where he likes and hangs by his harness, the legs behind. The wing lies where he has left it. */
  function hooked(foot, dt) {
    holds('line'); yaw = foot.yaw; turn.setFromEuler(euler.set(-TRAILS.back * smooth(...TRAILS.from, foot.vel.length()), -yaw, 0, 'YXZ')); legs(LEGS.line, LEGS.line, 0); s.swing = 0.1 * Math.sin(2.1 * s.t); upright(dt); settled(dt);
  }
  const upright = (dt) => { s.hang = null; s.hung = false; s.aside = wrap(face.yaw - yaw); for (const k of ['x', 'y', 'z']) lean[k] = lag(lean[k], 0, COMES, dt); };
  /** On the ground: upright, the shoulders after the feet, and never farther from the eyes than a neck lets them be. */
  function standing(foot, dt) {
    if (held !== 'ground') feet.leave();
    yaw = wrap(yaw + wrap(foot.yaw - yaw) * (1 - Math.exp(-9 * dt))); const off = wrap(face.yaw - yaw), neck = mix(...NECK, smooth(0.6, 0.97, face.down)); if (Math.abs(off) > neck) yaw = wrap(face.yaw - Math.sign(off) * neck);
    turn.slerp(lies.setFromEuler(euler.set(0, -yaw, 0, 'YXZ')), 1 - Math.exp(-9 * dt)); s.swing = 0; legs(LEGS.hang, LEGS.hang, 0); upright(dt); held = 'ground'; since = 1;
    const { x, y, z } = foot.pos, k = getTrueScaleK(), swims = foot.surface === 'water'; if (swims) { feet.leave(); return false; }
    Object.assign(walks, { x: x / k, y, z: z / k, yaw, vx: foot.vel.x, vz: foot.vel.z, ...foot.stride, sits: foot.mode === 'touch' && foot.touchdown?.level === 'slide', under: foot.stands ? (a, b) => { const g = foot.stands(a * k, b * k); under.y = Math.abs(g.y - y) < STEP ? g.y : y; under.kind = g.kind; return under; } : null }); // vel is told in true metres
    if (!feet.on) feet.stand(walks, there > 0 && body.arms.stands ? body.arms.stands.map((a) => whereIs(a, dt)) : null);
    feet.step(dt, walks);
    s.stride = feet.stride; s.pace = feet.pace;
    return true;
  }
  /** Where a place of the body has got to since the last picture, in the metres the feet are told in. */
  const whereIs = (a, dt) => { v.set(...a).applyMatrix4(lens.world); return { x: seen.x + v.x + walks.vx * dt, z: seen.z + v.z + walks.vz * dt }; }, seen = { x: 0, y: 0, z: 0 };
  /** What stands before his boots: blades, snow. It goes with the boot that comes down in it. */
  const grass = [0, 0]; let ragged = 1;
  function rooted(dt) {
    if (!s.roots) { grass[0] = grass[1] = 0; body.stands(seen, turn, null); return; }
    const { elements: e } = lens.world; feet.soles.forEach((o, i) => { grass[i] = lag(grass[i], DEEP[o.kind] ?? 0, 14, dt); if (DEEP[o.kind]) ragged = o.kind === 'grass' || o.kind === 'leaves' ? 1 : 0; }); shoulders.x = seen.x + e[12]; shoulders.y = seen.y + e[13]; shoulders.z = seen.z + e[14]; body.stands(shoulders, turn, feet.soles, grass, ragged);
  }
  /** Its programs are linked and its corners on the card before anybody sees it: in flight already, as soon as he could leave. */
  const warms = () => { if (!warm && body.linked() && body.ready) { body.shades(true, 0); draw(gl, body.depth, asPicture()); draw(gl, body.color, asPicture()); warm = true; } };
  const since_ = new Quaternion(0, 0, 0, 9), swings = new Quaternion(); // 9: nobody has been there yet
  const shoulders = { x: 0, y: 0, z: 0 };
  /** Where the soles are, in the frame of the body, from where the world has them. */
  function soles() {
    const { elements: e } = lens.world; back.copy(turn).invert();
    const own = (x, y, z) => { v.set(x, y, z).applyQuaternion(back); return [v.x, v.y, v.z]; };
    return feet.soles.map((o, i) => { const out = o.yaw + (i ? 0.16 : -0.16), tip = o.tip, t = [Math.sin(out) * Math.cos(tip), -Math.sin(tip), -Math.cos(out) * Math.cos(tip)], up = [Math.sin(out) * Math.sin(tip), Math.cos(tip), -Math.cos(out) * Math.sin(tip)]; const [fore, high] = tipped(tip, SOLE, over); return { ankle: own(o.x - seen.x - e[12] + Math.sin(out) * fore, o.y - seen.y - e[13] + high, o.z - seen.z - e[14] - Math.cos(out) * fore), toes: own(...t), up: own(...up) }; });
  }

  const self = {
    body, light, turn, hidden: false, lean, feet, get hang() { return s.hang; }, get cords() { return body.ready && s.risers ? body.arms.cords : null; }, get shown() { return eye ? there : 0; }, get warm() { return warm; }, get rooted() { return s.roots; },
    /** Before anything is drawn. own: these are his eyes, thrown so far by a blow, or null when they are not (kit.js); wing: how the wing is turned; down: s since the touch; open: how far the wing stands over him; sun: how much of it reaches him. */
    update(camera, dt, { own, wing, down, open, sun }) {
      const { foot } = runtime; eye = null; count++;
      warms();
      const { mode, phase } = foot, seen_ = foot.on && !self.hidden && (SEEN.has(mode) || (mode === 'sill' && !!foot.exit?.holds) || (mode === 'rise' && phase !== 'flies' && phase !== 'closes')), k = getTrueScaleK(), { anchor } = runtime.origin;
      const over = (foot.on && foot.exit?.over) || null; facing(camera, k, face, over);
      for (const e of foot.events) if (e.type === 'out' && !e.again) { if (!s.holds) { body.arms.cut(); body.arms.from('door'); held = null; since = 1; } /* whoever held on settles from there, or his whole body turns in one picture */ s.aside = wrap(face.yaw - foot.yaw); there = warm ? 1 : 0; } // out of the door he is all there, his hands still behind him; and nobody waits for a program
      there = slew(there, seen_ && warm ? 1 : 0, dt / (mode === 'sill' ? 1e-3 : 0.25)); // at the door he is there at once: behind the blink, or before he looks at himself
      if (there <= 0 || !own) { if (!seen_) { feet.leave(); last = held = null; } return 0; }
      if (seen_) last = mode === 'rise' && phase === 'calls' ? 'walk' : mode;
      const ground = last === 'touch' || last === 'walk', wears = !ground && last !== 'rise' ? foot.canopy : null; // the wing he hangs under; that of the last flight lies somewhere
      const stands = ground ? standing(foot, dt) : last === 'rise' ? hooked(foot, dt) : last === 'sill' && foot.exit?.holds ? aboard(foot, dt) : airborne(foot, wing, dt);
      lens.see(camera, anchor, k, foot.pos, turn, self.own(camera), false, over);
      seen.x = (camera.position.x + anchor.x) / k; seen.y = camera.position.y; seen.z = (camera.position.z + anchor.z) / k; const at_ = last === 'sill' ? foot.exit?.holds : null; s.roots = !!stands; s.soles = stands ? soles() : at_?.boots?.(lens.world, seen) ?? null; s.holds = at_?.arms(lens.world, seen) ?? null;
      const { vel } = foot, fast = vel.length() || 1, force = ground ? 0 : (fast / 50) ** 2 / fast; v.set(-vel.x, -vel.y, -vel.z).multiplyScalar(force); if (over) v.applyQuaternion(back.copy(over).invert()); v.applyQuaternion(back.copy(turn).invert()); s.wind[0] = v.x; s.wind[1] = v.y; s.wind[2] = v.z;
      Object.assign(s, { dt, t: (s.t + dt) % 600, mode: last, speed: fast, fall: foot.fall, canopy: last === 'fall' ? null : wears, down, outward: outward(1 / camera.projectionMatrix.elements[0]), risers: !!wears && last !== 'fall' && wears.film > UP[1], line: foot.lift?.taut ? smooth(2.6, 1.2, foot.lift.sec) : 0 }); // s until the aircraft is there

      s.swung = since_.w === 9 ? null : swings.copy(turn).invert().multiply(since_); since_.copy(turn); // how the trunk has turned since the last picture, for what does not turn with it
      body.step(s); body.tells(foot.agl * FEET, smooth(-1, -6, picture.sunDeg)); rooted(dt);
      eye = camera; const lit = light.update(over ? back.copy(over).multiply(turn) : turn, sun, lens.look, open, dt); if (s.holds) for (const a of body.u.uAmb.value) a.multiplyScalar(foot.exit.holds.dusk); return lit; // in his cabin it is darker than outside
    },
    /** Where his shoulders are in the scene, and how he is turned: in the air where the harness is, on the ground just over the boots he sees. Null while he is not seen. */
    get place() {
      if (!eye) return null; const { anchor } = runtime.origin, k = getTrueScaleK(), { elements: e } = lens.world, { pos } = runtime.foot;
      if (held === 'ground') { at.x = eye.position.x + (e[12] + lean.x) * k; at.y = eye.position.y + e[13] + lean.y; at.z = eye.position.z + (e[14] + lean.z) * k; } else { at.x = pos.x - anchor.x; at.y = pos.y; at.z = pos.z - anchor.z; } return at;
    },
    /** He sits again, and the next time he begins anew. */
    rests() { warms(); since_.w = 9; eye = null; there = 0; last = held = null; s.aside = lean.x = lean.y = lean.z = 0; feet.leave(); },
    depth(target) {
      if (!eye) return;
      const { u } = body; lens.see(eye, runtime.origin.anchor, getTrueScaleK(), runtime.foot.pos, turn, self.own(eye), false, (runtime.foot.on && runtime.foot.exit?.over) || null); u.uViewProj.value.copy(lens.viewProj); u.uEye.value.copy(lens.eye); u.uInside.value = (runtime.foot.on && runtime.foot.exit?.blind) || 0; u.uPx.value = frameData.flags[1] * frameData.flags[2]; u.uGone.value.set(1 - there, 5.588238 * (count % 64), 1);
      const { x, y, z } = u.uSun.value; body.shades(Math.max(x, y, z) > 1e-3, count); setMover(MOVER.COCKPIT, lens.world, lens.forMover);
      inBand(gl, () => draw(gl, body.depth, target));
    },
    color(target) { if (eye) inBand(gl, () => draw(gl, body.color, target)); },
    own: () => null, // kit.js
    dispose() { body.dispose(); },
  };
  return self;
}
const SOLE = 0.092, over = [0, 0]; // m of the ankle over the sole (art/finish/foot/body/boot.py)
