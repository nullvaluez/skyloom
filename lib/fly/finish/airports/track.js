import { STEP } from './trips.js';

/**
 * A way over the ground (trips.js) as what an airliner does on it: when it is where, which way it looks, how high it is.
 * The nose wheel follows the painted line, the body trails behind it; it slows down before a curve and takes its time.
 * Rows of ROW floats: time, x, y, z (middle of the aircraft), heading, pitch, speed, spoilers.
 */
export const ROW = 8;
const TAXI = 11.5, SIDE = 0.42, FASTER = 0.45, SLOWER = 0.55, GLIDE = 0.0524, FIELD = 3800; // m/s, m/s2 in a curve, on, off, slope, m of approach one sees

class Rows {
  constructor() { this.v = []; }
  add(t, x, y, z, heading, pitch, speed, spoil = 0) { this.v.push(t, x, y, z, heading, pitch, speed, spoil); }
  get rows() { return Float32Array.from(this.v); }
}
const angle = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/** The nose wheel's points with the speed at each: from v0 at the start to v1 at the end. */
function speeds(p, v0, v1, top = TAXI, brake = SLOWER) {
  const n = p.length / 3, v = new Float32Array(n).fill(top);
  for (let i = 3; i < n - 3; i++) { const a = Math.atan2(p[i * 3 + 2] - p[i * 3 - 7], p[i * 3] - p[i * 3 - 9]), b = Math.atan2(p[i * 3 + 11] - p[i * 3 + 2], p[i * 3 + 9] - p[i * 3]), bend = Math.abs(angle(b, a)) / (3 * STEP); if (bend > 2e-3) { const slow = Math.max(2.6, Math.sqrt(SIDE / bend)); for (let k = Math.max(0, i - 4); k < Math.min(n, i + 9); k++) v[k] = Math.min(v[k], slow); } }
  v[0] = Math.max(v0, 0.3); v[n - 1] = Math.max(v1, 0.3);
  if (v0 <= top) for (let i = 1; i < n; i++) v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + 2 * FASTER * STEP));
  else { let q = v0; for (let i = 0; i < n && q > v[i]; i++) { v[i] = q; q = Math.sqrt(Math.max(0, q * q - 2 * 1.5 * STEP)); } }
  for (let i = n - 2; i >= 0; i--) v[i] = Math.min(Math.max(v[i], i * STEP < 200 && v0 > top ? v[i] : 0), Math.sqrt(v[i + 1] ** 2 + 2 * (v[i] > top ? 1.5 : brake) * STEP));
  return v;
}
/**
 * body: { wheels: m from the nose wheel to the main ones, nose: m from the middle to the nose wheel, high: its middle over the ground, tip: m from the nose to its wheel }.
 * p: points of the nose wheel, cut: m to stop short of the end. first: heading at the start, or the way's own.
 */
function rolled(out, p, v, body, t, { back = false, first = null, last = p.length / 3 - 1, cut = 0 } = {}) {
  const n = Math.min(last, Math.floor(p.length / 3 - 1 - cut / STEP)), rows = []; let h = first ?? Math.atan2(p[5] - p[2], p[3] - p[0]);
  for (let i = 0; i <= n; i++) {
    const j = Math.min(i, p.length / 3 - 2), way = Math.atan2(p[j * 3 + 5] - p[j * 3 + 2], p[j * 3 + 3] - p[j * 3]);
    if (i) h += (STEP / body.wheels) * Math.sin(angle(way, h));
    rows.push([p[i * 3] - Math.cos(h) * body.nose, p[i * 3 + 1] + body.high, p[i * 3 + 2] - Math.sin(h) * body.nose, h, v[i]]);
  }
  if (back) rows.reverse();
  rows.forEach(([x, y, z, a, s], i) => { if (i) t += STEP / Math.max(0.25, (s + rows[i - 1][4]) / 2); out.add(t, x, y, z, a, 0, s); });
  return t;
}

/** Down the glide path of the runway, over the ground to the stand. r: { a: [x, z], ux, uz (the way one lands), y0, y1, len }. */
export function arrival(trip, r, body) {
  const out = new Rows(), s0 = Math.max(0, trip.exit - 260), v0 = 25, fast = 66, down = Math.max(240, s0 - (fast * fast - v0 * v0) / (2 * 1.75)), brake = (fast * fast - v0 * v0) / (2 * Math.max(120, s0 - down)), h = Math.atan2(r.uz, r.ux), ground = (s) => r.y0 + (r.y1 - r.y0) * Math.min(1, Math.max(0, s / r.len));
  let t = 0, v = fast;
  for (let s = -FIELD; s < s0; s += 20) {
    const lift = (down - s) * GLIDE, high = 1.5 * Math.log(1 + Math.exp(Math.min(60, lift / 1.5))), rolls = s > down + 40, nose = rolls ? 0.075 * Math.max(0, 1 - (s - down - 40) / 170) : 0.05 + 0.03 * Math.exp(-Math.max(0, lift) / 6);
    v = s < down ? fast : Math.sqrt(Math.max(v0 * v0, fast * fast - 2 * brake * (s - down)));
    out.add(t, r.a[0] + r.ux * (s - body.nose), ground(s) + body.high + (rolls ? 0 : high), r.a[1] + r.uz * (s - body.nose), h, nose, v, rolls ? 1 : 0);
    t += 20 / v;
  }
  const rest = out.v.length / ROW; rolled(out, trip.come, speeds(trip.come, v0, 0), body, t, { first: h, cut: body.tip });
  for (let i = rest; i < out.v.length / ROW; i++) out.v[i * ROW + 7] = out.v[i * ROW + 6] > 16 ? 1 : 0;
  return { rows: out.rows, touch: down, lands: out.v.findIndex((q, i) => i % ROW === 7 && q === 1) >= 0 ? out.v[Math.floor(out.v.findIndex((q, i) => i % ROW === 7 && q === 1) / ROW) * ROW] : 0 };
}
/** Pushed back from the stand until the nose wheel is `stop` m from the way's beginning. */
export function pushed(trip, body, stop) {
  const out = new Rows(), p = trip.push, n = p.length / 3, cut = Math.max(0, Math.round(stop / STEP)), v = new Float32Array(n).fill(1.55);
  for (let i = 0; i < n; i++) v[i] = Math.min(1.55, 0.25 + (i - cut) * STEP * 0.09, 0.2 + Math.max(0, n - i - body.tip / STEP) * STEP * 0.06);
  for (let i = 0; i < n; i++) v[i] = Math.max(0.2, v[i]);
  const whole = new Rows(); rolled(whole, p, v, body, 0, { cut: body.tip });
  const rows = []; for (let i = cut; i < whole.v.length / ROW; i++) rows.push(whole.v.slice(i * ROW, i * ROW + ROW)); rows.reverse();
  let t = 0; rows.forEach((q, i) => { if (i) t += STEP / Math.max(0.2, (q[6] + rows[i - 1][6]) / 2); out.add(t, ...q.slice(1)); });
  return { rows: out.rows, heading: rows.at(-1)[4] };
}
/** From where it was pushed to, to the runway's holding position; and from there into the air. */
export function departure(trip, r, body, stop, heading) {
  const p = trip.go.subarray(Math.round(stop / STEP) * 3), n = p.length / 3, hold = Math.max(4, Math.min(n - 4, trip.hold - Math.round(stop / STEP) - 4)), one = new Rows(), two = new Rows(), v = speeds(p.subarray(0, (hold + 1) * 3), 0, 0);
  rolled(one, p.subarray(0, (hold + 1) * 3), v, body, 0, { first: heading });
  const q = p.subarray(hold * 3), from = one.v[one.v.length - ROW + 4], w = speeds(q, 0, 9, 9); let t = rolled(two, q, w, body, 0, { first: from }), s = trip.start + 260, speed = Math.max(6, w.at(-1)), high = 0, climb = 0; const h = Math.atan2(r.uz, r.ux), lift = 74, ground = (d) => r.y0 + (r.y1 - r.y0) * Math.min(1, Math.max(0, d / r.len));
  for (const dt = 0.5; high < 900 && t < 400;) { t += dt; speed = Math.min(88, speed + (climb ? 1.0 : 2.35) * dt); s += speed * dt; if (speed > lift) climb = Math.min(0.155, climb + 0.022 * dt * 2); high += speed * Math.sin(Math.max(0, climb - 0.03)) * dt; two.add(t, r.a[0] + r.ux * (s - body.nose), ground(s) + body.high + high, r.a[1] + r.uz * (s - body.nose), h, climb * 1.15, speed); }
  return { taxi: one.rows, off: two.rows, wheelsUp: two.v[Math.max(0, two.v.findIndex((c, i) => i % ROW === 5 && c > 0.1) - 5)] };
}

/** Where one is at time t: fills out with x y z heading pitch speed spoil; past the end it stays there. from: the last answer's place, for a quick search. */
export function at(rows, t, out) {
  const n = rows.length / ROW; let i = out.i ?? 0; if (i >= n || rows[i * ROW] > t) i = 0; while (i < n - 2 && rows[(i + 1) * ROW] <= t) i++;
  const a = i * ROW, b = Math.min(n - 1, i + 1) * ROW, k = Math.min(1, Math.max(0, (t - rows[a]) / Math.max(1e-3, rows[b] - rows[a])));
  out.i = i; out.x = rows[a + 1] + (rows[b + 1] - rows[a + 1]) * k; out.y = rows[a + 2] + (rows[b + 2] - rows[a + 2]) * k; out.z = rows[a + 3] + (rows[b + 3] - rows[a + 3]) * k; out.heading = rows[a + 4] + angle(rows[b + 4], rows[a + 4]) * k; out.pitch = rows[a + 5] + (rows[b + 5] - rows[a + 5]) * k; out.speed = rows[a + 6] + (rows[b + 6] - rows[a + 6]) * k; out.spoil = rows[a + 7];
  return out;
}
export const lasts = (rows) => rows[rows.length - ROW];
