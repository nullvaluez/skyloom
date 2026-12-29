import { hash } from '../land/streets.js';
import { LOT_M, byRule, usualRoof } from './rule.js';
import { FORM, XMAS } from './row.js';
import { readLand, streetsNear } from './site.js';
import { dress, factsAt } from './styles.js';
import { farTaken } from './halls-taken.js';
import { amongTowers } from './taken.js';
import { BODY, LOOK } from './world/kinds.js';
import { quarterHome } from './quarter/home.js';
import { findQuarter, packQuarter } from './quarter/pack.js';

/**
 * The homes of a tile as one sees them from two kilometres on, 16 bytes each, one texel of RGBA32UI:
 *
 *   x  place in the tile u16 v16
 *   y  front 9 | width, depth 7 7 (.25 m) | eaves 5 (2 m + .25) | ridge runs back to front 1, hipped 1 | there is one 1 | flat 1
 *   z  roof, walls: 5 6 5 each
 *   w  pitch 4 (.2 + .06) | dice 12 | evening 8 | Christmas lights: their colours 3, there are some 1 (row.js), when they come on 4 (yule.js)
 *
 * farTile() places them by the map alone (far.worker.js): the houses it knows, and where it knows the streets of
 * a suburb only, one a lot (rule.js), dressed as the near ones are (styles.js).
 * What the photograph finds later is packed by the same packFar() and takes their place.
 */
export const FAR_WORDS = 4, PAGE = 64, BLOCKS = 8;
/** The map's survey cells in a z14 tile (horizon-fill/coverage.js). */
const CELLS = 16, SIDE = 1024, Z = 14;
/** Metres a side of the lots of an old quarter, as one sees them from two kilometres on. */
const LOTS = [21, 38];
/** Metres of small streets within 290 m of a place from which on people live there side by side, the squares of the count, and the mapped houses round a lot that say the map knows this street. */
const STREETS_M = 1500, WINDOW = 2, NEAR_M = 75, KNOWN = 3;

const STRUNG = XMAS.eaves | XMAS.gables | XMAS.ridge;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), byte = (v, step, from, most) => clamp(Math.round((v - from) / step), 0, most);
const paint = ([r, g, b]) => (byte(r, 255 / 31, 0, 31) << 11) | (byte(g, 255 / 63, 0, 63) << 5) | byte(b, 255 / 31, 0, 31);

/** homes: dressed (styles.js), x, y their body's middle in metres from the tile's corner; T: the tile's side. In whole pages of neighbours, the rest of the last page empty. */
export function packFar(homes, T) {
  const at = (v) => clamp(Math.floor((v / T) * BLOCKS), 0, BLOCKS - 1), spread = (v) => (v & 1) | ((v & 2) << 1) | ((v & 4) << 2), of = (h) => spread(at(h.x)) | (spread(at(h.y)) << 1); // neighbours in a square come one after another
  const list = homes.map((h) => [of(h), h]).sort((a, b) => a[0] - b[0]), rows = new Uint32Array(Math.ceil(list.length / PAGE) * PAGE * FAR_WORDS);
  list.forEach(([, h], i) => {
    const o = i * FAR_WORDS, turn = Math.round(((Math.atan2(h.fx, h.fy) / (2 * Math.PI) + 1) % 1) * 512) & 511;
    rows[o] = (clamp(Math.round((h.x / T) * 65536), 0, 65535) | (clamp(Math.round((h.y / T) * 65536), 0, 65535) << 16)) >>> 0;
    rows[o + 1] = (turn | (byte(h.w, 0.25, 0, 127) << 9) | (byte(h.d, 0.25, 0, 127) << 16) | (byte(h.H, 0.25, 2, 31) << 23) | (h.form & FORM.back ? 1 << 28 : 0) | (h.form & FORM.hip || h.style & LOOK.world && h.form & (BODY.lantern | BODY.round) ? 1 << 29 : 0) | (1 << 30) | (h.style & LOOK.world && h.form & BODY.flat ? 1 << 31 : 0)) >>> 0;
    rows[o + 2] = (paint(h.roofRgb) | (paint(h.paint) << 16)) >>> 0;
    rows[o + 3] = (byte(h.pitch, 0.06, 0.2, 15) | ((h.seed >> 4) << 4) | ((h.evening & 255) << 16) | ((h.lights & 7) << 24) | (h.christmas & STRUNG ? 1 << 27 : 0) | ((h.when ?? 0) << 28)) >>> 0;
  });
  return { rows, n: list.length };
}

/** What stands beside a street in a frame of its own: { W along it, D deep, fx, fy to the street }. */
function facing(h, street) {
  const c = Math.cos(h.turn), s = Math.sin(h.turn);
  let front = h.side ? [h.side * s, -h.side * c] : null;
  if (!front) { const to = street(h.x, h.y); front = to ? [to.x - h.x, to.y - h.y] : [-s, c]; }
  const along = Math.abs(front[0] * c + front[1] * s) < Math.abs(-front[0] * s + front[1] * c), ahead = along ? [-s, c] : [c, s], sign = ahead[0] * front[0] + ahead[1] * front[1] < 0 ? -1 : 1;
  return { ...h, W: along ? h.w : h.d, D: along ? h.d : h.w, fx: ahead[0] * sign, fy: ahead[1] * sign };
}

/** Metres of streets people may live on. */
function smallStreets(vt, m) { const l = vt.layers.transportation; let sum = 0; for (let i = 0; i < l.length; i++) { const f = l.feature(i); if (f.type === 2 && f.properties.class === 'minor') for (const r of f.loadGeometry()) for (let k = 1; k < r.length; k++) sum += Math.hypot(r[k].x - r[k - 1].x, r[k].y - r[k - 1].y) * m; } return sum; }

/** Where homes stand in the z14 tile x, y by its map alone: { homes, cells: how many in each of its 16 x 16 survey cells, dense, place, T }, or null where nobody lives in a house. */
function standing(vt, x, y, xmas = false) {
  if (!vt?.layers.transportation || amongTowers(vt)) return null;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / 2 ** Z))) * 180) / Math.PI, lon = ((x + 0.5) / 2 ** Z) * 360 - 180, m = ((2 * Math.PI * 6378137) / 2 ** Z / 4096) * Math.cos((lat * Math.PI) / 180), T = 4096 * m;
  const facts = factsAt({ lat, lon }, 0), town = findQuarter(vt, m, T, facts.packed), packed = town ? packQuarter({ ...town, vt, m, side: T, size: LOTS, cell: 2 }) : []; // wall to wall: from afar two or three houses are one
  const { homes: mapped, dense } = farTaken(vt, x, y); if (!mapped.size && !packed.length && smallStreets(vt, m) < STREETS_M / 3) return null; // open country, most tiles of a flight: nothing to look for
  const site = { ...readLand(vt, m, SIDE, T / SIDE), n: SIDE, cell: T / SIDE }, street = streetsNear(site.chains), at = (v) => clamp(Math.floor((v / T) * CELLS), 0, CELLS - 1), cellAt = (X, Y) => at(Y) * CELLS + at(X);
  const known = [...mapped.values()].filter((q) => q.x >= 0 && q.y >= 0 && q.x < 4096 && q.y < 4096).map((q) => ({ x: q.x * m, y: q.y * m, w: q.w * m, d: q.d * m, turn: q.turn, high: q.high, pair: q.pair, rgb: usualRoof(hash(Math.round(q.x), Math.round(q.y))) }));
  // How many metres of small streets lie in each cell, and round it; the homes of a street are as large as those the map knows beside it.
  const metres = new Float64Array(CELLS * CELLS), grid = new Map(), key = (X, Y) => Math.floor(X / NEAR_M) * 4096 + Math.floor(Y / NEAR_M), put = (h, X, Y) => (grid.get(key(X, Y)) ?? grid.set(key(X, Y), []).get(key(X, Y))).push([X, Y, h]);
  for (const c of site.chains) if (c.cls === 'minor' && c.lived) for (let i = 1; i < c.pts.length; i++) { const [a, b] = [c.pts[i - 1], c.pts[i]], X = (a[0] + b[0]) / 2, Y = (a[1] + b[1]) / 2; if (X >= 0 && Y >= 0 && X < T && Y < T) metres[cellAt(X, Y)] += Math.hypot(a[0] - b[0], a[1] - b[1]); }
  for (const b of site.mapped) if (b.area > 40) { const [X, Y] = b.outer.reduce((s, p) => [s[0] + p[0] / b.outer.length, s[1] + p[1] / b.outer.length], [0, 0]); put(b.area, X, Y); }
  const round = (X, Y) => { const near = []; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const q of grid.get(key(X + i * NEAR_M, Y + j * NEAR_M)) ?? []) if (Math.hypot(q[0] - X, q[1] - Y) < NEAR_M) near.push(q[2]); return near; };
  const lived = (X, Y) => { const I = at(X), J = at(Y); let sum = 0, all = 0; for (let j = J - WINDOW; j <= J + WINDOW; j++) for (let i = I - WINDOW; i <= I + WINDOW; i++) if (i >= 0 && j >= 0 && i < CELLS && j < CELLS) { sum += metres[j * CELLS + i]; all++; } return sum >= (STREETS_M * all) / (2 * WINDOW + 1) ** 2; };
  // Where the map knows some houses of a quarter, those beside them are of their kind: small ones stand on narrow lots.
  const sizes = Array.from({ length: CELLS * CELLS }, () => []); for (const h of known) sizes[cellAt(h.x, h.y)].push(h.w * h.d);
  const lots = sizes.map((_, c) => { const I = c % CELLS, J = (c - I) / CELLS, near = []; for (let j = Math.max(0, J - WINDOW); j <= Math.min(CELLS - 1, J + WINDOW); j++) for (let i = Math.max(0, I - WINDOW); i <= Math.min(CELLS - 1, I + WINDOW); i++) near.push(...sizes[j * CELLS + i]); return near.length < 5 ? 0 : clamp(near.sort((a, b) => a - b)[near.length >> 1] / 9, 12, 26); }), usual = LOT_M({ lat, lon });
  const ruled = byRule(site, { lat, lon }, (X, Y) => X >= 0 && Y >= 0 && X < T && Y < T && !town?.zone(X, Y) && lived(X, Y) && round(X, Y).length < KNOWN, (X, Y) => lots[cellAt(X, Y)] || usual);
  const cells = new Uint8Array(CELLS * CELLS), homes = known.concat(ruled); if (!homes.length && !packed.length) return null;
  for (const h of homes) { const c = cellAt(h.x, h.y); if (cells[c] < 255) cells[c]++; }
  for (const q of packed) { const c = cellAt(q.x, q.y); if (cells[c] < 255) cells[c]++; }
  return { homes, lots: packed, cells, dense, street, place: { lat, lon, ...(xmas && { xmas, x, y }) }, T };
}
/** The cells of that, for CITY's far worker. */
export const homedCells = (vt, x, y) => standing(vt, x, y)?.cells;
/** { rows, n, cells, dense: near by CITY draws them }, or null. xmas: FINISH_XMAS, which a worker does not know. */
export function farTile(vt, x, y, xmas) {
  const s = standing(vt, x, y, xmas); if (!s) return null;
  const homes = s.homes.map((h) => { const o = facing(h, s.street); o.seed = Math.floor(hash(o.x * 4, o.y * 4, 3) * 65536); o.kin = o.W * o.D; o.guess = true; return dress(o, s.place); }).concat(s.lots.map((q) => { const h = quarterHome(q, factsAt(s.place, q.seed), s.place); h.H = ((h.what & 7) + ((h.what >>> 6) & 7 || 1)) * 0.5 * h.hs + 0.4; return h; }));
  return { ...packFar(homes, s.T), cells: s.cells, dense: s.dense };
}
