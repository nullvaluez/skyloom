import { DEG, clamp, mix, smooth, soft } from '../calc.js';
import { EARS, LETS_GO, LINKS, turned } from './pattern.js';
import { CORD } from './pose.js';

/**
 * Where one's own arms and legs are. Pure: numbers in, one turn and place for every bone out (body.js draws them). Metres in the frame of the harness: x right,
 * y up toward the head, z back, origin between the shoulders. Everything is told for the right side and mirrored for the left; a mirrored bone turns the skin
 * of the left hand into that of the right one.
 */
export const LENGTH = { upper: 0.295, fore: 0.262, thigh: 0.425, shin: 0.400 }; // as in art/finish/foot/body/limbs.py
const SHOULDER = [0.182, -0.02, -0.01], HIP = [0.095, -0.60, 0.0];
/** Joints of the glove as it is sewn (art/finish/foot/body/glove.py): base, lengths, spread in degrees; and how far each finger is bent in a pose, degrees. */
const FINGERS = { index: [[0.0280, 0.0905, 0.0010], [0.0430, 0.0258], 2.5], middle: [[0.0078, 0.0950, 0.0036], [0.0465, 0.0290], 0.5], ring: [[-0.0122, 0.0905, 0.0022], [0.0432, 0.0272], -1.5], small: [[-0.0304, 0.0805, -0.0018], [0.0345, 0.0202], -4] };
const THUMB = [[0.0215, 0.0165, -0.0125], [0.0450, 0.0345]];
export const GRIPS = { // art/finish/foot/body/hand.py has the same table: thumb: bend at two joints, across the palm, out; the others: three joints, spread
  bind: { thumb: [12, 18, 30, 50], index: [32, 42, 24, 6], middle: [38, 48, 28, 1], ring: [34, 44, 26, -5], small: [40, 48, 28, -11] },
  fist: { thumb: [14, 50, 64, 42], index: [60, 86, 46, 0], middle: [64, 90, 50, 0], ring: [68, 92, 52, 0], small: [72, 90, 50, 0] },
  open: { thumb: [6, 8, 18, 44], index: [6, 10, 6, 3], middle: [5, 11, 6, 0], ring: [8, 13, 7, -3], small: [10, 14, 8, -7] },
};
export const SEWN = { elbow: 62 * DEG, long: 28 * DEG, knee: -38 * DEG }; // how far a joint was bent when the cloth over it was sewn, the sleeve twice (limbs_of.py)
const DIGITS = ['thumb', 'index', 'middle', 'ring', 'small'];
/** The bones of one side in the order of the file; both sides, then the trunk. */
export const SIDE = ['upper', 'fore', 'twist', 'cuff', 'palm', ...DIGITS.flatMap((d) => [1, 2, 3].map((i) => d + i)), 'toggle', 'thigh', 'shin', 'foot', 'front', 'back'];
export const BONES = SIDE.length * 2 + 1, TRUNK = BONES - 1;
export const bone = (side, name) => (side < 0 ? 0 : SIDE.length) + SIDE.indexOf(name);

// ---- small vectors ----
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)], level = (a, r) => { const s = Math.sin(r), c = Math.cos(r); return [a[0] * c - a[2] * s, a[1], a[2] * c + a[0] * s]; }; // turned about the neck, r > 0 to the right
/** A frame as columns x, y, z and a place; along: its y, up: about its z; the left side is right handed, the right one its mirror. */
const frame = (at, along, up, side) => { const y = unit(along), z = unit(add(up, y, -dot(up, y))), x = cross(y, z), s = side < 0 ? 1 : -1; return [x[0] * s, x[1] * s, x[2] * s, y[0], y[1], y[2], z[0], z[1], z[2], at[0], at[1], at[2]]; };
const on = (f, p) => [f[0] * p[0] + f[3] * p[1] + f[6] * p[2] + f[9], f[1] * p[0] + f[4] * p[1] + f[7] * p[2] + f[10], f[2] * p[0] + f[5] * p[1] + f[8] * p[2] + f[11]];
/** a after b: both frames, b told in the space of a. */
const after = (a, b) => { const o = new Array(12); for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) o[c * 3 + r] = a[r] * b[c * 3] + a[3 + r] * b[c * 3 + 1] + a[6 + r] * b[c * 3 + 2]; const p = on(a, [b[9], b[10], b[11]]); o[9] = p[0]; o[10] = p[1]; o[11] = p[2]; return o; };
const back = (f) => { const o = [f[0], f[3], f[6], f[1], f[4], f[7], f[2], f[5], f[8], 0, 0, 0], p = on(o, [f[9], f[10], f[11]]); o[9] = -p[0]; o[10] = -p[1]; o[11] = -p[2]; return o; };
const aboutX = (a, at = [0, 0, 0]) => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, s, 0, -s, c, ...at]; }, aboutY = (a, at = [0, 0, 0]) => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 1, 0, s, 0, c, ...at]; }, aboutZ = (a, at = [0, 0, 0]) => { const c = Math.cos(a), s = Math.sin(a); return [c, s, 0, -s, c, 0, 0, 0, 1, ...at]; };

/** The fifteen bones of the fingers in the space of the hand, for a grip: as Hand in glove.py puts them. */
export function fingers(grip) {
  const out = {};
  for (const [name, [at, long, spread]] of Object.entries(FINGERS)) {
    const g = grip[name]; let f = aboutZ(-(spread + (g[3] ?? 0)) * DEG, at);
    for (let i = 0; i < 3; i++) { f = after(f, aboutX(-g[i] * DEG, i ? [0, long[i - 1], 0] : undefined)); out[name + (i + 1)] = f; }
  }
  const [b1, b2, across, away] = grip.thumb.map((d) => d * DEG), c = Math.cos(across), s = Math.sin(across), y = [Math.sin(away) * c, Math.cos(away), -Math.sin(away) * s], z = [0.55 * c + 0.84 * s, 0, 0.84 * c - 0.55 * s];
  let f = frame(THUMB[0], y, z, -1);
  for (const [i, a] of [0, b1, b2].entries()) { f = after(f, aboutX(-a, i ? [0, THUMB[1][i - 1], 0] : undefined)); out[`thumb${i + 1}`] = f; }
  return out;
}
const mixed = (a, b, k) => Object.fromEntries(DIGITS.map((d) => [d, a[d].map((x, i) => mix(x, b[d][i] ?? 0, k))])), SEWN_HAND = Object.fromEntries(Object.entries(fingers(GRIPS.bind)).map(([n, f]) => [n, back(f)]));

/** The joint between two bones that reach from root to tip, bent toward `out`. */
function joint(root, tip, a, b, out) {
  const way = add(tip, root, -1), far = clamp(Math.hypot(...way), Math.abs(a - b) + 0.01, a + b - 0.001), u = unit(way), x = (a * a - b * b + far * far) / (2 * far), h = Math.sqrt(Math.max(0, a * a - x * x)), o = unit(add(out, u, -dot(out, u)));
  return add(add(root, u, x), o, h);
}

// ---- the poses of a hand: wrist, way of the fingers, way out of its back, where the elbow goes, how far it is closed ----
const P = (at, y, z, elbow, shut) => ({ at, y: unit(y), z: unit(z), elbow, shut });
const HANDS = {
  up: P([0.305, 0.022, -0.512], [-0.26, 0.76, -0.60], [0.02, 0.60, 0.80], [0.62, -0.80, 0.10], 1), // at the toggles, before one: where one sees them
  half: P([0.318, -0.110, -0.502], [-0.22, 0.56, -0.80], [-0.02, 0.82, 0.57], [0.65, -0.75, 0.10], 1),
  hip: P([0.290, -0.440, -0.300], [-0.10, -0.30, -0.95], [0.05, 0.98, -0.18], [0.75, -0.30, 0.55], 1),
  riser: P([0.286, 0.428, 0.111], [-0.160, 0.827, -0.537], [0.942, -0.035, -0.334], [0.20, -0.50, -0.84], 0.94), // round the rear riser, high at its link, as one holds a rope: it runs slantwise through the fist; the elbows before him, or they would be where his eyes go when he looks aside
  front: P([0.268, 0.325, -0.036], [-0.160, 0.827, -0.537], [0.942, -0.035, -0.334], [0.90, -0.45, 0.20], 0.94),
  flat: P([0.330, 0.430, -0.262], [-0.12, 0.98, 0.10], [-0.06, -0.10, 0.99], [0.90, -0.35, 0.25], 0.12), // in the fall, lying on the air: before him at both sides, where he sees them whether he looks ahead or down; told for a wide screen (fanned)
  wide: P([0.465, 0.345, -0.235], [0.20, 0.96, 0.10], [-0.14, -0.10, 0.98], [0.70, -0.60, 0.35], 0.02),
  door: P([0.340, -0.440, 0.120], [0.10, -0.97, 0.20], [0.55, 0.05, 0.83], [0.90, 0.05, 0.60], 0.35), // where he has just let go of it, behind him
  track: P([0.330, -0.500, 0.060], [0.10, -0.99, 0.02], [0.35, 0.02, 0.93], [0.90, 0.10, 0.45], 0.06),
  head: P([0.235, -0.545, -0.040], [-0.02, -1.00, -0.04], [0.80, 0.00, 0.60], [0.85, 0.15, 0.50], 0.30),
  pocket: P([0.205, -0.500, 0.165], [-0.30, -0.80, 0.50], [0.75, 0.05, 0.65], [0.90, 0.05, 0.75], 0.72), // the handle of the pilot chute, under the pack
  thrown: P([0.560, -0.080, 0.030], [0.75, 0.30, 0.45], [0.10, 0.90, -0.35], [0.45, -0.75, 0.60], 0.15),
  side: P([0.262, -0.555, -0.050], [0.02, -0.99, -0.14], [0.90, -0.05, 0.42], [0.60, 0.05, 0.85], 0.34), // hanging
  line: P([0.068, -0.050, -0.370], [-0.30, 0.90, -0.32], [0.62, 0.25, 0.70], [0.75, -0.65, 0.20], 1), // round the line of the hook, before his chest, one hand above the other: over them he sees where it goes
};
const between = (a, b, k) => ({ at: lerp(a.at, b.at, k), y: unit(lerp(a.y, b.y, k)), z: unit(lerp(a.z, b.z, k)), elbow: lerp(a.elbow, b.elbow, k), shut: mix(a.shut, b.shut, k) });
const cell = (n, seed) => { const x = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453; return 2 * (x - Math.floor(x)) - 1; }, rough = (t, seed) => { const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f); return cell(i, seed) * (1 - u) + cell(i + 1, seed) * u; };

/** The rings of the risers in his frame: on his shoulders while he is torn upright, but once he hangs and only turns his trunk under it they stay with the wing. */
const earsOf = (s) => (s.hang && s.hung ? { l: turned(s.hang, EARS.l), r: turned(s.hang, EARS.r) } : EARS);
/** A pose told under the wing, for him who is not yet stood upright under it. */
const under = (p, side, hang) => { if (!hang) return p; const m = (v) => [v[0] * side, v[1], v[2]], by = (v) => m(turned(hang, m(v))); return { at: by(p.at), y: by(p.y), z: by(p.z), elbow: by(p.elbow), shut: p.shut }; };
/** s of the film of the opening: the hand goes to the pocket, throws, both reach up as the lines come taut, hold on through the shock, take the toggles. */
export const REACH = { pocket: [0, 0.24], throws: [0.24, 0.48], up: [0.84, 1.30], takes: [3.35, 3.75], held: 3.58, brings: [3.95, 4.75] }, DIPS = 0.24; // m they come down lower than straight on their way to where one steers: straight they would pass before the eyes of one who looks aside
/** The ring on the rear riser the brake line runs through (gear.py risers). hang: how the wing is turned against him, or null. */
export const guide = (side, hang = null, ears = EARS) => { const e = side < 0 ? 'l' : 'r', a = ears[e], b = turned(hang, LINKS['b' + e]), k = 0.266 / Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); return [mix(a[0], b[0], k) + 0.009 * side, mix(a[1], b[1], k), mix(a[2], b[2], k)]; };
const TORN = [0.70, 0.82, 1.45, 1.90, 5]; // s of the opening in which his trunk is torn upright and his hands are not: from, wholly, until, no more; and 1/s they come after what they want meanwhile
const TOE = -14 * DEG, STANCE = 0.28, STRAIGHT = 0.054; // the feet hang down a little; s a leg takes from hanging to standing; m his hips are higher when he stands on straight legs than when he walks or sits in his harness
export const KNOT = 0.194; // m from the middle of the fist to where the brake line is tied to the toggle (gear.py toggles)

/** How far out one's hands are held so that they stand at the same share of the picture whether it is wide or not: rad to turn about the neck. tanHalf: of the picture's width. */
export const outward = (tanHalf) => clamp(0.82 * (Math.atan(0.73 * tanHalf) - 32 * DEG), -8 * DEG, 16 * DEG);

export const WIDE = 12.6 * DEG; const fanned = (v, r) => [v[0] * Math.cos(r) + v[1] * Math.sin(r), v[1] * Math.cos(r) - v[0] * Math.sin(r), v[2]]; // outward() of a screen of 32:9; turned about what is upright for one who lies, r > 0 outward

const ROPED = [-1, 1].map((side) => ({ ...HANDS.line, at: add(HANDS.line.at, [0, 0.055 * side, 0]) })), roped = (side) => ROPED[side < 0 ? 0 : 1];

export function createArms() {
  const now = new Float32Array(BONES * 12), before = new Float32Array(BONES * 12), held = [null, null], cords = [new Float32Array(CORD * 3), new Float32Array(CORD * 3)], state = { fist: [1, 1], bent: [1, 1], t: 0, swing: 0, feet: [null, null] };
  const stood = [0, 1].map(() => ({ on: null, t: 1, ankle: null, toes: null, up: null, off: null })); // of each leg: what holds it, and as it was drawn last
  let fresh = true, tall = 0;

  /** Where hand and elbow want to be. side: -1 left, 1 right. */
  function aims(side, s) {
    const { fall, canopy: c, mode } = s, wind = (s.speed / 50) ** 2, i = side < 0 ? 0 : 1, H = HANDS;
    if (s.holds) return s.holds[i]; // at the door of his aircraft: what he has hold of (exit/holds.js)
    let p;
    if (mode === 'fall' || mode === 'open') {
      p = between(H.flat, H.wide, fall.wide); const a = s.outward - WIDE; p.at = fanned(p.at, a); p.y = fanned(p.y, a); p.z = fanned(p.z, a);
      p = between(p, H.track, smooth(0, 1, fall.track));
      p = between(p, H.head, smooth(0, 1, fall.dive));
      const lean = side * fall.side * (1 - fall.dive); p.at = add(p.at, [0.05 * lean * side, -0.05 * Math.abs(lean), 0.09 * lean]);
      const w = wind * 0.006; p.at = add(p.at, [w * rough(s.t * 11, 3 + i), w * rough(s.t * 9, 5 + i), 1.6 * w * rough(s.t * 13, 7 + i)]); p.z = unit(add(p.z, [rough(s.t * 10, 9 + i), rough(s.t * 12, 11 + i), 0], 0.05 * wind)); p.shut += 0.05 * wind * rough(s.t * 7, 13 + i);
    }
    if (mode === 'open' || mode === 'canopy') {
      const t = c.film, pull = side < 0 ? c.left : c.right;
      let steer = pull < 0.5 ? between(H.up, H.half, smooth(0, 1, pull * 2) * 0.5 + pull) : between(H.half, H.hip, smooth(0, 1, pull * 2 - 1) * 0.5 + pull - 0.5);
      if (c.front > 0.002) { const f = between(H.up, H.front, smooth(0, 0.5, c.front)); f.at[1] -= 0.16 * smooth(0.4, 1, c.front); steer = between(steer, f, smooth(0, 0.4, c.front) * (1 - pull)); }
      steer.at = level(steer.at, s.outward); steer.y = level(steer.y, s.outward); steer.z = level(steer.z, s.outward);
      const breathes = 0.003 * Math.sin(1.5 * s.t + i) + 0.010 * (1 - (c.load ?? 1)); steer.at = add(steer.at, [0, breathes, 0]);
      steer = under(steer, side, s.hang); // the hands hold what hangs under the wing, however he turns
      if (mode === 'canopy' && t >= REACH.brings[1]) return steer;
      if (side > 0 && t < REACH.up[1]) { p = between(p, H.pocket, smooth(...REACH.pocket, t)); p = between(p, H.thrown, smooth(...REACH.throws, t)); }
      p = between(p ?? H.riser, under(H.riser, side, s.hang), smooth(...REACH.up, t + 0.05 * i)); // the left one is there first
      if (t > REACH.up[0]) p.shut = mix(mix(p.shut, 0.55, smooth(REACH.up[0], REACH.up[0] + 0.12, t)), H.riser.shut, smooth(REACH.up[1] - 0.10, REACH.up[1] + 0.05, t + 0.05 * i));
      const takes = smooth(...REACH.takes, t - 0.10 * i); if (takes > 0) { p.shut *= 1 - 0.55 * Math.sin(Math.PI * takes); p.at = add(p.at, [0.012, -0.045, -0.015], takes); }
      const brings = smooth(...REACH.brings, t - 0.10 * i), o = between(p, steer, brings); o.at[1] -= 4 * DIPS * brings * (1 - brings); return o;
    }
    if (mode === 'touch' && s.down < LETS_GO) return between(H.hip, H.side, smooth(0.35, LETS_GO, s.down));
    if (mode === 'rise') return roped(side);
    if (!p) { // walking: opposite to the legs
      p = between(H.side, H.side, 0); const a = -side * Math.cos(s.stride * Math.PI) * s.pace; p.at = add(p.at, [0, 0.05 * Math.abs(a) * s.pace, -0.16 * a]); p.y = unit(add(p.y, [0, 0, -0.30 * a])); if (s.line > 0) p = between(p, roped(side), s.line); // the aircraft comes: he takes hold of the line
    }
    return p;
  }

  /** The lines go taut and tear his trunk upright within a third of a second. His hands do not go round with it, behind his back: they stay where they are in the air and go up to the risers from there, before his eyes. */
  function stays(h, swung, side, share) { const m = (v) => [v[0] * side, v[1], v[2]], go = (v) => { const a = m(v), b = turned(swung, a); return m(a.map((c, j) => mix(c, b[j], share))); }; return { ...h, at: go(h.at), y: unit(go(h.y)), z: unit(go(h.z)) }; }
  function arm(side, s, put) {
    const i = side < 0 ? 0 : 1, p = aims(side, s), torn = s.swung && held[i] && s.mode === 'open' ? smooth(...TORN, s.canopy.film) * smooth(TORN[3], TORN[2], s.canopy.film) : 0, was = torn > 0 ? stays(held[i], s.swung, side, torn) : held[i], k = !was ? 1 : 1 - Math.exp(-mix({ fall: 9, touch: 8, walk: 8, rise: 7 }[s.mode] ?? 22, TORN[4], torn) * s.dt); // a hand has weight
    const h = (held[i] = was ? between(was, p, k) : p), m = (v) => [v[0] * side, v[1], v[2]], high = smooth(0.05, 0.40, h.at[1]), root = m(add(SHOULDER, [-0.012, 0.045, 0.01], high));
    let wrist = m(h.at); const way = add(wrist, root, -1), far = Math.hypot(...way), most = LENGTH.upper + LENGTH.fore - 0.012; if (far > most) wrist = add(root, way, most / far);
    const palm = frame(wrist, m(h.y), m(h.z), side), elbow = joint(root, wrist, LENGTH.upper, LENGTH.fore, m(h.elbow)), a = unit(add(elbow, root, -1)), b = unit(add(wrist, elbow, -1)), bend = Math.acos(clamp(dot(a, b), -1, 1)), hinge = add(b, a, -dot(a, b)), toward = Math.hypot(...hinge) > 1e-3 ? hinge : m([0, 0, -1]);
    const upper = frame(elbow, a, toward, side), fore = after(upper, aboutX(bend)), back_ = add([palm[6], palm[7], palm[8]], b, -dot([palm[6], palm[7], palm[8]], b)), roll = Math.atan2(dot(back_, [fore[0], fore[1], fore[2]]), dot(back_, [fore[6], fore[7], fore[8]]));
    const twist = after(fore, aboutY(clamp(rolled(i, roll), -1.9, 1.9))), sewn = back(aboutX(SEWN.elbow));
    put(side, 'upper', upper); put(side, 'fore', after(fore, sewn)); put(side, 'twist', after(twist, sewn)); put(side, 'cuff', after(twist, [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, LENGTH.fore, 0])); // the cuff of the glove was sewn in the space of the hand
    put(side, 'palm', palm); const shut = clamp(h.shut, 0, 1), grip = fingers(shut > 0.5 ? mixed(GRIPS.bind, GRIPS.fist, shut * 2 - 1) : mixed(GRIPS.open, GRIPS.bind, shut * 2));
    for (const n in grip) put(side, n, after(palm, after(grip[n], SEWN_HAND[n])));
    state.fist[i] = shut; state.bent[i] = clamp((bend - SEWN.long) / (SEWN.elbow - SEWN.long), 0, 1); tied(side, palm, s, put);
  }
  /** The loop in the fist: its ends run together toward the ring on the rear riser. Before the hands have taken it there is none. */
  function tied(side, palm, s, put) {
    const at = on(palm, [0, 0.066, -0.030]), ears = earsOf(s), to = guide(side, s.hang, ears), way = unit(add([palm[3], palm[4], palm[5]], unit(add(to, at, -1)), 0.32)), z = cross([palm[0], palm[1], palm[2]], way), taken = (state.taken = !!s.canopy && s.canopy.film > REACH.held && s.down < 0.25);
    put(side, 'toggle', taken ? frame(at, way, side < 0 ? z : [-z[0], -z[1], -z[2]], side) : [0, 0, 0, 0, 0, 0, 0, 0, 0, ...at]);
    // The line: link, ring, and from there to the loop in the hand; or to the folded toggle, and the spare of it whips in a loose loop.
    const e = side < 0 ? 'l' : 'r', a = ears[e], b = turned(s.hang, LINKS[`b${e}`]), riser = unit(add(b, a, -1)), out = unit(add([side, 0, 0], riser, -side * riser[0])), end = taken ? add(at, way, KNOT) : add(add(a, riser, 0.211), out, 0.0084), cord = cords[side < 0 ? 0 : 1], beat = 0.010 + 0.05 * Math.min(1, (s.speed / 50) ** 2), i0 = side < 0 ? 0 : 7;
    for (let j = 0; j < CORD; j++) {
      const k = Math.max(0, j - 1) / (CORD - 2); let p;
      if (j === 0) p = b; else if (taken) p = add(lerp(to, end, k), [0, -1, 0], 0.012 * 4 * k * (1 - k)); else { const r = Math.sin(Math.PI * k), w = beat * r; p = add(add(lerp(to, end, k), out, 0.085 * r + w * rough(s.t * 13, 21 + i0)), [w * rough(s.t * 11 + k * 2, 23 + i0), -0.105 * r + 0.045 * Math.sin(2 * Math.PI * k), 0.060 * Math.sin(2 * Math.PI * k) + w * rough(s.t * 12 + k * 2, 25 + i0)]); }
      cord.set(p, j * 3);
    }
  }
  // The roll of the wrist against the elbow, without the leap at half a turn.
  const last = [0, 0]; function rolled(i, r) { const mid = -1.2; let x = r - mid; x -= Math.round((x - (fresh ? 0 : last[i])) / (2 * Math.PI)) * 2 * Math.PI; last[i] = clamp(x, -3, 3); return x; }

  function leg(side, s, put) {
    const i = side < 0 ? 0 : 1, w = stood[i], m = (v) => [v[0] * side, v[1], v[2]], root = m(add(HIP, [0, STRAIGHT, 0], tall)); let ankle, toes, up;
    if (s.soles) ({ ankle, toes, up } = s.soles[i]); else {
      const f = s.legs, swing = 0.5 * state.swing + 0.02 * Math.sin(1.1 * s.t + 2 * i), a = f.thigh + swing + 0.05 * i, b = a - f.knee; // forward from straight down
      ankle = add(add(root, m([0.055, -Math.cos(a), -Math.sin(a)]), LENGTH.thigh), m([0.02, -Math.cos(b), -Math.sin(b)]), LENGTH.shin); toes = [0.12 * side, Math.sin(b + TOE), -Math.cos(b + TOE)]; up = m([0, 1 + 0.5 * Math.cos(b), 0.5 * Math.sin(b)]);
    }
    // From hanging to standing, or the other way: from where the leg is to where it belongs.
    if (w.on !== !!s.soles) { w.on = !!s.soles; w.t = fresh || !w.ankle ? 1 : 0; w.off = w.t ? null : [add(w.ankle, ankle, -1), add(w.toes, toes, -1), add(w.up, up, -1)]; }
    if (w.t < 1) { w.t = Math.min(1, w.t + s.dt / STANCE); const k = 1 - soft(w.t); ankle = add(ankle, w.off[0], k); toes = unit(add(toes, w.off[1], k)); up = unit(add(up, w.off[2], k)); }
    Object.assign(w, { ankle, toes, up });
    const way = add(ankle, root, -1), l = Math.hypot(...way), most = LENGTH.thigh + LENGTH.shin - 0.004; if (l > most) ankle = add(root, way, most / l);
    const out = add(cross([1, 0, 0], way), m([0.12, 0, 0]), l), knee = joint(root, ankle, LENGTH.thigh, LENGTH.shin, out), a = unit(add(knee, root, -1)), b = unit(add(ankle, knee, -1)), bend = Math.acos(clamp(dot(a, b), -1, 1)); // a knee bends forward, and upward when the leg lies before him
    const thigh = frame(knee, a, out, side), shin = after(thigh, aboutX(-bend));
    put(side, 'thigh', thigh); put(side, 'shin', after(shin, back(aboutX(SEWN.knee)))); put(side, 'foot', frame(ankle, toes, up, side));
  }

  return {
    now, before, state, cords, // cords: the lower brake lines, for the wing to draw (pose.js ties)
    /** His ankles as they were drawn last, left and right, or null. */
    get stands() { return stood[0].ankle && stood[1].ankle ? stood.map((w) => w.ankle) : null; },
    /** The next picture is a new beginning: nothing has moved. */
    cut() { fresh = true; },
    /** The next move of the hands begins here: out of the picture, where the door was held. */
    from(name) { held[0] = held[1] = HANDS[name]; },
    /**
     * s: { dt, t, mode, speed m/s, fall, canopy, down (s since the touch, below 0 in the air), outward rad, legs: { thigh, knee } rad, swing rad, soles: [{ ankle, toes, up }] of him who stands, stride: 0..1 the left foot comes down next, 1..2 the right one, pace, risers: they are out, hang: how the wing is turned against him, a quaternion, or null when it stands over him, hung: he is upright under it }
     * Afterwards `now` holds twelve numbers a bone (three axes and a place), `before` those of the last picture.
     */
    step(s) {
      if (!fresh) before.set(now); state.t = s.t; state.swing = s.swing ?? 0;
      const put = (side, name, f) => now.set(f, bone(side, name) * 12); tall += ((s.soles ? Math.max(0, 1 - 1.4 * s.pace) : 0) - tall) * (fresh ? 1 : 1 - Math.exp(-9 * s.dt));
      for (const side of [-1, 1]) {
        arm(side, s, put); leg(side, s, put);
        for (const [name, link] of [['front', 'f'], ['back', 'b']]) { const e = side < 0 ? 'l' : 'r', from = earsOf(s)[e], hung = [...LINKS[link + e]]; if (link === 'f') hung[1] -= 0.16 * (s.canopy?.front ?? 0); const to = turned(s.hang, hung); put(side, name, s.risers ? frame(from, add(to, from, -1), turned(s.hang, [side, 0, 0]), side) : [0, 0, 0, 0, 0, 0, 0, 0, 0, ...from]); } // along a riser, its face outward; until the lines are out they lie packed on the shoulders
      }
      now.set([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], TRUNK * 12);
      if (fresh) before.set(now); fresh = false;
      return state;
    },
    /** A place on a bone, for whoever ties something to it. */
    at(side, name, p) { const o = bone(side, name) * 12; return on(now.subarray(o, o + 12), p); },
  };
}
