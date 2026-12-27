/**
 * The way up, a function of the seconds since lift-off and of nothing else: whoever comes later, rewinds or films it sees the same launch.
 * Metres east, up and south of the pad (the axes of the scene, before its stretch of the map).
 */
const G = 9.80665, DT = 0.1, END = 420;
/** Push as a multiple of the weight. A heavy one barely wins at first; it eases off where the air presses hardest; the two solids go at 72 s. */
const PUSH = [[0, 1.26], [6, 1.31], [14, 1.42], [26, 1.66], [36, 1.78], [42, 1.6], [54, 1.62], [64, 2.05], [71, 2.35], [74, 1.75], [90, 2.25], [104, 2.6], [105, 0], [108, 0], [110, 0.95], [420, 1.5]];
/** Lean from the vertical, degrees: straight up until it is clear of the tower, then over the sea. */
const LEAN = [[0, 0], [9, 0], [16, 4], [26, 12], [38, 21], [50, 30], [62, 39], [76, 49], [92, 59], [105, 65], [200, 80], [420, 88]];
export const AZIMUTH = 62; // degrees, where to
export const EVENTS = { clear: 9, solids: 72, apart: 105, second: 109 };

function at(table, x) {
  let i = 1; while (i < table.length - 1 && table[i][0] < x) i++;
  const a = table[i - 1], b = table[i], t = Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0])));
  return a[1] + (b[1] - a[1]) * t * t * (3 - 2 * t);
}

const N = Math.round(END / DT) + 1, ALONG = new Float64Array(N), UP = new Float64Array(N), VALONG = new Float64Array(N), VUP = new Float64Array(N);
for (let i = 1, x = 0, y = 0, vx = 0, vy = 0; i < N; i++) {
  const t = (i - 0.5) * DT, lean = (at(LEAN, t) * Math.PI) / 180, v = Math.hypot(vx, vy), rho = Math.exp(-y / 7600), a = at(PUSH, t) * G, drag = 0.0000165 * rho * v * v * (1 + 1.1 * Math.exp(-(((v / 310 - 1.08) / 0.2) ** 2)));
  vx += (a * Math.sin(lean) - (v > 1 ? (drag * vx) / v : 0)) * DT; vy += (a * Math.cos(lean) - G * (1 - Math.min(0.9, (vx * vx) / (6.4e6 * G))) - (v > 1 ? (drag * vy) / v : 0)) * DT;
  x += vx * DT; y += vy * DT; ALONG[i] = x; UP[i] = y; VALONG[i] = vx; VUP[i] = vy;
}
const EAST = Math.sin((AZIMUTH * Math.PI) / 180), SOUTH = -Math.cos((AZIMUTH * Math.PI) / 180);
const STAND = 17; // metres over the ground where the engines are while it stands

/** Hermite between two stored moments: a film at a tenth of the speed has no corners. */
function curve(p, v, i, f) { const a = p[i], b = p[i + 1], g = v[i] * DT, h = v[i + 1] * DT, f2 = f * f, f3 = f2 * f; return a * (2 * f3 - 3 * f2 + 1) + g * (f3 - 2 * f2 + f) + b * (3 * f2 - 2 * f3) + h * (f3 - f2); }
/** out: x, y, z, vx, vy, vz of the engines' plane, m and m/s. */
export function ascent(t, out = {}) {
  const q = Math.min(END - DT, Math.max(0, t)) / DT, i = Math.min(N - 2, Math.floor(q)), f = q - i, s = curve(ALONG, VALONG, i, f), v = VALONG[i] + (VALONG[i + 1] - VALONG[i]) * f;
  out.x = s * EAST; out.z = s * SOUTH; out.y = STAND + curve(UP, VUP, i, f); out.vx = v * EAST; out.vz = v * SOUTH; out.vy = VUP[i] + (VUP[i + 1] - VUP[i]) * f;
  return out;
}
/** Which engines burn, 0..1 each, and how loud that is together. */
export const fires = (t, out = {}) => { out.solids = t > -0.2 && t < 72 ? Math.min(1, (72 - t) / 2, (t + 0.2) / 0.25) : 0; out.liquid = t > -3 && t < 105 ? Math.min(1, (t + 3) / 1.2) : 0; return out; };
const fq = {};
export const power = (t) => { fires(t, fq); return 0.55 * fq.liquid + 1.1 * fq.solids; };
export const push = (t) => at(PUSH, t);
/** The air: its density against that at the sea. */
export const thin = (y) => Math.exp(-Math.max(0, y) / 7600);
/** The wind at a height, from that at the ground: it grows, it turns, and in layers it is another one. That is what bends a column within a minute. */
export function windAt(y, wx, wz, out) {
  const grow = 1 + 1.7 * (1 - Math.exp(-y / 1800)) + 1.1 * Math.exp(-(((y - 11000) / 4200) ** 2)), turn = 0.55 * (1 - Math.exp(-y / 2600)) + 0.5 * Math.sin(y / 1370 + 0.6), c = Math.cos(turn), s = Math.sin(turn);
  const gust = 3.4 * Math.sin(y / 640 + 1.3) + 2.2 * Math.sin(y / 287 + 0.4) * Math.min(1, y / 400);
  out.x = (wx * c - wz * s) * grow + gust * 0.8; out.z = (wx * s + wz * c) * grow + 2.6 * Math.sin(y / 910) * Math.min(1, y / 300);
  return out;
}
