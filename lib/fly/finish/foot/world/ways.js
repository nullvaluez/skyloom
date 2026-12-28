import { PLOT } from '../../homes/plot-kinds.js';
import { CELLS, KIND, TILE_UNITS } from '../../land/kit-format.js';

/**
 * Where people walk round a place: the walks beside the streets as the ground canvas paints them, out of the street kits in memory, joined end to end;
 * where a street has none, its right-hand edge. Places are absolute scene coordinates (Mercator metres), widths true metres. No card, no DOM.
 */
const HALF = Math.PI * 6378137, SPAN = (2 * HALF) / 2 ** 14, STEP = SPAN / CELLS;
const WALKS = new Set([PLOT.walk]), ROADS = new Set([PLOT.street]); // HOMES' own kinds
const JOIN = 1.4; // m between two ends that are one

/** Every strip near a place: { a: [x, z], b, wide (m), road }. land: runtime.land; k: scene units a true metre. */
export function stripsNear(land, x, z, r, k) {
  const out = [], { kits, canvas } = land ?? {}; if (!kits || !canvas) return out;
  const c0 = Math.floor((x - r * k + HALF) / STEP), c1 = Math.floor((x + r * k + HALF) / STEP), d0 = Math.floor((z - r * k + HALF) / STEP), d1 = Math.floor((z + r * k + HALF) / STEP), seen = new Set();
  for (let c = c0; c <= c1; c++) for (let d = d0; d <= d1; d++) {
    const tx = Math.floor(c / CELLS), tz = Math.floor(d / CELLS), kit = kits.best(tx, tz); if (!kit) continue; const own = kit.full ? (d - tz * CELLS) * CELLS + (c - tx * CELLS) : 0, unit = SPAN / TILE_UNITS;
    const lines = (g, walk, road, name) => { if (!g || seen.has(`${tx}/${tz}/${name}`)) return; if (!kit.full && name === 's0') seen.add(`${tx}/${tz}/${name}`); const { data: { array: a, stride }, offset } = g.attributes.aLine; for (let n = 0, o = offset; n < g.instanceCount; n++, o += stride) { const kind = a[o + 6]; if (!walk(kind) && !road(kind)) continue; const p = [tx * SPAN - HALF + a[o] * unit, tz * SPAN - HALF + a[o + 1] * unit], q = [tx * SPAN - HALF + a[o + 2] * unit, tz * SPAN - HALF + a[o + 3] * unit]; if (Math.hypot((p[0] + q[0]) / 2 - x, (p[1] + q[1]) / 2 - z) > (r + 40) * k) continue; const key = `${Math.round(p[0])}/${Math.round(p[1])}/${Math.round(q[0])}/${Math.round(q[1])}/${kind}`; if (seen.has(key)) continue; seen.add(key); out.push({ a: p, b: q, wide: a[o + 4] / 100, road: road(kind) }); } };
    lines(kit.strips[own], (n) => n === KIND.walk, (n) => n === KIND.road, 's' + own); lines(canvas.guests?.({ x: c, y: d, zoom: 16 })?.strips, (n) => WALKS.has(n), (n) => ROADS.has(n), 'h' + c + '/' + d);
  }
  return out;
}

/** Strips laid end to end: lists of points at least `least` m long, walks first; a street without a walk beside it gives its edge. */
export function waysOf(strips, k, least = 45) {
  const walks = strips.filter((s) => !s.road), roads = strips.filter((s) => s.road), ways = chain(walks, k, least), taken = (p) => ways.some((w) => w.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 12 * k));
  for (const w of chain(roads, k, least)) { const wide = w.wide, side = w.map((p, i) => { const a = w[Math.max(0, i - 1)], b = w[Math.min(w.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, off = Math.max(0.6, wide / 2 - 0.7) * k; return [p[0] - ((b[1] - a[1]) / l) * off, p[1] + ((b[0] - a[0]) / l) * off]; }); if (!taken(side[side.length >> 1])) { Object.assign(side, { edge: true, long: w.long, wide }); ways.push(side); } }
  return ways;
}
function chain(list, k, least) {
  const free = new Set(list), near = (p, skip) => { let best = null, d = JOIN * k; for (const s of free) { if (s === skip) continue; for (const [e, o] of [[s.a, s.b], [s.b, s.a]]) { const m = Math.hypot(e[0] - p[0], e[1] - p[1]); if (m < d) { d = m; best = [s, o]; } } } return best; }, out = [];
  while (free.size) {
    const s = free.values().next().value; free.delete(s); const line = [s.a, s.b]; let sum = s.wide, n = 1;
    for (const [end, put] of [[() => line.at(-1), (p) => line.push(p)], [() => line[0], (p) => line.unshift(p)]]) for (let i = 0; i < 400; i++) { const e = end(), was = put === undefined ? null : e, next = near(e, null); if (!next) break; const before = line.length > 1 ? (e === line[0] ? line[1] : line.at(-2)) : was, a = Math.atan2(e[1] - before[1], e[0] - before[0]), b = Math.atan2(next[1][1] - e[1], next[1][0] - e[0]); if (Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) > 2.2) break; free.delete(next[0]); put(next[1]); sum += next[0].wide; n++; }
    let long = 0; for (let i = 1; i < line.length; i++) long += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]) / k; if (long >= least) { line.long = long; line.wide = sum / n; out.push(line); }
  }
  return out.sort((a, b) => b.long - a.long);
}

/** Where a line is s metres from its beginning, and which way it runs. */
export function along(line, s, k, out = {}) {
  let left = Math.max(0, s) * k; for (let i = 1; i < line.length; i++) { const a = line[i - 1], b = line[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6; if (left <= l || i === line.length - 1) { const t = Math.min(1, left / l); out.x = a[0] + (b[0] - a[0]) * t; out.z = a[1] + (b[1] - a[1]) * t; out.dx = (b[0] - a[0]) / l; out.dz = (b[1] - a[1]) / l; out.ends = left > l; return out; } left -= l; }
  return out;
}
/** The metre of a line that is nearest to a place, and how far off that is. */
export function nearestOn(line, x, z, k) { let best = 1e9, at = 0, s = 0; for (let i = 1; i < line.length; i++) { const a = line[i - 1], b = line[i], ex = b[0] - a[0], ez = b[1] - a[1], l2 = ex * ex + ez * ez || 1e-9, t = Math.min(1, Math.max(0, ((x - a[0]) * ex + (z - a[1]) * ez) / l2)), d = Math.hypot(a[0] + ex * t - x, a[1] + ez * t - z) / k; if (d < best) { best = d; at = s + (Math.sqrt(l2) * t) / k; } s += Math.sqrt(l2) / k; } return { off: best, at }; }
