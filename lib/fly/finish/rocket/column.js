import { ascent, thin, windAt } from './ascent.js';

/**
 * The smoke a rocket leaves, as one table over the height: where its middle is by now, how wide it is, how old, how thick.
 * Every height was passed once, so the table is all there is: nothing is stored, a film that is wound back shows the smoke of that second.
 */
export const COUNT = 256, ROWS = 4, BEND = 1.6; // samples over the height; what is kept of each; more of them near the ground
const PARCELS = 132, GAP = [70, 0.16], FIRST = 4.4; // smoke begins so many metres behind the engines, and so many seconds of flight
const p = {}, w = {}, HIGH = 330, EVERY = 100, AIR = new Float64Array(HIGH * 4); let blows = '';
/** The wind and how a column sways, by height, written down once: it is asked for a hundred times a picture. */
function layers(wx, wz) {
  const name = `${wx} ${wz}`; if (name === blows) return; blows = name;
  for (let i = 0; i < HIGH; i++) { const y = i * EVERY; windAt(y, wx, wz, w); AIR[i * 4] = w.x; AIR[i * 4 + 1] = w.z; AIR[i * 4 + 2] = Math.sin(y / 410 + 1.1 * Math.sin(y / 230)); AIR[i * 4 + 3] = Math.cos(y / 370 + 2.1 + Math.sin(y / 260)); }
}
const born = new Float64Array(PARCELS), P = Array.from({ length: 10 }, () => new Float64Array(PARCELS));

/** How wide a puff has become, m. In thin air it is wide from the start. */
export function girth(age, y) { const r = thin(y); return (11 + 15 * Math.max(0, age) ** 0.58) * (1 + 0.5 * (1 - r)) * (1 + 2.2 * Math.max(0, 0.25 - r)); }

/** t: seconds since lift-off; end: when the engines stopped; wx, wz: wind at the ground, m/s. Writes `data` (COUNT x ROWS x 4) and returns { y0, y1 }. */
export function columnAt(t, wx, wz, data, end = 105, bent = null) {
  const now = ascent(Math.min(t, end), p), speed = Math.hypot(now.vx, now.vy, now.vz), last = Math.max(FIRST + 0.02, Math.min(t, end) - (speed > 1 ? Math.min(GAP[0] / Math.max(speed, 12), 3) + GAP[1] * Math.min(1, speed / 120) : 0));
  const [X, Y, Z, R, A, DX, DZ, L] = P; let far = 0; layers(wx, wz);
  for (let i = 0; i < PARCELS; i++) {
    const u = i / (PARCELS - 1), tb = FIRST + (last - FIRST) * (1 - (1 - u) ** 1.7), age = t - tb, q = ascent(tb, p), g = Math.min(HIGH - 1.001, q.y / EVERY), gi = Math.floor(g), gf = g - gi, o = gi * 4, blow = (c) => AIR[o + c] + (AIR[o + 4 + c] - AIR[o + c]) * gf;
    // What leaves fast engines is slow within a second; near the ground it is hot and climbs.
    const slip = 1 - Math.exp(-age / 0.5), rise = 26 * (1 - Math.exp(-age / 14)) * Math.exp(-q.y / 1400), sway = Math.min(1, age / 30) * girth(age, q.y) * 0.42;
    const v = Math.hypot(q.vx, q.vy, q.vz) || 1; far = i ? far + v * (tb - born[i - 1]) : 0;
    born[i] = tb; DX[i] = blow(0) * age + sway * blow(2); DZ[i] = blow(1) * age + sway * blow(3);
    X[i] = q.x + DX[i] + q.vx * 0.05 * slip; Y[i] = q.y + rise; Z[i] = q.z + DZ[i] + q.vz * 0.05 * slip; if (bent) Y[i] -= bent(X[i], Z[i]); R[i] = girth(age, q.y); A[i] = age; L[i] = far;
  }
  for (let i = PARCELS - 2; i >= 0; i--) if (Y[i] > Y[i + 1] - 0.05) Y[i] = Y[i + 1] - 0.05; // one height, one puff
  const ago = t - last, y0 = Y[0], y1 = Math.max(y0 + 1, Y[PARCELS - 1]), span = y1 - y0;
  for (let j = 0, i = 0; j < COUNT; j++) {
    const y = y0 + span * (j / (COUNT - 1)) ** BEND; while (i < PARCELS - 2 && Y[i + 1] < y) i++;
    const f = Math.min(1, Math.max(0, (y - Y[i]) / (Y[i + 1] - Y[i]))), m = (a) => a[i] + (a[i + 1] - a[i]) * f, o = j * 4, age = m(A), r = thin(y);
    data[o] = m(X); data[o + 1] = m(Z); data[o + 2] = m(R); data[o + 3] = age;
    data[o + COUNT * 8] = m(DX); data[o + COUNT * 8 + 1] = m(DZ); data[o + COUNT * 8 + 2] = m(L);
    data[o + COUNT * 4 + 2] = Math.exp(-age / 180) * (0.12 + 0.88 * Math.min(1, r * 2.4)) * (0.10 + 0.90 * Math.min(1, Math.max(0, age - ago) / 0.9) ** 1.5); // how thick: at first one still sees the fire through it
    data[o + COUNT * 4 + 3] = Math.exp(-(y1 - y) / (120 + 0.35 * speed)) * (t < end ? 1 : 0); // how near the fire
  }
  const row = COUNT * 4;
  for (let j = 0; j < COUNT; j++) { const a = Math.max(0, j - 1), b = Math.min(COUNT - 1, j + 1), dy = span * ((b / (COUNT - 1)) ** BEND - (a / (COUNT - 1)) ** BEND), o = j * 4; data[row + o] = (data[b * 4] - data[a * 4]) / dy; data[row + o + 1] = (data[b * 4 + 1] - data[a * 4 + 1]) / dy; }
  return { y0, y1 };
}
