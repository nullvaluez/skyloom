/**
 * A town nobody lives in, across the line between two z14 tiles, for the checks of FINISH_NUMBERS: streets, houses, garages, a school, flats, all invented,
 * numbers too. It comes out as the game would get it: tiles of its own map, tiles of outlines and addresses, and an aerial photograph, which lies a little
 * beside the outlines, as it does everywhere. Metres from the north-west corner of the western tile, x east, y south.
 */
import { gzipSync } from 'node:zlib';
import { PbfReader, PbfWriter } from 'pbf';
import { VectorTile } from '@mapbox/vector-tile';
import { fillRings, hash } from '../../lib/fly/finish/land/streets.js';
import { tileId } from '../../lib/fly/finish/numbers/archive.js';

export const X = 4200, Y = 6190, N = 2 ** 14, lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (Y + 0.5)) / N))) * 180) / Math.PI, lonOf = (x) => ((x + 0.5) / N) * 360 - 180;
export const m = ((2 * Math.PI * 6378137) / N / 4096) * Math.cos((lat * Math.PI) / 180), T = 4096 * m;
/** How far the outlines of each source have to move to lie on the photograph. Laser: heights that were measured; the others a machine has guessed. */
export const MICRO = 'Microsoft ML Buildings', OSM = 'OpenStreetMap';
const LASER = 'USGS Lidar';
export const SHIFT = { [MICRO]: [1.2, -1.5], [OSM]: [-0.6, 0.9] };

// ---- streets: [name on the map, how the register writes it, class, points, service] ----
export const STREETS = [
  ['Maple Street', 'MAPLE ST', 'minor', [[60, 400], [T + 1000, 400]]], ['Oak Avenue', 'N OAK AVE', 'minor', [[1000, 120], [1000, 1500]]], ['Elm Street', 'ELM ST', 'minor', [[60, 800], [1700, 800]]],
  ['Mill Road', 'W MILL RD', 'tertiary', [[60, 1200], [1700, 1200]]], ['Cedar Lane', 'CEDAR LN', 'minor', [[1080, 880], [1400, 1200]]], ['Ash Street', 'ASH ST', 'minor', [[T - 160, 600], [T + 300, 600]]], ['Farm Road', 'FARM RD', 'tertiary', [[60, 1600], [900, 1600]]], [null, null, 'service', [[80, 452], [960, 452]], 'alley'],
  ['Border Road', 'BORDER RD', 'minor', [[T + 100, 1000], [T + 960, 1000]]], ['Line Street', 'LINE ST', 'minor', [[T + 100, 1080], [T + 960, 1080]]], ['Drive Road', 'DRIVE RD', 'minor', [[T + 100, 1400], [T + 700, 1400]]], ['Small Road', 'SMALL RD', 'minor', [[T + 100, 1600], [T + 560, 1600]]],
];
export const PLANS = { // in the frame of the house: u along the street, v towards it
  plain: [[-7, -5], [7, -5], [7, 5], [-7, 5]], small: [[-5, -4], [5, -4], [5, 4], [-5, 4]], ell: [[-8, -5], [8, -5], [8, 9], [1.5, 9], [1.5, 4.5], [-8, 4.5]], tee: [[-8, -4.5], [-3, -4.5], [-3, -9], [3, -9], [3, -4.5], [8, -4.5], [8, 4.5], [-8, 4.5]],
  stepped: [[-9, -5], [2, -5], [2, -7], [9, -7], [9, 4], [3, 4], [3, 6.5], [-3, 6.5], [-3, 4], [-9, 4]], garage: [[-3.2, -3], [3.2, -3], [3.2, 3], [-3.2, 3]], double: [[-11, -5.5], [11, -5.5], [11, 5.5], [-11, 5.5]], long: [[-19, -8], [19, -8], [19, 8], [-19, 8]],
  twin: [[-4, -3.5], [4, -3.5], [4, 3.5], [-4, 3.5]], three: [[-6, -4], [6, -4], [6, 4], [-6, 4]], // garages for two and three
  store: [[-20, -4.5], [20, -4.5], [20, 4.5], [-20, 4.5]], arms: [[-10, -5], [10, -5], [10, 9], [3.5, 9], [3.5, 3.5], [-4.5, 3.5], [-4.5, 8], [-10, 8]], // two wings, one of them at the drive
  yard: [[-10, -6], [10, -6], [10, 6], [4, 6], [4, -1], [-4, -1], [-4, 6], [-10, 6]], // its middle lies in its own yard
};
const houses = [], points = [];
/** One building. x, y: its middle on the photograph; turn: which way u runs; nr: its number, or a list; at: where the point lies in its frame, or a list. */
export function put(plan, x, y, turn, more = {}) {
  const c = Math.cos(turn), s = Math.sin(turn), spot = ([u, v]) => [x + u * c - v * s, y + u * s + v * c], h = { plan, x, y, turn, from: MICRO, high: 5.3, highFrom: MICRO, open: true, photo: true, home: true, ...more, ring: PLANS[plan].map(spot) };
  h.id = `house-${houses.length}`; houses.push(h); const [dx, dy] = SHIFT[h.from];
  for (const [i, nr] of [h.nr ?? []].flat().entries()) { const [px, py] = spot((Array.isArray(h.at?.[0]) ? h.at[i] : h.at) ?? [0.6, 0.4]); points.push({ x: px - dx, y: py - dy, number: String(nr), street: h.street, units: h.units ?? 1 }); }
  return h;
}
const WAY = { north: 0, south: Math.PI }; // u to the right of whoever stands on the street: a house north of its street looks south, and v runs to the street
export const special = {};

// Maple Street, north side: plans of every shape, their heights guessed, all of them too low. Every other house has its garage on the ground of its own yard.
for (let i = 0, x = 90; x < T + 960; x += 27, i++) if (Math.abs(x - 1000) > 26) put(['plain', 'ell', 'tee', 'stepped', 'small'][i % 5], x, 378, WAY.north, { nr: 101 + 2 * i, street: 'MAPLE ST', high: 3.9 + 2.2 * hash(i, 3) });
// South side, up to the alley: heights by laser, one storey or two, and garages on the alley without a number.
for (let i = 0, x = 90; x < 940; x += 27, i++) {
  const two = hash(i, 9) < 0.6; put(['ell', 'plain', 'tee'][i % 3], x, 421, WAY.south, { nr: 102 + 2 * i, street: 'MAPLE ST', from: OSM, highFrom: LASER, high: two ? 8.8 : 5.1, two });
  if (i % 2) put('garage', x + 4, 442, 0, { from: OSM, highFrom: LASER, high: 3.4, home: false, garage: true });
}
// Elm Street, north side: the game's own map has these, as plain boxes a step beside; one of them it has cut in two.
for (let i = 0, x = 90; x < 700; x += 30, i++) put(['ell', 'stepped'][i % 2], x, 778, WAY.north, { nr: 201 + 2 * i, street: 'ELM ST', map: i === 4 ? 'halves' : 'box' });

// ---- what is hard ----
special.corner = put('plain', 978, 779, WAY.north, { nr: 20, street: 'N OAK AVE' }); // 21 m from Elm Street, 22 from Oak Avenue, whose number it has
special.across = put('plain', 1023, 821, WAY.south, { nr: 27, street: 'N OAK AVE' }); // over the crossing, and nobody has seen that one
special.pair = [put('plain', 740, 778, WAY.north), put('plain', 762, 778, WAY.north)]; points.push({ x: 751 - 1.2, y: 778 + 1.5, number: '777', street: 'ELM ST', units: 1, two: true }); // a number in the middle between two
special.door = put('plain', 800, 778, WAY.north, { nr: 251, street: 'ELM ST', at: [7.15, 1] }); special.next = put('plain', 816.2, 778, WAY.north, { nr: 253, street: 'ELM ST' }); // right outside its wall; the next house, which has its own, begins 2.2 m beside it
special.shy = [put('plain', 1135, 822, WAY.south, { nr: 228, street: 'ELM ST', at: [-6.4, 1] }), put('plain', 1151.2, 822, WAY.south)]; // right inside the wall, and the house 2.2 m beside it has none
special.shed = put('garage', 872, 761, 0, { home: false, garage: true, nr: 255, street: 'ELM ST' }); special.shedOf = put('plain', 868, 778, WAY.north); // the number stands on the garage; the house is meant
special.own = put('plain', 905, 778, WAY.north, { nr: 257, street: 'ELM ST' }); points.push({ x: 905 + 9 - 1.2, y: 778 + 1.5, number: '999', street: 'ELM ST', units: 1 }); // it has its own number, and another stands beside it
special.school = put('double', 320, 1040, WAY.north, { nr: 400, street: 'W MILL RD', home: false }); special.pavilion = put('small', 620, 1000, WAY.north, { nr: 410, street: 'W MILL RD', home: false });
special.flats = put('long', 1180, 1165, WAY.north, { nr: 500, street: 'W MILL RD', units: 40, home: false, high: 9 }); // one number, forty flats
special.row = put('long', 1300, 1238, WAY.south, { nr: [601, 603, 605, 607, 609, 611], street: 'W MILL RD', at: [[-15, 3], [-9, 3], [-3, 3], [3, 3], [9, 3], [15, 3]] }); // six homes under one roof
special.duplex = put('double', 1380, 1238, WAY.south, { nr: [621, 623], street: 'W MILL RD', at: [[-5, 2], [5, 2]] });
special.yard = put('yard', 1450, 1238, WAY.south, { nr: 625, street: 'W MILL RD', map: 'same' });
special.young = put('plain', 1500, 778, WAY.north, { nr: 301, street: 'ELM ST', open: false }); for (const x of [1475, 1525]) put('plain', x, 778, WAY.north, { nr: 301 + (x - 1500) / 12.5, street: 'ELM ST' }); // newer than the outlines, between two older ones
special.lot = put('plain', 1590, 778, WAY.north, { nr: 311, street: 'ELM ST', open: false, photo: false, home: false }); // a number on an empty lot
special.ghost = put('plain', 1590, 764, WAY.north, { open: false, home: false }); // a roof on the photograph nine metres beside that number, which no outline and no number calls a house
special.mapOnly = put('plain', 1080, 822, WAY.south, { nr: 226, street: 'ELM ST', at: [-5, 0.4], from: OSM, open: false, map: 'same' }); special.beside = put('plain', 1101, 822, WAY.south); // only the game's map has the first; its number is not the neighbour's
special.church = put('double', 1640, 1165, WAY.north, { nr: 700, street: 'W MILL RD', map: 'church', home: false }); // the map's own: a hall it stays
special.twice = put('plain', 520, 1235, WAY.south, { nr: 444, street: 'W MILL RD', from: OSM }); special.again = put('ell', 520.8, 1235.5, WAY.south, { home: false, double: true }); // drawn by two sources
special.closed = put('plain', 600, 1235, WAY.south, { nr: 450, street: 'W MILL RD', secret: true }); // a register whose terms nobody has read
special.farm = put('ell', 340, 1572, WAY.north, { nr: 12, street: 'FARM RD' }); special.barn = put('double', 300, 1566, WAY.north, { home: false }); special.stable = put('plain', 390, 1570, WAY.north, { home: false, from: OSM, map: 'same' }); // a farm: its barns have no number, and the map takes one of them for a home
special.stores = [0, 1, 2].map((i) => put('store', 600, 1700 + 17 * i, 0, { home: false })); // rented garages, three rows with a lane between them, in the fields
special.cellar = put('plain', 680, 1235, WAY.south, { home: false, photo: false, under: true });
special.hidden = put('ell', 760, 1235, WAY.south, { nr: 460, street: 'W MILL RD' });
for (let i = 0; i < 9; i++) put('plain', 1100 + 26 * i + 14, 900 + 26 * i - 16, Math.PI / 4, { nr: 11 + 2 * i, street: 'CEDAR LN' }); // a street that runs aslant
// Houses nothing shall be said of: one too large for a plan by lot, one that two sources have drawn a step apart, on both sides of a line of the grid of join.js, and the third of five that are newer than the outlines.
special.villa = put('long', 900, 1238, WAY.south, { nr: 470, street: 'W MILL RD' }); special.both = put('plain', 207.6, 1235, WAY.south, { nr: 802, street: 'W MILL RD', from: OSM }); put('plain', 206, 1235, WAY.south, { from: OSM, home: false, double: true });
special.estate = [0, 1, 2, 3, 4].map((i) => put('plain', 100 + 21 * i, 1178, WAY.north, { nr: 901 + 2 * i, street: 'W MILL RD', open: false }));
special.quiet = [special.hidden, special.villa, special.both, special.estate[2]];
// What the open data call by its name: a carport, a barn in the middle of the houses, a garage for three, a shop with a number, a silo.
special.carport = put('small', 130, 822, WAY.south, { home: false, cls: 'carport' }); special.hay = put('double', 200, 824, WAY.south, { home: false, cls: 'barn' }); special.three = put('three', 270, 822, WAY.south, { home: false, garage: true, cls: 'garage' }); special.shop = put('double', 340, 822, WAY.south, { nr: 240, street: 'ELM ST', home: false, sub: 'retail' }); special.silo = put('garage', 410, 822, WAY.south, { home: false, cls: 'silo' });
special.fenced = put('plain', T + 1300, 1500, WAY.north, { nr: 5, street: 'DRIVE RD', home: false }); // inside the fence of an airport
// A suburb across the line of two counties, on no land the map calls residential: the numbers end in the middle of it.
special.border = [[978, WAY.north, 'BORDER RD'], [1022, WAY.south, 'BORDER RD'], [1058, WAY.north, 'LINE ST'], [1102, WAY.south, 'LINE ST']].flatMap(([y, way, street], k) => Array.from({ length: 30 }, (_, i) => put(['plain', 'ell', 'arms'][(i + k) % 3], T + 130 + 27 * i, y, way, i < 10 ? { nr: 1001 + 2 * i + (k % 2), street } : {})));
// A register that puts every number at the drive, 23 m before the house: there the photograph shows a paved place as large as a roof. The sixth number does not follow the fifth, and behind the tenth house stands another.
special.lane = Array.from({ length: 14 }, (_, i) => put('plain', T + 130 + 36 * i, 1358, WAY.north, { nr: i === 5 ? 97 : 31 + 2 * i, street: 'DRIVE RD', at: [0, 28] })); special.drives = special.lane.map((h) => put('plain', h.x, 1384, WAY.north, { open: false, home: false })); put('plain', special.lane[9].x, 1342, WAY.north);
// And one with no numbers at all: small houses stand in one row with larger ones, garages of the same size behind them.
for (let i = 0; i < 14; i++) { const x = T + 130 + 28 * i; put(['plain', 'small'][i % 2], x, 1578, WAY.north); if (i % 2 === 0) put('twin', x + 4, 1557, 0, { home: false, garage: true }); }
// On the line between the tiles: one whose outline lies in the west and whose roof on the photograph in the east, one east of it, and one the map and the outlines place on different sides.
special.line = [put('plain', T + 0.5, 422, WAY.south, { nr: 180, street: 'MAPLE ST' }), put('plain', T + 27.4, 422, WAY.south, { nr: 182, street: 'MAPLE ST' }), put('plain', T + 1.8, 578, WAY.north, { nr: 41, street: 'ASH ST', map: [-2.6, 0] })];
export { houses, points };

// ---- as tiles ----
export const LICENCE = { free: '[{"property":"","dataset":"National Address Database","license":"LicenseRef-Public-Domain-US"}]', closed: '[{"property":"","dataset":"us/xx/statewide","license":"LicenseRef-Proprietary"}]' }; // closed: an invented register nobody has read, so nobody can open it one day
let records = 0; const own = (licence) => licence.replace('"license"', `"record_id":"record-${records++}","license"`); // as on the shelf: every address has a number of its own in what it says of its source
/** Layers { name: [{ type, props, rings: points in units of the tile }] } as the bytes of a vector tile. */
export function encode(layers) {
  const pbf = new PbfWriter(), zig = (v) => (v << 1) ^ (v >> 31);
  for (const [name, list] of Object.entries(layers)) pbf.writeMessage(3, (all, w) => {
    const keys = [], values = [], index = (of, v) => { let i = of.indexOf(v); if (i < 0) i = of.push(v) - 1; return i; };
    w.writeVarintField(15, 2); w.writeStringField(1, name);
    for (const f of all) w.writeMessage(2, (g, q) => {
      const tags = Object.entries(g.props).filter(([, v]) => v !== undefined && v !== null).flatMap(([k, v]) => [index(keys, k), index(values, v)]), geometry = []; let x = 0, y = 0;
      const to = ([a, b]) => { geometry.push(zig(a - x), zig(b - y)); x = a; y = b; };
      if (g.geometry) geometry.push(...g.geometry); else for (const r of g.rings) { geometry.push(9); to(r[0]); if (g.type > 1) { geometry.push(((r.length - 1) << 3) | 2); r.slice(1).forEach(to); } if (g.type === 3) geometry.push(15); }
      q.writePackedVarint(2, tags); q.writeVarintField(3, g.type); q.writePackedVarint(4, geometry);
    }, f);
    for (const k of keys) w.writeStringField(3, k);
    for (const v of values) w.writeMessage(4, (u, q) => { if (typeof u === 'string') q.writeStringField(1, u); else if (typeof u === 'boolean') q.writeBooleanField(7, u); else q.writeDoubleField(3, u); }, v);
    w.writeVarintField(5, 4096);
  }, list);
  return pbf.finish();
}
export const decode = (bytes) => new VectorTile(new PbfReader(bytes));
const REACH = 64; // units a tile reaches past its edge, as both maps do
/** Rings (metres) that come near tile i (0 west, 1 east), in its units. */
const cut = (rings, i) => { const q = rings.map((r) => r.map(([x, y]) => [Math.round((x - i * T) / m), Math.round(y / m)])); return q.some((r) => { const xs = r.map((p) => p[0]), ys = r.map((p) => p[1]); return Math.min(...xs) < 4096 + REACH && Math.max(...xs) > -REACH && Math.min(...ys) < 4096 + REACH && Math.max(...ys) > -REACH; }) ? q : null; };
/** A street, a point every thirty metres or so, and of those what lies in tile i. */
const along = (line, i) => { const out = []; for (let k = 1; k < line.length; k++) { const [a, b] = [line[k - 1], line[k]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 30); for (let q = k > 1 ? 1 : 0; q <= n; q++) out.push([a[0] + ((b[0] - a[0]) * q) / n, a[1] + ((b[1] - a[1]) * q) / n]); } return out.filter(([x]) => (x - i * T) / m > -REACH && (x - i * T) / m < 4096 + REACH); };
const into = (i, list) => list.map(({ rings, ...f }) => ({ ...f, rings: f.type === 2 ? rings.map((r) => along(r, i)).filter((r) => r.length > 1) : rings })).filter((f) => f.rings.length).map(({ rings, ...f }) => ({ ...f, rings: cut(rings, i) })).filter((f) => f.rings);
const box = (r, dx = 0, dy = 0) => { const xs = r.map((p) => p[0]), ys = r.map((p) => p[1]), [a, b, c, d] = [Math.min(...xs) + dx, Math.min(...ys) + dy, Math.max(...xs) + dx, Math.max(...ys) + dy]; return [[a, b], [c, b], [c, d], [a, d]]; };
const moved = (h, r = h.ring) => r.map(([x, y]) => [x - SHIFT[h.from][0], y - SHIFT[h.from][1]]);

/** The game's own map of tile i: every street, and of the houses only those it knows, all of them in one feature. */
export function mapTile(i) {
  const known = houses.filter((h) => h.map).flatMap((h) => { const r = moved(h); if (h.map === 'box' || h.map === 'church') return [box(r, h.map === 'box' ? 1.4 : 0, h.map === 'box' ? -1 : 0)]; if (h.map === 'same') return [r]; if (Array.isArray(h.map)) return [box(r, ...h.map)]; const [a, b, c] = box(r), x = (a[0] + b[0]) / 2; return [[a, [x, a[1]], [x, c[1]], [a[0], c[1]]], [[x, a[1]], b, c, [x, c[1]]]]; });
  const area = (x0, y0, x1, y1) => [[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]], minor = STREETS.map(([name, , cls, line, service]) => ({ type: 2, props: { class: cls, service }, name, rings: [line] }));
  return encode({
    transportation: into(i, minor.map(({ name, ...f }) => { void name; return f; })), transportation_name: into(i, minor.filter((f) => f.name).map(({ name, ...f }) => ({ ...f, props: { name, class: f.props.class } }))),
    building: known.map((r) => cut([r], i)?.[0]).filter(Boolean).reduce((s, r) => { (s[0] ??= { type: 3, props: { render_height: 5, render_min_height: 0 }, rings: [] }).rings.push(r); return s; }, []),
    landuse: into(i, [{ type: 3, props: { class: 'residential' }, rings: area(0, 0, T + 1100, 900) }, { type: 3, props: { class: 'school' }, rings: area(240, 980, 420, 1100) }, { type: 3, props: { class: 'residential' }, rings: area(1060, 1130, 1500, 1300) }, { type: 3, props: { class: 'residential' }, rings: area(480, 1205, 800, 1300) }]),
    aeroway: into(i, [{ type: 3, props: { class: 'aerodrome' }, rings: area(T + 1200, 1400, T + 1500, 1600) }]), landcover: into(i, [{ type: 3, props: { class: 'grass', subclass: 'park' }, rings: area(520, 900, 760, 1110) }]), poi: into(i, [{ type: 1, props: { class: 'place_of_worship', subclass: 'christian', name: 'Invented Chapel' }, rings: [[[1639, 1166]]] }]),
  });
}
/** The outlines of tile i as the open shelf has them. */
export const buildingTile = (i) => encode({ building: into(i, houses.filter((h) => h.open).map((h) => ({ type: 3, props: { id: h.id, class: h.cls, subtype: h.sub, '@geometry_source': h.from, height: h.high, '@height_source': h.highFrom, is_underground: h.under, level: h.under ? -1 : undefined }, rings: [moved(h)] }))) });
/** Its addresses. */
export const addressTile = (i) => encode({ address: into(i, points.flatMap((p) => { const secret = houses.some((h) => h.secret && h.street === p.street && String(h.nr) === p.number); return Array.from({ length: p.units }, (_, k) => ({ type: 1, props: { number: p.number, street: p.street, unit: p.units > 1 ? String(k + 1) : undefined, country: 'US', postal_city: 'INVENTED FALLS', sources: own(secret ? LICENCE.closed : LICENCE.free) }, rings: [[[p.x, p.y]]] })); })) });

const INK = [[88, 104, 62], [150, 146, 140], [186, 180, 168], [112, 104, 100], [92, 94, 102], [128, 112, 98], [104, 100, 92]]; // grass, tar, concrete, four roofs
export const toneOf = (h) => INK[3 + (houses.indexOf(h) % 4)];
/** The photograph of tile i, RGBA, side x side, `pad` pixels more on each side: grass, tar, concrete, roofs. */
export function photograph(i, side, pad) {
  const n = side + 2 * pad, cell = T / side, mask = new Uint8Array(n * n), at = (r) => r.map(([x, y]) => [x - i * T + pad * cell, y + pad * cell]);
  const strip = (a, b, half) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), x = (-(b[1] - a[1]) / l) * half, y = ((b[0] - a[0]) / l) * half; return at([[a[0] + x, a[1] + y], [b[0] + x, b[1] + y], [b[0] - x, b[1] - y], [a[0] - x, a[1] - y]]); };
  for (const [, , cls, line] of STREETS) for (let k = 1; k < line.length; k++) fillRings(mask, n, cell, [strip(line[k - 1], line[k], cls === 'service' ? 2 : 4.6)], 1);
  for (const h of houses) if (h.photo && !h.garage && !h.double) { const c = Math.cos(h.turn), s = Math.sin(h.turn), v = Math.max(...PLANS[h.plan].map((p) => p[1])), u = 4.5, to = (a, b) => [h.x + a * c - b * s, h.y + a * s + b * c]; fillRings(mask, n, cell, [strip(to(u, v), to(u, 17.5), 2.4)], 2); }
  houses.forEach((h, k) => { if (h.photo && !h.double) fillRings(mask, n, cell, [at(h.ring)], 3 + (k % 4)); });
  const rgba = new Uint8ClampedArray(n * n * 4); for (let q = 0; q < n * n; q++) { const [r, g, b] = INK[mask[q]], e = (hash(q, i + 1) - 0.5) * 13; rgba[q * 4] = r + e; rgba[q * 4 + 1] = g + e; rgba[q * 4 + 2] = b + e; rgba[q * 4 + 3] = 255; }
  return rgba;
}

// ---- as the open shelf ----
/** One file with every tile in it, as the shelf has them (PMTiles 3, ../../lib/fly/finish/numbers/archive.js): tiles { 'x/y': bytes } of level 14, one leaf directory. */
export function pack(tiles) {
  const varint = (n) => { const o = []; do { let b = n % 128; n = Math.floor(n / 128); if (n) b |= 128; o.push(b); } while (n); return o; };
  const directory = (list) => { const o = varint(list.length); list.forEach((e, i) => o.push(...varint(e.id - (list[i - 1]?.id ?? 0)))); for (const e of list) o.push(...varint(e.run)); for (const e of list) o.push(...varint(e.long)); list.forEach((e, i) => o.push(...varint(i && e.at === list[i - 1].at + list[i - 1].long ? 0 : e.at + 1))); return gzipSync(Buffer.from(o)); };
  const list = Object.entries(tiles).map(([k, bytes]) => ({ id: tileId(14, ...k.split('/').map(Number)), body: gzipSync(bytes), run: 1 })).sort((a, b) => a.id - b.id); let at = 0; for (const e of list) { e.at = at; e.long = e.body.length; at += e.long; }
  const leaf = directory(list), root = directory([{ id: list[0].id, run: 0, at: 0, long: leaf.length }]), head = Buffer.alloc(16384), big = (o, n) => head.writeBigUInt64LE(BigInt(n), o);
  head.write('PMTiles', 0); big(8, 127); big(16, root.length); big(40, 16384 + at); big(48, leaf.length); big(56, 16384); big(64, at); head.set([3], 7); head.set([1, 2, 2, 1, 0, 14], 96); root.copy(head, 127);
  return Buffer.concat([head, ...list.map((e) => e.body), leaf]);
}
/** The shelf itself, for whoever calls fetch(): releases { '2026-12-16.0': { buildings: bytes, addresses: bytes } }. Null for any other address. */
export function shelf(releases) {
  return (url, { headers = {} } = {}) => {
    if (!url.includes('overturemaps')) return null; if (url.includes('?prefix')) return new Response(Object.keys(releases).map((r) => `<Prefix>tiles/${r}/</Prefix>`).join(''));
    const [, rel, name] = /tiles\/([^/]+)\/(\w+)\.pmtiles/.exec(url), file = releases[rel]?.[name]; if (!file) return new Response('gone', { status: 404 });
    const [, from, to] = /bytes=(\d+)-(\d+)/.exec(headers.range); return new Response(file.subarray(+from, +to + 1), { status: 206 });
  };
}
