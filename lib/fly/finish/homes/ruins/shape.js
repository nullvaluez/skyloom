import earcut from 'earcut';

/**
 * What stones are laid with (forms.js): plans of any shape in metres, x east, z south, and walls whose top is broken.
 * A ring is walked with its outside on the right hand, as Mason does. Pure.
 */
const twice = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return a; };
export const areaOf = (r) => Math.abs(twice(r)) / 2;
export const inside = (r, x, z) => { let a = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > z !== r[j][1] > z && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) a = !a; return a; };
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/** Without repeated points and jogs smaller than tol, its outside on the right. hole: the other way round. */
export function clean(ring, tol = 0.15, hole = false) {
  let r = ring.filter((p, i) => { const q = ring[(i + 1) % ring.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.12; });
  for (let again = true; again && r.length > 3;) { again = false; r = r.filter((p, i, l) => { if (again || l.length < 4) return true; const a = l[(i + l.length - 1) % l.length], b = l[(i + 1) % l.length], dx = b[0] - a[0], dz = b[1] - a[1], n = Math.hypot(dx, dz) || 1; if (Math.abs((p[0] - a[0]) * dz - (p[1] - a[1]) * dx) / n < tol) { again = true; return false; } return true; }); }
  return twice(r) > 0 !== hole ? r.slice().reverse() : r;
}
/** The ring d metres further in, or null when nothing of it is left. */
export function inset(r, d) {
  const n = r.length, out = [];
  for (let i = 0; i < n; i++) {
    const a = r[(i + n - 1) % n], p = r[i], b = r[(i + 1) % n], l1 = Math.hypot(p[0] - a[0], p[1] - a[1]), l2 = Math.hypot(b[0] - p[0], b[1] - p[1]), n1 = [(p[1] - a[1]) / l1, -(p[0] - a[0]) / l1], n2 = [(b[1] - p[1]) / l2, -(b[0] - p[0]) / l2]; // both look in
    const s = 1 + n1[0] * n2[0] + n1[1] * n2[1], k = d / Math.max(0.35, s); out.push([p[0] + (n1[0] + n2[0]) * k, p[1] + (n1[1] + n2[1]) * k]);
  }
  if (twice(out) >= 0 || areaOf(out) < 0.12 * areaOf(r) || areaOf(out) > areaOf(r)) return null;
  for (let i = 0; i < n; i++) { const a = out[i], b = out[(i + 1) % n], p = r[i], q = r[(i + 1) % n]; if ((b[0] - a[0]) * (q[0] - p[0]) + (b[1] - a[1]) * (q[1] - p[1]) <= 0) return null; } // a side turned round
  return out;
}
/** Value noise, 0..1, one hill every metre. */
const dice = (i, j, s) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function noise(x, z, s = 0) { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (dice(i, j, s) * (1 - a) + dice(i + 1, j, s) * a) * (1 - b) + (dice(i, j + 1, s) * (1 - a) + dice(i + 1, j + 1, s) * a) * b; }

const EDGE = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { l, ux: (b[0] - a[0]) / l, uz: (b[1] - a[1]) / l }; };
/** A free wall from a to b, thick metres wide, whose top follows high(x, z). ends: close it at both ends. */
export function brokenWall(m, a, b, thick, high, pen, { step = 2.4, foot = -0.7, ends = true, crest = pen } = {}) {
  const { l, ux, uz } = EDGE(a, b); if (l < 0.3) return; const n = Math.max(1, Math.min(40, Math.round(l / step))), h = thick / 2, nx = -uz * h, nz = ux * h, at = Array.from({ length: n + 1 }, (_, i) => { const t = (i / n) * l, x = a[0] + ux * t, z = a[1] + uz * t; return [x, z, Math.max(0.12, high(x, z)), t]; });
  const side = (k) => { const list = k > 0 ? at : at.slice().reverse(); m.grid([list.map(([x, z]) => [x + k * nx, foot, z + k * nz]), list.map(([x, z, y]) => [x + k * nx, y, z + k * nz])], pen, { uv: (r, c) => [k > 0 ? list[c][3] : l - list[c][3], r ? list[c][2] - foot : 0], normal: () => [(k * nx) / h, 0, (k * nz) / h], L: l, H: 3 }); };
  side(1); side(-1);
  m.grid([at.map(([x, z, y]) => [x + nx, y, z + nz]), at.map(([x, z, y]) => [x - nx, y, z - nz])], crest, { uv: (r, c) => [at[c][3], r * thick], normal: () => [0, 1, 0], L: l, H: thick });
  if (ends) for (const [p, k] of [[at[0], -1], [at[n], 1]]) { const s = k > 0 ? [[p[0] + nx, p[1] + nz], [p[0] - nx, p[1] - nz]] : [[p[0] - nx, p[1] - nz], [p[0] + nx, p[1] + nz]]; m.face([[s[0][0], foot, s[0][1]], [s[1][0], foot, s[1][1]], [s[1][0], p[2], s[1][1]], [s[0][0], p[2], s[0][1]]], pen, [[0, 0], [thick, 0], [thick, p[2] - foot], [0, p[2] - foot]], thick, 3); }
}
/** Points every `step` metres along a ring. */
export function dotted(r, step) { const out = []; r.forEach((a, i) => { const b = r[(i + 1) % r.length], { l } = EDGE(a, b), n = Math.max(1, Math.min(60, Math.round(l / step))); for (let k = 0; k < n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, k === 0]); }); return out; }
/** A solid over any plan, its top following high(x, z): a wall drawn as an outline, a mound of masonry. lean: metres it draws in on the way up. */
export function solid(m, ring, high, pen, top = pen, { step = 2.6, foot = -0.7, lean = 0, holes = [] } = {}) {
  for (const r of [ring, ...holes]) {
    const upper = lean ? inset(r, lean) ?? r : r;
    r.forEach((a, i) => {
      const b = r[(i + 1) % r.length], c = upper[i], d = upper[(i + 1) % r.length], { l, ux, uz } = EDGE(a, b); if (l < 0.05) return; const n = Math.max(1, Math.min(60, Math.round(l / step))), at = Array.from({ length: n + 1 }, (_, k) => k / n), hs = at.map((t) => Math.max(0.1, high(c[0] + (d[0] - c[0]) * t, c[1] + (d[1] - c[1]) * t))), up = lean ? lean / Math.hypot(lean, hs[0]) : 0;
      m.grid([at.map((t) => [a[0] + (b[0] - a[0]) * t, foot, a[1] + (b[1] - a[1]) * t]), at.map((t, k) => [c[0] + (d[0] - c[0]) * t, hs[k], c[1] + (d[1] - c[1]) * t])], pen, { uv: (q, k) => [at[k] * l, q ? hs[k] - foot : 0], normal: () => [-uz * (1 - up), up, ux * (1 - up)], L: l, H: hs[0] });
    });
  }
  if (top) roof(m, lean ? inset(ring, lean) ?? ring : ring, holes, high, top, { step });
}
/** The top of a plan as one skin, shared corners, at high(x, z); cell: metres between the points inside it, where the photograph is to be seen. */
export function roof(m, ring, holes, high, pen, { step = 2.6, cell = 0 } = {}) {
  const pts = [], cuts = []; for (const r of [ring, ...holes]) { if (pts.length) cuts.push(pts.length); pts.push(...dotted(r, step)); }
  if (!cell) { const t = earcut(pts.flatMap((p) => [p[0], p[1]]), cuts); m.soup(pts.map(([x, z]) => [x, Math.max(0.1, high(x, z)), z]), t, pen); return; }
  // Cut by a net: each mesh of it a piece of its own, corners at the same place get the same colour.
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (const [x, z] of ring) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
  const cut = (poly, axis, v, k) => { const out = []; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], da = (a[axis] - v) * k, db = (b[axis] - v) * k; if (da >= 0) out.push(a); if (da > 0 !== db > 0 && da !== db) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } return out; };
  for (let j = Math.floor(z0 / cell); j <= Math.floor(z1 / cell); j++) { const row = cut(cut(ring, 1, j * cell, 1), 1, (j + 1) * cell, -1); if (row.length < 3) continue; for (let i = Math.floor(x0 / cell); i <= Math.floor(x1 / cell); i++) { const p = cut(cut(row, 0, i * cell, 1), 0, (i + 1) * cell, -1); if (p.length < 3 || areaOf(p) < 0.05) continue; const t = p.length < 5 ? null : earcut(p.flat()); m.soup(p.map(([x, z]) => [x, high(x, z), z]), t ?? (p.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]), pen); } }
}
/** Where a line runs through a plan: [[t0, t1], ...] in metres from a. */
export function within(ring, a, b) {
  const { l, ux, uz } = EDGE(a, b), t = [0, l]; ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length], dx = q[0] - p[0], dz = q[1] - p[1], det = ux * dz - uz * dx; if (Math.abs(det) < 1e-9) return; const s = ((p[0] - a[0]) * dz - (p[1] - a[1]) * dx) / det, k = ((p[0] - a[0]) * uz - (p[1] - a[1]) * ux) / det; if (k >= 0 && k <= 1 && s > 0 && s < l) t.push(s); });
  t.sort((x, y) => x - y); const out = []; for (let i = 0; i + 1 < t.length; i++) { const s = (t[i] + t[i + 1]) / 2; if (t[i + 1] - t[i] > 0.4 && inside(ring, a[0] + ux * s, a[1] + uz * s)) out.push([t[i], t[i + 1]]); }
  return out;
}
