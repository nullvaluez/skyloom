import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { boxOf, readOutlines } from '../open.js';
import { ROOFS, keep, kept, lookUp, today } from './keep.js';
import { bodiesOf } from './lay.js';
import { solveRoof } from './roof.js';
import { scanOf } from './scan.jobs.js';
import { SQUARE, readYard } from './yard.js';

/**
 * The true roofs of the houses round a place, in a z14 tile: which houses stand there (the open outlines, ../source.js), which of them nobody has asked for yet (keep.js), the points on them
 * (scan.jobs.js), their roofs (roof.js), and out of the finest photograph where their drives lead (yard.js). What was solved goes to the store at once, a few houses at a time, the nearest first, and the page
 * hears that there is something new; points and pictures never leave this worker.
 */
const SPAN = (2 * Math.PI * 6378137) / 2 ** 14, HOUSE = { least: 42, most: 1150 }, FINE = 5, PAGE = 256, WEIGHS = 15e3, FEW = 8, MANY = 24; // the photograph so many zooms finer than the tile, its pages, bytes of one; // m2; houses solved before the page hears of them: soon of the first, for each time their tile is built anew
/** Is this no house of ours but one three times as high and steep: a survey that tells its heights in feet, unknown to our index? Gutters over 6.5 m and slopes over 52 degrees, both. */
const huge = ({ roofs }) => roofs.every((q) => Math.min(...q.low) > 6.5) && roofs.some((q) => q.top - q.low[0] > 1.3 * (q.ridge - q.near) && q.ridge - q.near > 1);

/** Squares of the photograph round places of a tile (true metres of it), out of pages that are asked for once. picture(x, y): RGBA of a page, null where there is none; throws when nobody answers. */
function squares(x, y, T, picture) {
  const pages = new Map(), wide = PAGE << FINE, cell = T / wide, n = Math.ceil(SQUARE / cell), page = (i, j) => { const k = `${i}/${j}`; if (!pages.has(k)) { const p = picture((x << FINE) + i, (y << FINE) + j); p.catch(() => {}); pages.set(k, p); } return pages.get(k); };
  /** The pages of a square. */
  const range = (X, Z) => { const a = Math.floor(X / cell) - (n >> 1), b = Math.floor(Z / cell) - (n >> 1), out = []; for (let j = Math.floor(b / PAGE); j <= Math.floor((b + n - 1) / PAGE); j++) for (let i = Math.floor(a / PAGE); i <= Math.floor((a + n - 1) / PAGE); i++) out.push([i, j]); return { a, b, out }; };
  return {
    pages, ask(X, Z) { for (const [i, j] of range(X, Z).out) page(i, j); },
    async at(X, Z) {
      const { a, b, out } = range(X, Z), px = new Uint8ClampedArray(n * n * 4); for (const [i, j] of out) { const p = await page(i, j); if (!p) return null; for (let r = Math.max(0, b - j * PAGE); r < Math.min(PAGE, b + n - j * PAGE); r++) { const from = Math.max(0, a - i * PAGE), to = Math.min(PAGE, a + n - i * PAGE); px.set(p.subarray((r * PAGE + from) * 4, (r * PAGE + to) * 4), ((j * PAGE + r - b) * n + i * PAGE + from - a) * 4); } }
      return { px, stride: 4, n, cell, x0: a * cell, z0: b * cell };
    },
  };
}

/**
 * roofsOf({ x, y, at, reach, budget, enough, surveys, land }, { fetch, said, source, store, picture })  ->  { houses: asked for now, done: answered, told: with a roof, yards: how many drives were found, left: beyond the budget, far, bytes, cut, ms: { outlines, first: until the page heard of the first, solve, yards, all } }
 *
 * x, y: the tile; at: the place, 0..1 in it or beside it; reach: true metres round it; surveys: address of the index of the region the tile lies in; land: what HOMES has read of the tile (landOf of yard.js), or null:
 * then nobody looks at yards; picture(x, y): a page of the photograph. said({ told }): some more lie in the store.
 * far: true metres round the place in which nothing is left to ask. cut: the line was given up.
 */
export async function roofsOf({ x, y, at, reach, budget = 8e6, enough = 6, surveys, land = null }, { fetch, said = () => {}, source, store, picture = null, now = Date.now, shelf }) {
  const t0 = performance.now(), ms = { outlines: 0, first: 0, solve: 0, yards: 0, all: 0 }, since = () => Math.round(performance.now() - t0);
  const lat = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / 2 ** 14))), T = SPAN * Math.cos(lat), { bytes } = await source.tile('buildings', x, y, 'high'), had = await kept(store, x, y, now()), known = lookUp(had);
  const outlines = bytes ? readOutlines(new VectorTile(new PbfReader(new Uint8Array(bytes))), T / 4096, 0) : [], near = outlines.filter((o) => !o.shed && o.area >= HOUSE.least && o.area <= HOUSE.most).map((o) => ({ o, d: Math.hypot(o.x - at[0] * T, o.y - at[1] * T) })).filter(({ d }) => d < reach).sort((p, q) => p.d - q.d);
  const list = near.filter(({ o }) => known.find(o)?.laser === undefined), dark = land && picture ? near.filter(({ o }) => known.find(o)?.yard === undefined) : [];
  ms.outlines = since(); if (!list.length && !dark.length) return { houses: 0, done: 0, told: 0, yards: 0, left: 0, far: reach, bytes: 0, cut: false, ms };
  const all = [...had], asked = new Map(), entries = new Map(), entry = (o) => { let e = entries.get(o) ?? known.find(o); if (!e) all.push((e = { x: o.x, z: o.y, area: o.area, day: today(now()), year: 0, told: 0, laser: undefined, yard: undefined })); entries.set(o, e); return e; };
  let told = 0, fresh = 0, done = 0, yards = 0, unsaid = 0, saving = Promise.resolve(); const save = () => { const n = fresh, more = unsaid; fresh = unsaid = 0; saving = saving.then(async () => { await keep(store, x, y, all); if (n || more) { ms.first ||= since(); said({ told: n }); } }); return saving; };
  const note = (i, survey, year, r) => { Object.assign(entry(list[i].o), { day: today(now()), year, told: r?.told ?? 0, laser: r && { ...r, bodies: bodiesOf(r, list[i].o.ring) } }); done++; if (r && ++fresh >= (told++ < MANY ? FEW : MANY)) save(); };
  // The yards, while the points are on their way: where the drives lead. All places as the photograph has them, for the outlines of every source lie beside it in their own way.
  const looking = (async () => {
    if (!dark.length) return; const by = (o) => land.moved[o.from || o.highFrom] ?? { dx: 0, dy: 0 }, moved = outlines.map((o) => { const { dx, dy } = by(o); return { o, x: o.x + dx, z: o.y + dy, ring: o.ring.map(([a, b]) => [a + dx, b + dy]) }; }), at_ = new Map(moved.map((m) => [m.o, m])), view = squares(x, y, T, picture), { roads } = land, tone = { grey: land.tone[0], lawn: land.tone[1] };
    for (const { o } of dark) { const m = at_.get(o); view.ask(m.x, m.z); }
    for (const { o } of dark) {
      const m = at_.get(o); let q; try { q = await view.at(m.x, m.z); } catch { continue; } // nobody answered: it is looked at another time
      const t = performance.now(), close = SQUARE * 0.75, others = moved.filter((p) => p !== m && Math.hypot(p.x - m.x, p.z - m.z) < close + 20).map((p) => p.ring), streets = []; for (let k = 0; k < roads.length; k += 5) if (Math.min(roads[k], roads[k + 2]) < m.x + close && Math.max(roads[k], roads[k + 2]) > m.x - close && Math.min(roads[k + 1], roads[k + 3]) < m.z + close && Math.max(roads[k + 1], roads[k + 3]) > m.z - close) streets.push(roads.subarray(k, k + 5));
      const r = q && readYard(q, m.ring, others, streets, tone); ms.yards += performance.now() - t; entry(o).yard = r ? { ...r, x: r.x - m.x, z: r.z - m.z, way: r.way.map(([a, b]) => [a - m.x, b - m.z]) } : null; if (r) { yards++; unsaid++; } await new Promise((go) => { setTimeout(go, 0); }); // the points go first
    }
    ms.photo = view.pages.size;
  })(); looking.catch(() => {}); // it is asked for its answer at the end
  const frame = { x: (x - 2 ** 13) * SPAN, z: (y - 2 ** 13) * SPAN, f: T / SPAN };
  const { houses, left, cut, sure, stats } = await scanOf({ index: surveys, frame, boxes: list.map(({ o }) => boxOf(o.ring)), enough, budget }, { fetch, shelf, each: (i, h) => {
    if (!h.whole) return; const t = performance.now(), r = solveRoof({ ring: list[i].o.ring, ...h }), s = asked.get(h.survey) ?? asked.set(h.survey, { wait: [], odd: 0, n: 0 }).get(h.survey); ms.solve += performance.now() - t;
    // The first houses of a survey wait for each other: one of them may have a tower, all of them have feet for metres.
    if (r) { s.n++; if (huge(r)) s.odd++; } if (!s.wait) { if (!s.lost) note(i, h.survey, h.year, r); return; } s.wait.push([i, h.survey, h.year, r]); if (s.n >= 4) { s.lost = s.odd * 2 > s.n; if (!s.lost) for (const w of s.wait) note(...w); s.wait = null; }
  } });
  for (const s of asked.values()) if (s.wait && !(s.odd && s.odd * 2 >= s.n)) for (const w of s.wait) note(...w);
  if (sure) houses.forEach((h, i) => { if (!h) note(i, '', 0, null); }); // nobody has flown there: that is worth knowing too
  const next = left ? houses.findIndex((h) => !h) : -1; if (fresh) await save(); await looking; await save(); ms.solve = Math.round(ms.solve); ms.yards = Math.round(ms.yards); ms.all = since(); return { houses: list.length, done, told, yards, left, far: next < 0 ? reach : list[next].d, bytes: (stats?.bytes ?? 0) + (ms.photo ?? 0) * WEIGHS, cut, ms };
}

/** In the shape of the workshop (../../pace/workshop.js): functions of plain values and of what they are handed. */
export const jobs = { roofs: roofsOf };
export { ROOFS };
