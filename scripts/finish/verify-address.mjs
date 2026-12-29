/**
 * FINISH_ADDRESS, the one field (lib/fly/finish/address/): what people type and what must come of it, what leaves the computer and what is kept of it, the pins,
 * the search over the made-up town of _numbers-town.mjs with a made-up line, and the question to the US Census. No browser, no line.
 */
import fs from 'node:fs';
import vm from 'node:vm';
import { check, imp } from './_physics-world.mjs';

// ---- the computer: every write to a store and every line of a log is noted ----
const stored = [], saved = new Map();
globalThis.localStorage = { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => { stored.push([k, String(v)]); saved.set(k, String(v)); }, removeItem: (k) => { stored.push([k, null]); saved.delete(k); } };
const cached = [], cache = new Map();
globalThis.caches = { open: async () => ({ match: async (k) => cache.get(String(k))?.clone(), put: async (k, r) => { cached.push(String(k)); cache.set(String(k), r); }, delete: async (k) => cache.delete(String(k)), keys: async () => [] }) };
const logs = [], LOGS = ['log', 'info', 'warn', 'error', 'debug', 'trace'];
const hush = () => { const had = LOGS.map((k) => console[k]); LOGS.forEach((k) => { console[k] = (...a) => logs.push(a.map(String).join(' ')); }); return () => LOGS.forEach((k, i) => { console[k] = had[i]; }); };
async function quietly(work) { const back = hush(); try { return await work(); } finally { back(); } }

const { readAsk, readPoint, looksLike, forCensus } = await imp('finish/address/ask.js');
const { HOME_KEY, createPins, sameHouse } = await imp('finish/address/pin.js');
const { placeOf, squareOf, apart } = await imp('finish/address/square.js');

// ================================================================ what people type ================================================================
const A = (number, street, more = {}) => ({ number, street, town: '', state: '', zip: '', post: '', after: false, ...more });
const at = (lat, lon) => ({ point: [lat, lon] });
const WH = 'Pennsylvania Ave NW', DC = { town: 'Washington', state: 'DC' }, SEA = { town: 'Seattle', state: 'WA' };
const TYPED = [
  // the United States
  ['1600 Pennsylvania Avenue NW, Washington, DC 20500', A('1600', 'Pennsylvania Avenue NW', { ...DC, zip: '20500' })],
  ['350 5th Avenue, New York, NY', A('350', '5th Avenue', { town: 'New York', state: 'NY' })],
  ['350 5th Avenue New York, NY 10118', A('350', '5th Avenue New York', { state: 'NY', zip: '10118' })],
  ['200 N Spring St Los Angeles CA 90012', A('200', 'N Spring St Los Angeles', { state: 'CA', zip: '90012' })],
  ['121 N LaSalle St, Chicago, IL 60602', A('121', 'N LaSalle St', { town: 'Chicago', state: 'IL', zip: '60602' })],
  ['600 4th Ave, Seattle, WA 98104-1850', A('600', '4th Ave', { ...SEA, zip: '98104' })],
  ['1437 Bannock St, Denver, CO 80202, USA', A('1437', 'Bannock St', { town: 'Denver', state: 'CO', zip: '80202' })],
  ['600 4th Ave Apt 3B, Seattle, WA', A('600', '4th Ave', SEA)],
  ['600 4th Ave, Suite 200, Seattle, WA', A('600', '4th Ave', SEA)],
  ['600 4th Ave #12, Seattle, WA', A('600', '4th Ave', SEA)],
  ['600 4th Ave, Unit 5, Seattle, WA', A('600', '4th Ave', SEA)],
  ['600 4th Ave, Floor 2, Seattle, WA', A('600', '4th Ave', SEA)],
  ['36-01 35th Avenue, Astoria, NY 11106', A('36-01', '35th Avenue', { town: 'Astoria', state: 'NY', zip: '11106' })],
  ['120-55 Queens Blvd, Kew Gardens, NY 11424', A('120-55', 'Queens Blvd', { town: 'Kew Gardens', state: 'NY', zip: '11424' })],
  ['N56W12345 Invented Road, Invented Falls, WI', A('N56W12345', 'Invented Road', { town: 'Invented Falls', state: 'WI' })],
  ['1S234 Invented Road, Invented Falls, IL', A('1S234', 'Invented Road', { town: 'Invented Falls', state: 'IL' })],
  ['350 5th Avenue New York', { ...A('350', '5th Avenue', { state: 'NY' }), or: ['New York', 'NY'] }],
  ['12 Main St, Ohio', A('12', 'Main St', { state: 'OH' })],
  ['10 Main St Charleston West Virginia', A('10', 'Main St Charleston', { state: 'WV' })],
  ['10 Main St Richmond Virginia', A('10', 'Main St Richmond', { state: 'VA' })],
  ['1600 Pennsylvania Ave NW Washington DC', A('1600', WH, DC)],
  ['1600 Pennsylvania Ave NW, Washington D.C.', A('1600', WH, DC)],
  ['1600 Pennsylvania Ave NW, Washington, District of Columbia', A('1600', WH, DC)],
  ['1000 5th Avenue, NYC', A('1000', '5th Avenue', { town: 'New York', state: 'NY' })],
  ['225 E Portage Ave, Sault Ste. Marie, MI', A('225', 'E Portage Ave', { town: 'Sault Ste. Marie', state: 'MI' })],
  ['600 Peachtree St NE', A('600', 'Peachtree St NE')], // north-east, not Nebraska
  ['1 Invented Oak Ct', A('1', 'Invented Oak Ct')], // a court, not Connecticut
  ['1600 Pennsylvania Avenue NW\nWashington, DC 20500', A('1600', 'Pennsylvania Avenue NW', { ...DC, zip: '20500' })],
  // German, Dutch, French, Norwegian
  ['Marienplatz 8, 80331 M\u00fcnchen', A('8', 'Marienplatz', { town: 'M\u00fcnchen', post: '80331', after: true })],
  ['8 Marienplatz, M\u00fcnchen', A('8', 'Marienplatz', { town: 'M\u00fcnchen' })],
  ['Marienplatz 8', A('8', 'Marienplatz', { after: true })],
  ['Marienplatz 8 80331 M\u00fcnchen', A('8', 'Marienplatz', { town: 'M\u00fcnchen', post: '80331', after: true })],
  ['Kurf\u00fcrstendamm 21', A('21', 'Kurf\u00fcrstendamm', { after: true })],
  ['Nieuwezijds Voorburgwal 147, 1012 RJ Amsterdam', A('147', 'Nieuwezijds Voorburgwal', { town: 'Amsterdam', post: '1012 RJ', after: true })],
  ['Prinsengracht 263', A('263', 'Prinsengracht', { after: true })],
  ['4 Place de l\'H\u00f4tel de Ville, 75004 Paris', A('4', 'Place de l\'H\u00f4tel de Ville', { town: 'Paris', post: '75004' })],
  ['12 bis Rue Invent\u00e9e, Paris', { street: 'Rue Invent\u00e9e', town: 'Paris' }],
  ['R\u00e5dhusplassen 1, 0037 Oslo', A('1', 'R\u00e5dhusplassen', { town: 'Oslo', post: '0037', after: true })],
  ['Karl Johans gate 22, Oslo', A('22', 'Karl Johans gate', { town: 'Oslo', after: true })],
  ['R\u00e5dhusplassen 1', A('1', 'R\u00e5dhusplassen', { after: true })],
  // places on earth
  ['40.6892, -74.0445', at(40.6892, -74.0445)],
  ['40.6892 N, 74.0445 W', at(40.6892, -74.0445)],
  ['33.8568\u00b0 S, 151.2153\u00b0 E', at(-33.8568, 151.2153)],
  ['40.6892 -74.0445', at(40.6892, -74.0445)],
  ['N 40.6892 W 74.0445', at(40.6892, -74.0445)],
  ['40\u00b041\'21.1"N 74\u00b002\'40.4"W', at(40.689194, -74.044556)],
  ['https://www.google.com/maps/@38.897700,-77.036500,17z', at(38.8977, -77.0365)],
  ['https://www.google.com/maps/place/X/@38.90,-77.05,17z/data=!3d38.897700!4d-77.036500', at(38.8977, -77.0365)],
  ['https://www.openstreetmap.org/?mlat=38.89770&mlon=-77.03650#map=18/38.89770/-77.03650', at(38.8977, -77.0365)],
  ['https://maps.apple.com/?ll=38.897700,-77.036500', at(38.8977, -77.0365)],
  ['https://www.openstreetmap.org/#map=18/38.89770/-77.03650', at(38.8977, -77.0365)],
  ['https://www.bing.com/maps?cp=38.897700~-77.036500', at(38.8977, -77.0365)],
  // no address
  ['747 8', null], ['London', null], ['KJFK', null], ['a320', null], ['', null], ['xq7 '.repeat(50), null], [`12 ${'x'.repeat(197)}`, null], ['24 hours', null],
  ['UA 123', null], ['BA117', null], ['Boeing 747-8', null], ['Terminal 4', null], ['SW1A 1AA', null], ['91.5000, 200.0000', null],
];
for (const [text, want] of TYPED) {
  const got = readAsk(text), near = (p, q) => !!p && Math.abs(p[0] - q[0]) < 1e-5 && Math.abs(p[1] - q[1]) < 1e-5;
  const ok = want === null ? got === null : want.point ? near(got?.point, want.point) : !!got && Object.entries(want).every(([k, v]) => JSON.stringify(got[k]) === JSON.stringify(v));
  check(`typed ${JSON.stringify(text.length > 90 ? `${text.slice(0, 30)}... (${text.length} letters)` : text)}`, ok, ok ? '' : `wanted ${JSON.stringify(want)}, got ${JSON.stringify(got)}`);
}
check('at least 36 things are typed, eight of them no address', TYPED.length >= 36 && TYPED.filter(([, w]) => w === null).length >= 8, `${TYPED.length}, ${TYPED.filter(([, w]) => w === null).length}`);
check('a question is asked only for a word of three letters, a numbered street, a town or a place', !looksLike('12 Ma') && !looksLike('London') && !looksLike('747 8') && looksLike('12 Map') && looksLike('12 5th') && looksLike('12 Ma, Ohio City') && looksLike('40.6892, -74.0445'));
{
  const line = forCensus(readAsk('600 4th Ave Apt 3B, Seattle, WA 98104-1850, USA')), bare = forCensus(readAsk('12 Main St, Ohio'));
  check('the Census gets one line without flat and country', line === '600 4th Ave, Seattle, WA 98104' && bare === '12 Main St, OH', `${line} | ${bare}`);
  check('a point is read by itself, and a number outside the earth is none', JSON.stringify(readPoint('40.6892, -74.0445')) === '[40.6892,-74.0445]' && readPoint('89.0000, 10.0000') === null && readPoint('1600 Pennsylvania Ave') === null);
}

// ================================================================ the pins ================================================================
const recording = (first = {}) => { const m = new Map(Object.entries(first)), wrote = []; return { wrote, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { wrote.push(['set', k, v]); m.set(k, v); }, removeItem: (k) => { wrote.push(['remove', k]); m.delete(k); } }; };
const HOUSE = { lat: 40.7, lon: -87.7, ground: 200, ring: [[-5, -4], [5, -4], [5, 4], [-5, 4]], on: 'roof', number: '12', street: 'Invented Road', town: 'Invented Falls', region: 'Illinois', country: 'US', name: '12 Invented Road', typed: 'must not be kept' };
{
  const store = recording(), P = createPins(store), heard = [], other = [], off = P.subscribe(() => heard.push(P.shown?.number ?? null));
  P.subscribe(() => other.push(1));
  P.choose(HOUSE);
  check('choosing a house stores nothing', store.wrote.length === 0 && P.now.number === '12' && P.home === null, `${store.wrote.length} writes`);
  check('nothing but the fields of pin.js is held of it', !('typed' in P.now), Object.keys(P.now).join());
  P.keep(HOUSE);
  const [w] = store.wrote;
  check('keeping it stores it once, under HOME_KEY and no other, without what else came with it', store.wrote.length === 1 && w[0] === 'set' && w[1] === HOME_KEY && !w[2].includes('must not') && JSON.parse(w[2]).number === '12', `${store.wrote.map((q) => q.slice(0, 2).join(' '))}`);
  check('it comes back the next time', createPins(store).home?.street === 'Invented Road' && createPins(store).shown?.number === '12' && createPins(store).now === null);
  check('isHome: the same roof within two metres, no house five metres on, and not nothing', P.isHome(HOUSE) && P.isHome({ ...HOUSE, lat: HOUSE.lat + 1.5e-5 }) && !P.isHome({ ...HOUSE, lat: HOUSE.lat + 5e-5 }) && !P.isHome({ ...HOUSE, lon: HOUSE.lon + 5e-5 }) && !P.isHome(null) && !sameHouse(null, null));
  P.keep(null);
  check('letting it go takes it out of the store', store.wrote.at(-1)[0] === 'remove' && store.wrote.at(-1)[1] === HOME_KEY && createPins(store).home === null && P.home === null);
  const before = heard.length; off(); P.choose({ ...HOUSE, number: '14' });
  check('whoever listens hears every change, and nothing more once he has ended it', before === 3 && heard.length === 3 && other.length === 4, `${heard.length} heard, ${other.length} by the other`);
}
{
  const [x0, y0] = squareOf(HOUSE.lat, HOUSE.lon).map(Math.floor), house = (u, v, more = {}) => { const [lat, lon] = placeOf(x0 + u, y0 + v); return { ...HOUSE, lat, lon, ...more }; };
  const said = (h, tx, ty) => { const P = createPins(recording()); P.choose(h); return P.saidIn(tx, ty); };
  const EDGE = [[0.5, 0.5, 1], [1.02, 0.5, 1], [1.04, 0.5, 0], [-0.02, 0.5, 1], [-0.04, 0.5, 0], [0.5, 1.02, 1], [0.5, 1.04, 0], [0.5, -0.02, 1], [0.5, -0.04, 0], [1.02, 1.02, 1], [-0.04, -0.02, 0]];
  const wrong = EDGE.filter(([u, v, n]) => said(house(u, v), x0, y0).length !== n);
  check('a house is said in its square and up to 3 % beside it, on every side, and no farther', !wrong.length, wrong.map((q) => q.join(' ')).join(', '));
  const [e] = said(house(1.02, 0.5), x0, y0), [f] = said(house(1.02, 0.5), x0 + 1, y0);
  check('at the edge both squares are told, each in its own measure', Math.abs(e?.[0] - 1.02) < 1e-6 && Math.abs(f?.[0] - 0.02) < 1e-6 && Math.abs(e?.[1] - 0.5) < 1e-6 && JSON.stringify(e?.[2]) === JSON.stringify({ said: { number: '12', street: 'Invented Road', town: 'Invented Falls', country: 'US' } }));
  check('a house without a number says nothing', said(house(0.5, 0.5, { number: '' }), x0, y0).length === 0);
  const P = createPins(recording()); P.keep(house(0.5, 0.5)); P.choose(house(0.5, 0.5));
  check('his own house chosen is said once', P.saidIn(x0, y0).length === 1);
  P.choose(house(0.3, 0.3, { number: '14' }));
  check('his own and another chosen one are both said', P.saidIn(x0, y0).map((q) => q[2].said.number).sort().join() === '12,14');
  P.choose(house(0.5, 0.5, { number: '' }));
  check('his own number stays when he chooses his own roof by a point, which has none', P.saidIn(x0, y0).map((q) => q[2].said.number).join() === '12', `${P.saidIn(x0, y0).length} said`);
}
{
  const bad = ['{', 'null', '5', '"house"', '[]', '{"lat":999,"lon":0}', '{"lon":1}'].filter((text) => { try { const P = createPins(recording({ [HOME_KEY]: text })); return P.home !== null || P.shown !== null || P.saidIn(0, 0).length > 0; } catch { return true; } });
  check('a damaged store is no house and no fault', !bad.length, bad.join(' '));
  let ok = true;
  for (const store of [null, { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('full'); }, removeItem() { throw new Error('blocked'); } }]) {
    try { const P = createPins(store); ok &&= P.home === null && P.keep(HOUSE)?.number === '12' && P.home.number === '12' && P.keep(null) === null; } catch { ok = false; }
  }
  check('where nothing can be stored his house is kept for this time', ok);
  // A browser that is told to keep nothing throws at the very name of the store: the scene that asks for the pins would go down with it.
  const had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage'); let said = '';
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new DOMException('Access is denied for this document.', 'SecurityError'); } });
  try { const { pins } = await imp('finish/address/pin.js'), P = pins(); ok = P.home === null && P.keep(HOUSE)?.number === '12' && P.home.number === '12' && P.keep(null) === null; } catch (error) { ok = false; said = String(error); } finally { Object.defineProperty(globalThis, 'localStorage', had); }
  check('and where the browser lets nobody near the store the pins are there all the same', ok, said);
}
{ // The journal goes into a backup, and a backup may be handed on: from a picture before his own door nobody shall read which door that is.
  const { keptAt } = await imp('exploration.mjs'), geo = { x: -87.6512345, y: 40.7098765 }, at = (more) => keptAt?.({ geo, ...more }), far = (p) => apart([geo.y, geo.x], [p.lat, p.lon]), rough = [{ foot: { on: true } }, { address: { phase: 'round' } }, { address: { phase: 'out' }, foot: { on: true } }].map(at), exact = [{}, { foot: { on: false }, address: { phase: null } }].map(at);
  check('out of the aircraft, or at a house somebody looked up, the journal keeps a place to two decimals', rough.every((p) => p && p.lat === 40.71 && p.lon === -87.65) && exact.every((p) => p && far(p) < 0.01), JSON.stringify(rough[0] ?? null));
  const files = ['components/fly/PhotoCapture.jsx', 'components/fly/hud/ExplorerGuide.jsx'].map((p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8'));
  check('and whoever writes where he is into it asks for that', files.every((t) => /\.\.\.keptAt\(runtime\)/.test(t) && !/lat: ?geo\.y, ?lon: ?geo\.x, ?at:/.test(t)));
}

// ================================================================ the search, and what leaves the computer ================================================================
const town = await import('./_numbers-town.mjs'), { X, Y, T, lat, lonOf, special, houses } = town;
const { jobs } = await imp('finish/address/find.jobs.js'), { serve, shelf } = await imp('finish/pace/serve.js'), { workshop } = await imp('finish/pace/workshop.js');
const TABLE = '/finish/address/us.bin', table = fs.readFileSync(new URL('../../public/finish/address/us.bin', import.meta.url));
const release = { buildings: town.pack({ [`${X}/${Y}`]: town.buildingTile(0), [`${X + 1}/${Y}`]: town.buildingTile(1), [`${X + 3}/${Y}`]: town.buildingTile(0) }), addresses: town.pack({ [`${X}/${Y}`]: town.addressTile(0), [`${X + 1}/${Y}`]: town.addressTile(1) }) };
const onShelf = town.shelf({ '2026-12-16.0': release }), calls = []; let line = true;
// A county whose service covers the town: where the register has no numbers it may be asked too, by the square.
const COUNTY = { layers: [{ id: 'invented', county: 'Invented County', state: 'IL', layer: 'https://county.invalid/arcgis/rest/services/A/FeatureServer/0', shape: 'point', max: 1000, pages: false, where: null, number: 'NUM', street: ['ST'], whole: null, zip: null, town: null, rings: [[[lonOf(X) - 0.2, lat - 0.2], [lonOf(X) + 0.2, lat - 0.2], [lonOf(X) + 0.2, lat + 0.2], [lonOf(X) - 0.2, lat + 0.2]]] }] };
const made = async (url, init = {}) => {
  calls.push({ url: String(url), init });
  if (url === TABLE) return new Response(table);
  if (url === '/finish/numbers/counties.json') return Response.json(COUNTY);
  if (!line) throw new TypeError('Failed to fetch');
  if (url.startsWith('https://county.invalid/')) return Response.json({ features: [] });
  return onShelf(url, init) ?? new Response(null, { status: 404 });
};
// The worker of the browser, here in the same thread: the same jobs behind the same messages.
let opened = '';
globalThis.Worker = class {
  constructor(url) {
    opened = String(url); let hear = null;
    serve(jobs, { fetch: made, store: shelf(), port: { send: (m) => queueMicrotask(() => this.onmessage?.({ data: structuredClone(m) })), hear: (f) => { hear = f; } } });
    this.postMessage = (m) => { const copy = structuredClone(m); queueMicrotask(() => hear(copy)); }; this.terminate = () => {};
  }
};
const { findAddress, roofAt, roofsOf, groundAt, housePlace, namesOf } = await imp('finish/address/finder.js');
const near = { lat, lon: lonOf(X) }, world = [{ name: 'Invented Falls', lat, lon: lonOf(X) }];
/** Where the outline of a house lies, as lat and lon. */
const middle = (h) => placeOf(X + (h.x - town.SHIFT[h.from][0]) / T, Y + (h.y - town.SHIFT[h.from][1]) / T);
const typed = (text) => jobs.find({ ask: readAsk(text), near: null, world, table: TABLE }, { fetch: made, say: () => {} });
const metres = (h, q) => apart([h.lat, h.lon], middle(q));

stored.length = 0;
{ // First of all, while nothing of the shelf is here yet: without a line.
  line = false; let said = '';
  await quietly(async () => { try { await typed('86420 Zebrawood Terrace, Invented Falls'); } catch (e) { said = e.message; } });
  line = true;
  check('without a line it says so, and not what was typed', said === 'no line', said || 'no error');
}
const one = houses.find((h) => h.street === 'MAPLE ST' && h.nr === 101);
const got = await quietly(() => findAddress(readAsk('101 Maple Street'), { near }));
const found = got.rows[0] ?? { lat, lon: lonOf(X), number: '', street: '' }; // so that the rest still speaks where nothing is found
{
  const h = got.rows[0];
  check('without a town the house is found near what the globe shows, on its roof', got.rows.length === 1 && h.number === '101' && h.street === 'MAPLE ST' && h.on === 'roof' && h.ring?.length >= 4 && metres(h, one) < 3, h ? `${h.number} ${h.street} ${h.on}, ${metres(h, one).toFixed(1)} m` : 'nothing');
  check('beside the page: the one hand of finder.js does the work', opened.endsWith('find.hand.js'), opened.split('/').pop());
}
const named = await quietly(() => typed('101 Maple St, Invented Falls'));
check('with a town the map knows the same house comes', named.rows[0]?.number === '101' && metres(named.rows[0], one) < 3, `${named.rows.length} rows`);
const missing = await quietly(() => typed('86420 Maple St, Invented Falls'));
check('a number nobody has: no row, and the nearest numbers of the street beside it', missing.rows.length === 0 && missing.beside.length === 2 && missing.told === true, `${missing.rows.length} rows, beside ${missing.beside.map((h) => h.number)}`);
const none = await quietly(() => typed('86420 Zebrawood Terrace, Invented Falls'));
check('a street nobody has: nothing', none.rows.length === 0 && none.beside.length === 0, `${none.rows.length} ${none.beside.length}`);
{
  const shut = await quietly(() => typed('450 W Mill Rd, Invented Falls')), free = await quietly(() => typed('444 W Mill Rd, Invented Falls'));
  check('a number of a register that is closed is not found, its open neighbour is', free.rows[0]?.number === '444' && !shut.rows.some((h) => h.number === '450') && !shut.beside.some((h) => h.number === '450'), `450: ${shut.rows.map((h) => h.number)} | 444: ${free.rows.map((h) => h.number)}`);
}
const pointed = await quietly(async () => ({ roof: await roofAt(...middle(one), 4), all: await roofsOf(X, Y), ground: await groundAt(...middle(one)) }));
check('a point gives its roof, a square its outlines, and no relief is no ground', pointed.roof.on === 'roof' && pointed.roof.ring.length >= 4 && pointed.all.ends.length > 100 && pointed.ground === null, `${pointed.all.ends.length} outlines`);
{
  const place = housePlace(found), h = place.house;
  check('a find becomes a place of the map with a start 3 km south of it, looking north', place.kind === 'house' && place.name === '101 Maple Street' && place.name === namesOf(found).name && h.number === '101' && Math.abs(apart([h.lat, h.lon], [place.start.lat, place.start.lon]) - 3000) < 5 && place.start.lat < h.lat && place.start.headingDeg === 0, `${place.name}, ${place.sub}`);
}
// ---- what went out ----
const SHELF = 'https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/';
const KINDS = {
  table: (u) => u === TABLE || u === '/finish/numbers/counties.json',
  releases: (u) => u === `${SHELF}?prefix=tiles/&delimiter=/`,
  shelf: (u) => u.startsWith(`${SHELF}tiles/`) && /^\d{4}-\d\d-\d\d\.\d+\/(addresses|buildings)\.pmtiles$/.test(u.slice(SHELF.length + 6)),
  relief: (u) => /^https:\/\/server\.arcgisonline\.com\/arcgis\/rest\/services\/WorldElevation3D\/Terrain3D\/ImageServer\/tile\/13\/\d+\/\d+$/.test(u),
  county: (u) => u.startsWith(`${COUNTY.layers[0].layer}/query?`),
};
const kind = (u) => Object.keys(KINDS).find((k) => KINDS[k](u)) ?? null;
const plain = (text) => { try { return decodeURIComponent(text.replace(/\+/g, ' ')).toLowerCase(); } catch { return text.toLowerCase(); } };
const WORDS = ['maple', 'mill rd', 'mill+rd', 'zebrawood', 'invented falls', 'invented+falls', 'terrace', '86420'];
{
  const strange = calls.filter((c) => !kind(c.url)), n = (k) => calls.filter((c) => kind(c.url) === k).length;
  check('nothing goes out but the table of places, squares of the shelf, of the relief and of a county', !strange.length && n('shelf') > 5 && n('relief') > 0, strange.length ? strange.map((c) => c.url).slice(0, 3).join(' ') : Object.keys(KINDS).map((k) => `${k} ${n(k)}`).join(', '));
  const told = calls.filter((c) => WORDS.some((w) => plain(`${c.url} ${JSON.stringify(c.init.headers ?? {})}`).includes(w)));
  check('no question holds the typed number, street or town', !told.length, told.map((c) => c.url).slice(0, 3).join(' '));
  const more = calls.filter((c) => c.init.body !== undefined || (c.init.method ?? 'GET') !== 'GET' || Object.keys(c.init.headers ?? {}).some((h) => h !== 'range') || (c.init.credentials ?? 'omit') !== 'omit');
  check('every question is a plain one: no body, no cookie, no header but the range', !more.length, more.map((c) => c.url).slice(0, 3).join(' '));
  check('the US Census is asked nothing by a search', !calls.some((c) => c.url.includes('census')));
  const lasting = cached.filter((k) => !/\/dir\/|\/release$/.test(k));
  check('of a search only the lists of the shelf are kept for later, no square of it', cached.length > 0 && !lasting.length, `${cached.length} kept, ${lasting.slice(0, 3).join(' ')}`);
  check('a search writes nothing to the store of the page', stored.length === 0, stored.map((s) => s[0]).join());
}
{
  check('what was typed or found stands in no log', logs.length === 0, logs.slice(0, 3).join(' | '));
  const loud = ['ask', 'pin', 'census', 'finder', 'find.jobs', 'find.hand', 'look', 'places', 'square'].map((n) => `lib/fly/finish/address/${n}.js`).concat(['Rows', 'Above'].map((n) => `components/fly/finish/address/${n}.jsx`)).filter((f) => /\bconsole\s*\./.test(fs.readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8')));
  check('and nobody in the files of the field writes one', !loud.length, loud.join(' '));
}
{ // The hall's field leads into the flight plan, which keeps the last destination for "Continue".
  const { normalizeSetup, readLastSetup, resolveDestination, saveLastSetup, spawnFromSetup } = await imp('flight-plan.js'), store = recording(), start = housePlace(found).start, setup = { v: 1, flightMode: 'free', aircraftId: 'prop', dest: start };
  const city = { v: 1, flightMode: 'free', aircraftId: 'prop', dest: 'manhattan' }, dest = resolveDestination(start), long = resolveDestination({ ...start, name: 'x'.repeat(300) });
  check('a flight can begin at a house', !!normalizeSetup(setup) && dest?.kind === 'house' && dest.lat === start.lat && dest.centerLat === found.lat && dest.altM === start.altM && long?.name.length === 80, JSON.stringify(dest)?.slice(0, 160));
  saveLastSetup(city, store); const wrote = store.wrote.length, kept = saveLastSetup(setup, store);
  check('and nobody writes it down: Continue goes on where he was before', wrote === 1 && kept === false && store.wrote.length === 1 && readLastSetup(store)?.dest.id === 'manhattan', `${store.wrote.length} writes`);
  const told = ['lib/fly/operations-runtime.js', 'lib/fly/finish/screens/stage-camera.js'].map((p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8'));
  check('no journal, no photo and no picture of the title learns of it', /runtime\.flightPlanDest = dest\.kind === 'house' \? null : dest;/.test(told[0]) && /at\.kind !== 'house'\) keepOwnStill\(/.test(told[1]));
  check('a damaged house is no place to begin', [null, {}, { id: 'house:1,2' }, { ...start, lat: 99 }, { ...start, altM: NaN }, { ...start, name: '' }].every((d) => resolveDestination(d) === null) && spawnFromSetup({ ...setup, dest: { id: 'house:' } }) === null);
}
workshop.close();

// ================================================================ look.js, pure ================================================================
{
  const { areasOf, squares, streetsLike, LOOK } = await imp('finish/address/look.js'), { readPlaces } = await imp('finish/address/places.js'), { gunzipSync } = await import('node:zlib');
  const raw = gunzipSync(table), places = readPlaces(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
  const split = areasOf(readAsk('600 4th Ave Seattle WA'), { places }), zip = areasOf(readAsk('600 4th Ave, Seattle, WA 98104'), { places });
  check('without a comma the town is taken off the end of the street; a ZIP code is looked in first', split[0]?.words === '4th Ave' && split[0].town === 'Seattle' && zip[0]?.zip === '98104', `${split[0]?.words} | ${split[0]?.town} | ${zip[0]?.zip}`);
  check('with no town, no ZIP and no globe there is nowhere to look', areasOf(readAsk('600 4th Ave'), { places }).length === 0);
  const list = squares({ ...near, reach: 1e6, zip: '' }), [cx, cy] = squareOf(near.lat, near.lon).map(Math.floor);
  check('the squares start where one is, and there are never more than the most', list[0][0] === cx && list[0][1] === cy && list.length === LOOK.most && new Set(list.map(String)).size === list.length, `${list.length}`);
  const like = streetsLike('N Main St');
  check('"N Main" is not "S Main", and the same street is itself', like('NORTH MAIN STREET') === 4 && like('S MAIN ST') === 0 && like('N MAIN ST') === 4 && like('OAK AVE') === 0, [like('NORTH MAIN STREET'), like('S MAIN ST')].join(' '));
}

// ================================================================ the US Census ================================================================
{
  const frames = [], hears = new Set(); let asked = 0;
  globalThis.window = { ...globalThis.window, addEventListener: (t, f) => t === 'message' && hears.add(f), removeEventListener: (t, f) => hears.delete(f) };
  globalThis.document = { createElement: (tag) => { asked++; const f = { tag, attrs: {}, style: {}, gone: false, contentWindow: {}, setAttribute(k, v) { this.attrs[k] = v; }, remove() { this.gone = true; } }; return f; }, body: { append: (f) => frames.push(f) } };
  const { askCensus, CENSUS } = await imp('finish/address/census.js');
  check('loading the code of the Census asks nothing', asked === 0 && hears.size === 0);
  const address = '600 4th Ave "&<script>, Seattle, WA', answer = askCensus(address), f = frames[0];
  const src = f.srcdoc.match(/<script src="([^"]*)"/)[1].replace(/&amp;/g, '&'), url = new URL(src);
  check('the question goes to the Census alone, holds the line and nothing else', url.origin === `https://${CENSUS.host}` && url.searchParams.get('address') === address && [...url.searchParams.keys()].join() === 'address,benchmark,format,callback' && f.srcdoc.match(/<script/g).length === 2, url.origin);
  check('from a frame that can reach nothing of the game and names no page', f.tag === 'iframe' && f.attrs.sandbox === 'allow-scripts' && f.referrerPolicy === 'no-referrer' && f.hidden === true && f.srcdoc.includes('<meta name="referrer" content="no-referrer">'), `${f.attrs.sandbox}`);
  const posted = [], box = vm.createContext({ parent: { postMessage: (m) => posted.push(structuredClone(m)) } });
  vm.runInContext(f.srcdoc.match(/<script>([\s\S]*?)<\/script>/)[1], box);
  const match = (y, x, t) => ({ coordinates: { x, y }, matchedAddress: t });
  box.heard({ result: { addressMatches: [match(47.6, -122.3, 'A'.repeat(200)), match(0, 0, 'nowhere'), match(999, 0, 'off'), match(47.7, -122.2, 'B'), match(47.8, -122.1, 'fifth')] } });
  for (const hear of [...hears]) { hear({ source: {}, data: posted[0] }); hear({ source: f.contentWindow, data: { ...posted[0], id: 'other' } }); }
  check('an answer of another frame or another question is not heard', hears.size === 1 && !f.gone);
  for (const hear of [...hears]) hear({ source: f.contentWindow, data: posted[0] });
  const rows = await answer;
  check('only places and a short line come out, four at most, none outside the earth; the frame goes', rows.length === 2 && rows[0].line.length === 120 && rows[1].line === 'B' && Object.keys(rows[0]).join() === 'lat,lon,line' && f.gone && hears.size === 0, `${rows.length} rows`);
  const late = await quietly(() => askCensus('x', { patience: 20 }).then(() => 'answered', (e) => e.message));
  check('when nobody answers it says so and leaves nothing behind', late === 'the Census does not answer' && frames[1].gone && hears.size === 0, late);
  check('the Census code writes no log either', logs.length === 0, logs.slice(0, 3).join(' | '));
  // Who asks: the words one has to press, and nobody else.
  const root = new URL('../../', import.meta.url), walk = (dir) => fs.readdirSync(new URL(dir, root), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}${e.name}/`) : /\.(js|jsx|mjs)$/.test(e.name) ? [`${dir}${e.name}`] : []));
  const who = ['app/', 'components/', 'lib/', 'stores/'].flatMap(walk).filter((p) => /\baskCensus\b|finish\/address\/census/.test(fs.readFileSync(new URL(p, root), 'utf8'))).sort(); // (lib/fly/census.js is another one: programs of the card)
  check('one file of the page asks it', who.join() === 'components/fly/finish/address/Rows.jsx,lib/fly/finish/address/census.js', who.join(' '));
  const rowsSrc = fs.readFileSync(new URL('components/fly/finish/address/Rows.jsx', root), 'utf8').replace(/\r\n/g, '\n'), body = /\n  const askThem = \(\) => \{\n[\s\S]*?\n  \};\n/.exec(rowsSrc)?.[0] ?? '', count = (s, re) => (s.match(re) ?? []).length;
  check('and only when the words that say where it goes are pressed', count(rowsSrc, /\baskCensus\(/g) === 1 && count(body, /\baskCensus\(/g) === 1 && count(rowsSrc, /\baskThem\b/g) === 2 && /<button[^>]*onClick=\{askThem\}><b>Ask the US Census<\/b><span>sends what you typed to \{CENSUS\.host\}<\/span><\/button>/.test(rowsSrc), `${count(rowsSrc, /\baskThem\b/g)} mentions of askThem`);
}
