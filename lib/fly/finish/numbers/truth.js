import { classifyRingsSat, clipRing } from '../../toy-world/worker/geom.js';
import { features, fillRings } from '../land/streets.js';
import { HOUSE } from '../homes/site.js';
import { nameOf, parkAt, rectangle } from '../homes/taken.js';
import { grid, join, joinDrives, numberOf } from './join.js';
import { readFact } from './facts.js';
import { bareStreet, sameStreet } from './names.js';
import { areaOf, boxOf, clean, inside, middleOf, overlap, toWall } from './open.js';
import { skinOf } from './laser/skins.js';
import { planned } from './plan.js';
import { register } from './register.js';

/**
 * The homes of a tile as they stand: outlines of the open data in place of what the photograph alone would guess. One building has one owner: what the game's
 * own map knows stays with whom it belongs to (homes/taken.js, homes/halls-taken.js, CITY), and where HOMES has it, it takes the better outline. Pure; true
 * metres of the tile, and the site begins `edge` metres before it.
 */
const SIZE = { // m2 and m; full: share of its rectangle
  garage: { least: 14, most: 110, wide: 12.5, narrow: 0, slim: 2.2, full: 0 },
  home: { least: 42, most: 430, wide: 31, narrow: 4.6, slim: 3.4, full: 0.5 },
  sure: { least: 42, most: 1150, wide: 48, narrow: 4.6, slim: 99, full: 0 }, // somebody lives there, whatever its shape
  block: { least: 330, most: 1150, wide: 48, narrow: 9.5, slim: 99, full: 0.55 }, // four or six homes under one roof
};
const VILLA = 17; // corners: whatever is larger than a home and has as many is a villa; barns, shops and stores are boxes
const COUNTRY = { yard: 120, ring: [100, 250], most: 15, sure: 0.7, off: 60 }; // m from a barn to the house of its farm; how few buildings stand round it, so many m to either side; share of the numbers that stand on a house; m to the next street beyond which nobody lives
const fits = (o, { w, d }, S) => { const W = Math.max(w, d), D = Math.min(w, d); return o.area >= S.least && o.area <= S.most && W <= S.wide && D >= S.narrow && W <= S.slim * D && o.area >= S.full * W * D; };
/** Land where a small building is a shed, a classroom or a shop, whatever number it carries (OTHER in homes/taken.js). */
const CLOSED = new Set(['industrial', 'commercial', 'retail', 'school', 'kindergarten', 'university', 'college', 'hospital', 'cemetery', 'stadium', 'military', 'railway', 'quarry', 'zoo', 'theme_park']), FENCED = new Set(['aerodrome', 'heliport']), SETTLED = new Set(['residential', 'suburb', 'neighbourhood', 'quarter']);
/** m the roof reaches over the wall: to take off where an outline was drawn from the air. A land register measures walls. */
const eavesOf = (o, country) => (o.from === 'Microsoft ML Buildings' || ['US', 'CA', 'AU', 'NZ'].includes(country) ? 0.35 : 0);

/** The buildings of the game's own map, and whose they are: `home` is its entry in `known`, `hall` says that HOMES draws it as one; the others are CITY's. */
function readMapped(vt, m, known, halls) {
  const l = vt.layers.building, extent = l?.extent ?? 4096, names = new Set(halls.map((h) => nameOf(h.outer))), out = [];
  for (let i = 0; i < (l?.length ?? 0); i++) {
    const f = l.feature(i); if (f.type !== 3 || f.properties.hide_3d) continue;
    const rings = f.loadGeometry(), outer = new Set(classifyRingsSat(rings).map((p) => p.outer));
    for (const r of rings) {
      const cut = r.length < 3 ? r : clipRing(r, extent); if (cut.length < 3) continue; // its name is the box of what lies in the tile
      const name = nameOf(cut), home = known.get(name); if (!home && !outer.has(r)) continue; // takenHomes() asks of no ring whether it is a hole: one feature holds a whole town, wound either way
      const ring = clean(r.map((p) => [p.x * m, p.y * m])), [x, y] = middleOf(ring); out.push({ ring, x, y, box: boxOf(ring), area: areaOf(ring), name, home, hall: names.has(name), high: names.has(name) ? 0 : f.properties.render_height ?? 0 });
    }
  }
  return out;
}
/** Things of a grid on or right beside a building. */
const beside = (near, { box }) => near((box[0] + box[2]) / 2, (box[1] + box[3]) / 2, Math.max(box[2] - box[0], box[3] - box[1]) / 2);
/** on(x, y): does the place lie on such land? */
function landOf(vt, layer, m, classes) {
  const all = features(vt, layer, m).filter((f) => f.type === 3 && classes.has(f.props.class)).flatMap((f) => f.rings.map((r) => [boxOf(r), r]));
  return (x, y) => all.some(([b, r]) => x > b[0] && x < b[2] && y > b[1] && y < b[3] && inside(r, x, y));
}
/** Heights by outline: { real, rank }. Some are measured; others a machine has guessed, all of them too low, and those only say who is taller than whom. */
function readHeights(outlines) {
  const out = new Map();
  for (const src of new Set(outlines.map((o) => o.highFrom))) {
    const s = outlines.filter((o) => o.highFrom === src && o.high && !o.shed && o.area > 60 && o.area < 500).sort((a, b) => a.high - b.high), real = s.length > 20 && s[Math.floor(s.length * 0.75)].high > 7.4;
    s.forEach((o, i) => out.set(o, { real, rank: (i + 0.5) / s.length }));
  }
  return out;
}

/**
 * vt: the game's own tile. known, halls: what HOMES takes of it (takenHomes, hallsOf). outlines, addresses, country: open.js. site, ground: readSite, readGround.
 * hide: places [x, y] of houses nothing is said of; tips: [x, y, fact] of houses somebody knows (known.js); a fact with `said` is the number of his house he gave himself (address/pin.js): it stands there though no register has it. roofs: what a laser has told (laser/keep.js), or null. Returns what buildHomes() needs of it, and for tile.js:
 *   known  the homes as takenHomes() gives them, with `open`: { ring, on(x, y), laser, yard, eaves, high, real, rank, nr, plan }
 *   large  outlines that are halls;  garages: those that stand by themselves, `of` whose they are;  told: { nr, o, R, high: m, as CITY draws it, or 0 } of every building with a number, whoever draws it;  lone: numbers without a building;  stats
 *   near(x, y)  may the photograph be asked there;  believe(homes): which of its homes are true;  streetOf(name);  taken(x, y): a garage stands there
 */
export function trueHomes({ vt, m, known, halls, outlines, addresses, country, site, ground, edge, hide = [], tips = [], roofs = null }) {
  const T = 4096 * m, here = (x, y) => x >= 0 && y >= 0 && x < T && y < T;
  // What only the game's map has is an outline like the others: else its number would go to the house beside it.
  const own = readMapped(vt, m, known, halls), mapped = grid(own), open = grid(outlines); outlines = outlines.concat(own.filter((q) => ![...beside(open, q)].some((o) => overlap(o, q) > 0.4)).map((q) => ({ ...q, id: 'map', holes: [], high: 0, from: 'OpenStreetMap', highFrom: '', use: '', shed: false, be: null })));
  const streetOf = nameStreets(site, vt.layers.transportation_name, edge, m); join(outlines, addresses);
  joinDrives(outlines, addresses, (x, y, street) => { const named = streetOf(street), st = named && site.street(x + edge, y + edge, named); return st && named.has(st.chain) ? { id: st.chain.id, s: st.s, side: st.side, d: st.d } : null; });
  const moved = register(outlines, site, ground, edge), heights = readHeights(outlines), around = grid(outlines);
  const spots = grid(addresses.map((p) => ({ p, box: [p.x, p.y, p.x, p.y] }))), crowd = tally(outlines.filter((o) => o.area >= SIZE.home.least && !o.shed)), at = (v) => Math.min(site.n - 1, Math.max(0, Math.floor((v + edge) / site.cell))), off = (o) => site.reach[at(o.y) * site.n + at(o.x)]; // m to the next street people live on
  const settled = landOf(vt, 'landuse', m, SETTLED), closed = landOf(vt, 'landuse', m, CLOSED), fenced = landOf(vt, 'aeroway', m, FENCED), park = parkAt(vt, m), shut = (x, y) => closed(x, y) || park(x / m, y / m);
  // Whoever wants nothing said of a house has it stand like any other: without a number, and by a plan drawn by lot unless it is too large for one. Two sources may have drawn it.
  const standing = (x, y) => { const [[d, o] = [9]] = [...around(x, y, 3)].map((q) => [inside(q.ring, x, y) ? 0 : toWall(q.ring, x, y), q]).sort((a, b) => a[0] - b[0]); return d < 3 ? [...beside(around, o)].filter((q) => q === o || overlap(o, q) > 0.5) : []; };
  const secret = new Set(hide.flatMap(([x, y]) => standing(x, y))), facts = new Map(tips.flatMap(([x, y, f]) => { const fact = readFact(f); return fact ? standing(x, y).filter((o) => !secret.has(o)).map((o) => [o, fact]) : []; }));
  for (const o of secret) o.at = [];
  for (const [x, y, { said } = {}] of tips) if (said?.number) {
    for (const o of around(x, y, 160)) if (o.at.some((p) => p.number === said.number && sameStreet(p.street) === sameStreet(said.street))) o.at = [];
    for (const o of standing(x, y)) if (!secret.has(o)) o.at = [{ x, y, units: 1, why: 'in', of: o, ...said }];
  }

  /** Without a number, no larger than a garage, and somebody's house stands beside it: or the map says so. Where that house has no number either, nobody can tell but by the street: a garage stands behind the row of houses, a small house in it. */
  const outhouse = (o) => {
    if (o.at.length || secret.has(o)) return false; if (o.shed || o.area < SIZE.home.least) return true;
    return o.area <= (heights.get(o)?.real && o.high < 5 ? SIZE.garage.most : 80) && [...around(o.x, o.y, 34)].some((q) => q !== o && q.area > 1.25 * o.area && (q.at.length > 0 || off(o) - off(q) > 9));
  };
  /** Do the numbers round here stand on their houses? Registers end at county lines, some are closed, others put every number at the drive: there a building without one says nothing. */
  const speak = (o) => { const all = [...spots(o.x, o.y, COUNTRY.ring[1])]; return all.length > 0 && all.filter(({ p }) => p.of).length >= COUNTRY.sure * all.length; };
  /** In the country the house of a farm has the number, and what stands round it has none: barns, even where the map took one for a home. In a suburb house stands by house: there it is a gap in the register. And nobody lives far from every street, unless the map says so. */
  const barn = (o, home) => {
    if (o.at.length || secret.has(o) || o.area > 700 || settled(o.x, o.y)) return false; if (!home && off(o) > COUNTRY.off) return true;
    const [near, far] = COUNTRY.ring; return crowd(o.x, o.y, far) - crowd(o.x, o.y, near) <= COUNTRY.most && [...around(o.x, o.y, COUNTRY.yard)].some((q) => q.at.length && Math.hypot(q.x - o.x, q.y - o.y) < COUNTRY.yard) && speak(o);
  };
  /** Many households behind one number, or more than a row of doors holds. */
  const flats = (o) => { const n = o.at.reduce((s, p) => s + p.units, 0); return o.area > SIZE.block.least && n > (o.at.every((p) => p.number === o.at[0].number) ? 4 : 8); };
  /** The roofs a laser has told of an outline, moved from where they are to where the photograph shows them. */
  const laserOf = (o) => { const l = roofs?.find(o)?.laser; return l ? { ...l, x: l.x - roofs.shift[0] + o.dx, z: l.z - roofs.shift[1] + o.dy } : null; };
  /** Where its drive leads and its garage opens, as the photograph shows it (laser/yard.js): in metres of the tile; null where nothing is sure, false where nobody has looked yet, undefined where nobody looks at yards. */
  const yardOf = (o) => { if (!roofs) return undefined; const y = roofs.find(o)?.yard; if (!y) return y === null ? null : false; const x = o.x + o.dx, z = o.y + o.dy; return { ...y, x: y.x + x, z: y.z + z, way: y.way.map(([a, b]) => [a + x, b + z]) }; };
  /** What an outline is that nobody else draws. home: the game's map knows it as one; yard: it is a barn. */
  const kindOf = (o, R, home, yard) => {
    const strange = !home && (shut(R.x, R.y) || !['', 'residential', 'outbuilding'].includes(o.use)); // a school's own number makes no home of it
    if (o.shed && !o.be) return null; if (o.be === 'shelter') return o.area > SIZE.garage.least ? 'hall' : null;
    if (outhouse(o) && fits(o, R, SIZE.garage)) return strange ? null : 'garage'; if (!home && o.shed) return 'hall';
    if (!strange && !flats(o) && !yard && fits(o, R, home || o.at.length || secret.has(o) || (o.area > SIZE.home.most && o.ring.length >= VILLA) ? SIZE.sure : SIZE.home)) return o.at.length > 1 && fits(o, R, SIZE.block) ? 'block' : 'home';
    return o.area > SIZE.home.least ? 'hall' : null;
  };
  // Two sources drew one house: the one that has the number stands, else the larger.
  const twice = new Set();
  outlines.forEach((o, i) => { for (const q of beside(around, o)) if (q !== o && (q.area > o.area || (q.area === o.area && outlines.indexOf(q) < i)) && overlap(o, q) > 0.5) twice.add(o.at.length && !q.at.length ? q : o); });
  const homes = new Map(known), garages = [], large = [], told = [], stats = { outlines: 0, others: 0, replaced: 0, home: 0, block: 0, garage: 0, hall: 0, moved };
  for (const o of outlines) if (!twice.has(o)) {
    const R = rectangle(o.ring.map(([x, y]) => ({ x, y }))), mine = []; let other = null;
    for (const q of beside(mapped, o)) if (overlap(o, q) > 0.4) { if (q.home) mine.push(q); else if (!(other?.area > q.area)) other = q; }
    const home = mine.sort((a, b) => b.area - a.area)[0]?.home, theirs = other && !(mine[0]?.area > other.area);
    if (home ? !here(home.x * m, home.y * m) : !here(R.x, R.y)) continue; // on the line between two tiles both must say the same, so the shift is not asked
    const r = { ...R, x: R.x + o.dx, y: R.y + o.dy }, yard = barn(o, home), kind = theirs || fenced(R.x, R.y) ? null : kindOf(o, R, home, yard); stats.outlines++; if (o.at.length) told.push({ nr: numberOf(o), o, R: r, high: theirs ? other.high : 0 });
    if (theirs) { stats.others++; continue; } if (!kind && !o.shed) continue;
    for (const q of mine) homes.delete(q.name); if (!kind) continue; // all of them: a map may cut a house in two
    const ring = o.ring.map(([x, y]) => [x + o.dx, y + o.dy]), at = { x: r.x / m, y: r.y / m, w: r.w / m, d: r.d / m, turn: r.turn }, { real = false, rank = null } = heights.get(o) ?? {};
    fillRings(site.solid, site.n, site.cell, [ring.map(([x, y]) => [x + edge, y + edge])], HOUSE); stats[home && kind !== 'garage' ? 'replaced' : kind]++;
    if (kind === 'garage') garages.push({ ...r, x: r.x + edge, y: r.y + edge, o, box: boxOf(ring) });
    else if (kind === 'hall') large.push({ outer: ring.map(([x, y]) => ({ x: x / m, y: y / m })), holes: o.holes.map((h) => h.map(([x, y]) => ({ x: (x + o.dx) / m, y: (y + o.dy) / m }))), area: o.area, high: real ? o.high : 0, park: o.area < 1600 && park(R.x / m, R.y / m), tower: false, R: at, be: o.be ?? (flats(o) ? 'flats' : yard && !closed(R.x, R.y) ? (o.area > 90 ? 'barn' : 'garage') : null) });
    else {
      o.open = secret.has(o) && fits(o, R, SIZE.home) ? { nr: null } : { ring, on: (x, y) => inside(ring, x, y), laser: laserOf(o), yard: yardOf(o), eaves: eavesOf(o, country), high: o.high, real, rank, nr: told.at(-1)?.o === o ? told.at(-1).nr : null, plan: planned, skin: roofs ? skinOf : null, fact: facts.get(o) ?? null };
      homes.set(`open/${o.id}/${Math.round(o.x)},${Math.round(o.y)}`, { ...at, area: o.area, high: real ? o.high : home?.high ?? 0, pair: null, block: kind === 'block', open: o.open });
    }
  }
  // Whose garage: of the nearest house, sooner of one with a number. That one has none under its own roof.
  for (const g of garages) { const way = (q) => toWall(q.ring, g.o.x, g.o.y) + (q.at.length ? 0 : 8), [near] = [...around(g.o.x, g.o.y, 42)].filter((q) => q.open?.plan).sort((a, b) => way(a) - way(b)); g.of = near?.open ?? null; if (g.of) g.of.garage = true; }

  // A number no outline goes with: a house younger than the outlines. Only there the photograph is asked, and it has to show a roof right at the number. Where a building without a number stands near, that one is meant, and the number stands at its drive; where most loose numbers do, all of them stand at drives.
  const way = Object.values(moved)[0], meant = (p) => [...around(p.x, p.y, 40)].some((o) => !o.at.length && !secret.has(o) && o.area > 60 && !outhouse(o) && toWall(o.ring, p.x, p.y) < 40), quiet = (x, y) => hide.some(([a, b]) => Math.hypot(a - x, b - y) < 12);
  const loose = addresses.filter((p) => here(p.x, p.y) && !p.of && !shut(p.x, p.y) && !fenced(p.x, p.y) && ![...mapped(p.x, p.y, 1)].some((q) => inside(q.ring, p.x, p.y))), young = loose.filter((p) => !meant(p));
  const lone = (young.length > 0.4 * loose.length ? young : []).map((p) => ({ ...p, X: p.x + (way?.dx ?? 0) + edge, Y: p.y + (way?.dy ?? 0) + edge }));
  const CELL = 5, N = Math.ceil(site.T / CELL), asked = new Uint8Array(N * N); for (const p of lone) for (let y = -15; y <= 15; y += CELL) for (let x = -15; x <= 15; x += CELL) { const i = Math.floor((p.X + x) / CELL), j = Math.floor((p.Y + y) / CELL); if (i >= 0 && j >= 0 && i < N && j < N) asked[j * N + i] = 1; }
  const believe = (found) => {
    for (const p of lone) {
      let best = null, d = 5;
      for (const h of found) if (!h.known) { const x = p.X - h.x, y = p.Y - h.y, far = Math.hypot(Math.max(0, Math.abs(x * h.fy - y * h.fx) - h.W / 2), Math.max(0, Math.abs(x * h.fx + y * h.fy) - h.D / 2)); if (far < d) { d = far; best = h; } }
      if (best) (best.at ??= []).push({ ...p, why: 'by' });
    }
    const young = new Map(tips.flatMap(([x, y, f]) => { const h = found.find((q) => !q.known && Math.hypot(q.x - edge - x, q.y - edge - y) < 6), fact = h && !quiet(x, y) && readFact(f); return fact ? [[h, fact]] : []; }));
    return found.filter((h) => { if (!h.known && h.at) h.open = { nr: quiet(h.x - edge, h.y - edge) || h.at.some((p) => quiet(p.x, p.y)) ? null : numberOf(h), fact: young.get(h) ?? null }; return h.known || h.at; });
  };
  const sheds = grid(garages);
  return { known: homes, large, garages, told, stats, lone, near: (x, y) => asked[Math.floor(y / CELL) * N + Math.floor(x / CELL)] === 1, believe, streetOf, taken: (x, y) => sheds(x, y, 1).size > 0 };
}

/** How many of a list stand in a square: tally(list)(x, y, r), r metres to either side, to 25 m. */
function tally(list) {
  const CELL = 50, N = 64, OFF = 10, sum = new Uint32Array((N + 1) * (N + 1)), at = (v) => Math.min(N, Math.max(0, Math.round(v / CELL) + OFF)); // 0 .. N lines, the tile begins at OFF
  for (const { x, y } of list) sum[Math.min(N, at(y - CELL / 2) + 1) * (N + 1) + Math.min(N, at(x - CELL / 2) + 1)]++;
  for (let j = 1; j <= N; j++) for (let i = 1; i <= N; i++) sum[j * (N + 1) + i] += sum[(j - 1) * (N + 1) + i] + sum[j * (N + 1) + i - 1] - sum[(j - 1) * (N + 1) + i - 1];
  return (x, y, r) => { const [a, b, c, d] = [at(x - r), at(y - r), at(x + r), at(y + r)]; return sum[d * (N + 1) + c] - sum[b * (N + 1) + c] - sum[d * (N + 1) + a] + sum[b * (N + 1) + a]; };
}

/** Which street of the site carries which name on the game's map: chain.name, and a finder for the streets a number names. */
export function nameStreets(site, layer, edge, m) {
  const CELL = 40, cells = new Map(), key = (x, y) => (Math.floor(x / CELL) + 64) * 4096 + Math.floor(y / CELL) + 64, votes = new Map(), by = new Map();
  for (const c of site.chains) for (let i = 1; i < c.pts.length; i++) {
    const a = c.pts[i - 1], b = c.pts[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 12)), turn = Math.atan2(b[1] - a[1], b[0] - a[0]);
    for (let k = 0; k <= n; k++) { const x = a[0] + ((b[0] - a[0]) * k) / n, y = a[1] + ((b[1] - a[1]) * k) / n, q = key(x, y); (cells.get(q) ?? cells.set(q, []).get(q)).push([x, y, c, turn]); }
  }
  /** The street that runs through a place that way, 7 m beside it at most. */
  const under = (x, y, turn) => { let best = null, d = 7; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const [px, py, c, way] of cells.get(key(x + i * CELL, y + j * CELL)) ?? []) { const far = Math.hypot(px - x, py - y); if (far < d && Math.abs(Math.sin(way - turn)) < 0.4) { d = far; best = c; } } return best; };
  for (let i = 0; i < (layer?.length ?? 0); i++) {
    const f = layer.feature(i), name = f.properties.name ?? f.properties['name:latin']; if (!name || f.type !== 2) continue;
    for (const line of f.loadGeometry()) for (let k = 1; k < line.length; k++) {
      const x0 = line[k - 1].x * m + edge, y0 = line[k - 1].y * m + edge, dx = (line[k].x - line[k - 1].x) * m, dy = (line[k].y - line[k - 1].y) * m, long = Math.hypot(dx, dy);
      for (let t = 6; t < long; t += 12) { const c = under(x0 + (dx * t) / long, y0 + (dy * t) / long, Math.atan2(dy, dx)); if (c) { const v = votes.get(c) ?? votes.set(c, new Map()).get(c); v.set(name, (v.get(name) ?? 0) + 1); } }
    }
  }
  const add = (k, c) => { if (k) (by.get(k) ?? by.set(k, new Set()).get(k)).add(c); };
  for (const [c, v] of votes) { [[c.name]] = [...v].sort((a, b) => b[1] - a[1]); add(sameStreet(c.name), c); add(bareStreet(c.name), c); }
  return (street) => by.get(sameStreet(street)) ?? by.get(bareStreet(street)) ?? null;
}
