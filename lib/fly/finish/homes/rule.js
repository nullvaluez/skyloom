import { hash, place as along } from '../land/streets.js';

/**
 * Homes where the photograph has not come in time: one a lot on both sides of
 * the streets of a suburb, set back from the kerb, as such a place is built.
 * Pure; the engine builds the tile again from the picture once nobody sees it.
 */
export const LOT_M = ({ lat, lon }) => (lon < -50 && lat > 24 ? 24 : lat < -10 && lon > 110 ? 17 : lat > 36 && lon < 40 ? 14 : 11);
const SUBURB_M = 6000, CELL = 40, ROOFS = [[118, 110, 100], [104, 102, 100], [128, 116, 102], [96, 94, 94], [112, 100, 90]];
/** A roof nobody has seen: one of the usual five by the dice r. */
export const usualRoof = (r) => ROOFS[Math.floor(r * ROOFS.length)].slice();

/** Rectangles as findRoofs finds them, taken for known like a mapped home. lacks(x, y): is the picture missing there? wideAt(x, y): metres of street a lot takes; a tile that brings its own knows by itself where its suburbs lie. Metres in the site. */
export function byRule({ chains, solid, n, cell }, where, lacks, wideAt = null) {
  const streets = chains.filter((c) => c.cls === 'minor' && c.lived), usual = LOT_M(where), out = [], cells = new Map(), key = (x, y) => Math.floor(x / CELL) * 4096 + Math.floor(y / CELL);
  if (!wideAt && streets.reduce((s, c) => s + c.lenM, 0) < SUBURB_M) return out; // in the country a road is no street of homes
  for (const c of streets) for (const side of [1, -1]) for (let s = 8, wide = usual; s + wide / 2 < c.lenM - 8; s += wide) {
    if (wideAt) { const [x, y] = along(c, s); wide = wideAt(x, y); }
    if (c.cross.some((q) => chains[q.other].cls !== 'service' && Math.abs(q.s - s - wide / 2) < wide * 0.8)) continue; // the mouth of a drive takes no lot, and what stands on it is refused below
    const r = (k) => hash(Math.round(c.pts[0][0] + (s + wide / 2) * 3), Math.round(c.pts[0][1]) * side, k), w = wide * (0.6 + 0.14 * r(1)), d = w * ((wide < 16 ? 1.1 : 0.66) + 0.14 * r(2)), [x, y, dx, dy] = along(c, s + wide / 2 + (r(3) - 0.5) * 2, side * (c.widthM / 2 + 7.5 + 3 * r(4) + d / 2));
    if (!lacks(x, y)) continue;
    const free = [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]].every(([a, b]) => { const X = Math.floor((x + (dx * a * w - dy * b * d) / 2) / cell), Y = Math.floor((y + (dy * a * w + dx * b * d) / 2) / cell); return X >= 0 && Y >= 0 && X < n && Y < n && !solid[Y * n + X]; });
    if (!free) continue;
    let near = false; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of cells.get(key(x + i * CELL, y + j * CELL)) ?? []) if (Math.hypot(o.x - x, o.y - y) < (o.w + w) * 0.56) near = true;
    if (near) continue;
    const h = { x, y, w, d, turn: Math.atan2(dy, dx), sure: 0.5, firm: 0.5, rough: 0, warm: 0.04, rgb: usualRoof(r(5)), known: true, high: 0, pair: null, chain: c, side }; out.push(h); const q = key(x, y); (cells.get(q) ?? cells.set(q, []).get(q)).push(h);
  }
  return out;
}
