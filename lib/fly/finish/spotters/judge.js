/**
 * A pass, as the man with the camera sees it. Plain numbers and no three: node and the game run the same file.
 * Everything is in true metres and true axes, x east, y up, z south; body axes x right, y up, -z nose.
 *
 * pose: { rel [x,y,z] the aircraft from his eye, q [x,y,z,w], vel, p, qr, r (rad/s), n, reheat, vapour (0..1) }
 * craft: { length, span }   sun: the way to it [x,y,z], or null in cloud and at night
 */
export const RIDGE = 'Stay below the ridge';
const LENS = Object.freeze({ least: 35, most: 600, frame: 36, fill: 0.6, print: 0.38 }); // mm; the share of the frame he likes an aircraft to have, and the least of it on the paper: what the lens does not reach he crops
const SHUTTER = Object.freeze({ fast: 1 / 400, slow: 1 / 60, streak: 0.062 }); // s; how far the land runs while it is open, in widths of the frame
const SEEN = 0.13; // of the frame: smaller than that nobody lifts a camera
const SOFT = 0.0046; // of the frame: what a print may be smeared before one says so

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ramp = (a, b, v) => clamp((v - a) / (b - a));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** A direction of the world in the axes of the body. */
function inBody([x, y, z, w], v) {
  const tx = 2 * (z * v[1] - y * v[2]), ty = 2 * (x * v[2] - z * v[0]), tz = 2 * (y * v[0] - x * v[1]);
  return [v[0] + w * tx + z * ty - y * tz, v[1] + w * ty + x * tz - z * tx, v[2] + w * tz + y * tx - x * ty];
}

/** What stands in his finder this moment: lens, shutter and what one sees of the aircraft. out is written again. */
export function finder(pose, craft, sun, out = {}) {
  const { rel, vel, q } = pose, dist = Math.hypot(...rel) || 1, u = [-rel[0] / dist, -rel[1] / dist, -rel[2] / dist];
  const b = inBody(q, u), along = dot(vel, u), turn = Math.sqrt(Math.max(0, dot(vel, vel) - along * along)) / dist; // rad/s he has to swing
  // how long it is across the frame: the fuselage or the wings, whichever shows more
  const wide = Math.max(craft.length * Math.sqrt(Math.max(0, 1 - b[2] * b[2])), craft.span * Math.sqrt(Math.max(0, 1 - b[0] * b[0])) * 0.9);
  const mm = clamp((LENS.fill * LENS.frame * dist) / wide, LENS.least, LENS.most), per = mm / LENS.frame; // frame widths to a radian
  const open = clamp(SHUTTER.streak / Math.max(1e-3, turn * per), SHUTTER.fast, SHUTTER.slow);
  // One swing cannot hold all of it: close by, nose and tail go at different speeds; and what rolls or pitches is never still.
  const nearness = turn * (wide / dist) * Math.abs(along) / Math.max(1, Math.hypot(...vel)) * 0.5 + ((turn * wide) / dist) * 0.25;
  const restless = (Math.abs(pose.p) * craft.span * 0.25 + Math.abs(pose.qr) * craft.length * 0.12) / dist * 3;
  return Object.assign(out, {
    dist, mm, crop: Math.max(1, LENS.print / Math.max(0.01, (wide / dist) * per)), open, turn, side: b[0], // side: where he is, right of the aircraft above 0
    fill: (wide / dist) * per, ahead: -b[2], top: b[1], room: nearness * open * per, rest: restless * open * per,
    lean: Math.acos(clamp(1 - 2 * (q[0] * q[0] + q[2] * q[2]), -1, 1)), lit: sun ? inBody(q, sun)[1] : 0, // how far it stands off level; sun on the upper side
    light: sun ? dot(sun, u) : null, gold: sun ? ramp(0.32, 0.1, sun[1]) : 0, n: pose.n, reheat: pose.reheat, vapour: pose.vapour, streak: turn * per * open,
  });
}

/** 0 to 1: how much he wants this frame. He keeps his finger down and picks the best of them. */
export function worth(f) {
  const angle = f.ahead < 0 ? 1 - 0.8 * ramp(-0.12, -0.85, f.ahead) : 1 - 0.35 * ramp(0.45, 1, f.ahead);
  // From twenty to forty degrees above the wing: the shape, the cockpit and the far side of the valley. Straight from above it is a plan.
  const face = f.top > 0 ? 0.62 + 0.38 * ramp(0.02, 0.34, f.top) - 0.14 * ramp(0.68, 0.98, f.top) : 0.62 - 0.24 * ramp(0, -0.35, f.top);
  const size = ramp(0.08, 0.58, f.fill), still = 1 - 0.7 * ramp(SOFT * 0.7, SOFT * 2, f.room + f.rest);
  const lit = f.light == null ? 0.8 : 0.72 + 0.28 * ramp(-0.45, 0.25, f.light);
  return angle * face * size * still * lit;
}

/** A word for the print, and one reason. behind: does the land stand behind the aircraft? */
export function verdict(f, behind = true) {
  if (f.fill < SEEN) return null;
  const score = worth(f), soft = f.room + f.rest;
  const extra = (f.reheat > 0.3) + (f.vapour > 0.35) + (behind ? 1 : 0) + (f.gold > 0.4 && (f.light ?? 0) > -0.1 ? 1 : 0);
  if (f.ahead < -0.78) return { word: 'Tail only', why: 'He only got you leaving', score, rank: 0 };
  if (soft > SOFT) return { word: 'Soft', why: f.rest > f.room ? 'Hold it steady going by' : 'Give him a little room', score, rank: 1 };
  const loss = [
    [0.62 - Math.min(0.62, 0.62 * ramp(0.02, 0.42, f.top)), 'Show him the top next time'],
    [0.7 * ramp(0.42, 0.13, f.fill), 'Come closer next time'],
    [0.5 * ramp(-0.12, -0.7, f.ahead), 'He wants your nose'],
    [f.light == null ? 0 : 0.42 * ramp(0, -0.5, f.light), 'The sun was behind you'],
    [behind ? 0 : 0.3, RIDGE],
    [0.34 * ramp(0.74, 0.94, f.top), 'A little less bank'],
    [0.24 * ramp(0.785, 0.5, f.lean), 'Lean into it going by'],
    [f.reheat > 0.3 ? 0 : 0.2, 'Light the burner going by'],
    [f.vapour > 0.35 ? 0 : 0.16, 'Pull harder going by'],
  ].sort((a, b) => b[0] - a[0])[0];
  // A cover fills the frame, shows a wing in the sun and a turn one can feel, and tells where it was.
  const cover = score > 0.8 && extra >= 3 && behind && f.fill > 0.4 && f.lean > 0.785 && f.lit > 0.12, keeper = score > 0.66 && (behind || extra >= 2);
  return { word: cover ? 'Cover' : keeper ? 'Keeper' : 'Good', why: cover ? 'Nothing he would change' : loss[0] > 0.02 ? loss[1] : 'So close to a cover', score, rank: cover ? 4 : keeper ? 3 : 2 };
}
