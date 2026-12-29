/** What the builders of cars and lorries share (cars.mjs, trucks.mjs): the parts a corner may belong to, smooth lines, shapes with round corners, and a heap of triangles in which windows and gaps are cut. x right, y up, the nose towards -z, metres, the road at 0. */
export const PARTS = ['paint', 'glass', 'trim', 'head', 'tail', 'chrome', 'gap', 'sign', 'tyre', 'rim', 'inside', 'grille', 'blink', 'shield', 'box', 'steel'];
export const P = Object.fromEntries(PARTS.map((n, i) => [n, i]));
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
/** A smooth line through points [z, value] that never overshoots (Fritsch and Carlson). */
export function curve(pts) {
  const n = pts.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d[i] = (pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]);
  for (let i = 0; i < n; i++) m[i] = i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  return (z) => { if (z <= pts[0][0]) return pts[0][1]; if (z >= pts[n - 1][0]) return pts[n - 1][1]; let i = 0; while (z > pts[i + 1][0]) i++; const h = pts[i + 1][0] - pts[i][0], t = (z - pts[i][0]) / h, a = t * t * (3 - 2 * t); return pts[i][1] * (1 - a) + pts[i + 1][1] * a + h * (t * (1 - t) ** 2 * m[i] - t * t * (1 - t) * m[i + 1]); };
}
/** Below 0 inside a shape of straight edges with round corners: edges [[z0, y0], [z1, y1], ...] clockwise as one sees z to the right and y up. */
export function shape(pts, r = 0.05) { const e = pts.map((a, i) => { const b = pts[(i + 1) % pts.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l, a]; }); return (z, y) => { let v = -9; for (const [nx, ny, a] of e) { const s = (z - a[0]) * nx + (y - a[1]) * ny, h = Math.max(r - Math.abs(v - s), 0) / r; v = Math.max(v, s) + h * h * r * 0.25; } return v; }; }

export class Mesh {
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
