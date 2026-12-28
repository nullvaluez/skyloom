/**
 * The wing as it is cut, for the one who flies it ahead of time (art/finish/foot/canopy.mjs) and the one who draws it (wing.js, cloth-glsl.js).
 * Nine cells between an upper and a lower skin, lines under every other rib. Metres; x right, y up along the lines, z back; origin between the shoulders.
 */
const DEG = Math.PI / 180;
export const CELLS = 9, HALVES = 2 * CELLS, COLS = 2 * HALVES + 1; // columns of nodes: rib, middle of a half cell, rib ...; every other rib carries lines
export const TOP = [0.055, 0.10, 0.17, 0.27, 0.39, 0.52, 0.65, 0.78, 0.90, 1.0]; // rows of the upper skin, share of the chord; the last is the tail of both skins
export const LOW = [0.02, 0.12, 0.25, 0.38, 0.52, 0.66, 0.84]; // and of the lower one
export const ROWS = TOP.length + LOW.length, TAIL = TOP.length - 1, LIP = TOP.length;
export const CHORD = 2.52, FLAT = 7.2, HALF = FLAT / HALVES, THICK = 0.15, RADIUS = 3.72; // m; RADIUS: from the shoulders to the lower skin
export const ARC = 52 * DEG, DOWN = 6 * DEG; // half the arch it hangs in; the nose hangs lower than the tail
export const LINES_AT = [11, 13, 15, 16]; // rows of the lower skin where the lines A B C D are sewn on
export const LINKS = { fl: [-0.24, 0.50, -0.07], bl: [-0.25, 0.50, 0.09], fr: [0.24, 0.50, -0.07], br: [0.25, 0.50, 0.09] }; // where lines meet risers: front and back, left and right
export const EARS = { l: [-0.205, 0.15, 0], r: [0.205, 0.15, 0] }; // the rings at the lower end of the risers
export const UP = [0.78, 0.88], PACKED = { l: [-0.15, 0, 0.12], r: [0.15, 0, 0.12] }; // s of the opening in which the lines tear the risers off his shoulders; and where they lie before that
export const UPRIGHT = 1.7; // s of the opening from which he hangs upright under the wing
/** v turned by a quaternion, or as it is. */
export const turned = (q, v) => { if (!q) return v; const [a, b, c] = v, { x, y, z, w } = q, s = 2 * (y * c - z * b), t = 2 * (z * a - x * c), u = 2 * (x * b - y * a); return [a + w * s + y * u - z * t, b + w * t + z * s - x * u, c + w * u + x * t - y * s]; };
export const at = (c, r) => c * ROWS + r;

export const STANDS = 1.42, LETS_GO = 0.9; // m of the shoulders over the ground; s after the touch: the wing pulls no more, and he lets the risers go
const LIES = { fl: [-0.34, 0.016, 0.16], bl: [-0.27, 0.012, 0.24], fr: [0.36, 0.016, 0.19], br: [0.26, 0.012, 0.22], l: [-0.22, 0.01, -0.12], r: [0.20, 0.01, -0.09] }; // where their ends come to lie, over the ground
/** An end of a riser (fl .. br its link, l r its ring) t s after the touch: at his ears, then it falls, then it lies. */
export function riserEnd(name, t, out = [0, 0, 0]) {
  const from = LINKS[name] ?? EARS[name], s = Math.max(0, t - LETS_GO), to = LIES[name], y = to[1] - STANDS, long = Math.sqrt((from[1] - y) / 4.9), k = Math.min(1, s / long);
  out[0] = from[0] + (to[0] - from[0]) * k; out[1] = Math.max(y, from[1] - 4.9 * s * s); out[2] = from[2] + (to[2] - from[2]) * k;
  return out;
}

const LOADED = CELLS + 1, SKIN = COLS * ROWS, STAB = SKIN, CASC = STAB + 8, SLACK = CASC + 2 * LOADED, BRAKE = SLACK + 4 * LOADED, SLIDER = BRAKE + 6, BRIDLE = SLIDER + 5, BAG = BRIDLE + 1, PILOT = BAG + 1;
/** After the skins: 8 nodes of the stabilizers; for every rib with lines two forks (AB, CD) and two nodes on the way down from each; the brakes; the slider and its middle; bridle, bag, pilot chute. */
export const PARTS = { SKIN, STAB, CASC, SLACK, BRAKE, SLIDER, BRIDLE, BAG, PILOT };
export const NODES = PILOT + 1;

/** Height of a rib over the lower skin, share of the chord. */
export const section = (x) => 10 * THICK * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x ** 2 + 0.2843 * x ** 3 - 0.1036 * x ** 4);
/** Holes in the ribs, through which the cells breathe into one another: place along the chord, height, half axes in metres. */
export const PORTS = [[0.20, 0.52, 0.10, 0.085], [0.40, 0.52, 0.115, 0.075], [0.60, 0.50, 0.10, 0.05]];
