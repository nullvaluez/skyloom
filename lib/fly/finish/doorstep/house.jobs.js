import { paintOf } from '../numbers/facts.js';
import { given } from '../pace/serve.js';
import { sheetOf } from './facts.js';
import { buildHouse, frameOf } from './house.js';
import { readKit } from './kit.js';
import { rowsOf } from './number.js';

/**
 * For the workshop (finish/pace/workshop.js): builds a house, a third of a second beside the page. sheet: a drawn one; or row: a home of the rows (homes/row.js), fact: what
 * somebody knows of it, season: { leaf, autumn }. kit: the address of its parts; sun: the way to it in the house's frame; level: how plain (levelOf in mesh.js).
 */
let kit = null; const known = new Map(), KEPT = 24;
/** The sheet of a home: a house is asked for at three levels and for its number, one after the other. */
function whole({ sheet, row, fact = null, season = null }) {
  if (sheet) return sheet; const key = `${row.join()} ${JSON.stringify([fact, season])}`; if (!known.has(key)) known.set(key, sheetOf(row, 0, { fact, season, tone: paintOf }));
  const out = known.get(key); known.delete(key); known.set(key, out); if (known.size > KEPT) known.delete(known.keys().next().value); return out;
}
export const jobs = {
  /** null: of this home there is no sheet, it stays as it is. */
  async house({ sun, level = 0, kit: url, ...home }, { fetch }) {
    kit ??= fetch(url).then((r) => { if (!r.ok) throw new Error(`kit ${r.status}`); return r.arrayBuffer(); }).then(readKit); kit.catch(() => { kit = null; });
    const parts = await kit, sheet = whole(home); if (!sheet) return null;
    const { v, glow, idx, n, triangles, lo, hi, shade } = buildHouse(sheet, parts, { sun, level, frame: frameOf(sheet) }), { row, count, groups, box } = shade; // what near.js house() draws it from; the rest is for checks
    return given({ v, glow, idx, n, triangles, lo, hi, shade: { row, count, groups, box }, floor: sheet.floor ?? 0, paints: sheet.paints, seed: sheet.seed, lamps: (sheet.things ?? []).filter((t) => t.part === 'lantern').map((t) => t.at) }, [v.buffer, glow.buffer, idx.buffer, row.buffer]);
  },
  /** What is written on it (number.js). */
  number({ text, carrier, x, z, ...home }) { const sheet = whole(home); return given(Uint32Array.from(sheet ? rowsOf(sheet, text, carrier, x, z) : []), []); },
};
