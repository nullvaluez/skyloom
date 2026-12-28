import { grid, join } from '../numbers/join.js';
import { bareStreet, compassOf, coreStreet, sameStreet } from '../numbers/names.js';
import { middleOf, open, readAddresses, readOutlines, toWall } from '../numbers/open.js';
import { townKey } from './places.js';
import { N, SPAN, apart, placeOf, squareOf } from './square.js';

/**
 * From an address (ask.js) to its house: where to look, in which order the squares of the open register are read (numbers/source.js: z14, some 2 km wide), which
 * of their entries is meant, and on which roof that lies. What a register's publisher does not let anybody show is not read. Pure but for `tile`, which brings a square.
 */
export const LOOK = { atOnce: 12, most: 160, areas: 4, rows: 4, near: 36, more: [24, 48] }; // squares asked together and in all; places of one name tried; answers told; the squares that say whether numbers are open here (else the search ends there); how many more are read once a like one is there
const RAD = Math.PI / 180;

export const kindred = (a, b) => String(a ?? '').toUpperCase().replace(/\s/g, '') === String(b ?? '').toUpperCase().replace(/\s/g, '');
const digits = (s) => Number(/\d+/.exec(s)?.[0] ?? NaN);

/**
 * Where to look first, second, ...: [{ lat, lon, reach, words: the street as far as it is known here, town }]. places: readPlaces() or null; near: { lat, lon } the
 * globe shows; world: towns of that name the map knows, [{ name, lat, lon }]. Whoever writes no comma leaves it to us where the street ends: every town his last words can mean is tried.
 */
export function areasOf(ask, { places = null, near = null, world = [] } = {}) {
  const out = [], add = (a, words = ask.street, town = ask.town) => { if (a && !out.some((q) => apart([q.lat, q.lon], [a.lat, a.lon]) < 500 && q.words === words)) out.push({ lat: a.lat, lon: a.lon, reach: a.reach ?? 9000, zip: a.zip ?? '', words, town: town || a.name || '', state: a.state ?? ask.state }); };
  // Next door first; then the cities of the world the map knows; then the larger one.
  const far = (a) => { const d = near ? apart([near.lat, near.lon], [a.lat, a.lon]) : Infinity; return d < 2e5 ? d : a.reach ? 5e5 - Math.min(2e5, a.reach) : 2.5e5; }, close = (list) => [...list].sort((a, b) => far(a) - far(b));
  if (ask.zip && !ask.after) add(places?.zip(ask.zip));
  const splits = []; if (!ask.town && !ask.after) { const w = ask.street.split(' '); for (let n = Math.min(4, w.length - 1); n > 0; n--) splits.push([w.slice(0, -n).join(' '), w.slice(-n).join(' ')]); }
  if (ask.town) for (const t of close([...(ask.state ? [] : world), ...(ask.after || ask.post ? [] : places?.towns(ask.town, ask.state || null) ?? [])]).slice(0, LOOK.areas)) add(t);
  if (!ask.after && !ask.post) { for (const [street, town] of splits) { const list = close(places?.towns(town, ask.state || null) ?? []); if (list.length) { for (const t of list.slice(0, 2)) add(t, street, town); break; } } }
  if (ask.or && out.length < 2) for (const t of (places?.towns(...ask.or) ?? []).slice(0, 1)) add(t, ask.street, ask.or[0]);
  if (!out.length && near && !ask.town && !ask.zip && !ask.state) add({ ...near, reach: 5000 });
  return out.slice(0, LOOK.areas);
}

/** The squares round a place, the nearest first, as far out as a town of that size may reach. */
export function squares({ lat, lon, reach, zip }) {
  const [cx, cy] = squareOf(lat, lon), side = SPAN * Math.cos(lat * RAD), r = Math.min(12, Math.max(1, Math.ceil((reach * (zip ? 1.6 : 2.2)) / side))), x0 = Math.floor(cx), y0 = Math.floor(cy), list = [];
  for (let y = y0 - r; y <= y0 + r; y++) for (let x = x0 - r; x <= x0 + r; x++) if (y >= 0 && y < N) list.push([((x % N) + N) % N, y, Math.hypot(Math.max(0, Math.abs(x + 0.5 - cx) - 0.5), Math.max(0, Math.abs(y + 0.5 - cy) - 0.5))]);
  return list.sort((a, b) => a[2] - b[2]).slice(0, LOOK.most).map(([x, y]) => [x, y]);
}

/** How well a street of the register fits the words: 4 the same, 3 but for a "North" that only one of them says, 2 the name alone, 0: "N Main" is not "S Main". Without a comma behind the street the longest beginning counts that is a street. */
export function streetsLike(words, whole = true) {
  const w = words.split(' '), forms = []; for (let n = w.length; n > 0; n--) { const s = w.slice(0, n).join(' '); forms.push([sameStreet(s), bareStreet(s), coreStreet(s), n, compassOf(s)]); if (whole) break; }
  const said = new Map();
  return (street) => { let r = said.get(street); if (r === undefined) { r = 0; const same = sameStreet(street), bare = bareStreet(street), core = coreStreet(street), way = compassOf(street); if (same) for (const [a, b, c, n, points] of forms) { const fit = a === same || (b === bare && b && points === way) ? 4 : points && way && points !== way ? 0 : b === bare && b ? 3 : c === core && c.length > 1 ? 2 : 0; if (fit) { r = fit - 0.05 * (w.length - n); break; } } said.set(street, r); } return r; };
}

/** What a square says to it: { hits: [{ fit, number, street, town, zip, country, u, v }], beside: the nearest numbers of that street, any: it has addresses, told: some that may be shown }. */
export function readSquare(vt, x, y, ask, like) {
  const l = vt?.layers.address, out = { hits: [], beside: [], any: !!l?.length, told: false }, want = digits(ask.number); if (!l?.length) return out;
  out.told = open(l.feature(0).properties.sources ?? '') || open(l.feature(l.length - 1).properties.sources ?? '');
  for (let i = 0; i < l.length; i++) {
    const f = l.feature(i), p = f.properties, fit = like(String(p.street ?? '')); if (!fit) continue; const n = digits(p.number), same = kindred(p.number, ask.number) || (n === want && kindred(p.number, `${want}`)); // "221B" where there is only a 221
    if ((!same && (fit < 3 || !Number.isFinite(n))) || !open(p.sources ?? '')) continue;
    const [[q]] = f.loadGeometry(), one = { fit, number: String(p.number).trim(), street: String(p.street).trim(), town: String(p.postal_city ?? '').trim(), zip: String(p.postcode ?? '').trim(), country: p.country ?? '', u: x + q.x / l.extent, v: y + q.y / l.extent };
    if (same) out.hits.push(one); else out.beside.push({ ...one, off: Math.abs(n - want) + (n % 2 === want % 2 ? 0 : 1.5) });
  }
  out.beside.sort((a, b) => a.off - b.off).splice(4); return out;
}

/** The one place that is meant comes first; an entry for every flat of a house is one. */
export function order(hits, ask) {
  const town = ask.town ? townKey(ask.town) : '', worth = (h) => h.fit + (ask.zip && h.zip.startsWith(ask.zip) ? 1.6 : 0) + (town && townKey(h.town) === town ? 1.2 : 0) + (kindred(h.number, ask.number) ? 0.5 : 0) - Math.min(0.9, (h.far ?? 0) / 40000), list = [];
  for (const h of hits.map((q) => ({ ...q, worth: worth(q) })).sort((a, b) => b.worth - a.worth)) if (!list.some((q) => sameStreet(q.street) === sameStreet(h.street) && kindred(q.number, h.number) && apart([q.lat, q.lon], [h.lat, h.lon]) < 120)) list.push(h);
  return list;
}
/** Nothing better can come: the street as typed, and the ZIP code or the town as typed (or none was). */
const sure = (h, ask) => h.fit > 3.6 && (ask.zip ? h.zip.startsWith(ask.zip) : ask.town ? townKey(h.town) === townKey(ask.town) || !h.town : true);

/**
 * ask, areas: see above. tile(name, x, y) -> a VectorTile or null. said({ town, squares }): on the way. Returns { rows: the houses that can be meant, at most four, beside: the
 * nearest numbers of the street where none has that one, any: there are addresses in these parts, told: some of them may be shown, squares }.
 */
export async function look(ask, areas, { tile, said = null, stop = () => false }) {
  const hits = [], beside = [], out = { any: false, told: false, squares: 0 }, seen = new Set(); let failed = 0;
  for (const a of areas) {
    const like = streetsLike(a.words, !!ask.town || a.words !== ask.street || ask.after), list = squares(a).filter(([x, y]) => !seen.has(`${x}/${y}/${a.words}`)), goal = { ...ask, town: a.town || ask.town }; said?.({ town: a.town, state: a.state, squares: out.squares });
    let end = Math.min(list.length, LOOK.most * 1.5 - out.squares), found = 0, told = false;
    for (let i = 0; i < end && !stop(); i += LOOK.atOnce) {
      const got = await Promise.all(list.slice(i, Math.min(end, i + LOOK.atOnce)).map(async ([x, y], j) => { seen.add(`${x}/${y}/${a.words}`); try { return [x, y, await tile('addresses', x, y), i + j]; } catch { failed++; return [x, y, null, i + j]; } }));
      for (const [x, y, vt, nth] of got) {
        out.squares++; const s = readSquare(vt, x, y, ask, like); if (nth < LOOK.near) { out.any ||= s.any; told ||= s.told; out.told ||= told; }
        for (const h of [...s.hits, ...s.beside]) { [h.lat, h.lon] = placeOf(h.u, h.v); h.far = apart([a.lat, a.lon], [h.lat, h.lon]); h.town ||= a.town; h.state = a.state; }
        hits.push(...s.hits); beside.push(...s.beside);
      }
      if (hits.some((h) => sure(h, goal))) return done();
      // One that is nearly it: a little farther, whether the very one comes.
      const best = Math.max(0, ...hits.map((h) => h.fit)); if (!told && i + LOOK.atOnce >= LOOK.near) break; if (best > 1.8 && best > found) { found = best; end = Math.min(end, i + LOOK.atOnce + LOOK.more[best > 2.7 ? 0 : 1]); }
    }
    if (found > 2.7) break;
  }
  return done();
  function done() {
    if (failed && failed >= out.squares) throw new Error('no line');
    const best = order(hits, { ...ask, town: ask.town || areas[0]?.town || '' }), top = best[0]?.worth ?? 0;
    return { ...out, rows: best.filter((h) => h.worth > top - 1.4).slice(0, LOOK.rows), beside: best.length ? [] : order(beside.sort((a, b) => a.off - b.off).slice(0, 12), ask).sort((a, b) => a.off - b.off).slice(0, 2) };
  }
}

/** True metres to a unit of a square, which has 4096. */
export const metresOf = (y) => (SPAN * Math.cos(placeOf(0, y + 0.5)[0] * RAD)) / 4096;

/**
 * The house of an entry of the register: { lat, lon: the middle of its roof, ring: metres east and south of that, on: 'roof' }, as the numbers in the game are joined to houses (numbers/join.js). Where the
 * number stands at the drive, the one house right behind it that has none ('drive'); else the place of the entry itself ('point').
 */
export function houseOf(buildings, addresses, x, y, { u, v, number }) {
  const m = metresOf(y), T = 4096 * m, px = (u - x) * T, py = (v - y) * T, outlines = buildings ? readOutlines(buildings, m) : [], points = addresses ? readAddresses(addresses, m) : []; join(outlines, points);
  const mine = points.filter((p) => kindred(p.number, number) && Math.hypot(p.x - px, p.y - py) < 8).sort((a, b) => Math.hypot(a.x - px, a.y - py) - Math.hypot(b.x - px, b.y - py))[0]; let o = mine?.of ?? null, on = 'roof';
  if (!o) { const [a, b] = outlines.filter((q) => !q.shed && q.area >= 60 && !q.at.length).map((q) => [toWall(q.ring, px, py), q]).sort((p, q) => p[0] - q[0]); if (a && a[0] < 45 && (!b || b[0] > 1.5 * a[0] + 4)) { [, o] = a; on = 'drive'; } }
  return o ? { ...roofAt(o, x, y, T), on } : { lat: placeOf(u, v)[0], lon: placeOf(u, v)[1], ring: null, on: 'point' };
}
function roofAt(o, x, y, T) { const [mx, my] = middleOf(o.ring), [lat, lon] = placeOf(x + mx / T, y + my / T); return { lat, lon, ring: o.ring.map(([a, b]) => [Math.round((a - mx) * 10) / 10, Math.round((b - my) * 10) / 10]) }; }
/** Which roof lies under a place, or right beside it: the same, or null. */
export function roofUnder(buildings, x, y, lat, lon, reach = 6) {
  const m = metresOf(y), T = 4096 * m, [u, v] = squareOf(lat, lon), px = (u - x) * T, py = (v - y) * T, list = buildings ? readOutlines(buildings, m) : [], near = grid(list);
  const [best] = [...near(px, py, reach)].map((o) => [insideOr(o, px, py), o]).filter(([d]) => d <= reach).sort((a, b) => a[0] - b[0] || a[1].area - b[1].area); return best ? { ...roofAt(best[1], x, y, T), on: 'roof' } : null;
}
function insideOr(o, x, y) { let hit = false; const r = o.ring; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit; } return hit ? 0 : toWall(r, x, y); }
