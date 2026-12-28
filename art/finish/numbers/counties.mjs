/**
 * public/finish/numbers/counties.json from the measured list of county layers (kept outside the repository): the usable ones only, what the game needs to ask them
 * (finish/numbers/counties.js), and their outlines, thinned until the file is small enough. No house, no row, no name of a person.
 *
 *   node art/finish/numbers/counties.mjs <counties-ready.json>
 */
import fs from 'node:fs';

const MOST = 90000, CHECKED = '2026-12-28';
const file = process.argv[2]; if (!file) throw new Error('usage: node art/finish/numbers/counties.mjs <counties-ready.json>');
/** Left out although the list calls them usable: Pike's request form forbids passing its data on, Lenawee sells its data and wants an agreement signed. */
const HELD = new Set(['Pike County PA', 'Lenawee County MI']);
const list = JSON.parse(fs.readFileSync(file, 'utf8')).filter((e) => e.wrong === null && !HELD.has(`${e.county} ${e.state}`));

/** As it is to be credited: without the account a layer lies under, which may be a person's name, and saying where a bare county name lies. */
const STATES = { GA: 'Georgia', LA: 'Louisiana', MI: 'Michigan', MO: 'Missouri', SC: 'South Carolina' };
const publisher = ({ publisher: p, county, state }) => {
  if (p.startsWith('gis.monroemi.gov')) return 'City of Monroe, Michigan (gis.monroemi.gov)';
  if (p.startsWith('Liberty County addresses')) return 'Coastal Regional Commission of Georgia (SEGrass portal)';
  const bare = p.replace(/\s*\(ArcGIS Online (account|owner)[^)]*\)/, '').trim();
  return bare === county && STATES[state] ? `${bare}, ${STATES[state]}` : bare;
};
/** What a publisher wants said, without what it says about saying it. */
const notice = (c) => (c ? c.replace(/, with the date of retrieval.*$/, '') : null);

// A town's own layer goes first, then points, then polygons: the earlier one is believed where two name one house.
const rank = (e) => (e.covers ? 0 : e.shape === 'point' ? 1 : 2);
const ids = new Map(), slug = (e) => { const s = `${e.county.replace(/ (County|Parish)$/, '')}-${e.state}`.toLowerCase().replace(/[^a-z0-9]+/g, '-'), n = (ids.get(s) ?? 0) + 1; ids.set(s, n); return n > 1 ? `${s}-${n}` : s; };
const layers = [...list].sort((a, b) => rank(a) - rank(b)).map((e) => ({
  id: slug(e), county: e.county, state: e.state, publisher: publisher(e), credit: notice(e.credit), terms: e.terms, layer: e.layer, shape: e.shape, max: e.max, pages: e.pages, where: e.where,
  number: e.number, street: e.street, whole: e.whole, zip: e.zip, town: e.town, rings: e.rings ?? [e.ring],
}));

/** Douglas and Peucker on a closed outline, degrees. */
function thin(ring, tol) {
  const run = (l) => {
    if (l.length < 3) return l;
    const [ax, ay] = l[0], [bx, by] = l.at(-1), dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy; let far = 0, at = 0;
    for (let i = 1; i < l.length - 1; i++) { const t = len ? Math.max(0, Math.min(1, ((l[i][0] - ax) * dx + (l[i][1] - ay) * dy) / len)) : 0, d = Math.hypot(ax + t * dx - l[i][0], ay + t * dy - l[i][1]); if (d > far) { far = d; at = i; } }
    return far > tol ? run(l.slice(0, at + 1)).slice(0, -1).concat(run(l.slice(at))) : [l[0], l.at(-1)];
  };
  const half = ring.length >> 1, out = run(ring.slice(0, half + 1)).slice(0, -1).concat(run(ring.slice(half).concat([ring[0]])).slice(0, -1));
  return out.length >= 4 ? out : ring;
}
const round = (v) => Math.round(v * 1e4) / 1e4;
let text, tol = 0;
for (; ; tol += 0.0004) {
  text = `{"checked":"${CHECKED}","layers":[\n${layers.map((l) => JSON.stringify({ ...l, rings: l.rings.map((r) => (tol ? thin(r, tol) : r).map((p) => p.map(round))) })).join(',\n')}\n]}\n`;
  if (Buffer.byteLength(text) < MOST) break;
  if (tol > 0.006) throw new Error(`still ${Buffer.byteLength(text)} bytes with outlines ${tol} degrees off`); // counties.js looks no farther (COUNTIES.margin)
}
fs.mkdirSync(new URL('../../../public/finish/numbers/', import.meta.url), { recursive: true });
fs.writeFileSync(new URL('../../../public/finish/numbers/counties.json', import.meta.url), text);
console.log(`${layers.length} layers of ${new Set(layers.map((l) => l.county + l.state)).size} counties, ${Buffer.byteLength(text)} bytes, outlines thinned to ${tol.toFixed(4)} degrees`);
console.log([...new Set(layers.map((l) => l.publisher))].join(' | '));
