import { Matrix4, Quaternion, Vector3, Euler } from 'three';
import { getTrueScaleK } from '../../../true-scale.js';
import { DEG, clamp, lag, mix, smooth, soft } from '../calc.js';
import { during, track } from './acts.js';
import { wallAt } from './looks.js';

/**
 * What he holds on to while he gets out, and how he stands: told in the frame of the set, handed to one's own body (kit/self.js, kit/arms.js) in the frame of its harness. A hold: where the
 * middle of the wrist is, where the fingers point, where the back of the hand looks, how far it is closed. How he stands: thigh, knee and lean from the opened door to the edge, or body, a
 * way through time: s, thigh, knee, lean, where his chest looks (degrees against the nose). feet: what his boots stand on, once they do: s, the place under the left sole and under the right
 * one, and where the toes point.
 */
const H = (at, y, z, shut = 0.5) => ({ at, y, z, shut });
const ELBOW = [0.55, -0.80, 0.25]; // out, down and back, of the right arm
const ANKLE = 0.092; // m over the sole (kit/self.js)
/** In the frame of the set, x into the cabin, y up, z aft: facing out, one's right hand is forward. */
const HOLDS = {
  liner(look, t, act, parts) {
    const x = (y) => wallAt(look.hull, y), w = look.wide / 2, shut = act.door[0], grips = new Vector3(0.215 + x(0.98), 0.985, look.lever ? 0.185 : 0.06).applyMatrix4(parts?.lever && look.lever ? parts.lever : parts?.wheel && !look.lever ? parts.wheel : I);
    const lever = H([grips.x + 0.10, grips.y - 0.02, grips.z + 0.02], [-0.92, 0.10, -0.38], [0.15, 0.95, 0.25], 0.95), bar = (s) => H([x(1.2) + 0.30, 1.16, s * (w + 0.21)], [-0.80, 0.42, s * 0.42], [0.35, 0.25, -s * 0.9], 0.85);
    const edge = (s) => H([x(1.24) + 0.155, 1.22, s * (w - 0.055)], [-0.96, 0.22, s * 0.16], [0.10, 0.10, -s * 0.99], 0.42);
    return { left: [[0, bar(1)], [0.16, lever], [shut + 0.10, lever], [shut + 0.55, bar(1)], [act.sec - 0.95, edge(1)]], right: [[0, bar(-1)], [act.sec - 0.75, edge(-1)]], thigh: [6, 34], knee: [10, 66], lean: [-4, -20], feet: [[0, [1.12, 0, 0.12], [1.12, 0, -0.12], -90], [1.45, [0.62, 0, 0.13], [1.12, 0, -0.12], -90], [1.74, [0.62, 0, 0.13], [0.10, 0.02, -0.13], -90], [2.05, [0.10, 0.02, 0.13], [0.10, 0.02, -0.13], -90]] }; // toes over the sill
  },
  stairs(look, t, act) {
    const x = (y) => wallAt(look.hull, y), w = look.wide / 2, top = H([x(1.36) + 0.12, 1.34, 0.05], [-0.95, 0.15, -0.25], [0.2, 0.9, 0.3], 0.9), bar = (s) => H([x(1.05) + 0.25, 1.04, s * (w + 0.18)], [-0.82, 0.36, s * 0.42], [0.35, 0.25, -s * 0.9], 0.85), edge = (s) => H([x(1.1) + 0.06, 1.06, s * (w - 0.05)], [-0.93, 0.30, s * 0.18], [0.12, 0.10, -s * 0.98], 0.45);
    return { left: [[0, bar(1)], [act.sec - 0.9, edge(1)]], right: [[0, top], [act.door[0] + 0.12, top], [act.door[0] + 0.5, bar(-1)], [act.sec - 0.8, edge(-1)]], thigh: [8, 40], knee: [14, 72], lean: [-6, -22], feet: [[0, [0.80, 0, 0.11], [0.80, 0, -0.11], -90], [1.45, [0.28, 0, 0.11], [0.80, 0, -0.11], -90], [1.72, [0.28, 0, 0.11], [-0.20, 0, -0.11], -90], [2.10, [-0.425, -0.18, 0.11], [-0.20, 0, -0.11], -86]] }; // two treads down (art/finish/foot/exits/stairs.py)
  },
  /** The latch; the post behind him while the legs go out; then the strut, one hand after the other, as one holds a bar over which one looks. */
  cessna(look, t, act) {
    const latch = H([0.14, 0.32, 0.30], [-0.95, -0.05, -0.3], [0.1, 0.9, 0.4], 0.8), side = H([0.09, 0.95, -0.50], [-0.7, 0.4, -0.6], [0.6, 0.6, 0.5], 0.7), post = H([0.105, 0.86, 0.470], [-0.95, 0.25, 0.18], [0.18, 0.10, -0.98], 0.8) /* on its forward side, fingers out and aft round it */;
    const strut = (x) => H([0.575 - x, 0.0735 + 0.7325 * (x - 0.6) + 0.082, -0.023 + 0.1225 * (x - 0.6) + 0.045], [0.05, -0.40, -0.91], [0.50, 0.78, -0.32], 0.62) /* its middle, measured on the model */, plate = (z) => [-0.275, -0.288, z];
    return { left: [[0, latch], [act.door[0] + 0.12, latch], [act.door[1] + 0.05, post], [2.36, strut(1.42)]], right: [[0, side], [1.98, strut(1.14)]], feet: [[1.30, [-0.10, 0.10, 0.42], [-0.10, 0.10, 0.18], -100], [1.42, plate(0.66), [-0.12, 0.05, 0.22], -100], [1.60, plate(0.66), plate(0.46), -100], [2.5, plate(0.66), plate(0.46), -64]], body: [[0, 74, 78, -6, 0], [0.7, 74, 78, -6, -35], [1.2, 76, 70, -4, -85], [1.75, 70, 52, -10, -100], [2.4, 40, 50, -14, -72], [3.0, 20, 30, -22, -42], [3.4, 14, 24, -26, -34]] };
  },
  /** Both hands on the rail he climbs over, then one on either side of him who sits on it. */
  cockpit({ rail: [x, y] }, t, { door: [, d] }) {
    const rail = (z) => H([x + 0.045, y + 0.060, z], [-0.86, -0.42, -0.22 * Math.sign(z)], [-0.38, 0.90, 0.10 * Math.sign(z)], 0.45);
    return { left: [[0, rail(0.30)]], right: [[0, rail(-0.20)]], body: [[d - 0.30, 78, 72, 10, 0], [d + 0.10, 40, 50, -4, -20], [d + 0.45, 12, 16, -10, -55], [d + 0.85, 62, 60, -8, -82], [d + 1.25, 82, 58, -4, -90], [d + 1.85, 78, 52, -12, -88]] };
  },
  /** From throttle and stick to the handle of the seat that flies, a yellow loop before it between his knees (measured in the cockpits' files; where there is none two fists hide that), and up with it. */
  seat(look, t, { door: [d] }) {
    const rest = (s) => H([s * 0.31, -0.33, -0.40], [-s * 0.10, -0.25, -0.96], [s * 0.10, 0.96, -0.25], 0.6), loop = (s, up = 0) => H([s * 0.068, -0.572 + up, -0.228 + 0.4 * up], [-s * 0.24, -0.55, -0.80], [-s * 0.30, 0.76, -0.50], 0.95);
    return { left: [[0, rest(-1)], [0.03, loop(-1)], [d - 0.07, loop(-1, 0.05)]], right: [[0, rest(1)], [0.07, loop(1)], [d - 0.07, loop(1, 0.05)]], body: [[0, 80, 62, 8, 0], [d, 80, 62, 8, 0]] };
  },
  /** The rails; and when he hangs head down in his belts his arms fall, toward the town. */
  mustang({ rail: [x, y] }) {
    const rail = (s) => H([-s * x, y + 0.050, -0.34], [s * 0.20, -0.15, -0.97], [s * 0.30, 0.94, -0.10], 0.8), falls = (s, z) => H([s * 0.25, 0.36, -0.40 + z], [-s * 0.10, 0.93, -0.35], [s * 0.35, 0.25, 0.90], 0.22);
    return { left: [[0, rail(-1)], [2.10, falls(-1, 0)]], right: [[0, rail(1)], [2.32, falls(1, -0.05)]], body: [[0, 82, 62, 6, 0], [2.0, 82, 62, 4, 0], [3.15, 70, 58, 0, 0]] };
  },
  /** Both red knobs; then the rim, and he pushes himself up on it. */
  rim(look, t, act) {
    const knob = (s) => H([s * 0.205, -0.205, -0.330], [s * 0.35, -0.10, -0.92], [-s * 0.30, 0.94, -0.10], 0.95), rim = (s) => H([s * 0.300, -0.120, -0.02], [s * 0.62, -0.55, -0.55], [s * 0.45, 0.85, -0.2], 0.45), stick = H([0.02, -0.34, -0.26], [-0.1, 0.35, -0.93], [0.75, 0.62, 0.2], 0.95), over = H([-0.285, -0.118, -0.36], [-0.30, -0.30, -0.90], [-0.10, 0.93, -0.33], 0.6) /* across, before him, once he sits on the left one */;
    return { left: [[0, knob(-1)], [act.door[1] + 0.2, knob(-1)], [1.35, rim(-1)]], right: [[0, stick], [0.02, knob(1)], [act.door[1] + 0.2, knob(1)], [1.4, rim(1)], [2.60, over]], thigh: [80, 52], knee: [26, 60], lean: [34, -14] };
  },
  /** On the edge of the hole, legs over it, a hand on each rail; the right one has pulled the lever first. */
  hatch(look, t, act) {
    const s = act.push[2] > 1 ? -1 : 1, rail = (side) => H([side * 0.530, 0.215, 0.27 * s], [side * 0.84, -0.50, -0.22 * s], [side * 0.46, 0.86, 0.10 * s], 0.85), k = soft(during(act.lever, t)), lever = H([0.60, 0.65 + 0.10 * k, 0.71 - 0.13 * k], [0.05, -0.30, -0.95], [0, 0.95, -0.30], 0.95); // the lever goes up under his hand
    return { left: [[0, rail(-s)]], right: s > 0 ? [[0, lever], [act.door[0] + 0.15, lever], [act.door[0] + 0.5, rail(1)]] : [[0, rail(-1)]], thigh: [62, 88], knee: [96, 62], lean: [-12, -6] };
  },
};
const I = new Matrix4(), q = new Quaternion(), back = new Quaternion(), e = new Euler(), v = new Vector3(), at = new Vector3(), inv = new Matrix4();
const blend = (a, b, k) => ({ at: a.at.map((c, i) => mix(c, b.at[i], k)), y: a.y.map((c, i) => mix(c, b.y[i], k)), z: a.z.map((c, i) => mix(c, b.z[i], k)), shut: mix(a.shut, b.shut, k) });
/** Where a hand is at second t of its list: it goes on to the next hold within a third of a second, in a small bow. */
function handAt(list, t) {
  let i = 0; while (i < list.length - 1 && t >= list[i + 1][0]) i++;
  const [from, now] = list[i], before = list[Math.max(0, i - 1)][1], k = i ? soft((t - from) / 0.36) : 1; if (k >= 1 || before === now) return now;
  const h = blend(before, now, k), bow = 4 * k * (1 - k); h.at[0] += 0.07 * bow; h.shut *= 1 - 0.7 * bow; return h;
}

export function createHolds() {
  const out = { turn: new Quaternion(), yaw: 0, thigh: 0, knee: 0, dusk: 1, arms: null }; let list = null, base = null, pos = null, body = null, side = 0, seen_ = null;
  return {
    /** For this picture, or null: nothing to hold. X: exit.js; look: of the type; body: how the aircraft lies; from: where it is, absolute; yaw: where he looks, against its nose, rad. */
    tell({ X, look, attitude, from, yaw, day, dt, parts }) {
      const make = HOLDS[X.act.seat ? 'seat' : look.set === 'light' ? 'cessna' : look.set ?? X.row?.way]; if (!make || X.at < (X.act.gets ?? 0) || (X.phase !== 'act' && X.phase !== 'edge')) { side = 0; return null; }
      list = make(look, X.at, X.act, parts); base = X.act.seat ? X.act.base : look.at; body = attitude; pos = from; const u = smooth(X.act.door[1], X.act.sec, X.at), way = list.body && track(list.body)(X.at), [thigh, knee, leans] = way ?? ['thigh', 'knee', 'lean'].map((n) => mix(...list[n], u)), faces = way ? way[3] * DEG : look.set === 'rim' ? 0 : look.set === 'hatch' ? (X.act.push[2] > 1 ? Math.PI : 0) : look.set === 'ramp' ? Math.PI : -Math.PI / 2;
      side = lag(side, clamp(Math.atan2(Math.sin(yaw - faces), Math.cos(yaw - faces)), -0.75, 0.75) * 0.6, 7, dt); out.yaw = faces + side;
      out.turn.setFromEuler(e.set(leans * DEG, -out.yaw, 0, 'YXZ')).premultiply(body); out.thigh = thigh * DEG; out.knee = knee * DEG; out.dusk = mix(0.42, 0.95, day * smooth(1.1, 0.1, Math.abs(X.act.eye(X.at)[0] ?? 1)));
      out.arms = arms; out.boots = list.feet && X.at >= list.feet[0][0] ? boots : null; out.t = X.at; return out;
    },
  };
  /** Both boots likewise: what the soles stand on, told in the frame of the set; a foot goes to its next place within a third of a second, in a bow. */
  function boots(world, seen) {
    seen_ = seen; inv.copy(world).invert(); back.setFromRotationMatrix(inv); const keys = list.feet; let i = 0; while (i < keys.length - 1 && out.t >= keys[i + 1][0]) i++;
    const now = keys[i], was = keys[Math.max(0, i - 1)], u = i ? soft((out.t - now[0]) / 0.30) : 1, w = i ? soft((out.t - now[0]) / 0.8) : 1, dir = (x, y, z) => { v.set(x, y, z).applyQuaternion(body).applyQuaternion(back).normalize(); return [v.x, v.y, v.z]; };
    return [1, 2].map((f) => {
      const [x, y, z] = now[f].map((c, a) => mix(was[f][a], c, u)), far = Math.hypot(...now[f].map((c, a) => c - was[f][a])), yaw = (mix(was[3], now[3], w) + (f === 1 ? -7 : 7)) * DEG;
      place(at, x, y + ANKLE + 0.35 * Math.min(0.3, far) * 4 * u * (1 - u), z).applyMatrix4(inv); return { ankle: [at.x, at.y, at.z], toes: dir(Math.sin(yaw), 0, -Math.cos(yaw)), up: dir(0, 1, 0) };
    });
  }
  /** A place of the set from the eyes, true metres. Both are told from the middle of the map, seven thousand kilometres away: they have to be divided by the very same scale, that of the picture. The one the
      outing began with is another one a hundred metres farther north, and his hands reached for a door that far away. */
  function place(to, x, y, z) { const k = getTrueScaleK(); to.set(base[0] + x, base[1] + y, base[2] + z).applyQuaternion(q.copy(body)); to.x += pos.x / k - seen_.x; to.y += pos.y - seen_.y; to.z += pos.z / k - seen_.z; return to; }
  /** Both hands in the frame of the harness, told for the right side: world: its place and turn from the eye, true metres; seen: where the eye is, absolute, true metres. */
  function arms(world, seen) {
    seen_ = seen; inv.copy(world).invert(); back.setFromRotationMatrix(inv);
    return ['left', 'right'].map((name, i) => {
      const h = handAt(list[name], out.t), s = i ? 1 : -1, dir = (a) => { v.fromArray(a).applyQuaternion(body).applyQuaternion(back).normalize(); return [s * v.x, v.y, v.z]; };
      place(at, ...h.at).applyMatrix4(inv);
      return { at: [s * at.x, at.y, at.z], y: dir(h.y), z: dir(h.z), elbow: ELBOW, shut: h.shut };
    });
  }
}
