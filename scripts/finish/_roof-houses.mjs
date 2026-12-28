/** Houses nobody lives in, for the checks of the true roofs (verify-roof-*.mjs): their simple roofs, points thrown on them as an aircraft does it, and how near a result comes to them. */
let seed = 3; export const dice = () => (seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff, about = (s) => (dice() + dice() + dice() + dice() - 2) * s * 1.73, mid = (l, q = 0.5) => { const s = [...l].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; }, off = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

/** Height and fall of a simple roof as roof.js describes it, or null beside it: written anew here, from the words of its head. */
function roofAt(q, a, b) {
  const [t, w] = q.dir ? [b, a] : [a, b]; if (t < q.from || t > q.to || w < q.near || w > q.far) return null; let y = Infinity, fall = [0, 0]; const slope = (h, along, across) => { if (h < y) { y = h; fall = q.dir ? [across, along] : [along, across]; } };
  const down = (low, run) => (run > 1e-6 ? (q.top - low) / run : 0), s0 = down(q.low[0], q.ridge - q.near), s1 = down(q.low[1], q.far - q.ridge); if (w <= q.ridge) slope(q.top - s0 * (q.ridge - w), 0, -s0); else slope(q.top - s1 * (w - q.ridge), 0, s1);
  if (q.start > q.from) { const e = down(q.low[2], q.start - q.from); slope(q.top - e * (q.start - t), -e, 0); } if (q.end < q.to) { const e = down(q.low[3], q.to - q.end); slope(q.top - e * (t - q.end), e, 0); } return { y, fall };
}
export const envelope = (roofs, a, b) => roofs.reduce((top, q) => { const r = roofAt(q, a, b); return r && !(top?.y >= r.y) ? r : top; }, null);
export const gable = (dir, a0, a1, b0, b1, low, s, hips = [0, 0]) => { const ridge = (b0 + b1) / 2, top = low + (s * (b1 - b0)) / 2, e = (top - low) / s; return { dir, from: a0, to: a1, near: b0, far: b1, ridge, top, start: a0 + (hips[0] && (top - low) / hips[0]), end: a1 - (hips[1] && (top - low) / hips[1]), low: [low, low, hips[0] ? low : top, hips[1] ? low : top], e }; };

/** Points on a house: per: a m2; turn: of its axes; at: its middle in the tile; land: its climb along x and z; ring: its outline in its own axes, drawn `skew` askew and `shift` beside it; loose: share of the land that is not called ground. */
export function throwAt({ roofs, ring, per = 4, turn = 0, at = [500, 700], land = [0, 0], sea = 240, skew = 0, shift = [0, 0], scatter = 0.03, loose = 0.2, more = () => [] }) {
  const c = Math.cos(turn), s = Math.sin(turn), place = (a, b) => [a * c - b * s, a * s + b * c], P = { x: [], y: [], z: [], kind: [], back: [] }, put = (a, b, up, kind = 1, nr = 1, of = 1) => { const [x, z] = place(a, b); P.x.push(x + at[0]); P.z.push(z + at[1]); P.y.push(sea + up); P.kind.push(kind); P.back.push(nr | (of << 3)); }, ground = (a, b) => { const [x, z] = place(a, b); return land[0] * x + land[1] * z; };
  const as = ring.map((p) => p[0]), bs = ring.map((p) => p[1]), a0 = Math.min(...as) - 8, a1 = Math.max(...as) + 8, b0 = Math.min(...bs) - 8, b1 = Math.max(...bs) + 8, tree = more(put, ground) ?? [];
  for (let k = 0, n = Math.round((a1 - a0) * (b1 - b0) * per); k < n; k++) {
    const a = a0 + dice() * (a1 - a0), b = b0 + dice() * (b1 - b0), r = envelope(roofs, a, b), T = tree.find((t) => Math.hypot(a - t[0], b - t[1]) < t[2]), up = r ? r.y : ground(a, b), seen = !T || dice() < 0.45 || T[4]; if (T) for (let q = 1, of = seen ? T[5] ?? 2 : 1; q < of || q === 1; q++) put(a, b, T[3] + about(T[4] ?? 1.2), 1, q, of); // a crown takes more than half of the pulses
    if (seen) put(a, b, up + about(scatter), r || dice() < loose ? 1 : 2, T ? T[5] ?? 2 : 1, T ? T[5] ?? 2 : 1);
  }
  const C = Math.cos(turn + skew), S = Math.sin(turn + skew); return { ...Object.fromEntries(Object.entries(P).map(([k, v]) => [k, k === 'back' || k === 'kind' ? Uint8Array.from(v) : Float32Array.from(v)])), ring: ring.map(([a, b]) => [a * C - b * S + at[0] - shift[0], a * S + b * C + at[1] - shift[1]]) };
}
/** Holds a result against what was laid down, over every 40 cm of the house: { near: share within .15 m, right: share that falls the right way, far: m of the worst fiftieth, beside: m2 of roof where none is, missing }. */
export function held(got, roofs, { turn = 0, at = [500, 700], land = [0, 0] }) {
  const over = land[0] * (got.x - at[0]) + land[1] * (got.z - at[1]); // heights are told over the land at the middle of the outline
  const c = Math.cos(turn), s = Math.sin(turn), C = Math.cos(got.turn), S = Math.sin(got.turn), d = [], falls = []; let beside = 0, missing = 0;
  for (let a = -20; a < 20; a += 0.4) for (let b = -20; b < 20; b += 0.4) {
    const x = a * c - b * s + at[0] - got.x, z = a * s + b * c + at[1] - got.z, want = envelope(roofs, a, b), have = envelope(got.roofs, x * C + z * S, z * C - x * S); if (!want || !have) { if (want) missing++; if (have) beside++; continue; }
    d.push(Math.abs(have.y + over - want.y)); if (Math.hypot(...want.fall) < 0.1) continue; const deg = ([p, q], t) => ((Math.atan2(q, p) + t) * 180) / Math.PI; falls.push(Math.hypot(...have.fall) > 0.05 && off(deg(have.fall, got.turn), deg(want.fall, turn)) < 20 ? 1 : 0);
  }
  return { near: d.filter((v) => v < 0.15).length / d.length, far: mid(d, 0.98), right: falls.length ? falls.reduce((p, q) => p + q, 0) / falls.length : 1, beside: beside * 0.16, missing: missing * 0.16 };
}

/** One house of four roofs: a hipped body, a steeper gable before it, a garage beside it one storey high, a wing behind; and its outline. */
export const HOUSE = [gable(0, -8, 8, -5, 5, 6.2, 0.65, [0.65, 1]), gable(1, 0, 7.4, 1.5, 6.5, 6.2, 1), gable(0, 7.6, 14.6, -3.4, 3.8, 3.3, 0.65, [0, 0.65]), gable(1, -10.5, -3, -7, -1, 6.2, 0.65)], RING = [[-8, -5], [-7, -5], [-7, -10.5], [-1, -10.5], [-1, -5], [8, -5], [8, -3.4], [14.6, -3.4], [14.6, 3.8], [8, 3.8], [8, 5], [6.5, 5], [6.5, 7.4], [1.5, 7.4], [1.5, 5], [-8, 5]];

const among = (a, b) => a + (b - a) * dice(), one = (...l) => l[Math.floor(dice() * l.length)];
/** Two to four simple roofs by lot, each beside or before one that stands, as a laser would tell them: [{ x, z: middle, w, d, along, hip, low: of the gutter over the land, s: slope }], z to the street. Garages lie low, entries lower. */
export function lotOf() {
  const s0 = among(0.35, 0.95), low = one(3, 3.3, 6.1), body = { x: 0, z: 0, w: among(9, 18), d: among(7, 12), hip: dice() < 0.6, low, s: s0 }, list = [body]; body.along = !body.hip || body.w >= body.d;
  for (let k = 0, m = 1 + Math.floor(dice() * 3); k < m; k++) {
    const q = one(...list), side = one(0, 1, 2, 3), w = among(3, 9), d = among(3, 9), flush = dice() < 0.5; let x, z;
    if (side % 2) { z = q.z + (side > 1 ? -1 : 1) * (q.d / 2 + d / 2 - among(-0.4, 5)); x = flush ? q.x + (one(1, -1) * (q.w - w)) / 2 : q.x + (among(-1, 1) * q.w) / 2; } else { x = q.x + (side ? -1 : 1) * (q.w / 2 + w / 2 - among(-0.4, 5)); z = flush ? q.z + (one(1, -1) * (q.d - d)) / 2 : q.z + (among(-1, 1) * q.d) / 2; }
    const hip = dice() < 0.4; list.push({ x, z, w, d, along: hip ? w >= d : dice() < 0.5, hip, low: dice() < 0.4 ? low : one(2.1, 2.3, 2.5, 2.8, 3.2, 4.2, 6.1), s: dice() < 0.6 ? s0 : among(0.35, 0.95) });
  }
  return list;
}
/** The same as roof.js gives a house that lies at [500, 700] and looks along +z: { turn, x, z, land, off, roofs }. */
export const toldOf = (list) => ({ turn: 0, x: 500, z: 700, land: [0, 0], off: [0, 0], roofs: list.map((q) => { const [a, l, b, w] = q.along ? [q.x, q.w, q.z, q.d] : [q.z, q.d, q.x, q.w]; return gable(q.along ? 0 : 1, a - l / 2, a + l / 2, b - w / 2, b + w / 2, q.low, q.s, q.hip ? [q.s, q.s] : [0, 0]); }) });
