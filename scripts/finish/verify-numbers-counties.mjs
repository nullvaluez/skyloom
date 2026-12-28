/** The counties asked where the national register has no numbers (lib/fly/finish/numbers/counties.js): what is asked, what is read, how long one waits and what is kept. A made-up county with a made-up layer and the invented town; no line. */
import fs from 'node:fs';
import { register } from 'node:module';
register('../_node-resolve.mjs', import.meta.url);
const F = '../../lib/fly/finish/', numbers = (p) => import(`${F}numbers/${p}`), homes = (p) => import(`${F}homes/${p}`), town = await import('./_numbers-town.mjs'), { X, Y, T, m } = town;
const C = await numbers('counties.js'), { layersAt, askOf, pointsOf, createCounties, COUNTIES } = C, { middleOf, readAddresses } = await numbers('open.js'), { placeOf, squareOf } = await import(`${F}address/square.js`);
let bad = 0; const check = (name, ok, detail = '') => { if (!ok) bad++; process.exitCode = bad ? 1 : 0; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === '' ? '' : `: ${detail}`}`); };

/** Metres of the square X, Y as longitude and latitude, and back to metres. */
const geo = (px, py, x = X, y = Y) => { const [lat, lon] = placeOf(x + px / T, y + py / T); return [lon, lat]; };
const box = (w, n, e, s, x = X, y = Y) => [geo(w, n, x, y), geo(e, n, x, y), geo(e, s, x, y), geo(w, s, x, y)];
const layer = (more = {}) => ({ id: 'made-up', county: 'Made Up County', state: 'MI', layer: 'https://county.invalid/arcgis/rest/services/A/FeatureServer/0', shape: 'point', max: 3, pages: true, where: null, number: 'NUM', street: ['PRE', 'NAME', 'KIND'], whole: 'FULL', zip: 'ZIP', town: 'TOWN', rings: [box(-30000, -30000, 30000, 30000)], ...more });
const TABLE = { layers: [layer()] }, NAMED = ['NUM', 'PRE', 'NAME', 'KIND', 'FULL', 'ZIP', 'TOWN'];
const row = (nr, px, py, more = {}, x = X, y = Y) => { const [lon, lat] = geo(px, py, x, y); return { attributes: { NUM: String(nr), NAME: 'MAPLE', KIND: 'ST', TOWN: 'INVENTED FALLS', ZIP: '49000-1234', OWNER: 'SECRET PERSON', ...more }, geometry: { x: lon, y: lat } }; };
const ROWS = Array.from({ length: 7 }, (_, i) => row(101 + 2 * i, 100 + 40 * i, 100));

/** A county's server: pages of `max` as asked, every question written down. */
function server(rows = ROWS, how = {}) {
  const asked = []; let now = 0, most = 0;
  const get = async (url) => {
    const u = new URL(url), q = Object.fromEntries(u.searchParams); asked.push({ url, host: u.host, q });
    most = Math.max(most, ++now); try {
      if (how.wait) await new Promise((ok) => setTimeout(ok, how.wait));
      if (how.hang?.(asked.length)) return await new Promise(() => {}); // never, whatever the signal says
      if (how.down?.(asked.length)) throw new TypeError('Failed to fetch');
      if (how.error) return Response.json({ error: { code: 400, message: 'no' } });
      if (how.answer) return Response.json(how.answer(q, asked.length));
      const from = Number(q.resultOffset ?? 0), size = Number(q.resultRecordCount ?? rows.length);
      return Response.json({ features: rows.slice(from, from + size), exceededTransferLimit: from + size < rows.length });
    } finally { now--; }
  };
  return { get, asked, most: () => most };
}
const bodies = [];
const stored = () => { const kept = new Map(); return { kept, match: async (k) => { const r = kept.get(k); return r && new Response(r.body, { headers: r.headers }); }, put: async (k, r) => { const body = await r.text(); bodies.push(body); kept.set(k, { body, headers: Object.fromEntries(r.headers) }); }, keys: async () => [...kept.keys()], delete: async (k) => kept.delete(k) }; };
const soon = () => new Promise((ok) => setTimeout(ok, 30)); // what is kept is written behind one's back
const counties = (s, more = {}) => createCounties({ fetch: s.get, store: stored(), table: TABLE, ...more });

// ---- the question ----
{
  const u = new URL(askOf(layer(), X, Y, 6)), q = Object.fromEntries(u.searchParams), [w, s, e, n] = q.geometry.split(',').map(Number);
  const [north, west] = placeOf(X, Y), [south, east] = placeOf(X + 1, Y + 1), across = 111320 * Math.cos((north * Math.PI) / 180), off = [(west - w) * across, (south - s) * 111320, (e - east) * across, (n - north) * 111320];
  check('one question: the square and some 60 m round it', u.pathname.endsWith('/FeatureServer/0/query') && off.every((v) => v > 55 && v < 70) && q.geometryType === 'esriGeometryEnvelope' && q.inSR === '4326' && q.spatialRel === 'esriSpatialRelIntersects', off.map((v) => v.toFixed(1)).join(' '));
  check('for exactly the fields needed, by name, in degrees, as JSON', q.outFields === NAMED.join(',') && q.outSR === '4326' && q.f === 'json' && q.returnGeometry === 'true' && q.where === '1=1', q.outFields);
  check('page by page where the layer has pages, and no other word of paging where it has none', q.resultOffset === '6' && q.resultRecordCount === '3' && !/result/.test(askOf(layer({ pages: false }), X, Y)));
  check('polygons only as coarse as a middle needs, and the filter of the layer is sent', Number(new URL(askOf(layer({ shape: 'polygon' }), X, Y)).searchParams.get('maxAllowableOffset')) <= 0.00003 && !u.searchParams.has('maxAllowableOffset') && new URL(askOf(layer({ where: 'GONE = 0' }), X, Y)).searchParams.get('where') === 'GONE = 0');
  let threw = false; try { askOf(layer({ number: null, street: [], whole: '*', zip: null, town: null }), X, Y); } catch { threw = true; }
  check('never all fields: a layer without names is not asked', threw);
}
// ---- the answer ----
{
  const whole = (FULL, more = {}) => ({ ...row('', 100, 100, { NUM: null, NAME: null, KIND: null, FULL, ...more }) }), read = (FULL, more) => { const [p] = pointsOf(layer(), { features: [whole(FULL, more)] }, X, Y, m); return p ? `${p.number}|${p.street}` : '-'; };
  const says = { '12A N Main St Apt 3, Springfield, MI 49000': '12A|N Main St', '14 Oak Dr, Springfield, MI 49000': '14|Oak Dr', '12-14 Elm Street': '12-14|Elm Street', '12 1/2 OAK AVE': '12 1/2|OAK AVE', '0045 PINE RD UNIT B': '45|PINE RD', '77 LAKE DR MI 49000': '77|LAKE DR', '9 COUNTY RD 12': '9|COUNTY RD 12', '3900 E 200 N': '3900|E 200 N', '5 N ST': '5|N ST', '8 ELM #4': '8|ELM', '0 MAIN ST': '-', 'MAIN ST': '-', '12 & 14 MAIN ST': '-', '<Null>': '-' };
  const not = Object.entries(says).filter(([a, b]) => read(a) !== b).map(([a]) => `${a} -> ${read(a)}`);
  check('a field with number and street in one is split, and what names no house gives no point', !not.length, not.join('; '));
  const [a] = pointsOf(layer(), { features: [row(14, 100, 200, { PRE: 'N', NAME: 'OAK', KIND: 'AVE' })] }, X, Y, m), [b] = pointsOf(layer(), { features: [row('<Null>', 100, 200, { FULL: '31 MAPLE ST', NAME: '', KIND: ' ' })] }, X, Y, m);
  check('fields of their own are joined in their order, and one that is empty falls back on the whole', a.number === '14' && a.street === 'N OAK AVE' && b.number === '31' && b.street === 'MAPLE ST', `${a.number} ${a.street} | ${b.number} ${b.street}`);
  check('a point is what readAddresses() gives: metres from the north-west corner, town, country, and the ZIP code', Math.abs(a.x - 100) < 0.2 && Math.abs(a.y - 200) < 0.2 && a.units === 1 && a.country === 'US' && a.town === 'INVENTED FALLS' && a.zip === '49000' && Object.keys(a).sort().join() === 'country,number,street,town,units,x,y,zip', `${a.x.toFixed(1)} ${a.y.toFixed(1)} ${Object.keys(a)}`);
  const units = pointsOf(layer(), { features: [row(20, 300, 300), row(20, 300, 300, { UNIT: '2' }), row(20, 300, 300, { UNIT: '3' }), row(22, 300, 300)] }, X, Y, m);
  check('several units at one place and number are one point', units.length === 2 && units[0].units === 3 && units[1].units === 1, units.map((p) => `${p.number}x${p.units}`).join(' '));
  check('what lies farther than 60 m beside the square is left out', pointsOf(layer(), { features: [row(1, -50, 10), row(3, -80, 10), row(5, 10, T + 90)] }, X, Y, m).map((p) => p.number).join() === '1');
  const ell = [[200, 200], [240, 200], [240, 210], [210, 210], [210, 240], [200, 240]], tiny = [[500, 500], [502, 500], [502, 502]], poly = { attributes: { NUM: '7', NAME: 'ELM' }, geometry: { rings: [tiny, ell].map((r) => [...r, r[0]].map(([x, y]) => geo(x, y))) } };
  const [mid] = pointsOf(layer({ shape: 'polygon' }), { features: [poly] }, X, Y, m), want = middleOf(ell), mean = [217, 217];
  check('a polygon gives the middle of its largest ring', Math.hypot(mid.x - want[0], mid.y - want[1]) < 0.3 && Math.hypot(want[0] - mean[0], want[1] - mean[1]) > 1, `${mid.x.toFixed(1)} ${mid.y.toFixed(1)} for ${want.map((v) => v.toFixed(1))}`);
}
// ---- which county ----
{
  const small = layer({ rings: [box(-3000, 400, 3000, 600)] }), t = { layers: [small, layer({ id: 'twice' }), layer({ id: 'other', layer: 'https://other.invalid/0', rings: [box(90000, 0, 95000, 5000)] })] };
  check('a county meets a square by its edge, its corner or by holding it; one far off does not', layersAt({ layers: [small] }, X, Y).length === 1 && layersAt({ layers: [layer()] }, X, Y).length === 1 && layersAt({ layers: [layer({ rings: [box(500, 500, 600, 600)] })] }, X, Y).length === 1 && !layersAt({ layers: [small] }, X, Y + 3).length && !layersAt(t, X + 500, Y).length && !layersAt(null, X, Y).length);
  check('a service that several counties share is asked once', layersAt(t, X, Y).map((l) => l.id).join() === 'made-up', layersAt(t, X, Y).map((l) => l.id).join());
  const table = JSON.parse(fs.readFileSync(new URL('../../public/finish/numbers/counties.json', import.meta.url), 'utf8')), size = fs.statSync(new URL('../../public/finish/numbers/counties.json', import.meta.url)).size;
  const keys = [...new Set(table.layers.flatMap((l) => Object.keys(l)))].sort().join();
  check('the table: under 90 KB, only services, field names, publishers and outlines of four decimals', size < 90000 && table.layers.length > 50 && keys === 'county,credit,id,layer,max,number,pages,publisher,rings,shape,state,street,terms,town,where,whole,zip' && table.layers.every((l) => l.terms !== 'against' && (l.number || l.whole) && /^https:\/\//.test(l.layer) && !/ArcGIS Online/.test(l.publisher) && l.rings.every((r) => r.length >= 4 && r.every((p) => p.every((v) => Math.abs(v * 1e4 - Math.round(v * 1e4)) < 1e-6)))) && new Set(table.layers.map((l) => l.id)).size === table.layers.length, `${table.layers.length} layers, ${size} bytes, ${keys}`);
}
// ---- pages, what is kept ----
{
  let clock = 1e12; const s = server(), store = stored(), c = createCounties({ fetch: s.get, store, table: TABLE, now: () => clock });
  const got = await c.points(X, Y, m); await soon();
  check('page by page until the answer is whole', got.length === 7 && s.asked.map((a) => a.q.resultOffset).join() === '0,3,6', `${got.length} points, offsets ${s.asked.map((a) => a.q.resultOffset)}`);
  check('nothing but the named fields is ever asked', s.asked.every((a) => a.q.outFields === NAMED.join(',')) && !JSON.stringify(got).includes('SECRET'));
  check('nor kept', bodies.length === 1 && !bodies.join().includes('SECRET') && [...store.kept.keys()].join() === `https://open-homes.invalid/county/made-up/14/${X}/${Y}`, [...store.kept.keys()].join());
  const again = await c.points(X, Y, m), n = s.asked.length; clock += 99 * 86400e3; await c.points(X, Y, m); const later = s.asked.length; clock += 2 * 86400e3; await c.points(X, Y, m); await soon();
  check('what came is kept a hundred days', n === 3 && later === 3 && s.asked.length === 6 && JSON.stringify(again.map((p) => p.number)) === JSON.stringify(got.map((p) => p.number)) && Math.abs(again[3].x - got[3].x) < 0.01, `${n} ${later} ${s.asked.length}`);
  const none = server([]), e = createCounties({ fetch: none.get, store: stored(), table: TABLE, now: () => clock }); await e.points(X, Y, m); await soon(); clock += 29 * 86400e3; await e.points(X, Y, m); const a = none.asked.length; clock += 2 * 86400e3; await e.points(X, Y, m);
  check('nothing at all is kept thirty days', a === 1 && none.asked.length === 2, `${a} ${none.asked.length}`);
}
{
  const endless = server(ROWS, { answer: (q) => ({ features: [row(1000 + Number(q.resultOffset), 100 + Number(q.resultOffset), 50)], exceededTransferLimit: true }) }); const got = await counties(endless).points(X, Y, m);
  check('at most eight pages', endless.asked.length === 8 && got.length === 8, `${endless.asked.length} questions`);
  const twice = server(ROWS, { answer: (q) => ({ features: q.resultOffset === '0' ? ROWS.slice(0, 3) : ROWS.slice(2, 5), exceededTransferLimit: q.resultOffset === '0' }) }); const once = await counties(twice).points(X, Y, m);
  check('a row a service gives again on a later page is no second flat', once.length === 5 && once.every((p) => p.units === 1) && twice.asked[1].q.resultOffset === '3', once.map((p) => `${p.number}x${p.units}`).join(' '));
  const quarters = server(ROWS, { answer: (_, n) => (n === 1 ? { features: ROWS.slice(0, 2), exceededTransferLimit: true } : { features: ROWS.slice(n - 2, n + 2) }) }), got4 = await createCounties({ fetch: quarters.get, store: stored(), table: { layers: [layer({ pages: false })] } }).points(X, Y, m);
  const [whole, ...four] = quarters.asked.map((a) => a.q.geometry.split(',').map(Number)), area = ([w, s, e, n]) => (e - w) * (n - s);
  check('a layer without pages is asked for the square in quarters', quarters.asked.length === 5 && Math.abs(four.reduce((a, b) => a + area(b), 0) - area(whole)) < 1e-6 && new Set(four.map(String)).size === 4 && got4.length === 7 && got4.every((p) => p.units === 1), `${quarters.asked.length} questions, ${got4.length} points`);
  const busy = server(ROWS.slice(0, 2), { wait: 15 }), c = counties(busy); await Promise.all(Array.from({ length: 10 }, (_, i) => c.points(X + i, Y, m)));
  check('at most two questions at a time to one host', busy.most() === 2 && busy.asked.length === 10, `${busy.most()} at once of ${busy.asked.length}`);
  const one = server(ROWS.slice(0, 2), { wait: 15 }), d = counties(one); await Promise.all([d.points(X, Y, m), d.points(X, Y, m)]);
  check('one square that two want is asked once', one.asked.length === 1, `${one.asked.length}`);
}
// ---- who does not answer ----
{
  let clock = 1e12; const s = server(ROWS, { hang: () => true }), c = createCounties({ fetch: s.get, store: stored(), table: TABLE, now: () => clock });
  const t0 = performance.now(), got = await c.points(X, Y, m), ms = performance.now() - t0;
  check('a server that never answers holds up the square six seconds and no longer', got.length === 0 && ms > 5800 && ms < 7500 && COUNTIES.patience === 6000, `${Math.round(ms)} ms`);
  const quick = server(ROWS, { hang: () => true }), q = createCounties({ fetch: quick.get, store: stored(), table: TABLE, now: () => clock, patience: 80 });
  const at = async (dt) => { clock += dt; const n = quick.asked.length; await q.points(X + quick.asked.length, Y, m); return quick.asked.length - n; };
  const seen = [await at(0), await at(1e3), await at(58e3), await at(2e3), await at(61e3), await at(60e3)];
  check('a silent host is left alone a minute, then longer each time', seen.join() === '1,0,0,1,0,1', `questions ${seen}`);
  let t = 1e12; const no = server(ROWS, { error: true }), e = createCounties({ fetch: no.get, store: stored(), table: TABLE, now: () => t }); await e.points(X, Y, m); await e.points(X + 1, Y, m); const rest = no.asked.length; t += 61e3; await e.points(X + 2, Y, m);
  check('so is one that answers with an error', rest === 1 && no.asked.length === 2, `${rest} then ${no.asked.length}`);
  let u = 1e12, gone = false; const old = server(ROWS, { down: () => gone }), k = createCounties({ fetch: old.get, store: stored(), table: TABLE, now: () => u }); await k.points(X, Y, m); await soon(); gone = true; u += 101 * 86400e3;
  check('what is too old is still better than nothing when the county is away', (await k.points(X, Y, m)).length === 7);
  const half = server(ROWS, { down: (n) => n === 2 }), store = stored(); let v = 1e12; const h = createCounties({ fetch: half.get, store, table: TABLE, now: () => v }); const part = await h.points(X, Y, m); await soon(); const kept = store.kept.size; v += 61e3; const full = await h.points(X, Y, m); await soon();
  check('half an answer is used but not kept', part.length === 3 && kept === 0 && full.length === 7 && store.kept.size === 1, `${part.length} then ${full.length}`);
  const lost = createCounties({ fetch: async () => { throw new TypeError('Failed to fetch'); }, store: stored() });
  check('no table, no county, no error', (await lost.points(X, Y, m)).length === 0 && (await lost.add(X, Y, null, null)) === null);
}
// ---- when a county is asked ----
const houses = Array.from({ length: 16 }, (_, i) => [100 + 40 * (i % 8), 100 + 60 * Math.floor(i / 8)]), unit = (v) => Math.round(v / m);
const buildings = town.decode(town.encode({ building: houses.map(([x, y], i) => ({ type: 3, props: { id: `h${i}` }, rings: [[[x - 5, y - 6], [x + 5, y - 6], [x + 5, y + 6], [x - 5, y + 6]].map((p) => p.map(unit))] })) }));
const shelfSays = (list, country = 'US', sources = town.LICENCE.free) => (list.length ? town.decode(town.encode({ address: list.map(([nr, x, y]) => ({ type: 1, props: { number: nr, street: 'MAPLE ST', country, sources }, rings: [[[unit(x), unit(y)]]] })) })) : null);
const county16 = houses.map(([x, y], i) => row(101 + 2 * i, x + 1, y + 1));
{
  const ask = async (addresses, table = TABLE, x = X) => { const s = server(county16); const got = await createCounties({ fetch: s.get, store: stored(), table }).add(x, Y, buildings, addresses); return { got, n: s.asked.length }; };
  const own = await ask(shelfSays([['101', 100, 100], ['103', 140, 100]]));
  check('a square with addresses of its own asks nobody: one for every eight houses is enough', own.n === 0 && own.got === null, `${own.n} questions`);
  const few = await ask(shelfSays([['101', 100, 100]]));
  check('with fewer the county is asked, and its points stand beside those of the shelf, no house named twice', few.n > 0 && few.got?.length === 16 && new Set(few.got.map((p) => p.number)).size === 16 && Math.abs(few.got.find((p) => p.number === '101').x - 100) < 1, `${few.got?.length} points`);
  const bare = await ask(null), shut = await ask(shelfSays([['101', 100, 100], ['103', 140, 100]], 'US', town.LICENCE.closed));
  check('a square without any, or whose register shows nothing, asks', bare.got?.length === 16 && shut.got?.length === 16);
  const abroad = await ask(shelfSays([['1', 100, 100]], 'NL')), outside = await ask(null, { layers: [layer({ rings: [box(90000, 0, 95000, 5000)] })] });
  check('a square of another country asks nobody', abroad.n === 0 && abroad.got === null);
  check('a square outside every county asks nobody', outside.n === 0 && outside.got === null);
}
// ---- the finder of a typed address (address/look.js) ----
{
  const { readSquare, streetsLike, houseOf } = await import(`${F}address/look.js`), s = server(county16), c = counties(s);
  let wanted = 0; const vt = await c.tile(X, Y, shelfSays([['999', 900, 900]]), async () => { wanted++; return buildings; });
  const found = readSquare(vt, X, Y, { number: '107', street: 'Maple Street' }, streetsLike('Maple Street'));
  check('the search reads the county in the square as it reads the shelf', found.hits.length === 1 && found.hits[0].number === '107' && found.hits[0].town === 'INVENTED FALLS' && found.hits[0].zip === '49000' && found.told, JSON.stringify(found.hits.map((h) => [h.number, h.zip])));
  check("and still the shelf's own entries", readSquare(vt, X, Y, { number: '999', street: 'Maple Street' }, streetsLike('Maple Street')).hits.length === 1 && readAddresses(vt, m).length === 17, `${readAddresses(vt, m).length} points`);
  const house = houseOf(buildings, vt, X, Y, found.hits[0]), [u, v] = squareOf(house.lat, house.lon);
  check('and finds its roof', house.on === 'roof' && Math.hypot((u - X) * T - houses[3][0], (v - Y) * T - houses[3][1]) < 1, house.on);
  const far = await createCounties({ fetch: s.get, store: stored(), table: { layers: [] } }).tile(X, Y, null, async () => { wanted += 100; return buildings; });
  check('outside every county the finder asks for no outlines either', far === null && wanted === 1, `${wanted}`);
}
// ---- homes (tile.js) ----
{
  const B = await homes('build.js'), { takenHomes } = await homes('taken.js'), { openTile } = await numbers('tile.js');
  const points = readAddresses(town.decode(town.addressTile(0)), m), rows = points.map((p) => row(p.number, p.x, p.y, { NAME: p.street, KIND: '' })), s = server(rows.map((r, i) => ({ ...r, attributes: { ...r.attributes, i } })));
  const vts = Array(9).fill(null); vts[4] = town.decode(town.mapTile(0)); vts[5] = town.decode(town.mapTile(1));
  const run = async (addresses) => {
    const vt = vts[4], known = takenHomes(vt, X, Y), halls = B.hallsOf(vt, X, Y, known, m), site = B.readSite(B.joinTiles(vts), m, B.PAD), edge = B.PAD * site.cell, county = createCounties({ fetch: s.get, store: stored(), table: { layers: [layer({ max: 2000 })] } });
    const given = await openTile(X, Y, {}, { county, from: { tile: async (name) => ({ bytes: name === 'buildings' ? town.buildingTile(0) : addresses }) } });
    const built = B.buildHomes(site, town.photograph(0, B.SIDE, B.PAD), { lat: town.lat, lon: town.lonOf(X), blocks: 8, x: X, y: Y }, known, halls, B.joinTiles(vts), null, vts, null, (q, ground) => given.homes({ vt, m, known, halls, site: q, ground, edge }, (large) => B.hallsOf(vt, X, Y, known, m, large)));
    return given.finish(built.homes, site, edge, built.halls?.solid).told;
  };
  const without = await run(null), asks = s.asked.length, own = await run(town.addressTile(0));
  check('a tile without addresses of its own wears the numbers of the county', asks > 0 && without.country === 'US' && without.n > 50 && without.n >= 0.9 * own.n && without.town.list.includes('Invented Falls') && without.street.list.includes('Maple Street'), `${without.n} numbers, ${own.n} from the shelf`);
  check('one that has them asks nobody', s.asked.length === asks && own.n > 50, `${s.asked.length - asks} questions`);
}
process.exit(process.exitCode ?? 0); // a server that never answers keeps a promise open
