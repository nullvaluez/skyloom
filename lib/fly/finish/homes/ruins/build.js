import { hash } from '../../land/streets.js';
import { clipRing } from '../../../toy-world/worker/geom.js';
import { Mason } from '../towers/mason.js';
import { holds, rectangle } from '../plans.js';
import { areaOf, clean, clamp } from './shape.js';
import { formOf } from './forms.js';

/** The ruins of a tile (find.js) as geometry for towers/store.js, in the manner of the land (forms.js). Worker side, pure. */
const SPAN = (2 * Math.PI * 6378137) / 2 ** 14, N = 2 ** 14, SMALL_M2 = 8, CROWD_M = 45, MOST = 170000; // the richest tile we know, Prambanan, needs 156,000 corners, the Forum Romanum with its 1,380 ruins 125,000
/** A pyramid or a mound as large as this, square metres and mean width, stands in the survey of heights already: its photograph lies on it. */
const HILL = { area: 8000, thin: 42 };

/** The way from a place to the nearest path people walk on, a paved street of the old town first: [x, z], or null. units of the tile. */
function pathsOf(vt) {
  const l = vt.layers.transportation, out = []; for (let i = 0; i < (l?.length ?? 0); i++) { const f = l.feature(i), p = f.properties; if (f.type !== 2 || !['path', 'track', 'minor', 'service', 'tertiary'].includes(p.class)) continue; const k = p.subclass === 'pedestrian' ? 0.35 : p.class === 'path' ? 1 : 1.6; for (const g of f.loadGeometry()) for (let q = 1; q < g.length; q++) out.push([g[q - 1].x, g[q - 1].y, g[q].x, g[q].y, k]); }
  return (x, y) => { let best = Infinity, way = null; for (const [ax, ay, bx, by, k] of out) { const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1), ex = ax + dx * t - x, ey = ay + dy * t - y, d = Math.hypot(ex, ey) * k; if (d < best) { best = d; way = [ex, ey]; } } const l = way && Math.hypot(...way); return l > 0.5 ? [way[0] / l, way[1] / l] : [0, 1]; };
}

/**
 * vt: a tile with vt.ruins; base: the store's; photo(x, y) -> rgb or null: the colour of the photograph at a place of the tile (its units).
 * -> { n, bytes, mass, fine, list, left: how many found no room } or null.
 */
export function buildRuins(vt, x14, y14, [bx, bz], photo = null) {
  const found = vt.ruins; if (!found?.list.length) return null; let left = 0;
  const { list, m } = found, mason = new Mason(), ox = (x14 - N / 2) * SPAN - bx, oz = (y14 - N / 2) * SPAN - bz, way = pathsOf(vt), small = list.filter((q) => q.area < SMALL_M2), coarse = clamp(Math.sqrt(list.length / 240), 1, 2.6), started = [];
  for (const q of list.slice().sort((a, b) => b.area - a.area)) { // the largest first: what is `left` when a tile is full are the smallest
    if (mason.n > MOST) { left++; continue; }
    const cut = clipRing(q.rings[0], 4096); if (cut.length < 3) continue; const R = rectangle(cut); if (!R) continue; let { w, d, turn } = R; if (d > w) { [w, d] = [d, w]; turn += Math.PI / 2; }
    const local = (r) => r.map((p) => [(p.x - R.x) * m, (p.y - R.y) * m]), ring = clean(local(cut)); if (ring.length < 3) continue; const area = areaOf(ring); if (area < 0.25) continue;
    const holes = q.rings.slice(1).map((r) => clean(local(clipRing(r, 4096)), 0.15, true)).filter((r) => r.length > 2 && areaOf(r) > 2); let round = 0; ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]; round += Math.hypot(b[0] - a[0], b[1] - a[1]); });
    // A wall round a court is no hill, however large the court: Angkor Wat's outer gallery.
    const solid = area - holes.reduce((s, r) => s + areaOf(r), 0), edges = holes.reduce((s, r) => s + r.reduce((t, a, i) => { const b = r[(i + 1) % r.length]; return t + Math.hypot(b[0] - a[0], b[1] - a[1]); }, 0), round);
    if (solid > HILL.area && (2 * solid) / edges > HILL.thin) continue;
    const look = photo && ((x, z) => photo(R.x + x / m, R.y + z / m)); let tone = null;
    if (look) { const sum = [0, 0, 0]; let n = 0; for (let i = 0; i < ring.length && i < 40; i++) for (const k of [1, 0.55]) { const c = look(ring[i][0] * k, ring[i][1] * k); if (c) { for (let e = 0; e < 3; e++) sum[e] += c[e]; n++; } } if (n) tone = sum.map((v) => v / n); }
    const x0 = -R.x * m, z0 = -R.y * m, x1 = (4096 - R.x) * m, z1 = (4096 - R.y) * m, rim = (a, b, i, v) => Math.abs(a[i] - v) < 0.2 && Math.abs(b[i] - v) < 0.2;
    mason.site(ox + (R.x / 4096) * SPAN, oz + (R.y / 4096) * SPAN, 0, q.seed, Math.hypot(w, d) * m / 2);
    const known = { ring, holes, W: w * m, D: d * m, turn, area: solid, thin: (2 * solid) / edges, high: q.high, low: q.low, seed: q.seed, facts: q.facts, name: q.name, theatre: q.theatre, tone, look, coarse, great: !!q.facts.lit, get gate() { return way(R.x, R.y); }, get small() { return area > 60 ? small.filter((o) => o !== q && holds(q.rings[0], o.x, o.y)).length : 0; }, get crowd() { const far = area < 40 ? CROWD_M : CROWD_M * 2; let n = 0; for (const o of small) if (Math.hypot(o.x - q.x, o.y - q.y) * m < far) n++; return n; }, r: (n) => hash(q.seed, n * 7919 + 13), cut: (a, b) => rim(a, b, 0, x0) || rim(a, b, 0, x1) || rim(a, b, 1, z0) || rim(a, b, 1, z1) };
    const at = [mason.v.length, mason.mass.length, mason.fine.length, mason.n], stood = mason.list.length; try { formOf(known)(mason, known); mason.done(); if (holes.some((r) => areaOf(r) > 0.2 * area)) for (let i = stood; i < mason.list.length; i++) mason.list[i].hollow = true; } catch (e) { mason.v.length = at[0]; mason.mass.length = at[1]; mason.fine.length = at[2]; mason.n = at[3]; started.push(`${q.facts.manner} ${Math.round(area)}: ${e.message}`); }
  }
  const out = mason.arrays(); if (started.length) out.failed = started; return out.n ? Object.assign(out, { left }) : null;
}
