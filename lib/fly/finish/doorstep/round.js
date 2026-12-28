import { MOST } from '../homes/out.js';
import { floorOf } from '../homes/solids.js';

/**
 * Which houses round one stand whole (mount.js), and where: the homes of the rows near by (facts.js makes a sheet of each), and those somebody has drawn (known.js, `sheet`).
 * Pure. Places are map metres, x east, z south; k: map metres a true one there. A house's own frame: x to the right of somebody on the street, z to the street.
 */
export const REACH = { own: [190, 230], home: [150, 185] }; // m from the eye: it is built within the first and let go beyond the second. One that is drawn looks unlike the home of the rows, so it is there earlier
export const FARTHER = 1.3; // where too many stand, the farthest goes for one that is so much nearer
export const DEEP = 7, ROUND = 9; // m from the foremost wall of a drawn house to the middle of the home of the rows on its plot, and round that
const R = 6378137, N = 2 ** 14, RAD = Math.PI / 180, WORDS = 16, KEEP = 8, LOT = 512, SLOT = 0xff00;
export const SPAN = (2 * Math.PI * R) / N; // map metres of a tile

export const mapOf = (lat, lon) => [lon * RAD * R, -Math.asinh(Math.tan(lat * RAD)) * R];
const list = (text) => { try { const l = JSON.parse(text ?? '[]'); return Array.isArray(l) ? l : []; } catch { return []; } }, placed = (at) => { const [lat, lon] = String(at).split(',').map(Number); return Math.abs(lat) < 85 && Math.abs(lon) <= 180 ? mapOf(lat, lon) : null; };

/** The drawn houses of the player's own list: { "sheet": { ... }, "stands": { "at": "lat,lon" of its foremost wall's middle, "front": the heading it looks at } }. */
export function drawnOf(text) {
  return list(text).flatMap((e, i) => { const at = placed(e?.stands?.at), f = Number(e?.stands?.front) * RAD; return e?.sheet?.bodies?.length && at && Number.isFinite(f) ? [{ id: `own ${i}`, sheet: e.sheet, x: at[0], z: at[1], front: [Math.sin(f), -Math.cos(f)], right: [-Math.cos(f), -Math.sin(f)], deep: DEEP, round: ROUND }] : []; });
}
/** What that list knows of other homes: [{ x, z, fact }]. */
export const factsOf = (text) => list(text).flatMap((fact) => { const at = !fact?.sheet && placed(fact?.at); return at ? [{ x: at[0], z: at[1], fact }] : []; });
/** The entry of the home at p, whose half sizes are hw and hd (m), or null. */
export const factAt = (facts, p, k, hw, hd) => facts.find((q) => Math.hypot(q.x - p.x, q.z - p.z) < (Math.max(hw, hd) + 2) * k)?.fact ?? null;

/** The row of home i of a tile, without the place the tile has on the card. */
export function rowOf(t, i) { const row = t.own.slice(i * WORDS, (i + 1) * WORDS); row[3] &= ~SLOT; return row; }
/** 0: the same home, 1: it has changed (a laser has told its roof), 2: another one stands there. */
export function changed(row, t, i) { const o = i * WORDS; if (i >= t.n || row[0] !== t.own[o]) return 2; for (let n = 1; n < WORDS; n++) if (row[n] !== (n === 3 ? (t.own[o + n] & ~SLOT) >>> 0 : t.own[o + n])) return 1; return 0; }
/** Where a home stands and looks, as hmRead (homes/house-shader.js) reads it out of its row. */
export function placeOf(t, i) { const o = i * WORDS, a = t.own[o], turn = ((t.own[o + 1] & 65535) / 65536) * 2 * Math.PI, s = Math.sin(turn), c = Math.cos(turn); return { x: (t.tx - N / 2 + (a & 65535) / 65536) * SPAN, z: (t.ty - N / 2 + (a >>> 16) / 65536) * SPAN, front: [s, c], right: [c, -s], deep: 0, round: 1 }; }

/** The homes of the rows round a place, but for those under a drawn house: [{ id, t, i, d, ... placeOf() }], the nearest first. near(x, z, r, visit): engine._near. */
export function homesRound(near, x, z, k, drawn = [], reach = REACH.home[0]) {
  const out = [], mids = drawn.map((q) => [q.x - q.front[0] * q.deep * k, q.z - q.front[1] * q.deep * k, q.round * k]);
  near(x, z, reach * k, (t, from, to) => { if (t.own) for (let i = from; i < to; i++) { if (t.kept[i * KEEP + 7] & LOT) continue; const p = placeOf(t, i), d = Math.hypot(p.x - x, p.z - z) / k; if (d < reach && !mids.some(([a, b, r]) => Math.hypot(a - p.x, b - p.z) < r)) out.push({ id: `${t.tx}/${t.ty}/${i}`, t, i, d, ...p }); } });
  return out.sort((a, b) => a.d - b.d);
}
/** Who goes and who comes. standing, wanted: [{ id, d, gone: m beyond which it goes }], wanted the nearest first, drawn ones before all. -> { go: [id], come: [...] }. */
export function choose(standing, wanted, most = MOST) {
  const go = standing.filter((h) => h.d > h.gone).map((h) => h.id), left = standing.filter((h) => h.d <= h.gone && !h.deep).sort((a, b) => a.d - b.d), here = new Set(standing.map((h) => h.id)), come = []; let room = most - (standing.length - go.length);
  for (const w of wanted) { if (here.has(w.id)) continue; if (room > 0) { room--; come.push(w); continue; } const last = left.at(-1); if (!last || !(w.deep || last.d > w.d * FARTHER)) break; left.pop(); go.push(last.id); come.push(w); }
  return { go, come };
}

/** m, over the sea: the ground a home stands on, so that its floor lies where the simple one's does. at(x, z): the land there or null; floor: of its sheet. */
export function groundOf(at, p, row, k, floor) { const y = at(p.x, p.z); return y === null ? null : y + floorOf(row, 0, (r, a) => at(p.x + (p.right[0] * r + p.front[0] * a) * k, p.z + (p.right[1] * r + p.front[1] * a) * k) ?? y) - floor; }
/** The same under a drawn house: its middle, or as far up as its floor follows a slope. */
export function standsOn(at, s, k, { wide = 12, deep = 8 } = {}) {
  const mid = [s.x - s.front[0] * deep * k, s.z - s.front[1] * deep * k], y = at(...mid); if (y === null) return null; let up = y;
  for (const [a, b] of [[wide, 0], [-wide, 0], [0, deep], [0, -deep]]) up = Math.max(up, at(mid[0] + (s.right[0] * a + s.front[0] * b) * k, mid[1] + (s.right[1] * a + s.front[1] * b) * k) ?? y);
  return y + (Math.max(y, Math.min(up, y + 1.6)) - y) * 0.8;
}
