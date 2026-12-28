import { KEEP } from './build.js';
import { HOMES_A_LINE, WORDS } from './row.js';

/**
 * The same homes of a tile built once more, because a laser has told the roofs of some of them or the photograph where their drives lead (../numbers/laser/): which ones look otherwise now, and the exchange of them
 * one by one, each while nobody sees it or the ground round it. Rows change in place; what lies and stands round a home, the number on its roof and that at its door go with it. Pure.
 */
const SLOT = 0xffff00ff; // the byte of a row that says where its tile stands at the moment

/** The homes that differ, by their place in the list; null where they are not the same homes. */
export function differ(own, made, n) {
  const out = []; for (let i = 0; i < n; i++) { const o = i * WORDS; if (own[o + 1] >>> 16 !== made[o + 1] >>> 16) return null; for (let k = 0; k < WORDS; k++) if ((own[o + k] ^ made[o + k]) & (k === 3 ? SLOT : -1)) { out.push(i); break; } }
  return out;
}

/**
 * One list out of two builds of a tile: what belongs to the homes `ids` (a Set) from the new one, all else from the old one. A list: { rows, from: where each of its cells begins, of: whose each row is, words: of a row };
 * order(rows, o): what they are sorted by within a cell; fit(rows, o): makes a row of the new build one of this tile.
 */
export function blend(old, made, ids, order = null, fit = null) {
  const { words } = old, cells = old.from.length - 1, from = new Uint32Array(cells + 1), pick = []; // rows by their number, those of the new build from `many` on
  const many = old.of.length; for (let c = 0; c < cells; c++) {
    const a = [], b = []; for (let i = old.from[c]; i < old.from[c + 1]; i++) if (!ids.has(old.of[i])) a.push(i); for (let i = made.from[c]; i < made.from[c + 1]; i++) if (ids.has(made.of[i])) b.push(i);
    let k = 0; for (const i of a) { if (order) for (const v = order(old.rows, i * words); k < b.length && order(made.rows, b[k] * words) < v; k++) pick.push(many + b[k]); pick.push(i); } for (; k < b.length; k++) pick.push(many + b[k]); from[c + 1] = pick.length;
  }
  const rows = new old.rows.constructor(pick.length * words), of = new Uint16Array(pick.length); pick.forEach((i, n) => { const [l, j] = i < many ? [old, i] : [made, i - many]; rows.set(l.rows.subarray(j * words, (j + 1) * words), n * words); of[n] = l.of[j]; if (l === made) fit?.(rows, n * words); });
  return { rows, from, of, words };
}

/** Puts homes `ids` of the new build in the place of the old ones: into t.own, t.kept, and what is written on them and stands round them. Returns the lines of the texture that have changed, counted in the tile. */
export function exchange(t, made, ids) {
  const lines = new Set(), gone = new Set(ids), { slot } = t;
  for (const i of ids) {
    const o = i * WORDS, seat = t.own[o + 3] & 0xff00; for (let k = 0; k < WORDS; k++) t.own[o + k] = made.rows[o + k]; t.own[o + 3] = ((t.own[o + 3] & SLOT) | seat) >>> 0;
    for (const k of [4, 5, 6]) t.kept[i * KEEP + k] = made.kept[i * KEEP + k]; t.parts?.delete(i); lines.add(Math.floor(i / HOMES_A_LINE));
  }
  for (const kind of ['signs', 'plates']) if (t[kind]?.of && made[kind]?.of) t[kind] = blend(t[kind], made[kind], gone, null, (rows, o) => { rows[o + 1] = ((rows[o + 1] & 0xff00ffff) | (slot << 16)) >>> 0; });
  if (t.things?.of && made.things?.of) t.things = { ...t.things, ...blend({ words: 4, ...t.things }, made.things, gone, null, (rows, o) => { rows[o] += slot; }) }; return lines;
}
