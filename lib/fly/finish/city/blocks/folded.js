import earcut from 'earcut';
import { KIND } from '../families.js';
import { ridges } from './ridges.js';

/**
 * A folded roof over a mapped plan (ridges.js): slopes from every street and
 * court, a gable on every wall shared with a neighbour, so that a block closes
 * into one roofscape with its courts left open.
 *
 * look (atlas/city-look.js `roof`): { steep: [run, rise] of a lower, steep part or
 * null, pitch: rise a metre above it, most: metres the whole may rise, drop: how far
 * the eaves lie under the mapped height, over: metres the eaves stand out, cap }
 */
const area2 = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return a; };
/** Without corners that stand less than `tol` metres off the line. */
function plainer(ring, tol) {
  const r = ring.slice();
  for (let i = 0; i < r.length && r.length > 4;) {
    const a = r[(i + r.length - 1) % r.length], b = r[i], c = r[(i + 1) % r.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if ((l > 1e-6 ? Math.abs((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / l : 0) < tol) { r.splice(i, 1); i = Math.max(0, i - 1); } else i++;
  }
  return r;
}

/**
 * rings: the plan in tile units. o: { m, H, look, heightAt(x, y) of a neighbour outside (0 open ground, -1 this building) }
 * Returns { eave, ridge, rise(t), faces, tops, gables, fronts, at(x, y) } in metres from the plan's first corner, or null.
 */
export function foldedRoof(rings, { m, H, look, heightAt }) {
  const o = rings[0][0], plan = rings.map((r) => plainer(r.map((p) => [(p.x - o.x) * m, (p.y - o.y) * m]), 0.3)); if (plan.some((r) => r.length < 3)) return null;
  // A wall shared with a neighbour of some height stands up as a gable.
  const party = plan.map((r, q) => { const out = area2(r) > 0 === (q === 0) ? 1 : -1; return r.map((a, i) => {
    const b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1.2) return false;
    const nx = (out * (b[1] - a[1])) / l, ny = (-out * (b[0] - a[0])) / l; let n = 0;
    for (const s of [0.22, 0.5, 0.78]) { const x = a[0] + (b[0] - a[0]) * s, y = a[1] + (b[1] - a[1]) * s; let h = heightAt(o.x + (x + nx * 1.1) / m, o.y + (y + ny * 1.1) / m); if (h < 0) h = heightAt(o.x + (x + nx * 2) / m, o.y + (y + ny * 2) / m); if (h > Math.max(2.5, H * 0.42)) n++; }
    return n > 1;
  }); });
  if (party.every((r) => r.every(Boolean))) return null;
  const [run, up] = look.steep && H > 9 ? look.steep : [0, 0], shape = ridges(plan, { gable: (r, i) => party[r][i], breaks: run ? [run] : [], cap: look.cap ?? 8 });
  if (!shape) return null;
  const most = Math.min(look.most, H * 0.42), low = Math.min(up, most * 0.7), pitch = shape.far > run ? Math.min(look.pitch, (most - low) / (shape.far - run)) : 0;
  const rise = (t) => (t <= run ? (run ? (t / run) * low : 0) : low + (t - run) * pitch), eave = H - Math.min(look.drop, H * 0.36, rise(shape.far));
  if (eave < 2.2) return null;
  return { smoothed: plan.some((r, i) => r.length !== rings[i].length), eave, ridge: eave + rise(shape.far), rise, run, far: shape.far, over: look.over ?? 0, faces: shape.faces.filter((f) => !f.up), gables: shape.faces.filter((f) => f.up), tops: shape.tops, plan, party, o };
}

/** Draws it. top(p, h, tier) and wall(p, h, along) put a corner of a slope and of a gable and answer its number. */
export function drawFolded(roof, { m, idx, top, wall }) {
  const { o, eave, rise, run, over } = roof, back = ([x, y]) => ({ x: o.x + x / m, y: o.y + y / m });
  const tier = (t) => (t <= 0.02 ? 0 : t <= run + 0.02 || !run ? 1 : 2); // 0 eaves, 1 break or ridge, 2 above a break: the material draws its lines there
  // Faces share their corners: the material takes the normals from the picture.
  const known = new Map(), corner = (p) => { const key = (Math.round(p[0] * 20) + 8192) * 65536 * 64 + (Math.round(p[1] * 20) + 8192) * 128 + Math.round(p[2] * 4 + 8); let v = known.get(key); if (v === undefined) known.set(key, v = top(back(p), eave + (p[2] < 0 ? p[2] * Math.min(1, rise(1)) : rise(p[2])), tier(p[2]))); return v; };
  for (const f of roof.faces) {
    let pts = f.pts;
    if (over && pts[0][2] === 0 && pts.at(-1)[2] === 0) { // the eaves stand out over the wall, on the lines of the hips
      const out = (p, q) => { const e = over / Math.max(0.2, q[2]); return [p[0] - (q[0] - p[0]) * e, p[1] - (q[1] - p[1]) * e, -over]; };
      pts = [out(pts[0], pts[1]), ...pts.slice(1, -1), out(pts.at(-1), pts.at(-2))];
    }
    const n = pts.length, v = pts.map(corner); let convex = true;
    for (let i = 0; convex && i < n; i++) { const a = pts[i], b = pts[(i + 1) % n], c = pts[(i + 2) % n]; convex = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) > -1e-3; }
    // The rings of ridges.js run against the clock in x and y; seen from above, with y to the south, they must run the other way.
    if (convex) { for (let i = 1; i + 1 < n; i++) if (v[0] !== v[i] && v[i] !== v[i + 1] && v[0] !== v[i + 1]) idx.push(v[0], v[i + 1], v[i]); continue; }
    const flat = []; for (const p of pts) flat.push(p[0], p[1]);
    const t = earcut(flat);
    for (let i = 0; i < t.length; i += 3) { const a = pts[t[i]], b = pts[t[i + 1]], c = pts[t[i + 2]], turned = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) > 0; idx.push(v[t[i]], v[t[i + (turned ? 1 : 2)]], v[t[i + (turned ? 2 : 1)]]); }
  }
  for (const f of roof.gables) {
    const at = f.pts.map((p) => p[0] * f.dx + p[1] * f.dy), flat = f.pts.flatMap((p, i) => [at[i], rise(p[2])]), first = Math.min(...at), v = f.pts.map((p, i) => wall(back(p), eave + rise(p[2]), at[i] - first)), t = earcut(flat);
    for (let i = 0; i < t.length; i += 3) { const [a, b, c] = [t[i], t[i + 1], t[i + 2]], turned = (at[b] - at[a]) * (flat[c * 2 + 1] - flat[a * 2 + 1]) - (at[c] - at[a]) * (flat[b * 2 + 1] - flat[a * 2 + 1]) > 0; idx.push(v[a], v[turned ? b : c], v[turned ? c : b]); }
  }
  for (const [outer, ...courts] of roof.tops) {
    const flat = [], holes = [], pts = []; [outer, ...courts].forEach((r, i) => { if (i) holes.push(pts.length); for (const p of r) { pts.push(p); flat.push(p[0], p[1]); } });
    const v = pts.map(corner), t = earcut(flat, holes.length ? holes : null);
    for (let i = 0; i < t.length; i += 3) { const [a, b, c] = [pts[t[i]], pts[t[i + 1]], pts[t[i + 2]]], turned = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) > 0; idx.push(v[t[i]], v[t[i + (turned ? 1 : 2)]], v[t[i + (turned ? 2 : 1)]]); }
  }
}
export const GABLE = KIND.wall | KIND.blank | KIND.plain;
