/** Cars as one stands beside them, made from curves: body, glass, lamps, gaps of the doors, wheels.
 *
 *    node art/finish/foot/world/cars.mjs [LOOK.jpg]        (some ten seconds; LOOK: a picture of all of them, drawn by the few lines at the end)
 *
 * Writes public/finish/foot/world/cars.bin, read by lib/fly/finish/foot/world/cars.js: a head in JSON, all corners (six int16: x y z in millimetres, the normal folded into two, part x 256 + how much of the
 * sky it sees), then three numbers of corners a triangle (uint16, counted within its kind). x right, y up, the nose towards -z, the road at 0: as lib/fly/finish/land/vehicle-models.js has them, in the sizes of its VEHICLES.
 * A body is a skin over cross-sections. Whatever lies in it, a window, a lamp, the gap round a door, is cut into the skin where its line runs, so every edge is as sharp as the line and nothing lies on top.
 */
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';

export const PARTS = ['paint', 'glass', 'trim', 'head', 'tail', 'chrome', 'gap', 'sign', 'tyre', 'rim', 'inside', 'grille', 'blink', 'shield'];
const P = Object.fromEntries(PARTS.map((n, i) => [n, i]));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
/** A smooth line through points [z, value] that never overshoots (Fritsch and Carlson). */
function curve(pts) {
  const n = pts.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d[i] = (pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]);
  for (let i = 0; i < n; i++) m[i] = i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  return (z) => { if (z <= pts[0][0]) return pts[0][1]; if (z >= pts[n - 1][0]) return pts[n - 1][1]; let i = 0; while (z > pts[i + 1][0]) i++; const h = pts[i + 1][0] - pts[i][0], t = (z - pts[i][0]) / h, a = t * t * (3 - 2 * t); return pts[i][1] * (1 - a) + pts[i + 1][1] * a + h * (t * (1 - t) ** 2 * m[i] - t * t * (1 - t) * m[i + 1]); };
}
/** Below 0 inside a shape of straight edges with round corners: edges [[z0, y0], [z1, y1], ...] clockwise as one sees z to the right and y up. */
function shape(pts, r = 0.05) { const e = pts.map((a, i) => { const b = pts[(i + 1) % pts.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l, a]; }); return (z, y) => { let v = -9; for (const [nx, ny, a] of e) { const s = (z - a[0]) * nx + (y - a[1]) * ny, h = Math.max(r - Math.abs(v - s), 0) / r; v = Math.max(v, s) + h * h * r * 0.25; } return v; }; }

class Mesh {
  constructor() { this.t = []; }
  tri(a, b, c, part) { this.t.push([a, b, c, part]); }
  quad(a, b, c, d, part) { this.tri(a, b, c, part); this.tri(a, c, d, part); }
  /** Flat faces from bare points. */
  flat(pts, part) { const n = unit(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]))), v = pts.map((p) => ({ p, n })); for (let i = 2; i < v.length; i++) this.tri(v[0], v[i - 1], v[i], part); }
  /** Where f(point, normal) is below 0 the skin becomes `part` (null: it is taken away); where(vertex) leaves out what lies elsewhere. */
  cut(f, part, where = () => true, only = null) {
    const out = [], mid = (a, b, fa, fb) => { let lo = 0, hi = 1, t = fa / (fa - fb); for (let i = 0; i < 5; i++) { const p = add(a.p, sub(b.p, a.p), t), n = add(a.n, sub(b.n, a.n), t), v = f(p, n); if (v < 0 === fa < 0) lo = t; else hi = t; t = i < 2 ? (lo + hi) / 2 : (lo + hi) / 2; } return { p: add(a.p, sub(b.p, a.p), t), n: unit(add(a.n, sub(b.n, a.n), t)) }; };
    for (const q of this.t) {
      const [a, b, c, was] = q; if ((only !== null && !only.includes(was)) || ![a, b, c].every(where)) { out.push(q); continue; }
      const F = [a, b, c].map((v) => f(v.p, v.n)), inside = F.filter((v) => v < 0).length, put = (x, y, z, isIn) => { if (!isIn) out.push([x, y, z, was]); else if (part !== null) out.push([x, y, z, part]); };
      if (inside === 0 || inside === 3) { put(a, b, c, inside === 3); continue; }
      const one = inside === 1, i = F.findIndex((v) => v < 0 === one), [x, y, z] = [0, 1, 2].map((k) => [a, b, c][(i + k) % 3]), [fx, fy, fz] = [0, 1, 2].map((k) => F[(i + k) % 3]), xy = mid(x, y, fx, fy), xz = mid(x, z, fx, fz);
      put(x, xy, xz, one); put(xy, y, z, !one); put(xy, z, xz, !one);
    }
    this.t = out; return this;
  }
  /** A line `wide` metres wide along f = 0, dark: the gap between two sheets. */
  gap(f, wide, where, only = [P.paint, P.trim]) { this.cut((p, n) => f(p, n) - wide / 2, -1, where, only); this.cut((p, n) => f(p, n) + wide / 2, -2, where, [-1]); for (const q of this.t) if (q[3] === -1) q[3] = P.gap; else if (q[3] === -2) q[3] = q.was ?? P.paint; return this; }
  box([x0, y0, z0], [x1, y1, z1], part, round = 0) {
    if (!round) { const v = (x, y, z) => [x ? x1 : x0, y ? y1 : y0, z ? z1 : z0]; for (const f of [[[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]], [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]], [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]], [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]], [[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]]]) this.flat(f.map((q) => v(...q)), part); return; }
    const c = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], h = [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2], at = (i, j) => { const a = (i / 12) * 2 * Math.PI, b = (j / 6 - 0.5) * Math.PI, e = 0.45, s = (v) => Math.sign(v) * Math.abs(v) ** e, d = [s(Math.cos(b)) * s(Math.cos(a)), s(Math.sin(b)), s(Math.cos(b)) * s(Math.sin(a))]; return { p: c.map((v, k) => v + d[k] * h[k]), n: unit([d[0] / h[0], d[1] / h[1], d[2] / h[2]]) }; };
    for (let i = 0; i < 12; i++) for (let j = 0; j < 6; j++) this.quad(at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), part);
  }
}

/** One half of a cross-section at z, from under the floor over the side to the middle of the roof: corners of a soft line. s: the curves of a kind. */
function section(s, z) {
  const W = s.wide(z), lo = s.low(z), mid = s.mid(z), belt = s.belt(z), top = s.top(z), g = ss(0.05, 0.34, top - belt), wg = W - s.tuck(z), wr = mix(wg - 0.10, s.roof(z), g), edge = mix(top - 0.028, top - s.round, g);
  const c = [[0, lo + 0.01], [W * 0.8, lo], [W * 0.955, lo + 0.03], [W * 0.988, lo + 0.1], [W, mid - 0.07], [W, mid + 0.06], [W - s.tuck(z) * 0.42, belt - 0.05], [wg + 0.012, belt - 0.004], [mix(wg - 0.02, mix(wg, wr, 0.42), g), mix(belt + 0.006, mix(belt, edge, 0.42), g)], [mix(wg - 0.05, mix(wg, wr, 0.88), g), mix(edge - 0.004, mix(belt, edge, 0.88), g)], [mix(wg - 0.12, wr - 0.035, g), mix(edge + 0.006, top - 0.022, g)], [wr * 0.62, top - 0.006], [0, top]];
  let q = c; for (let i = 0; i < 2; i++) { const o = [q[0]]; for (let j = 0; j < q.length - 1; j++) { const a = q[j], b = q[j + 1]; if (j) o.push([mix(a[0], b[0], 0.25), mix(a[1], b[1], 0.25)]); if (j < q.length - 2) o.push([mix(a[0], b[0], 0.75), mix(a[1], b[1], 0.75)]); } o.push(q.at(-1)); q = o; } return q;
}
/** The skin of both halves, with the normals of the smooth surface. */
function skin(s, m) {
  const L = s.long, zs = []; for (const [a, b, n] of s.steps) for (let i = 0; i < n; i++) zs.push(mix(a, b, i / n)); zs.push(L);
  let rows = zs.map((z) => section(s, z));
  { // of the corners of a section those stay that turn the line somewhere along the car
    const M = rows[0].length, bends = Array.from({ length: M }, (_, j) => (j === 0 || j === M - 1 ? 9 : Math.max(...rows.map((r) => { const a = Math.atan2(r[j][1] - r[j - 1][1], r[j][0] - r[j - 1][0]), b = Math.atan2(r[j + 1][1] - r[j][1], r[j + 1][0] - r[j][0]); return Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) * Math.min(1, Math.hypot(r[j + 1][0] - r[j - 1][0], r[j + 1][1] - r[j - 1][1]) / 0.05); })))), order = bends.map((v, j) => [v, j]).sort((a, b) => b[0] - a[0]).slice(0, KEEP).map(([, j]) => j), keep = new Set(order); for (let j = 0; j < M - 1; j++) if (!keep.has(j) && !keep.has(j + 1) && !keep.has(j - 1)) keep.add(j); rows = rows.map((r) => r.filter((_, j) => keep.has(j)));
  }
  const N = rows[0].length, at = (i, j) => { const i0 = clamp(i, 0, zs.length - 1), j0 = clamp(j, 0, N - 1); return [rows[i0][j0][0], rows[i0][j0][1], zs[i0] - L / 2]; };
  const v = rows.map((r, i) => r.map((_, j) => { const u = sub(at(i + 1, j), at(i - 1, j)), w = j === 0 ? [1, 0, 0] : j === N - 1 ? [-1, 0, 0] : sub(at(i, j + 1), at(i, j - 1)); return { p: at(i, j), n: unit(cross(w, u)) }; })), flip = (q) => ({ p: [-q.p[0], q.p[1], q.p[2]], n: [-q.n[0], q.n[1], q.n[2]] });
  for (let i = 0; i < zs.length - 1; i++) for (let j = 0; j < N - 1; j++) { const [a, b, c, d] = [v[i][j], v[i][j + 1], v[i + 1][j + 1], v[i + 1][j]], part = j < 3 ? P.trim : P.paint; m.quad(a, b, c, d, part); m.quad(flip(d), flip(c), flip(b), flip(a), part); }
  for (const [i, dir] of [[0, 1], [zs.length - 1, -1]]) { const z = zs[i] - L / 2, n = [0, 0, -dir], ring = [...v[i].map((q) => q.p), ...v[i].slice(1, -1).reverse().map((q) => [-q.p[0], q.p[1], q.p[2]])], mid = [0, (s.low(zs[i]) + s.top(zs[i])) / 2, z]; for (let k = 0; k < ring.length; k++) for (let c = 0; c < 7; c++) { const at_ = (q, t) => ({ p: add(mid, sub(ring[q % ring.length], mid), t / 7), n: unit(add(n, unit([ring[q % ring.length][0], 0, 0]), 0.35 * (t / 7) ** 4)) }), q = [at_(k, c), at_(k + 1, c), at_(k + 1, c + 1), at_(k, c + 1)]; if (c) m.quad(...(dir > 0 ? q : q.reverse()), P.paint); else m.tri(...(dir > 0 ? [q[0], q[2], q[3]] : [q[0], q[3], q[2]]), P.paint); } }
}
/** How far out the side stands at z and y. */
function sideAt(s, z, y) { const r = section(s, clamp(z, 0, s.long)); let best = 0; for (let j = 0; j < r.length - 1; j++) { const [a, b] = [r[j], r[j + 1]]; if ((a[1] - y) * (b[1] - y) <= 0 && Math.abs(b[1] - a[1]) > 1e-6) best = Math.max(best, mix(a[0], b[0], (y - a[1]) / (b[1] - a[1]))); } return best; }

const SEG = 26, KEEP = 25; // of a wheel; corners of a section
/** A wheel at x (its outer face), z: tyre with shoulders and a rounded tread, a rim with spokes, the drum behind it. */
function wheel(m, side, x, z, r, wide, look) {
  const ri = r * look.rim, tyre = [[0, ri], [0.012, ri + 0.012], [0.016, mix(ri, r, 0.55)], [0.006, r * 0.955], [-0.018, r * 0.992], [-wide / 2, r], [-wide + 0.018, r * 0.992], [-wide, r * 0.95], [-wide, ri]], n = SEG, dir = (a) => [Math.cos(a), Math.sin(a)];
  const lathe = (prof, part, seg = n) => { const nor = prof.map((_, i) => { const a = prof[Math.max(0, i - 1)], b = prof[Math.min(prof.length - 1, i + 1)], d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d) || 1; return [-d[1] / l * -1, d[0] / l * -1]; }), v = (i, k) => { const [c, s] = dir((k / seg) * 2 * Math.PI), [px, pr] = prof[i], [nx, nr] = nor[i]; return { p: [side * (x + px), r + s * pr, z + c * pr], n: unit([side * nx, s * nr, c * nr]) }; }; for (let i = 0; i < prof.length - 1; i++) for (let k = 0; k < seg; k++) { const q = [v(i, k), v(i, k + 1), v(i + 1, k + 1), v(i + 1, k)]; if (side < 0) q.reverse(); m.quad(...q, part); } };
  lathe(tyre, P.tyre); lathe([[0.002, ri + 0.004], [0.004, ri - 0.012], [-0.03, ri - 0.024], [-wide * 0.75, ri - 0.03]], P.rim); // the lip and the well of the rim
  const back = -look.deep; { const v = (k, q) => { const [c, s] = dir((k / 20) * 2 * Math.PI); return { p: [side * (x + back - 0.055), r + s * q, z + c * q], n: [side, 0, 0] }; }; for (let k = 0; k < 20; k++) { const q = [v(k, ri * 0.72), v(k, ri * 0.25), v(k + 1, ri * 0.25), v(k + 1, ri * 0.72)]; if (side < 0) q.reverse(); m.quad(...q, P.chrome); const w = [v(k, ri - 0.02), v(k, ri * 0.72), v(k + 1, ri * 0.72), v(k + 1, ri - 0.02)]; if (side < 0) w.reverse(); m.quad(...w, P.gap); } }
  for (let i = 0; i < look.spokes; i++) for (const twin of look.twin ? [-1, 1] : [0]) { // spokes, wider at the hub, their edges bent back
    const a = ((i + 0.25) / look.spokes) * 2 * Math.PI, at = (q, off, px) => { const c = Math.cos(a), s = Math.sin(a), t = off + twin * look.twin * (q / ri) ** 1.5; return [side * (x + px), r + s * q + c * t, z + c * q - s * t]; }, w0 = look.thick * 1.25, w1 = look.thick * (look.twin ? 0.7 : 0.95), e = ri - 0.014, h = ri * 0.2, f0 = back + 0.02, f1 = -0.012, face = [at(h, -w0, f0), at(h, w0, f0), at(e, w1, f1), at(e, -w1, f1)], rim = [at(h, -w0 - 0.012, f0 - 0.034), at(h, w0 + 0.012, f0 - 0.034), at(e, w1 + 0.008, f1 - 0.034), at(e, -w1 - 0.008, f1 - 0.034)];
    const put = (q) => { if (side < 0) q.reverse(); m.flat(q, P.rim); }; put([face[0], face[1], face[2], face[3]]); put([face[1], rim[1], rim[2], face[2]]); put([rim[0], face[0], face[3], rim[3]]);
  }
  { const hub = [[back + 0.03, 0.001], [back + 0.028, ri * 0.13], [back + 0.012, ri * 0.24], [back - 0.05, ri * 0.27]]; lathe(hub.slice().reverse(), P.rim, 16); }
}

function build(k) {
  const s = k.curves, m = new Mesh(), L = s.long, H = L / 2, zOf = (p) => p[2] + H, side = (v) => Math.abs(v.n[0]) > 0.45, front = (v) => zOf(v.p) < 0.75, rear = (v) => zOf(v.p) > L - 0.75;
  skin(s, m); const count = (n) => process.env.COUNT && console.log(n, m.t.length); count('skin');
  const r = k.wheel.r, Ra = r + k.arch, axles = k.axles, archAt = (p) => Math.min(...axles.map((z) => Math.hypot(zOf(p) - z, p[1] - r))) - Ra;
  if (k.clad) { m.cut((p) => p[1] - (0.30 + k.clad), P.trim, side, [P.paint]); m.cut((p) => archAt(p) - 0.055, P.trim, side, [P.paint]); m.cut((p) => p[1] - 0.47, P.trim, (v) => front(v) || rear(v), [P.paint]); }
  m.cut((p) => archAt(p), null, (v) => Math.abs(v.p[0]) > 0.42 && v.p[1] < r + Ra + 0.1);
  count('wells'); // ---- glass, first its black frame, then the pane in it
  const frame = 0.028; for (const w of k.windows) { const f = shape(w, 0.07); m.cut((p) => f(zOf(p), p[1]) - frame, P.gap, side, [P.paint]); m.cut((p) => f(zOf(p), p[1]), P.glass, side, [P.gap]); for (const [z, wide, lean] of k.posts) m.cut((p) => Math.abs(zOf(p) - z - lean * (p[1] - 1)) - wide / 2, P.gap, side, [P.glass]); }
  const over = (v) => v.n[1] > 0.12 && Math.abs(v.n[0]) < 0.75;
  for (const [z0, z1, w0, w1, part = P.shield] of k.screens) { const f = shape([[-w0, z0], [-w1, z1], [w1, z1], [w0, z0]], 0.09); m.cut((p) => f(p[0], zOf(p)) - 0.03, P.gap, over, [P.paint]); m.cut((p) => f(p[0], zOf(p)), part, over, [P.gap]); }
  count('glass'); // ---- lamps, grille and what is black at both ends
  const ends = { front, rear, any: () => true };
  for (const [name, where, pts, round = 0.03, part = P[name]] of k.marks) { const f = shape(pts, round), use = ends[where]; if (/head|tail/.test(name)) m.cut((p) => f(Math.abs(p[0]), p[1]) - 0.011, P.gap, use, [P.paint, P.trim, P.grille]); m.cut((p) => f(Math.abs(p[0]), p[1]), part, use, name === 'grille' || name === 'trim' ? [P.paint, P.trim] : [P.paint, P.trim, P.grille, P.gap]); }
  if (k.strip) { const [part, where, y, high] = k.strip; m.cut((p) => Math.abs(p[1] - y) - high / 2, P[part], ends[where], [P.paint]); }
  count('lamps'); // ---- the gaps of doors, bonnet and boot
  for (const [pts, wide = 0.007] of k.doors) { const f = shape(pts, 0.05); m.gap((p) => f(zOf(p), p[1]), wide, side); }
  for (const [z, w] of k.lids) m.gap((p) => zOf(p) - z - w * p[0] * p[0], 0.007, (v) => v.n[1] > 0.35 && v.p[1] > 0.6);
  for (const [x0, x1, z0, z1] of k.seams) m.gap((p) => Math.abs(p[0]) - mix(x0, x1, clamp((zOf(p) - z0) / (z1 - z0), 0, 1)), 0.007, (v) => v.n[1] > 0.3 && zOf(v.p) > z0 && zOf(v.p) < z1);
  count('gaps'); // ---- the wells of the wheels: a lip that goes in, a dark barrel behind it
  for (const z of axles) for (const d of [-1, 1]) { const n = 26, at = (i, dx, q) => { const a = -0.42 + (i / n) * (Math.PI + 0.84), y = r + Math.sin(a) * q, zz = z + Math.cos(a) * q; return { a, p: [d * (sideAt(s, z + Math.cos(a) * Ra, Math.max(s.low(z) + 0.02, r + Math.sin(a) * Ra)) + dx), y, zz - H] }; }; for (let i = 0; i < n; i++) for (const [x0, q0, x1, q1, part] of [[0, Ra, -0.028, Ra - 0.006, k.clad ? P.trim : P.paint], [-0.028, Ra - 0.006, -0.36, Ra + 0.02, P.gap]]) { const c = [at(i, x0, q0), at(i + 1, x0, q0), at(i + 1, x1, q1), at(i, x1, q1)].map((v) => ({ p: v.p, n: unit([0, -Math.sin(v.a), -Math.cos(v.a)]) })); if (c.some((v) => v.p[1] < s.low(z) - 0.02)) continue; if (d > 0) c.reverse(); m.quad(...c, part); } }
  for (const z of axles) for (const d of [-1, 1]) wheel(m, d, sideAt(s, z, r + 0.02) + k.wheel.out, z - H, r, k.wheel.wide, k.wheel);
  count('wheels'); // ---- small things: mirrors, handles, plates, wipers, rails
  for (const d of [-1, 1]) { const [mz, my] = k.mirror, x = sideAt(s, mz, my) - 0.02; m.box([d > 0 ? x : -x - 0.24, my + 0.02, mz - H - 0.06], [d > 0 ? x + 0.24 : -x, my + 0.02 + k.mirrorHigh, mz - H + 0.07], P.paint, 1); m.flat((() => { const a = d * (x + 0.045), b = d * (x + 0.225), z = mz - H + 0.072, y0 = my + 0.04, y1 = my + k.mirrorHigh; const q = [[a, y0, z], [b, y0, z], [b, y1, z], [a, y1, z]]; return d > 0 ? q : q.reverse(); })(), P.shield); for (const [z, y] of k.handles) { const h = sideAt(s, z, y); m.box([d > 0 ? h - 0.004 : -h - 0.022, y - 0.014, z - H - 0.085], [d > 0 ? h + 0.022 : -h + 0.004, y + 0.014, z - H + 0.085], P.paint, 1); } if (k.rails) { const [z0, z1] = k.rails, x1 = (z) => s.roof(z) - 0.09; for (let i = 0; i < 6; i++) { const a = mix(z0, z1, i / 6), b = mix(z0, z1, (i + 1) / 6), ya = s.top(a) + 0.035 * Math.min(1, i, 6 - i) , yb = s.top(b) + 0.035 * Math.min(1, i + 1, 5 - i); const xa = d * x1(a), xb = d * x1(b), w = d * 0.018; m.flat(d > 0 ? [[xa + w, ya - 0.05, a - H], [xa + w, ya, a - H], [xb + w, yb, b - H], [xb + w, yb - 0.05, b - H]] : [[xb + w, yb - 0.05, b - H], [xb + w, yb, b - H], [xa + w, ya, a - H], [xa + w, ya - 0.05, a - H]], P.trim); const top = [[xa - w, ya, a - H], [xb - w, yb, b - H], [xb + w, yb, b - H], [xa + w, ya, a - H]]; m.flat(d > 0 ? top : top.reverse(), P.trim); } } }
  { const [fy, ry] = k.plates, zf = s.nose(fy), zr = s.stern(ry); m.box([-0.155, fy - 0.078, zf - H - 0.016], [0.155, fy + 0.078, zf - H + 0.02], P.sign); m.box([-0.155, ry - 0.078, zr - H - 0.02], [0.155, ry + 0.078, zr - H + 0.016], P.sign); }
  if (k.bed) { // the open bed of a pickup: the lid of the skin goes, walls and a floor stand in it
    const [z0, z1, w, floor] = k.bed, f = shape([[-w, z0], [-w, z1], [w, z1], [w, z0]], 0.06); m.cut((p) => f(p[0], zOf(p)), null, (v) => v.n[1] > 0.5 && v.p[1] > 0.95 && zOf(v.p) > z0 - 0.3); const y = s.top((z0 + z1) / 2) - 0.012, a = z0 - H, b = z1 - H;
    m.flat([[-w, floor, a], [-w, floor, b], [w, floor, b], [w, floor, a]], P.trim); m.flat([[-w, y, a], [-w, y, b], [-w, floor, b], [-w, floor, a]], P.inside); m.flat([[w, floor, a], [w, floor, b], [w, y, b], [w, y, a]], P.inside); m.flat([[w, y, a], [-w, y, a], [-w, floor, a], [w, floor, a]], P.inside); m.flat([[w, floor, b], [-w, floor, b], [-w, y, b], [w, y, b]], P.inside);
  }
  // ---- the floor, so that nobody looks through
  m.box([-0.62, s.low(H) + 0.02, -H + 0.5], [0.62, s.low(H) + 0.1, H - 0.5], P.gap);
  // What hangs under it, a frame, two axles, the silencer or the spare wheel, and a liner before and behind each wheel: a low sun neither shines through the hollow sides nor over the whole road under it.
  { const { r } = k.wheel, low = s.low(H), hang = Math.max(0.15, low - 0.06), [front, rear] = k.axles; m.box([-0.50, hang, front - H - 0.35], [0.50, low + 0.05, H - 0.28], P.gap);
    for (const z of k.axles) { m.box([-0.74, r - 0.06, z - H - 0.06], [0.74, r + 0.06, z - H + 0.06], P.gap); for (const way of [-1, 1]) for (const side of [-1, 1]) { const at = z + way * (r + (k.arch ?? 0.05) + 0.03), y = 2 * r + 0.12, wide = Math.min(sideAt(s, at, low + 0.12), sideAt(s, at, y)) - 0.03; m.box([side < 0 ? -wide : 0.5, s.low(at) + 0.01, at - H - 0.01], [side < 0 ? -0.5 : wide, y, at - H + 0.01], P.gap); } }
    m.box([-0.40, hang + 0.01, rear - H + r + 0.12], [0.40, low + 0.12, Math.min(rear - H + r + 0.62, H - 0.20)], P.gap); }
  return m;
}

/** Where the nose or the tail stands at a height. */
const endsOf = (c) => { c.nose = (y) => { for (let z = 0; z < 0.8; z += 0.004) { if (c.top(z) > y && c.low(z) < y) return z; } return 0; }; c.stern = (y) => { for (let z = c.long; z > c.long - 0.8; z -= 0.004) { if (c.top(z) > y && c.low(z) < y) return z; } return c.long; }; return c; };
const ring = (L, more = 1) => [[0, 0.06, 5], [0.06, 0.3, 6 * more], [0.3, 0.75, 6], [0.75, 1.9, 12], [1.9, L - 1.9, 6], [L - 1.9, L - 0.75, 12], [L - 0.75, L - 0.3, 6], [L - 0.3, L - 0.06, 6 * more], [L - 0.06, L, 5]];
const body = (long, o) => endsOf({ long, steps: ring(long), round: 0.075, ...Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Array.isArray(v) ? curve(v) : v])) });

/** The kinds, in the order cars.js knows them by. */
export const KINDS = {
  sedan: { of: 'car', wheel: { r: 0.335, wide: 0.225, rim: 0.70, out: -0.012, deep: 0.03, spokes: 5, twin: 0.034, thick: 0.017 }, arch: 0.05, axles: [0.93, 3.72], mirror: [1.62, 0.955], mirrorHigh: 0.13, handles: [[2.13, 0.80], [3.08, 0.825]], plates: [0.42, 0.72], posts: [[2.42, 0.085, -0.03]],
    curves: body(4.6, { low: [[0, 0.33], [0.1, 0.24], [0.5, 0.19], [1.3, 0.175], [3.4, 0.18], [4.1, 0.22], [4.5, 0.29], [4.6, 0.36]], wide: [[0, 0.56], [0.06, 0.71], [0.18, 0.82], [0.42, 0.89], [0.93, 0.918], [2.3, 0.92], [3.72, 0.918], [4.2, 0.885], [4.42, 0.84], [4.54, 0.77], [4.6, 0.64]], mid: [[0, 0.5], [0.6, 0.53], [2.3, 0.54], [4, 0.6], [4.6, 0.62]], belt: [[0, 0.60], [0.12, 0.655], [0.5, 0.745], [1.1, 0.86], [1.7, 0.90], [2.6, 0.925], [3.5, 0.955], [4.1, 0.965], [4.45, 0.945], [4.56, 0.90], [4.6, 0.83]],
      top: [[0, 0.615], [0.05, 0.665], [0.16, 0.715], [0.4, 0.785], [0.8, 0.865], [1.16, 0.925], [1.30, 0.99], [1.55, 1.135], [1.85, 1.30], [2.08, 1.395], [2.35, 1.44], [2.7, 1.45], [3.0, 1.43], [3.3, 1.355], [3.6, 1.225], [3.86, 1.09], [4.02, 1.03], [4.2, 1.02], [4.42, 1.01], [4.52, 0.98], [4.57, 0.93], [4.6, 0.85]], tuck: [[0, 0.03], [0.6, 0.05], [1.5, 0.075], [3.6, 0.075], [4.3, 0.05], [4.6, 0.03]], roof: [[1.2, 0.70], [1.9, 0.60], [2.5, 0.605], [3.2, 0.585], [3.9, 0.66]] }),
    windows: [[[1.60, 0.965], [2.08, 1.33], [2.75, 1.372], [3.18, 1.315], [3.62, 1.09], [3.54, 0.995]]], screens: [[1.30, 1.98, 0.70, 0.565], [3.24, 3.90, 0.54, 0.60]],
    marks: [['grille', 'front', [[-0.5, 0.36], [-0.5, 0.56], [0.40, 0.57], [0.44, 0.44], [0.34, 0.35]]], ['head', 'front', [[0.50, 0.585], [0.47, 0.655], [0.93, 0.735], [0.95, 0.665], [0.72, 0.60]]], ['trim', 'front', [[-0.8, 0.22], [-0.8, 0.31], [0.68, 0.31], [0.74, 0.25]]], ['blink', 'front', [[0.66, 0.36], [0.66, 0.42], [0.80, 0.42], [0.80, 0.36]], 0.015], ['tail', 'rear', [[0.42, 0.79], [0.44, 0.875], [0.95, 0.90], [0.95, 0.79], [0.70, 0.765]]], ['trim', 'rear', [[-0.7, 0.24], [-0.7, 0.40], [0.62, 0.40], [0.70, 0.28]]]],
    doors: [[[[1.40, 0.24], [1.36, 0.60], [1.46, 0.90], [2.43, 0.94], [2.46, 0.24]]], [[[2.46, 0.24], [2.43, 0.94], [3.52, 0.97], [3.47, 0.66], [3.27, 0.42], [3.18, 0.24]]]], lids: [[0.13, 0.12], [1.15, 0.13], [4.03, -0.1]], seams: [[0.70, 0.74, 0.2, 1.16], [0.62, 0.66, 4.05, 4.5]] },
  crossover: { of: 'suv', clad: 0.09, wheel: { r: 0.37, wide: 0.235, rim: 0.69, out: -0.008, deep: 0.035, spokes: 10, twin: 0, thick: 0.02 }, arch: 0.055, axles: [0.93, 3.68], mirror: [1.60, 1.115], mirrorHigh: 0.16, handles: [[2.15, 0.96], [3.10, 0.975]], plates: [0.50, 0.86], posts: [[2.42, 0.09, -0.02], [3.52, 0.10, 0.10]], rails: [2.0, 4.15],
    curves: body(4.9, { low: [[0, 0.40], [0.1, 0.30], [0.5, 0.24], [1.3, 0.225], [3.5, 0.23], [4.3, 0.28], [4.8, 0.36], [4.9, 0.44]], wide: [[0, 0.60], [0.06, 0.75], [0.18, 0.86], [0.42, 0.935], [0.93, 0.965], [2.4, 0.972], [3.9, 0.965], [4.5, 0.925], [4.74, 0.87], [4.85, 0.80], [4.9, 0.68]], mid: [[0, 0.62], [0.6, 0.66], [2.4, 0.66], [4.9, 0.74]], belt: [[0, 0.80], [0.12, 0.87], [0.5, 0.955], [1.1, 1.025], [1.7, 1.065], [2.6, 1.085], [3.8, 1.115], [4.5, 1.125], [4.8, 1.09], [4.9, 0.98]],
      top: [[0, 0.82], [0.04, 0.885], [0.14, 0.95], [0.4, 1.01], [0.85, 1.06], [1.16, 1.10], [1.30, 1.17], [1.55, 1.33], [1.8, 1.49], [2.02, 1.60], [2.3, 1.66], [2.8, 1.69], [3.4, 1.68], [4.0, 1.63], [4.35, 1.565], [4.52, 1.45], [4.68, 1.25], [4.8, 1.12], [4.87, 1.05], [4.9, 0.99]], tuck: [[0, 0.03], [0.6, 0.05], [1.5, 0.08], [4.2, 0.08], [4.9, 0.03]], roof: [[1.2, 0.74], [1.95, 0.635], [2.6, 0.645], [3.8, 0.625], [4.4, 0.62], [4.7, 0.70]] }),
    windows: [[[1.62, 1.13], [2.02, 1.50], [2.7, 1.585], [3.6, 1.575], [4.28, 1.50], [4.44, 1.24], [4.36, 1.175]]], screens: [[1.29, 1.93, 0.74, 0.60], [4.40, 4.72, 0.56, 0.66]],
    marks: [['grille', 'front', [[-0.5, 0.62], [-0.5, 0.86], [0.44, 0.86], [0.50, 0.74], [0.40, 0.61]]], ['head', 'front', [[0.54, 0.78], [0.52, 0.865], [0.97, 0.965], [0.99, 0.87], [0.76, 0.79]]], ['blink', 'front', [[0.70, 0.50], [0.70, 0.58], [0.86, 0.58], [0.86, 0.50]], 0.02], ['tail', 'rear', [[0.56, 0.90], [0.56, 1.0], [0.64, 1.09], [1.0, 1.12], [1.0, 0.92]]], ['blink', 'rear', [[0.68, 0.50], [0.68, 0.55], [0.86, 0.55], [0.86, 0.50]], 0.015]],
    doors: [[[[1.42, 0.40], [1.38, 0.75], [1.46, 1.06], [2.43, 1.10], [2.46, 0.40]]], [[[2.46, 0.40], [2.43, 1.10], [3.54, 1.125], [3.50, 0.80], [3.30, 0.55], [3.20, 0.40]]]], lids: [[0.12, 0.12], [1.15, 0.12]], seams: [[0.76, 0.80, 0.18, 1.16]] },
  cargo: { of: 'van', wheel: { r: 0.35, wide: 0.225, rim: 0.62, out: -0.05, deep: 0.05, spokes: 8, twin: 0, thick: 0.03 }, arch: 0.06, axles: [1.0, 4.6], mirror: [1.32, 1.36], mirrorHigh: 0.34, handles: [[2.0, 1.05], [2.45, 1.06]], plates: [0.52, 0.98], posts: [],
    curves: body(5.7, { low: [[0, 0.40], [0.1, 0.31], [0.5, 0.27], [2, 0.26], [4.8, 0.28], [5.6, 0.36], [5.7, 0.44]], wide: [[0, 0.68], [0.05, 0.82], [0.16, 0.91], [0.4, 0.975], [0.9, 1.0], [2.6, 1.005], [5.1, 1.0], [5.6, 0.975], [5.67, 0.95], [5.7, 0.90]], mid: [[0, 0.7], [1, 0.72], [5.7, 0.8]], belt: [[0, 0.98], [0.15, 1.06], [0.6, 1.15], [1.1, 1.22], [2, 1.28], [5.7, 1.30]],
      top: [[0, 1.0], [0.04, 1.07], [0.14, 1.14], [0.45, 1.23], [0.72, 1.33], [0.85, 1.42], [1.15, 1.72], [1.45, 2.02], [1.65, 2.2], [1.95, 2.36], [2.4, 2.45], [3.4, 2.5], [4.8, 2.49], [5.55, 2.45], [5.65, 2.41], [5.7, 2.32]], tuck: [[0, 0.03], [0.8, 0.05], [2, 0.045], [5.7, 0.04]], roof: [[0.9, 0.84], [1.6, 0.80], [2.4, 0.86], [5.5, 0.87], [5.7, 0.84]] }),
    windows: [[[1.02, 1.30], [1.42, 1.80], [1.98, 1.92], [2.06, 1.30]]], screens: [[0.80, 1.52, 0.84, 0.74]],
    marks: [['grille', 'front', [[-0.5, 0.66], [-0.5, 0.92], [0.46, 0.92], [0.50, 0.66]]], ['head', 'front', [[0.60, 0.80], [0.58, 1.02], [0.95, 1.10], [1.02, 0.84]]], ['trim', 'front', [[-0.9, 0.30], [-0.9, 0.60], [1.1, 0.60], [1.1, 0.30]]], ['tail', 'rear', [[0.86, 0.95], [0.86, 1.45], [1.05, 1.45], [1.05, 0.95]], 0.02], ['trim', 'rear', [[-0.9, 0.30], [-0.9, 0.58], [1.1, 0.58], [1.1, 0.30]]]],
    doors: [[[[1.46, 0.38], [1.36, 0.95], [0.96, 1.24], [1.44, 1.98], [2.16, 2.06], [2.18, 0.38]]], [[[2.24, 0.38], [2.22, 2.14], [3.55, 2.20], [3.55, 0.38]]]], lids: [[0.16, 0.1], [0.78, 0.1]], seams: [] },
  pickup: { of: 'pickup', wheel: { r: 0.40, wide: 0.265, rim: 0.62, out: -0.01, deep: 0.04, spokes: 6, twin: 0, thick: 0.034 }, arch: 0.07, axles: [0.98, 4.62], mirror: [1.86, 1.22], mirrorHigh: 0.22, handles: [[2.42, 1.06], [3.32, 1.07]], plates: [0.62, 0.68], posts: [[2.62, 0.09, -0.02]], bed: [4.02, 5.66, 0.80, 0.86],
    curves: body(5.8, { low: [[0, 0.46], [0.1, 0.38], [0.5, 0.33], [1.5, 0.31], [4, 0.32], [5.3, 0.38], [5.7, 0.46], [5.8, 0.52]], wide: [[0, 0.80], [0.05, 0.89], [0.15, 0.945], [0.4, 0.985], [0.98, 1.005], [3, 1.005], [5.0, 1.0], [5.6, 0.985], [5.76, 0.96], [5.8, 0.93]], mid: [[0, 0.76], [1, 0.78], [5.8, 0.8]], belt: [[0, 1.02], [0.1, 1.08], [0.5, 1.135], [1.4, 1.165], [2.4, 1.18], [3.8, 1.19], [5.8, 1.19]],
      top: [[0, 1.04], [0.03, 1.10], [0.12, 1.15], [0.45, 1.19], [1.1, 1.215], [1.46, 1.24], [1.60, 1.31], [1.85, 1.48], [2.08, 1.66], [2.3, 1.80], [2.6, 1.875], [3.1, 1.895], [3.6, 1.875], [3.78, 1.82], [3.88, 1.6], [3.95, 1.32], [3.99, 1.235], [4.1, 1.215], [5.0, 1.215], [5.72, 1.215], [5.78, 1.19], [5.8, 1.13]], tuck: [[0, 0.03], [1.5, 0.06], [3.8, 0.07], [4.1, 0.045], [5.8, 0.035]], roof: [[1.5, 0.80], [2.2, 0.68], [3.0, 0.70], [3.7, 0.69], [3.95, 0.85]] }),
    windows: [[[1.88, 1.235], [2.26, 1.68], [2.7, 1.775], [3.52, 1.775], [3.66, 1.71], [3.68, 1.245]]], screens: [[1.60, 2.22, 0.80, 0.65], [3.80, 3.95, 0.60, 0.68]],
    marks: [['grille', 'front', [[-0.6, 0.72], [-0.6, 1.04], [0.58, 1.04], [0.62, 0.90], [0.56, 0.72]]], ['chrome', 'front', [[-0.9, 0.48], [-0.9, 0.64], [1.1, 0.64], [1.1, 0.48]]], ['head', 'front', [[0.66, 0.84], [0.65, 1.055], [1.02, 1.075], [1.02, 0.86]]], ['tail', 'rear', [[0.83, 0.86], [0.83, 1.13], [1.05, 1.13], [1.05, 0.86]], 0.02], ['chrome', 'rear', [[-0.9, 0.50], [-0.9, 0.66], [1.1, 0.66], [1.1, 0.50]]]],
    doors: [[[[1.70, 0.42], [1.66, 0.80], [1.72, 1.17], [2.62, 1.20], [2.66, 0.42]]], [[[2.66, 0.42], [2.62, 1.20], [3.72, 1.21], [3.70, 0.42]]], [[[3.84, 0.30], [3.84, 1.4], [3.86, 1.4], [3.86, 0.30]], 0.012]], lids: [[0.10, 0.06], [1.44, 0.08]], seams: [[0.84, 0.86, 0.14, 1.44]] },
};

// ---- how much of the sky every corner sees, the road under it known: rays against a grid of triangles --------------------------------------
function shade(m) {
  const T = m.t, C = 0.16, grid = new Map(), key = (x, y, z) => (x + 64) * 16384 + (y + 64) * 128 + z + 64; let ys = 0;
  T.forEach((q, i) => { const lo = [0, 1, 2].map((k) => Math.floor(Math.min(q[0].p[k], q[1].p[k], q[2].p[k]) / C)), hi = [0, 1, 2].map((k) => Math.floor(Math.max(q[0].p[k], q[1].p[k], q[2].p[k]) / C)); for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const k = key(x, y, z); (grid.get(k) ?? grid.set(k, []).get(k)).push(i); } });
  const hit = (o, d, far) => { const seen = new Set(); for (let t = 0.004; t < far; t += C * 0.5) { const c = add(o, d, t), list = grid.get(key(Math.floor(c[0] / C), Math.floor(c[1] / C), Math.floor(c[2] / C))); if (!list) continue; for (const i of list) { if (seen.has(i)) continue; seen.add(i); const [a, b, e] = T[i], u = sub(b.p, a.p), v = sub(e.p, a.p), h = cross(d, v), det = dot(u, h); if (Math.abs(det) < 1e-9) continue; const s = sub(o, a.p), x = dot(s, h) / det; if (x < 0 || x > 1) continue; const q = cross(s, u), y = dot(d, q) / det; if (y < 0 || x + y > 1) continue; const at = dot(v, q) / det; if (at > 0.006 && at < far) return true; } } return false; };
  const DIRS = Array.from({ length: 40 }, (_, i) => { const z = 1 - (2 * (i + 0.5)) / 40, a = i * 2.39996, r = Math.sqrt(1 - z * z); return [r * Math.cos(a), z, r * Math.sin(a)]; }), known = new Map();
  for (const q of T) for (let i = 0; i < 3; i++) { const v = q[i], id = [...v.p, ...v.n].map((x) => Math.round(x * 200)).join(); let s = known.get(id); if (s === undefined) { let sum = 0, all = 0; const o = add(v.p, v.n, 0.006); for (const d of DIRS) { const c = dot(d, v.n); if (c <= 0.02) continue; all += c; if (d[1] < 0) { const down = -v.p[1] / d[1]; if (hit(o, d, Math.min(1.6, down))) continue; const under = Math.abs(o[0] + d[0] * down) < 0.9 && Math.abs(o[2] + d[2] * down) < 2.2; sum += c * (under ? 0.05 : 0.55); } else if (!hit(o, d, 1.6)) sum += c; } s = all ? sum / all : 1; known.set(id, s); ys++; } v.s = s; }
  return ys;
}

const WANT = 90000; // corners a kind at most
export function make(name) { const k = KINDS[name], m = build(k); m.t = m.t.filter(([a, b, c]) => Math.hypot(...cross(sub(b.p, a.p), sub(c.p, a.p))) > 1e-7); if (m.t.length * 3 > WANT) throw Error(`${name}: ${m.t.length} triangles`); return m; }
function pack(all) {
  const names = Object.keys(all), corners = [], index = [], kinds = [];
  for (const n of names) {
    const known = new Map(), first = corners.length / 6, from = index.length;
    for (const [a, b, c, part] of all[n].t) for (const v of [a, b, c]) {
      const s = Math.abs(v.n[0]) + Math.abs(v.n[1]) + Math.abs(v.n[2]); let x = v.n[0] / s, y = v.n[2] / s; if (v.n[1] < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)];
      const q = [...v.p.map((p) => Math.round(p * 1000)), Math.round(x * 2040) * 16, Math.round(y * 2040) * 16, part * 256 + Math.round(clamp(v.s ?? 1, 0, 1) * 51) * 5], id = q.join(); let i = known.get(id); if (i === undefined) { i = corners.length / 6 - first; known.set(id, i); corners.push(...q); } index.push(i);
    }
    const k = KINDS[n], c = k.curves; if (known.size > 65535) throw Error('too many corners'); kinds.push({ name: n, of: k.of, corner: first, corners: known.size, first: from, count: index.length - from, axles: k.axles.map((z) => +(z - c.long / 2).toFixed(4)), r: k.wheel.r, out: +sideAt(c, k.axles[0], k.wheel.r).toFixed(3), belt: +c.belt(c.long / 2).toFixed(3), roof: +c.top(c.long / 2).toFixed(3), long: c.long, wide: +c.wide(c.long / 2).toFixed(3) });
  }
  const head = Buffer.from(JSON.stringify({ parts: PARTS, corners: corners.length / 6, index: index.length, kinds })), pad = (4 - (head.length % 4)) % 4, size = Buffer.alloc(4); size.writeUInt32LE(head.length + pad);
  return Buffer.concat([size, head, Buffer.alloc(pad, 32), Buffer.from(Int16Array.from(corners).buffer), Buffer.from(Uint16Array.from(index).buffer)]);
}

// ---- a picture, to look at -------------------------------------------------------------------------------------------------------------------
const INK = { paint: [0.32, 0.05, 0.05], glass: [0.02, 0.025, 0.03], shield: [0.03, 0.035, 0.04], trim: [0.035, 0.035, 0.037], head: [0.75, 0.78, 0.8], tail: [0.45, 0.02, 0.02], chrome: [0.6, 0.6, 0.62], gap: [0.006, 0.006, 0.007], sign: [0.7, 0.7, 0.66], tyre: [0.025, 0.025, 0.026], rim: [0.42, 0.43, 0.45], inside: [0.06, 0.06, 0.065], grille: [0.02, 0.02, 0.022], blink: [0.8, 0.45, 0.1] };
export function draw(m, { eye, at, fov = 30, w = 900, h = 520, paint = null }) {
  const f = unit(sub(at, eye)), r = unit(cross(f, [0, 1, 0])), u = cross(r, f), k = h / 2 / Math.tan((fov * Math.PI) / 360), Z = new Float32Array(w * h).fill(1e9), img = new Float32Array(w * h * 3), sun = unit([0.55, 0.42, -0.72]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const d = unit(add(add(f, r, (x - w / 2) / k), u, (h / 2 - y) / k)), o = (y * w + x) * 3; const g = d[1] < -0.001 ? add(eye, d, -eye[1] / d[1]) : null, c = g ? (Math.abs(g[0]) < 1 && Math.abs(g[2]) < 2.4 ? 0.05 : 0.2) : 0.55 + 0.3 * (1 - d[1]); img[o] = c; img[o + 1] = c * (g ? 0.98 : 1.03); img[o + 2] = c * (g ? 0.95 : 1.12); }
  const see = (p) => { const e = sub(p, eye), z = dot(e, f); return [w / 2 + (dot(e, r) / z) * k, h / 2 - (dot(e, u) / z) * k, z]; };
  for (const [a, b, c, part] of m.t) {
    const [A, B, C] = [a, b, c].map((v) => see(v.p)); if (Math.min(A[2], B[2], C[2]) < 0.05) continue; const area = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]); if (area >= 0) continue; // the back of it
    const x0 = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0]))), x1 = Math.min(w - 1, Math.ceil(Math.max(A[0], B[0], C[0]))), y0 = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1]))), y1 = Math.min(h - 1, Math.ceil(Math.max(A[1], B[1], C[1]))), name = PARTS[part], ink = name === 'paint' && paint ? paint : INK[name];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const q = x + 0.5, s = y + 0.5, wa = ((B[0] - q) * (C[1] - s) - (B[1] - s) * (C[0] - q)) / area, wb = ((C[0] - q) * (A[1] - s) - (C[1] - s) * (A[0] - q)) / area, wc = 1 - wa - wb; if (wa < 0 || wb < 0 || wc < 0) continue; const z = 1 / (wa / A[2] + wb / B[2] + wc / C[2]), i = y * w + x; if (z >= Z[i]) continue; Z[i] = z;
      const n = unit([0, 1, 2].map((j) => wa * a.n[j] + wb * b.n[j] + wc * c.n[j])), v = unit(add(add(f, r, (x - w / 2) / k), u, (h / 2 - y) / k)), sky = wa * (a.s ?? 1) + wb * (b.s ?? 1) + wc * (c.s ?? 1), re = add(v, n, -2 * dot(v, n)), gloss = name === 'paint' || name === 'glass' || name === 'shield' || name === 'head' || name === 'tail' ? 0.04 + 0.96 * (1 - clamp(-dot(v, n), 0, 1)) ** 5 : name === 'chrome' || name === 'rim' ? 0.5 : 0.02, env = re[1] > 0 ? 0.55 + 0.5 * (1 - re[1]) : 0.12, spec = gloss * env * sky + (gloss > 0.03 ? 0.9 : 0.1) * clamp(dot(re, sun), 0, 1) ** 300 * 6 * (sky > 0.3 ? 1 : 0), l = 0.55 * sky * (0.6 + 0.4 * n[1]) + 1.5 * clamp(dot(n, sun), 0, 1) * (sky > 0.25 ? 1 : 0.2);
      for (let j = 0; j < 3; j++) img[i * 3 + j] = ink[j] * l + spec * [1, 1.02, 1.08][j];
    }
  }
  return { data: Uint8Array.from(img, (v) => Math.round(255 * clamp(v, 0, 1) ** (1 / 2.2))), w, h };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const all = {}, only = process.argv[3]?.split(','); for (const n of Object.keys(KINDS)) { if (only && !only.includes(n)) continue; const t0 = Date.now(); all[n] = make(n); if (!process.argv.includes('--rough')) shade(all[n]); console.log(n, all[n].t.length, 'triangles', Date.now() - t0, 'ms'); }
  if (process.argv[2]) {
    const { default: sharp } = await import('sharp'), cells = [], w = 800, h = 450; let y = 0; const PAINTS = [[0.62, 0.62, 0.6], [0.05, 0.09, 0.2], [0.7, 0.7, 0.69], [0.3, 0.03, 0.03]];
    for (const [i, n] of Object.keys(all).entries()) { for (const [x, eye, at, fov] of [[0, [3.6, 1.55, -5.2], [0.1, 0.62, -0.2], 34], [1, [4.4, 1.45, 4.6], [0, 0.66, 0.2], 36]]) { const p = draw(all[n], { eye, at, fov, w: w * 2, h: h * 2, paint: PAINTS[i % 4] }); cells.push({ input: await sharp(Buffer.from(p.data), { raw: { width: p.w, height: p.h, channels: 3 } }).resize({ width: w }).png().toBuffer(), left: x * (w + 4), top: y }); } y += h + 4; }
    await sharp({ create: { width: 2 * w + 4, height: y, channels: 3, background: '#111' } }).composite(cells).jpeg({ quality: 88 }).toFile(process.argv[2]); console.log(process.argv[2]);
  }
  if (!only) { const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../public/finish/foot/world/cars.bin'), b = pack(all); fs.writeFileSync(out, b); console.log(out, (b.length / 1024).toFixed(0), 'KB'); }
}
