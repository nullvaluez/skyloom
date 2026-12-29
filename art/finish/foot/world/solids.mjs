/**
 * What lorries and buses are made of (trucks.mjs): boxes with round edges, bars, turned things, and walls. A wall is sheet, flat or bent round a corner, that has panes, doors, lamps and
 * wheel arches set into it along its own lines: neighbours share every corner, no light falls between them, and a big smooth side costs next to nothing. x right, y up, the nose towards -z, metres.
 */
import { P, add, clamp, cross, dot, mix, sub, unit } from './sheet.mjs';

const TAU = 2 * Math.PI, V = (p, n) => ({ p, n });
/** A triangle that looks where its corners look. */
export function tri(m, a, b, c, part) { if (dot(cross(sub(b.p, a.p), sub(c.p, a.p)), add(add(a.n, b.n), c.n)) < 0) m.tri(a, c, b, part); else m.tri(a, b, c, part); }
export function quad(m, a, b, c, d, part) { tri(m, a, b, c, part); tri(m, a, c, d, part); }
/** What make() adds to the heap, moved by f(p) and turned by g(n). */
export function moved(m, f, g, make) { const from = m.t.length; make(); for (let i = from; i < m.t.length; i++) for (let k = 0; k < 3; k++) { const v = m.t[i][k]; m.t[i][k] = V(f(v.p), g(v.n)); } }
/** About a point, round the axis x, y or z (0, 1, 2), by an angle. */
export function turned(m, o, axis, angle, make) { const [i, j] = [(axis + 1) % 3, (axis + 2) % 3], c = Math.cos(angle), s = Math.sin(angle), t = (v) => { const q = [...v]; q[i] = c * v[i] - s * v[j]; q[j] = s * v[i] + c * v[j]; return q; }; moved(m, (p) => add(o, t(sub(p, o))), t, make); }

/** A box with round edges between two corners. */
export function slab(m, a, b, part, r = 0.01) {
  const lo = a.map((v, i) => Math.min(v, b[i])), hi = a.map((v, i) => Math.max(v, b[i])), R = Math.min(r, ...lo.map((v, i) => (hi[i] - v) * 0.49));
  const at = (s, k) => V(s.map((q, i) => (q > 0 ? hi[i] : lo[i]) - (i === k ? 0 : q * R)), s.map((q, i) => (i === k ? q : 0)));
  for (let k = 0; k < 3; k++) {
    const [i, j] = [(k + 1) % 3, (k + 2) % 3], s = (x, y, z) => { const o = []; o[k] = x; o[i] = y; o[j] = z; return o; };
    for (const q of [-1, 1]) quad(m, at(s(q, -1, -1), k), at(s(q, 1, -1), k), at(s(q, 1, 1), k), at(s(q, -1, 1), k), part);
    for (const p of [-1, 1]) for (const q of [-1, 1]) quad(m, at(s(-1, p, q), i), at(s(1, p, q), i), at(s(1, p, q), j), at(s(-1, p, q), j), part);
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(m, at([x, y, z], 0), at([x, y, z], 1), at([x, y, z], 2), part);
}
/** The same by its middle and size. */
export const stud = (m, p, [w, h, l], part, r = 0.006) => slab(m, [p[0] - w / 2, p[1] - h / 2, p[2] - l / 2], [p[0] + w / 2, p[1] + h / 2, p[2] + l / 2], part, r);

/** A bar or a pipe along points; r: its radius, or one a point. */
export function rod(m, pts, r, part, n = 6, caps = true) {
  const R = (i) => (Array.isArray(r) ? r[i] : r), way = (i) => unit(sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)])); let u = null;
  const rings = pts.map((p, i) => { const t = way(i); u = u ? unit(add(u, t, -dot(u, t))) : unit(cross(t, Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])); const w = cross(t, u); return Array.from({ length: n + 1 }, (_, k) => { const a = (k / n) * TAU, d = unit(add(u.map((v) => v * Math.cos(a)), w, Math.sin(a))); return V(add(p, d, R(i)), d); }); });
  for (let i = 1; i < rings.length; i++) for (let k = 0; k < n; k++) quad(m, rings[i - 1][k], rings[i - 1][k + 1], rings[i][k + 1], rings[i][k], part);
  if (caps) for (const [i, s] of [[0, -1], [rings.length - 1, 1]]) { const d = way(i).map((v) => v * s); for (let k = 0; k < n; k++) tri(m, V(pts[i], d), V(rings[i][k].p, d), V(rings[i][k + 1].p, d), part); }
}
/** Points with their corners cut round: r from each corner, in n pieces. */
export function soft(pts, r, n = 3) {
  const out = [pts[0]]; for (let i = 1; i < pts.length - 1; i++) { const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]], u = sub(a, b), w = sub(c, b), q = Math.min(r, Math.hypot(...u) * 0.49, Math.hypot(...w) * 0.49), from = add(b, unit(u), q), to = add(b, unit(w), q); for (let k = 0; k <= n; k++) { const t = k / n; out.push([0, 1, 2].map((j) => from[j] * (1 - t) ** 2 + 2 * b[j] * t * (1 - t) + to[j] * t * t)); } } return [...out, pts.at(-1)];
}

/** Something turned about an axis (0 x, 1 y, 2 z) through o. prof: [place along the axis, radius, part from here on], told round its outside from the low end to the high one; side -1: mirrored along the axis. */
export function lathe(m, o, axis, prof, part, n = 16, side = 1) {
  const [i, j] = [(axis + 1) % 3, (axis + 2) % 3], put = (a, u, v) => { const q = []; q[axis] = side * a; q[i] = u; q[j] = v; return q; };
  const edge = prof.slice(1).map((b, k) => { const a = prof[k], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; }), nor = (e, f) => { const a = edge[e], b = edge[f]; return b && a[0] * b[0] + a[1] * b[1] > 0.72 ? [a[0] + b[0], a[1] + b[1]] : a; }; let now = part;
  edge.forEach((_, e) => {
    const a = prof[e], b = prof[e + 1], na = nor(e, e - 1), nb = nor(e, e + 1), v = ([x, r], [nx, nr], k) => { const t = (k / n) * TAU, c = Math.cos(t), s = Math.sin(t); return V(add(o, put(x, r * c, r * s)), unit(put(nx, nr * c, nr * s))); }; now = a[2] ?? now;
    for (let k = 0; k < n; k++) if (a[1] < 1e-4) tri(m, v(a, na, k + 0.5), v(b, nb, k), v(b, nb, k + 1), now); else if (b[1] < 1e-4) tri(m, v(b, nb, k + 0.5), v(a, na, k), v(a, na, k + 1), now); else quad(m, v(a, na, k), v(a, na, k + 1), v(b, nb, k + 1), v(b, nb, k), now);
  });
}

// ---- walls -------------------------------------------------------------------------------------------------------------------------------------
const between = (list, a, b) => list.filter((x) => x > a + 1e-4 && x < b - 1e-4);
/** The line round a hole, against the clock as one looks at the wall, moved in by e; it has a corner wherever its neighbours have one: below, above, beside. */
function around({ u: [a, b], v: [c, d], r, seg = 3 }, [below, above], vs, e = 0) {
  const R = Math.max(r - e, 0), q = Math.max(r, e), out = [], arc = (x, y, from) => { for (let i = 0; i <= seg; i++) { const t = (from + i / seg) * (Math.PI / 2); out.push([x + R * Math.cos(t), y + R * Math.sin(t)]); } }, W = between(vs, c + r, d - r);
  arc(a + q, c + q, 2); for (const u of between(below, a + r, b - r)) out.push([u, c + e]); arc(b - q, c + q, 3); for (const v of W) out.push([b - e, v]); arc(b - q, d - q, 0); for (const u of between(above, a + r, b - r).reverse()) out.push([u, d - e]); arc(a + q, d - q, 1); for (const v of [...W].reverse()) out.push([a + e, v]); return out;
}
/** Sheet within a line that bulges nowhere inwards, in upright strips: they follow a wall that is bent. */
function filled(m, at, line, depth, part) {
  const n = line.length, xs = line.map((p) => p[0]), ys = line.map((p) => p[1]), mid = (Math.min(...ys) + Math.max(...ys)) / 2, pick = (x) => xs.reduce((b, v, i) => (Math.abs(v - x) < 1e-5 && (b < 0 || Math.abs(ys[i] - mid) < Math.abs(ys[b] - mid)) ? i : b), -1), s = pick(Math.min(...xs)), t = pick(Math.max(...xs)), chain = (step) => { const o = []; for (let i = s; ; i = (i + step + n) % n) { o.push(at(...line[i], depth)); o.at(-1).u = xs[i]; if (i === t) return o; } }, A = chain(1), B = chain(-1);
  for (let i = 0, j = 0; i < A.length - 1 || j < B.length - 1;) if (j === B.length - 1 || (i < A.length - 1 && A[i + 1].u <= B[j + 1].u)) { tri(m, A[i], A[i + 1], B[j], part); i++; } else { tri(m, B[j], B[j + 1], A[i], part); j++; }
}
/** Two lines with as many corners each, joined by flat pieces that look out of the wall, or towards its middle where they go straight in. */
function ring(m, a, b, look, mid, part, closed = true) {
  for (let i = 0; i < a.length - (closed ? 0 : 1); i++) { const k = (i + 1) % a.length, q = [a[i], a[k], b[k], b[i]].map((v) => v.p); let g = cross(sub(q[2], q[0]), sub(q[3], q[1])); const l = Math.hypot(...g); if (l < 1e-9) continue; g = g.map((v) => v / l); const out = dot(g, look(i).n), s = Math.abs(out) > 0.08 ? out : dot(g, sub(mid, q[0])); if (s < 0) g = g.map((v) => -v); quad(m, ...q.map((p) => V(p, g)), part); }
}
/** A hole in a wall: { u: [from, to], v: [from, to], r: of its corners, rings: [[moved in, depth, part], ...], part: what fills it, or fill(depth) does }. */
function hole(m, at, h, us, vs, part) {
  const seg = h.seg ?? 3, first = around(h, us, vs), n = (list, k) => between(list, h[k][0] + h.r, h[k][1] - h.r).length, one = seg + 1 + n(us[0], 'u'), two = one + seg + 1 + n(vs, 'v'), three = two + seg + 1 + n(us[1], 'u'), mid = at((h.u[0] + h.u[1]) / 2, (h.v[0] + h.v[1]) / 2, 0).p;
  [[0, 0, 0], [1, 0, one], [1, 1, two], [0, 1, three]].forEach(([x, y, i]) => { const K = at(h.u[x], h.v[y], 0); if (h.r > 1e-3) for (let k = 0; k < seg; k++) tri(m, K, at(...first[i + k], 0), at(...first[i + k + 1], 0), part); });
  let was = first.map((p) => at(...p, 0)), line = first, depth = 0; for (const [e, d, p] of h.rings ?? []) { line = around(h, us, vs, e); depth = d; const next = line.map((q) => at(...q, d)); ring(m, was, next, (i) => was[i], mid, p); was = next; }
  if (h.fill) h.fill(depth, vs); else if (h.part !== null) filled(m, at, line, depth, h.part);
}
/** Where a wheel stands: the wall over it, a lip of rubber, the well behind. arch: [u, v, radius]. */
function arch(m, at, { u: [a, b], v: [c, d], arch: [x, y, R], lip = 0.032, deep = 0.42, trim = P.trim }, us, vs, part) {
  const from = Math.asin(clamp((c - y) / R, -1, 1)), N = 24, A = Array.from({ length: N + 1 }, (_, i) => mix(from, Math.PI - from, i / N)), on = (q, e, w) => A.map((t) => { const k = at(x + q * Math.cos(t), Math.max(c, y + q * Math.sin(t)), e); return w ? V(k.p, w(t)) : k; });
  const B = [[b, c], ...between(vs, c, d).map((v) => [b, v]), [b, d], ...between(us[1], a, b).reverse().map((u) => [u, d]), [a, d], ...between(vs, c, d).reverse().map((v) => [a, v]), [a, c]], angle = (p) => { const t = Math.atan2(p[1] - y, p[0] - x); return t < from - 0.4 ? t + TAU : t; }, T = B.map(angle), O = B.map((p) => at(...p, 0)), I = on(R, 0);
  for (let i = 0, j = 0; i < N || j < B.length - 1;) if (j === B.length - 1 || (i < N && A[i + 1] <= T[j + 1])) { tri(m, I[i], I[i + 1], O[j], part); i++; } else { tri(m, O[j], O[j + 1], I[i], part); j++; }
  const mid = at(x, y, 0).p, l1 = on(R - 0.008, 0.014), l2 = on(R - lip, 0.012); ring(m, I, l1, (i) => I[i], mid, trim, false); ring(m, l1, l2, (i) => I[i], mid, trim, false);
  const o = at(x, y, 0), ex = unit(sub(at(x + 0.01, y, 0).p, o.p)), well = (t) => add(ex.map((v) => -v * Math.cos(t)), [0, -Math.sin(t), 0]), w0 = on(R - lip, 0.012, well), w1 = on(R - lip + 0.012, -deep, well); for (let i = 0; i < N; i++) quad(m, w0[i], w0[i + 1], w1[i + 1], w1[i], P.gap);
}
/**
 * A wall. at(u, v, d): the point u along it and v up it, d in front of it, and which way it looks there. Its level lines run all the way across, an upright one only as high as what it belongs to; where two rows
 * meet both have the corners of either. holes: as in hole() and arch(). seams: dark gaps between sheets, { u, v: [from, to] } upright or { v, u: [from, to] } level, w wide. paint(u, v): the part of the sheet.
 */
export function wall(m, at, { u, v, paint = () => P.box, holes = [], seams = [] }) {
  const clean = (l, [a, b]) => l.filter((x) => x > a - 1e-6 && x < b + 1e-6).sort((p, q) => p - q).filter((x, i, s) => !i || x - s[i - 1] > 5e-5), w = (s) => (s.w ?? 0.006) / 2, ends = (l) => [l[0], l.at(-1)], upright = seams.filter((s) => Array.isArray(s.v)), level = seams.filter((s) => Array.isArray(s.u));
  const vs = clean([...v, ...holes.flatMap((h) => (h.arch ? h.v : [h.v[0], h.v[0] + h.r, h.v[1] - h.r, h.v[1]])), ...level.flatMap((s) => [s.v - w(s), s.v + w(s)]), ...upright.flatMap((s) => [s.v[0] - w(s), s.v[1] + w(s)])], ends(v)), N = vs.length - 1;
  const inRow = (y, s) => y > s.v[0] - w(s) && y < s.v[1] + w(s), onRow = (y, s) => Math.abs(y - s.v) < w(s), rows = Array.from({ length: N }, (_, j) => { const y = (vs[j] + vs[j + 1]) / 2; return clean([...u, ...holes.filter((h) => y > h.v[0] && y < h.v[1]).flatMap((h) => h.u), ...upright.filter((s) => inRow(y, s)).flatMap((s) => [s.u - w(s), s.u + w(s)]), ...level.filter((s) => onRow(y, s)).flatMap((s) => [s.u[0] - w(s), s.u[1] + w(s)])], ends(u)); });
  const same = (p, q) => Math.abs(p - q) < 6e-5, edges = Array.from({ length: N + 1 }, (_, j) => clean([...(rows[j - 1] ?? []), ...(rows[j] ?? []), ...holes.filter((h) => !h.arch && (same(h.v[0], vs[j]) || same(h.v[1], vs[j]))).flatMap((h) => [h.u[0] + h.r, h.u[1] - h.r])], ends(u))), known = new Map(), point = (x, j) => { const id = `${Math.round(x * 1e5)}/${j}`; let p = known.get(id); if (!p) known.set(id, (p = at(x, vs[j], 0))); return p; };
  for (let j = 0; j < N; j++) for (let i = 0; i < rows[j].length - 1; i++) {
    const [a, b] = [rows[j][i], rows[j][i + 1]], x = (a + b) / 2, y = (vs[j] + vs[j + 1]) / 2; if (holes.some((h) => x > h.u[0] && x < h.u[1] && y > h.v[0] && y < h.v[1])) continue;
    const part = upright.some((s) => Math.abs(x - s.u) < w(s) && inRow(y, s)) || level.some((s) => onRow(y, s) && x > s.u[0] - w(s) && x < s.u[1] + w(s)) ? P.gap : paint(x, y), [A, B] = [j, j + 1].map((e) => edges[e].filter((q) => q > a - 5e-5 && q < b + 5e-5));
    for (let k = 0, l = 0; k < A.length - 1 || l < B.length - 1;) if (l === B.length - 1 || (k < A.length - 1 && A[k + 1] <= B[l + 1] + 1e-6)) { tri(m, point(A[k], j), point(A[k + 1], j), point(B[l], j + 1), part); k++; } else { tri(m, point(B[l], j + 1), point(B[l + 1], j + 1), point(A[k], j), part); l++; }
  }
  for (const h of holes) { const e = h.v.map((y) => edges[vs.findIndex((q) => same(q, y))] ?? u); (h.arch ? arch : hole)(m, at, h, e, vs, paint((h.u[0] + h.u[1]) / 2, h.v[1] - 1e-3)); }
}
/** Four seams round a flap. */
export const flap = ([a, b], [c, d], w) => [{ u: a, v: [c, d], w }, { u: b, v: [c, d], w }, { v: c, u: [a, b], w }, { v: d, u: [a, b], w }];

/**
 * The sheet of a cab or a body, by its plan: half as wide as W, from z0 to z1, corners of rf and rr, a nose that bows out by `bow`; and by how far every height stands in: side(y), front(y), rear(y).
 * rows: heights at which all its walls have a line; between them it is straight, so that walls with other lines of their own still meet. From `edge` on it bends over into the roof: `round` the radius of that, `crown` how much higher its middle is. lift(z): height of the roof there, over `belt`; taper(z): how much narrower it is.
 * -> { side(s), corner(s), back(s), front, rear }: walls for wall(), v is a height, up to `top`; rows; roof(m, part, along), floor(m, part).
 */
export function shell({ W, z0, z1, rf, rr, bow = 0, rows, side: s0 = () => 0, front: f0 = () => 0, rear: r0 = () => 0, edge = rows.at(-1), round, crown = 0, belt = 0, lift = null, taper = () => 0, lean = 0.5 }) {
  const lo = rows[0], straight = (f) => { const at = rows.map(f); return (y) => { let i = 0; while (i < rows.length - 2 && y > rows[i + 1]) i++; return mix(at[i], at[i + 1], clamp((y - rows[i]) / (rows[i + 1] - rows[i]), 0, 1)); }; }, [side, front, rear] = [s0, f0, r0].map(straight);
  const top = edge + (round * Math.PI) / 2, a0 = Math.atan2(2 * bow, W - rf), sin = Math.sin(a0), cos = Math.cos(a0), T0 = taper(z0), X = (y) => W - T0 - side(y) - rf + rf * sin, X0 = X(belt || lo), zs = z0 + bow + rf * cos, ze = z1 - rr; // where a side begins and ends
  const bend = (v) => { const t = clamp((v - edge) / round, 0, Math.PI / 2); return v <= edge ? [v, 0] : [edge + round * Math.sin(t), round * (1 - Math.cos(t))]; }, high = (y, z) => (lift && y > belt ? belt + ((y - belt) * (lift(z) - crown - belt)) / (edge + round - belt) : y);
  const flat = { // place and look in the plan at a height
    side: (s) => (u, y) => { const f = clamp(1 - (u - zs) / lean, 0, 1), r = clamp(1 - (ze - u) / lean, 0, 1), z = u + front(y) * f - rear(y) * r; return [s * (W - taper(z) - side(y)), z, s, 0]; },
    front: (u, y) => { const q = u / X0, a = Math.atan2(2 * bow * q, X(y)); return [q * X(y), z0 + front(y) + bow * q * q, Math.sin(a), -Math.cos(a)]; },
    corner: (s) => (u, y) => { const a = a0 + u / rf; return [s * (W - T0 - side(y) - rf + rf * Math.sin(a)), zs + front(y) - rf * Math.cos(a), s * Math.sin(a), -Math.cos(a)]; },
    back: (s) => (u, y) => { const a = u / rr; return [s * (W - taper(z1) - side(y) - rr + rr * Math.cos(a)), ze - rear(y) + rr * Math.sin(a), s * Math.cos(a), Math.sin(a)]; },
    rear: (u, y) => [(u * (W - taper(z1) - side(y) - rr)) / (W - taper(z1) - rr), z1 - rear(y), 0, 1],
  };
  const put = (f, way) => { const p = (u, v, d) => { const [y, e] = bend(v), [x, z, nx, nz] = f(u, Math.min(y, edge)), X = x + nx * (d - e), Q = z + nz * (d - e); return [X, high(y, Q), Q]; }; return (u, v, d = 0) => { const h = 1e-3, n = unit(cross(sub(p(u, Math.min(v + h, top), 0), p(u, v - h, 0)), sub(p(u + h, v, 0), p(u - h, v, 0)))); return V(p(u, v, d), n.map((q) => q * way)); }; };
  // Which way the sheet looks: out of the plan, whatever the hand of its two directions.
  const wallOf = (f) => { const [, , nx, nz] = f(0.01, lo), t = put(f, 1)(0.01, lo + 0.01).n; return put(f, t[0] * nx + t[2] * nz < 0 ? -1 : 1); };
  const S = { top, X0, zs, ze, long: rf * (Math.PI / 2 - a0), back_: (rr * Math.PI) / 2, xr: W - taper(z1) - rr, front: wallOf(flat.front), rear: wallOf(flat.rear), side: (s) => wallOf(flat.side(s)), corner: (s) => wallOf(flat.corner(s)), back: (s) => wallOf(flat.back(s)),
    rows: [...rows, edge + (round * Math.PI) / 6, edge + (round * Math.PI) / 3, top],
    /** The line round its right half at a height, from the middle of the nose to the middle of the tail. */
    line(v, along = [zs, ...Array.from({ length: Math.ceil((ze - zs) / 0.9) - 1 }, (_, i, l) => mix(zs, ze, (i + 1) / Math.ceil((ze - zs) / 0.9))), ze]) { const c = 4, right = S.side(1), o = []; for (let i = 0; i <= 3; i++) o.push(S.front((X0 * i) / 3, v)); for (let i = 1; i < c; i++) o.push(S.corner(1)((S.long * i) / c, v)); for (const u of along) o.push(right(u, v)); for (let i = 1; i < c; i++) o.push(S.back(1)((S.back_ * i) / c, v)); for (let i = 1; i >= 0; i--) o.push(S.rear(S.xr * i, v)); return o; },
    lid(m, v, up, rise, part, along) { const l = S.line(v, along).map((q) => q.p), K = 3, slope = l.map((p, i) => { let a = i, b = i; while (a > 0 && p[2] - l[a][2] < 0.12) a--; while (b < l.length - 1 && l[b][2] - p[2] < 0.12) b++; return (l[b][1] - l[a][1]) / Math.max(l[b][2] - l[a][2], 1e-3); }), at = (i, k) => V([(l[i][0] * k) / K, l[i][1] + rise * (1 - (k / K) ** 2), l[i][2]], unit([(2 * rise * k) / K / Math.max(l[i][0], 0.3), up, -up * slope[i]])); for (let i = 1; i < l.length; i++) for (let k = -K; k < K; k++) quad(m, at(i - 1, k), at(i - 1, k + 1), at(i, k + 1), at(i, k), part); },
    roof(m, part, along) { S.lid(m, top, 1, crown, part, along); }, floor(m, part = P.gap) { S.lid(m, lo, -1, 0, part); },
    /** A rail along the sheet: prof: [height, how far it stands out], from below to above; from: how far down the sides it reaches, m, -1: the flat of the nose alone; tail: round the tail instead. */
    rail(m, prof, part, from = 0, tail = false) {
      const [face, turn, len, x] = tail ? [S.rear, S.back, S.back_, S.xr] : [S.front, S.corner, S.long, X0], way = [], bit = (s) => { const o = []; if (from > 0) for (const t of [from, 0]) o.push([S.side(s), tail ? ze - t : zs + t]); if (from >= 0) for (let i = 3; i >= 1; i--) o.push([turn(s), tail ? len * (1 - i / 4) : (len * i) / 4]); return o; }, k = 6;
      way.push(...bit(-1)); for (let i = 0; i <= k; i++) way.push([face, mix(-x, x, i / k)]); way.push(...bit(1).reverse());
      const g = way.map(([at, u]) => prof.map(([v, d]) => at(u, v, d))), N = way.length;
      for (let j = 0; j < prof.length - 1; j++) { const n = (i) => { const a = g[Math.max(0, i - 1)][j].p, b = g[Math.min(N - 1, i + 1)][j].p, c = unit(cross(sub(b, a), sub(g[i][j + 1].p, g[i][j].p))); return dot(c, add(g[i][j].n, [0, prof[j + 1][1] < prof[j][1] ? 1 : prof[j + 1][1] > prof[j][1] ? -1 : 0, 0], 2)) < 0 ? c.map((v) => -v) : c; }; for (let i = 0; i < N - 1; i++) { const a = n(i), b = n(i + 1); quad(m, V(g[i][j].p, a), V(g[i + 1][j].p, b), V(g[i + 1][j + 1].p, b), V(g[i][j + 1].p, a), part); } }
      for (const [i, o] of [[0, 1], [N - 1, N - 2]]) { const d = unit(sub(g[i][0].p, g[o][0].p)); for (let j = 1; j < prof.length - 1; j++) tri(m, V(g[i][0].p, d), V(g[i][j].p, d), V(g[i][j + 1].p, d), part); }
    },
  };
  return S;
}

/** Where a corner of one sheet lies on the edge of another, that edge gets a corner too: no light between them, no dots that sparkle. */
export function mend(m, near = 0.0025) {
  const C = 0.2, id = (p) => p.map((v) => Math.round(v * 1000)).join(), pair = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`), cell = (p) => p.map((v) => Math.floor(v / C)).join(), points = new Map(), grid = new Map(), uses = new Map();
  for (const q of m.t) { const k = [0, 1, 2].map((i) => id(q[i].p)); k.forEach((v, i) => { points.set(v, q[i].p); const e = pair(v, k[(i + 1) % 3]); uses.set(e, (uses.get(e) ?? 0) + 1); }); }
  for (const p of points.values()) { const c = cell(p); (grid.get(c) ?? grid.set(c, []).get(c)).push(p); }
  const on = (a, b) => { // corners on the way from a to b
    const d = sub(b, a), l = Math.hypot(...d), seen = new Set(), found = []; for (let s = 0; s <= l + C; s += C * 0.5) { const o = add(a, d, Math.min(1, s / l)); for (const x of [-near, near]) for (const y of [-near, near]) for (const z of [-near, near]) seen.add(cell([o[0] + x, o[1] + y, o[2] + z])); }
    for (const c of seen) for (const p of grid.get(c) ?? []) { const w = sub(p, a), t = dot(w, d) / (l * l); if (t * l > near && (1 - t) * l > near && Math.hypot(...sub(w, d.map((v) => v * t))) < near) found.push([t, p]); } return found.sort((p, q) => p[0] - q[0]).filter(([t], i, s) => !i || (t - s[i - 1][0]) * l > 0.0015);
  };
  m.t = m.t.flatMap((q) => { const line = []; for (let i = 0; i < 3; i++) { const a = q[i], b = q[(i + 1) % 3]; line.push(a); if (uses.get(pair(id(a.p), id(b.p))) < 2) for (const [t, p] of on(a.p, b.p)) line.push(V(p, unit(add(a.n.map((v) => v * (1 - t)), b.n, t)))); }
    if (line.length === 3) return [q]; const mid = V([0, 1, 2].map((k) => (q[0].p[k] + q[1].p[k] + q[2].p[k]) / 3), unit(add(add(q[0].n, q[1].n), q[2].n))); return line.map((a, i) => [a, line[(i + 1) % line.length], mid, q[3]]); });
}

/** A sheet along a line [z, y] from x0 to x1, seen from both sides: mudguards. drop: its outer edge turned down by so much. */
export function guard(m, line, x0, x1, part, drop = 0.03, under = P.gap) {
  const N = line.length, way = (i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(N - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [0, (b[0] - a[0]) / l, -(b[1] - a[1]) / l]; }, s = Math.sign(x1 - x0), prof = [[x0, 0, 0], [x1 - s * drop * 1.2, 0, 0.25], [x1 - s * drop * 0.35, -drop * 0.35, 0.8], [x1, -drop, 1], [x1, -drop * 2, 1]];
  for (let i = 0; i < N - 1; i++) for (let j = 0; j < prof.length - 1; j++) { const v = (a, [x, h, o], sign) => { const w = way(a), q = add([x, line[a][1], line[a][0]], w, h - (sign < 0 ? 0.004 : 0)); return V(q, unit(add(w.map((c) => c * (1 - o * o)), [s, 0, 0], o)).map((c) => c * sign)); }; for (const sign of [1, -1]) quad(m, v(i, prof[j], sign), v(i + 1, prof[j], sign), v(i + 1, prof[j + 1], sign), v(i, prof[j + 1], sign), sign > 0 ? part : under); }
}

/**
 * A wheel of a lorry, its outer face at side x: a tyre with round shoulders, a ring, a disc with ten holes to reach through, ten nuts, a hub. On a driven axle the disc lies deep in the ring and
 * a second tyre stands behind the first (twin).
 */
export function bigWheel(m, side, x, z, { r = 0.5, wide = 0.27, twin = false, disc = P.rim, holes = 10 }) {
  const o = [side * x, r, z], b = r * 0.575, q = (k) => mix(b, r, k), back = [[-wide + 0.03, b], [-wide - 0.004, q(0.5)]], tread = [[-wide + 0.012, r * 0.957], [-wide + 0.04, r], [-0.04, r], [-0.012, r * 0.957]], face = [[0.004, q(0.5)], [-0.012, q(0.12)], [-0.03, b]];
  lathe(m, o, 0, [...(twin ? [] : back), ...tread, ...face], P.tyre, 32, side); if (twin) lathe(m, [side * (x - wide - 0.075), r, z], 0, [...back, ...tread], P.tyre, 20, side);
  const far = twin ? 0.17 : 0.045, R = b - 0.022, at = (a, v, d = 0) => { const k = clamp((v - 0.16) / (R - 0.16), 0, 1), h = -far + (twin ? -0.02 : 0.028) * (1 - k) + d; return V([side * (x + h), r + v * Math.sin(a), z + v * Math.cos(a)], unit([side, (twin ? -0.1 : 0.12) * Math.sin(a), (twin ? -0.1 : 0.12) * Math.cos(a)])); };
  lathe(m, o, 0, [[-far - 0.02, R], [-0.05, R], [-0.02, b - 0.012], [-0.012, b + 0.004], [-0.022, b + 0.012]].reverse(), P.rim, 27, side); // the ring; told from outside in: it looks inwards
  const hr = r * 0.052, hv = r * 0.415, step = (TAU * hv) / holes; // told along the circle on which the holes lie, in metres
  wall(m, (u, v, d) => at(u / hv, v, d), { u: Array.from({ length: 2 * holes + 1 }, (_, i) => (i * step) / 2), v: [0.15, R + 0.006], paint: () => disc, holes: Array.from({ length: holes }, (_, i) => ({ u: [(i + 0.5) * step - hr, (i + 0.5) * step + hr], v: [hv - hr, hv + hr], r: hr * 0.62, seg: 1, rings: [[0.004, -0.005, disc]], part: P.gap })) });
  if (twin) lathe(m, o, 0, [[-far - 0.03, 0.155], [-far + 0.04, 0.128], [-0.02, 0.118], [0.004, 0.10], [0.006, 0]], P.steel, 16, side); else lathe(m, o, 0, [[-far, 0.16], [0.002, 0.112], [0.03, 0.098], [0.048, 0.07], [0.052, 0]], disc, 14, side);
  for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU, c = [side * (x - far + (twin ? -0.02 : 0.028) + 0.003), r + 0.1675 * Math.sin(a), z + 0.1675 * Math.cos(a)]; lathe(m, c, 0, [[0, 0.0165], [0.028, 0.013], [0.028, 0]], disc, 6, side); }
  lathe(m, [side * (x - far - 0.075), r, z], 0, [[0, R], [0, 0]], P.gap, 18, side);
}
