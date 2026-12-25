import { add, ccw } from './kit.mjs';

/** Walls with real openings, for buildings a facade sheet would flatten: arcades, tall barred windows, ruins one sees the sky through. */

/** Openings in rows: [[foot, head], ...] over a stretch from..to of a wall, one in each bay, `w` wide: [left, right, foot, head]. */
export const grid = (from, to, bay, w, rows) => { const n = Math.max(1, Math.round((to - from) / bay)), s = (to - from) / n; return rows.flatMap(([lo, hi, own]) => Array.from({ length: n }, (_, i) => { const c = from + (i + 0.5) * s, h = (own ?? w) / 2; return [c - h, c + h, lo, hi]; })); };
/** The outline of an opening; `arch`: its head is a half circle. */
const outline = ([l, r, lo, hi], arch, steps) => { if (!arch) return [[l, lo], [r, lo], [r, hi], [l, hi]]; const w = (r - l) / 2, c = (l + r) / 2, out = [[l, lo], [r, lo]]; for (let i = 0; i <= steps; i++) { const t = (Math.PI * i) / steps; out.push([c + w * Math.cos(t), hi - w + w * Math.sin(t)]); } return out; };
/**
 * An upright wall from a to b ([x, z], its outside as in Kit.wall) between two heights, `t` thick, with openings in metres along it and above y0.
 * glass: the surface that stands in them; without it one looks through and sees the wall's other side.
 */
export function pierced(k, a, b, y0, y1, openings, { wall, glass, t = 0.5, arch = false }) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), right = [(b[0] - a[0]) / L, 0, (b[1] - a[1]) / L], n = [-right[2], 0, right[0]], at = (u, y, d) => add(add([a[0], y, a[1]], right, u), n, d), H = y1 - y0;
  const fit = openings.filter(([l, r, lo, hi]) => l > 0.05 && r < L - 0.05 && lo > 0.05 && hi < H - 0.05);
  if (!fit.length || k.lod > 1 || (k.lod && glass)) {
    k.use(wall).wall(a, b, y0, y1); if (!glass) k.wall(b, a, y0, y1);
    if (glass && k.lod < 2) { k.use(glass); for (const [l, r, lo, hi] of fit) k.face([at(l, y0 + lo, 0.05), at(r, y0 + lo, 0.05), at(r, y0 + hi, 0.05), at(l, y0 + hi, 0.05)], null, n); }
    return;
  }
  k.use(wall).plate([[0, 0], [L, 0], [L, H], [0, H]], fit.map((o) => outline(o, arch, 8)), t, { origin: at(0, y0, -t / 2), right, back: !glass, rim: !glass, smoothHoles: arch });
  if (glass) { k.use(glass); for (const [l, r, lo, hi] of fit) k.face([at(l, y0 + lo, 0.03 - t), at(r, y0 + lo, 0.03 - t), at(r, y0 + hi, 0.03 - t), at(l, y0 + hi, 0.03 - t)], null, n); }
}
/** A building on its outline ([x, z] in any order): pierced walls, a flat roof behind a parapet. rows, bay, w: its windows; plain: indices of walls without any. */
export function block(k, ring, y0, y1, { wall, glass, roof, rows = [], bay = 4, w = 1.4, arch, t, parapet = 0.9, plain = [], margin = 1 }) {
  const r = ccw(ring);
  r.forEach((a, i) => { const b = r[(i + 1) % r.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); pierced(k, a, b, y0, y1, plain.includes(i) || L < bay * 0.8 ? [] : grid(margin, L - margin, bay, w, rows), { wall, glass, arch, t }); });
  if (roof) { k.use(roof).cap(r, y1 - parapet); if (parapet > 0.2 && k.lod < 2) { k.use(wall); r.forEach((a, i) => k.wall(r[(i + 1) % r.length], a, y1 - parapet, y1)); } }
  return r;
}
