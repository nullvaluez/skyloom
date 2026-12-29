import { Matrix4, Quaternion, Vector3 } from 'three';
import { clamp, mix, smooth, soft } from '../calc.js';
import { lookOf, wallAt } from './looks.js';
import { rowOf } from './table.js';

/**
 * How the doors go, by the way the real ones do: out and forward on an arm; turned in its frame and out edge on; up into the ceiling; falling open as a stair. open: 0 shut .. 1 as far
 * as it goes. In the frame of the set; every matrix moves a part from where it was drawn.
 */
const RAD = Math.PI / 180, m = new Matrix4(), n = new Matrix4(), v = new Vector3(), turn = new Quaternion();
/** A turn about an axis through a point, then a step. */
const about = (out, at, axis, angle, step = [0, 0, 0]) => out.makeTranslation(at[0] + step[0], at[1] + step[1], at[2] + step[2]).multiply(m.makeRotationAxis(v.set(...axis), angle)).multiply(n.makeTranslation(-at[0], -at[1], -at[2]));
const HIDDEN = new Matrix4().makeTranslation(0, -60, 0);

/** Where the leaf of a cabin door is. Answers the matrix from its drawn place. */
export function leafAt(look, move, open, out = new Matrix4()) {
  const { wide: w, high: h, hull } = look, o = clamp(open, 0, 1);
  if (move === 'swings') { // first in at its aft edge, then round the forward one until it lies against the hull
    const cocks = Math.sin(Math.PI * clamp(o / 0.3, 0, 1)) * 11 * RAD, goes = 171 * RAD * soft((o - 0.16) / 0.84); return about(out, [0.02, 0, -w / 2 - 0.02], [0, 1, 0], cocks - goes, [-0.05 * smooth(0.2, 0.6, o), 0, -0.05 * smooth(0.4, 1, o)]);
  }
  if (move === 'up') { const rises = (h + 0.12) * soft((o - 0.12) / 0.88), y = h / 2, lean = wallAt(hull, Math.min(hull[0] + hull[1] - 0.05, y + rises)) - wallAt(hull, y); return out.makeTranslation(0.05 * smooth(0, 0.14, o) + lean, rises + y, 0).multiply(m.makeRotationZ(-Math.min(0.9, rises / Math.max(1.2, hull[0])))).multiply(n.makeTranslation(0, -y, 0)); } // about its own middle, which runs along the hull: about its sill it would swing through whoever opens it
  // On its arm: a little up, then a wide bow outward and forward, always level with the hull.
  const lifts = smooth(0, 0.14, o), a = 158 * RAD * soft((o - 0.10) / 0.90), arm = (w + 0.20) / 1.927; return out.makeTranslation(-0.09 * lifts - arm * Math.sin(a) * 0.86, 0.045 * lifts, -arm * (1 - Math.cos(a)));
}
/** x of the wall leans with the hull; the lever's hub has to go along. */
const hub = (look, y, z) => [wallAt(look.hull, y) + 0.17, y, z];

/** A stair that has come loose: it falls, strikes its cables, springs back twice, and then the wind has it. Rad it still stands up from where it hangs. left: s since somebody stepped off it, and it kicks. */
const HINGE = [-0.015, -0.020, 0];
export function stairAt(look, open, t = 0, wind = 0, left = -1) {
  const o = clamp(open, 0, 1), down = Math.min(1, (o / 0.56) ** 2.1), after = Math.max(0, o - 0.56) / 0.44, springs = o > 0.56 ? 0.15 * Math.exp(-3.4 * after) * Math.abs(Math.sin(2.6 * Math.PI * after)) : 0;
  const beats = o > 0.9 ? wind * (0.010 * Math.sin(66 * t) + 0.013 * Math.sin(41 * t + 1) + 0.022 * Math.sin(9 * t)) : 0, kicks = left >= 0 ? 0.17 * Math.exp(-3 * left) * Math.sin(11 * left) : 0; return look.falls * (1 - down) + springs + beats + kicks;
}
/** One metre along -z (y in stairs.py), laid between two points. */
const rod = (from, to) => { const way = to.clone().sub(from), l = way.length(); return new Matrix4().makeTranslation(from.x, from.y, from.z).multiply(m.makeRotationFromQuaternion(turn.setFromUnitVectors(v.set(0, 0, -1), way.normalize()))).multiply(n.makeScale(1, 1, l)); };

/** All parts of a set, for the drawing and for the light: { parts, leaf }. lever: 0..1 of the handle's way; masks: 0..1 they have fallen; t: s, for what swings; outs: he looks into it from outside. */
export function partsAt(id, { open = 0, lever = 0, masks = 0, t = 0, wind = 0, left = -1, since = -1, outs = false }) {
  const look = lookOf(id), { move } = rowOf(id);
  if (look.set === 'ramp') { const a = -look.slant * (1 - soft(open)), shut = 1 - open; return { parts: { ramp: about(new Matrix4(), [0, 0, 0], [1, 0, 0], a), door: about(new Matrix4(), [0, 4.07, 10.1], [1, 0, 0], a) }, leaf: null, shut }; }
  if (look.set === 'rim') { // let go in front, it stands up on its rear hinge, and the wind has it: over the fin and away
    const s = Math.max(0, since), a = Math.min(82, 1050 * s * s) * RAD, up = 13 * Math.max(0, s - 0.13) ** 2, aft = 62 * Math.max(0, s - 0.15) ** 2, trembles = 0.002 * Math.sin(47 * t) * wind, pulls = new Matrix4().makeTranslation(0, 0.004 * soft(lever), 0.045 * soft(lever));
    return { leaf: null, parts: { canopy: s > 1.1 ? HIDDEN : about(new Matrix4(), [0, 0.02, 0.62], [1, 0, 0], a, [0, up, aft]), knob0: pulls, knob1: pulls, stick: new Matrix4().makeTranslation(trembles, 0, 0) } };
  }
  if (look.set === 'light') { // the wind takes it: up under the wing, where it beats
    const o = clamp(open, 0, 1), up = o < 0.62 ? 1.03 * (o / 0.62) ** 1.7 : 1 + 0.03 * Math.exp(-7 * (o - 0.62)) * Math.cos(30 * (o - 0.62)), beats = o > 0.9 ? wind * (0.012 * Math.sin(60 * t) + 0.018 * Math.sin(23 * t + 1)) : 0;
    return { leaf: null, parts: { leaf: about(new Matrix4(), [0, 1.47, 0], [0, 0, 1], -93 * RAD * up + beats), room: outs ? new Matrix4() : HIDDEN } }; // from inside it is the game's own cockpit
  }
  if (look.set === 'hatch') { // thrown open by gas: it drops to the side and beats there, or swings down and is the slide
    const slide = move === 'slide', o = clamp(open, 0, 1), fell = Math.min(1, (o / 0.6) ** 1.8), springs = o > 0.6 ? 0.12 * Math.exp(-5 * (o - 0.6)) * Math.abs(Math.sin(9 * (o - 0.6))) : 0, beats = o > 0.9 ? wind * (slide ? 0.004 : 0.03) * Math.sin(53 * t) : 0;
    return { leaf: null, parts: { lever: about(new Matrix4(), [0.60, 0.552, 0.47], [1, 0, 0], 62 * RAD * soft(lever)), drop: slide ? HIDDEN : about(new Matrix4(), [-0.39, -0.28, 0], [0, 0, 1], 97 * RAD * (1 - fell) + springs + beats), slide: slide ? about(new Matrix4(), [0, -0.29, -0.55], [1, 0, 0], -38 * RAD * (1 - fell) - springs - beats) : HIDDEN, rams: slide && o > 0.55 ? new Matrix4() : HIDDEN } };
  }
  if (look.set === 'stairs') {
    const leaf = about(new Matrix4(), HINGE, [0, 0, 1], look.falls - stairAt(look, open, t, wind, left)), end = new Vector3(wallAt(look.hull, 1.44) + 0.01, 1.44 + look.grow[1], 0), parts = { leaf };
    for (const [i, s] of [[0, 1], [1, -1]]) { const from = new Vector3(wallAt(look.hull, 1.02) + 0.02, 1.02, s * (look.wide / 2 - 0.005)), to = end.clone().setZ(s * (look.wide / 2 - 0.028)).applyMatrix4(leaf); parts[`cable${i}`] = rod(from, to); }
    return { parts, leaf: null };
  }
  if (look.set !== 'liner') return { parts: {}, leaf: null };
  const leaf = leafAt(look, move, open), parts = { leaf }, k = soft(lever);
  parts.lever = look.lever ? leaf.clone().multiply(about(new Matrix4(), hub(look, 1.02, 0.03), [1, 0, 0], -100 * RAD * k)) : HIDDEN;
  parts.wheel = look.lever ? HIDDEN : leaf.clone().multiply(about(new Matrix4(), hub(look, 1.01, 0.205), [1, 0, 0], -178 * RAD * k));
  for (let i = 0; i < 5; i++) { const sway = masks * (0.05 + 0.32 * wind), a = sway * Math.sin(2.7 * t + 1.9 * i) - 0.35 * wind * masks, b = 0.7 * sway * Math.sin(3.4 * t + 0.8 * i); parts[`mask${i}`] = masks > 0 ? new Matrix4().makeRotationZ(-a * 0.35).premultiply(new Matrix4().makeRotationX(b * 0.35)).premultiply(new Matrix4().makeTranslation(0, mix(0.75, 0, soft(masks)), 0)) : HIDDEN; }
  // The arm from the forward side of the frame to the leaf, where a door swings on one.
  if (move === 'out' || move === 'swings') { const from = v.set(0.075, 1.02, -look.wide / 2 + 0.015).clone(), to = new Vector3(hub(look, 1.02, 0)[0] - 0.04, 1.02, -0.20).applyMatrix4(leaf), way = to.clone().sub(from), l = way.length(); parts.arm = open > 0.02 ? new Matrix4().makeTranslation(from.x, from.y, from.z).multiply(m.makeRotationY(Math.atan2(-way.x, -way.z))).multiply(n.makeScale(1, 1, l)) : HIDDEN; } else parts.arm = HIDDEN;
  // From the set's frame into that of the leaf, its middle the origin: what it keeps out of the sun.
  const middle = new Matrix4().copy(leaf).multiply(n.makeTranslation(look.hole.at[0] + 0.06, look.high / 2, 0)).invert();
  return { parts, leaf: middle };
}
