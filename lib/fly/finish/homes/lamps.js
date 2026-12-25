import { hash, onDeck, place } from '../land/streets.js';

/**
 * The lamps of a tile where people live: at junctions, bends and the heads of
 * dead ends, and between them along the street; tall ones on through roads and
 * over car parks. Pure: { x, y, dx, dy (to the street), high, kind, seed }, metres.
 * Two tiles must put the same lamp in the same place, or its pool of light is cut
 * at their seam: what is counted along a street is counted on lines of the whole map.
 */
export const LAMP_KIND = { lantern: 0, arm: 1, lot: 2, fuel: 3, candle: 4 };
/** Kind, metres between two, how high, by class of street. */
const STREETS = { minor: [0, 58, 4.2], unclassified: [1, 70, 8], tertiary: [1, 52, 8.5], secondary: [1, 46, 9.5], primary: [1, 40, 10.5], trunk: [1, 44, 11] };

/** origin: where the site's corner lies on the map, in units of a z14 tile (site.m metres each). */
export function lampsOf(site, homes, origin = [0, 0]) {
  const out = [], { chains, heads, T, m } = site, near = new Map(), key = (x, y) => Math.floor(x / 24) * 4096 + Math.floor(y / 24);
  const lived = new Set(homes.map((h) => h.street));
  const put = (x, y, dx, dy, kind, high, least) => {
    if (x < 0 || y < 0 || x > T || y > T || site.inField(x, y)) return; // AIRPORTS lights its own ground
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of near.get(key(x + i * 24, y + j * 24)) ?? []) if (Math.hypot(o.x - x, o.y - y) < least) return;
    const l = Math.hypot(dx, dy) || 1, lamp = { x, y, dx: dx / l, dy: dy / l, kind, high, seed: Math.floor(hash(x * 4, y * 4, 9) * 256) }, k = key(x, y);
    out.push(lamp); (near.get(k) ?? near.set(k, []).get(k)).push(lamp);
  };
  const beside = (c, s, side, kind, high, least) => { if (onDeck(c, s)) return; /* a bridge brings its own, at the height of its road */ const half = (c.street?.wide ?? c.widthM) / 2 + (kind ? 1.6 : 0.9), [x, y, dx, dy] = place(c, s, side * half + (c.street?.off ?? 0)); put(x, y, dy * side, -dx * side, kind, high, least); };
  /** Which side is the first one, whatever way the street was drawn. */
  const first = (c, s) => { const [, , dx, dy] = place(c, s); return dx > 1e-3 || (dx > -1e-3 && dy > 0) ? 1 : -1; };
  /** Places along a street some `every` metres apart, where it crosses the map's own lines: [s, number of the line]. */
  const stops = (c, every) => {
    const S = 2 ** (Math.round(Math.log2((every * 0.9) / m) * 4) / 4), list = [];
    for (let i = 1; i < c.pts.length; i++) { const a = c.pts[i - 1], b = c.pts[i], q = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]) ? 0 : 1, from = origin[q] + a[q] / m, to = origin[q] + b[q] / m, hi = Math.max(from, to); if (from !== to) for (let k = Math.ceil(Math.min(from, to) / S - 0.5); (k + 0.5) * S < hi; k++) list.push([c.s[i - 1] + (((k + 0.5) * S - from) / (to - from)) * (c.s[i] - c.s[i - 1]), k]); }
    return list.length || c.lenM > 60 ? list : [[c.lenM / 2, 0]];
  };
  // Corners first, then heads and bends, then the stretches between.
  for (const c of chains) {
    const row = STREETS[c.cls]; if (!row || c.fenced || c.ramp || (c.cls === 'minor' && !lived.has(c) && !c.street)) continue;
    for (const q of c.cross) { const o = chains[q.other]; if (o.cls === 'service' || !STREETS[o.cls]) continue; const back = (o.street?.wide ?? o.widthM) / 2 + 2.4, on = first(c, q.s) * back, s = q.s + on > 4 && q.s + on < c.lenM - 4 ? q.s + on : q.s - on; beside(c, s, first(c, q.s), row[0], row[2], 26); }
  }
  for (const h of heads) if (lived.has(h.chain)) { const [x, y] = h.p, c = h.chain, i = h.first ? 0 : c.pts.length - 1, b = c.pts[h.first ? 1 : i - 1], l = Math.hypot(b[0] - x, b[1] - y) || 1, r = (h.r ?? 5) + 1; put(x - ((b[0] - x) / l) * r, y - ((b[1] - y) / l) * r, b[0] - x, b[1] - y, 0, 4.2, 26); }
  for (const c of chains) {
    const row = STREETS[c.cls]; if (c.fenced) continue;
    if (c.service === 'parking_aisle' && c.lenM > 18) { for (const [s] of stops(c, 31)) { const [x, y, dx, dy] = place(c, s, 5.5); put(x, y, dy, -dx, LAMP_KIND.lot, 9, 24); } continue; }
    if (!row || c.ramp || (c.cls === 'minor' && !lived.has(c) && !c.street)) continue;
    for (const [s, k] of stops(c, row[1])) beside(c, s, first(c, s) * (row[0] && k & 1 ? -1 : 1), row[0], row[2], row[1] * 0.55);
  }
  return out;
}

/**
 * Candles in paper bags along the kerb, a stride apart: on Christmas Eve and
 * Day whole neighbourhoods of North America set them out. As lamps of their
 * own kind; lamp-points.js shows them on those two nights only. world: where
 * the site lies on the map in metres, so that two tiles agree on who does it.
 */
export function candlesOf(site, homes, world) {
  const out = [], drives = new Map(); for (const h of homes) if (h.drive) (drives.get(h.street) ?? drives.set(h.street, []).get(h.street)).push([h.x + h.fy * h.drive.u + h.fx * (h.D / 2 + h.reach), h.y - h.fx * h.drive.u + h.fy * (h.D / 2 + h.reach)]);
  for (const c of new Set(homes.map((h) => h.street))) if (c.street && c.cls === 'minor' && !c.fenced) for (const side of [-1, 1]) for (let s = 5; s < c.lenM - 4; s += 3.1) {
    const [x, y] = place(c, s, c.street.off + side * (c.street.wide / 2 + 0.55)); if (x < 0 || y < 0 || x > site.T || y > site.T || hash(Math.floor((x + world[0]) / 400), Math.floor((y + world[1]) / 400), 61) > 0.34) continue;
    if (c.cross.some((q) => Math.abs(q.s - s) < 7.5) || drives.get(c)?.some((d) => Math.hypot(d[0] - x, d[1] - y) < 3.4)) continue;
    out.push({ x, y, dx: 0, dy: 0, kind: LAMP_KIND.candle, high: 0.2, seed: Math.floor(hash(x * 4, y * 4, 9) * 240) });
  }
  return out;
}

export const LAMP_WORDS = 4;
/** Lamps as floats for lamp-points.js, which adds the tile's slot. edge: metres the site reaches past the tile, T: the tile's width. */
export function packLamps(lamps, edge, T) {
  const mine = lamps.filter((q) => q.x >= edge && q.y >= edge && q.x < edge + T && q.y < edge + T), out = new Float32Array(mine.length * LAMP_WORDS);
  mine.forEach((q, i) => out.set([(q.x - edge) / T, (q.y - edge) / T, q.kind, Math.round(q.high * 10) + (q.seed + 0.5) / 256], i * LAMP_WORDS));
  return out;
}
