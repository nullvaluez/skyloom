import { placeOf, squareOf, SPAN } from '../address/square.js';
import { sameStreet } from './names.js';
import { areaOf, countryOf, inside, middleOf, readAddresses, readOutlines } from './open.js';
import { COUNTY } from './registers.js';
import { STORE, trim } from './source.js';

/**
 * The house numbers of counties of the United States where the national register has none: each county's own map service is asked for one square of two kilometres
 * (which counties and how: public/finish/numbers/counties.json, made by art/finish/numbers/counties.mjs). All that a county is told is that square; all that is
 * asked of it, and kept on this computer, is number, street, ZIP and town.
 *
 *   const c = createCounties({ fetch, store });   await c.points(x, y, m)  ->  points as readAddresses() gives them, [] where nothing could be had
 */
export const COUNTIES = {
  table: '/finish/numbers/counties.json', few: 8, house: [60, 450], // a square is asked for where the register has fewer readable numbers than one for every `few` outlines of so many m2
  pages: 8, lanes: 2, patience: 6000, rest: 60e3, longest: 960e3, // questions for one square and layer, at a time to one host; ms for the whole square; ms a silent host is left alone
  more: 60, margin: 0.006, coarse: 0.00002, same: 80, // m beside the square; degrees a thinned outline may be off, and the corners of a polygon; m within which two lists name one house
};
const KEY = 'https://open-homes.invalid/county/', DAY = 86400e3, OLD = 100 * DAY, NONE = 30 * DAY, RAD = Math.PI / 180;
const metresOf = (y) => (SPAN * Math.cos(placeOf(0, y + 0.5)[0] * RAD)) / 4096;

/** West, south, east, north of a square and `lon`, `lat` degrees round it. */
const boxAt = (x, y, lat, lon) => { const [n, w] = placeOf(x, y), [s, e] = placeOf(x + 1, y + 1); return [w - lon, s - lat, e + lon, n + lat]; };
/** The envelope of one question: the square and `more` metres round it. */
const around = (x, y) => { const lat = COUNTIES.more / 111320; return boxAt(x, y, lat, lat / Math.cos(placeOf(x, y)[0] * RAD)); };

/** Does the outline of a county come into a box: an edge of it crosses, or the box lies within. */
function meets(ring, [w, s, e, n]) {
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[j], dx = ring[i][0] - ax, dy = ring[i][1] - ay; let from = 0, to = 1;
    for (const [p, q] of [[-dx, ax - w], [dx, e - ax], [-dy, ay - s], [dy, n - ay]]) { if (!p) { if (q < 0) to = -1; } else if (p < 0) from = Math.max(from, q / p); else to = Math.min(to, q / p); }
    if (from <= to) return true;
  }
  return inside(ring, w, s);
}

/** The layers whose county meets the z14 square, each service once. */
export function layersAt(table, x, y) {
  const box = boxAt(x, y, COUNTIES.margin, COUNTIES.margin), seen = new Set();
  return (table?.layers ?? []).filter((l) => { const key = `${l.layer} ${l.where}`; return !seen.has(key) && l.rings.some((r) => meets(r, box)) && !!seen.add(key); });
}

/** The address of one question. from: how many have come already. */
export function askOf(layer, x, y, from = 0, box = around(x, y)) {
  const { number, street, whole, zip, town } = layer, fields = [...new Set([number, ...(street ?? []), whole, zip, town].filter((f) => f && f !== '*'))];
  if (!fields.length) throw new Error(`county: no fields to ask of ${layer.id}`); // never all of them
  return `${layer.layer}/query?${new URLSearchParams({
    where: layer.where || '1=1', geometry: box.map((v) => v.toFixed(6)).join(','), geometryType: 'esriGeometryEnvelope', inSR: '4326', spatialRel: 'esriSpatialRelIntersects',
    outFields: fields.join(','), returnGeometry: 'true', outSR: '4326', geometryPrecision: '6', ...(layer.shape === 'polygon' && { maxAllowableOffset: String(COUNTIES.coarse) }),
    ...(layer.pages && { resultOffset: String(from), resultRecordCount: String(layer.max) }), f: 'json',
  })}`;
}

/** "12", "12A", "12-14", "12 1/2"; nothing for 0, words and the like. */
const numberIn = (v) => { const q = /^0*([1-9]\d{0,5})(?:\.0+|(\s?[A-Z]|-[A-Z]|-\d+[A-Z]?)?(\s\d\/\d)?)$/i.exec(v); return q ? `${q[1]}${(q[2] ?? '').trim().toUpperCase()}${q[3] ?? ''}` : ''; };
/** A field with number and street in one, "12A N MAIN ST APT 3, SPRINGFIELD, MI 49000" -> 12A, N MAIN ST. */
function split(whole, state) {
  const q = /^#?(\d+(?:-?[A-Z]|-\d+[A-Z]?)?(?: \d\/\d)?)(?=[ ,])[ ,]*([^,;]*)/i.exec(whole.replace(/\s+/g, ' ')), number = q ? numberIn(q[1]) : '';
  if (!number || /^[&/+-]/.test(q[2])) return { number: '', street: '' }; // "12 & 14": whose is it?
  return { number, street: q[2].replace(/( (APT|APARTMENT|UNIT|STE|SUITE|LOT|BLDG|TRLR)\b| ?#).*$/i, '').replace(new RegExp(`( ${state})? \\d{5}(-\\d{4})?$`, 'i'), '').trim() };
}
/** The middle of what a feature draws, in metres of the square: a point, or the largest ring of a polygon. */
function placeIn(g, x, y, T) {
  const metres = ([lon, lat]) => { const [u, v] = squareOf(lat, lon); return [(u - x) * T, (v - y) * T]; };
  if (!g?.rings) return Number.isFinite(g?.x) && Number.isFinite(g?.y) ? metres([g.x, g.y]) : null;
  const [ring] = g.rings.map((r) => r.map(metres)).filter((r) => r.length > 2).sort((a, b) => areaOf(b) - areaOf(a)); return ring ? middleOf(ring) : null;
}

/** The points of an answer, as readAddresses() gives them, and the ZIP code for the finder of a typed address. Several units at one place and number are one point. */
export function pointsOf(layer, answer, x, y, m) {
  const T = 4096 * m, one = new Map(), { more } = COUNTIES;
  for (const { attributes: a = {}, geometry } of answer?.features ?? []) {
    const said = (field) => { const v = String((field && a[field]) ?? '').trim(); return /^<?null>?$/i.test(v) ? '' : v; };
    const cut = split(said(layer.whole), layer.state), number = numberIn(said(layer.number)) || cut.number, at = number && placeIn(geometry, x, y, T);
    if (!at) continue;
    const [px, py] = at; if (px < -more || py < -more || px > T + more || py > T + more) continue;
    const street = (layer.street ?? []).map(said).filter(Boolean).join(' ').replace(/\s+/g, ' ') || cut.street;
    const key = `${Math.round(px)},${Math.round(py)},${number},${street}`, had = one.get(key); if (had) { had.units++; continue; }
    one.set(key, { x: px, y: py, number, street, units: 1, country: 'US', town: said(layer.town), zip: /^\d{5}/.exec(said(layer.zip))?.[0] ?? '' });
  }
  return [...one.values()];
}

/** Those of `more` that `have` does not name already. */
function beyond(have, more) {
  const by = new Map(); for (const p of have) (by.get(p.number) ?? by.set(p.number, []).get(p.number)).push(p);
  return more.filter((p) => !by.get(p.number)?.some((q) => Math.hypot(p.x - q.x, p.y - q.y) < COUNTIES.same && (!p.street || !q.street || sameStreet(p.street) === sameStreet(q.street))));
}

/** A square as its addresses tile would be with the county's points in it, for the finder, which reads tiles (address/look.js). */
function asTile(vt, points, m) {
  const had = vt?.layers.address, extent = had?.extent ?? 4096, k = extent / (4096 * m), n = had?.length ?? 0;
  const own = ({ x, y, number, street, town, zip }) => ({ type: 1, properties: { number, street, postal_city: town, postcode: zip, country: 'US', sources: [COUNTY] }, loadGeometry: () => [[{ x: x * k, y: y * k }]] });
  return { layers: { address: { extent, length: n + points.length, feature: (i) => (i < n ? had.feature(i) : own(points[i - n])) } } };
}

/** store: as source.js has it. table: counties.json, fetched when it is first needed. */
export function createCounties({ fetch: get = (...a) => globalThis.fetch(...a), store = null, now = () => Date.now(), patience = COUNTIES.patience, table = null } = {}) {
  const lanes = new Map(), rests = new Map(), waiting = new Map(); let loading = null, put = 0;

  const theTable = () => table ?? (loading ??= get(globalThis.location?.origin ? new URL(COUNTIES.table, globalThis.location.origin).href : COUNTIES.table, { signal: AbortSignal.timeout(COUNTIES.patience) }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`counties ${r.status}`)))).then((t) => (table = t)).catch(() => { loading = null; return null; }));
  const kept = async (key) => { try { const r = await (await store)?.match(KEY + key); return r ? { at: Number(r.headers.get('x-at')), rows: await r.json() } : null; } catch { return null; } };
  const keep = (key, rows) => { Promise.resolve(store).then((s) => s?.put(KEY + key, new Response(JSON.stringify(rows), { headers: { 'x-at': String(now()) } }))).then(() => (put++ % 25 ? 0 : trim(store))).catch(() => {}); };
  /** A promise that only fails, when the time of the square is up. */
  const up = (signal) => new Promise((_, no) => { if (signal.aborted) no(signal.reason); else signal.addEventListener('abort', () => no(signal.reason), { once: true }); });

  /** One question, when the host has a lane free. A host that does not answer is left alone: after a minute again, after silence later each time. */
  async function ask(url, signal, priority) {
    const host = new URL(url).host, lane = lanes.get(host) ?? lanes.set(host, { busy: 0, line: [] }).get(host);
    while (lane.busy >= COUNTIES.lanes) await Promise.race([new Promise((ok) => lane.line.push(ok)), up(signal)]);
    signal.throwIfAborted(); if (now() < rests.get(host)?.until) throw new Error('county: left alone');
    const from = performance.now(); lane.busy++;
    try {
      const answer = await Promise.race([get(url, { mode: 'cors', credentials: 'omit', priority, signal }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`county ${r.status}`)))), up(signal)]);
      if (!Array.isArray(answer?.features)) throw new Error(`county: ${answer?.error?.code ?? 'no features'}`);
      rests.delete(host); return answer;
    } catch (e) {
      const silent = signal.aborted; // who had less than half of the time is not to blame for it
      if (!silent || performance.now() - from >= patience / 2) { const rest = silent ? Math.min(COUNTIES.longest, 2 * (rests.get(host)?.rest ?? COUNTIES.rest / 2)) : COUNTIES.rest; rests.set(host, { rest, until: now() + rest }); }
      throw e;
    } finally { lane.busy--; lane.line.splice(0).forEach((ok) => ok()); }
  }

  /** All of a square that one layer has. What came whole is kept: a hundred days, nothing at all thirty. */
  async function ofLayer(layer, x, y, m, signal, priority) {
    const key = `${layer.id}/14/${x}/${y}`, had = await kept(key), T = 4096 * m;
    const out = (rows) => rows.map(([u, v, number, street, units, town, zip]) => ({ x: u * T, y: v * T, number, street, units, country: 'US', town, zip }));
    if (had && now() - had.at < (had.rows.length ? OLD : NONE)) return out(had.rows);
    const features = [], seen = new Set(); let whole = false, rows = 0;
    const one = async (from, box) => {
      const a = await ask(askOf(layer, x, y, from, box), signal, priority), texts = a.features.map((f) => JSON.stringify(f)); rows += texts.length;
      a.features.forEach((f, i) => { if (!seen.has(texts[i])) features.push(f); }); texts.forEach((v) => seen.add(v)); // some services give a row again on a later page
      return a.exceededTransferLimit && texts.length > 0;
    };
    try {
      if (layer.pages) for (let n = 0; n < COUNTIES.pages && (await one(rows)); n++);
      else if (await one(0)) { const [w, s, e, n] = around(x, y), cx = (w + e) / 2, cy = (s + n) / 2; for (const box of [[w, s, cx, cy], [cx, s, e, cy], [w, cy, cx, n], [cx, cy, e, n]]) await one(0, box); } // a layer without pages: the square in quarters
      whole = true;
    } catch { if (!features.length) return had ? out(had.rows) : []; }
    const points = pointsOf(layer, { features }, x, y, m);
    if (whole) keep(key, points.map((p) => [p.x / T, p.y / T, p.number, p.street, p.units, p.town, p.zip]));
    return points;
  }

  async function square(x, y, m, priority) {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(Object.assign(new Error('county: too slow'), { name: 'TimeoutError' })), patience);
    try {
      const layers = layersAt(await Promise.race([theTable(), up(stop.signal)]), x, y);
      const lists = await Promise.all(layers.map((l) => ofLayer(l, x, y, m, stop.signal, priority).catch(() => [])));
      return lists.reduce((all, list) => all.concat(beyond(all, list)), []);
    } catch { return []; } finally { clearTimeout(timer); }
  }
  /** One question at a time for each square. Never throws. */
  const points = (x, y, m, priority = 'low') => { const k = `${x}/${y}/${m}`; return waiting.get(k) ?? waiting.set(k, square(x, y, m, priority).finally(() => waiting.delete(k))).get(k); };

  /** Where the register's own readable numbers are few: { own: those, added: the county's beyond them }. Else null. */
  async function missing(x, y, buildings, addresses, priority) {
    const country = countryOf(addresses); if (country && country !== 'US') return null;
    const m = metresOf(y), T = 4096 * m, own = readAddresses(addresses, m), [least, most] = COUNTIES.house;
    const houses = readOutlines(buildings, m, 0).filter((o) => o.area >= least && o.area <= most).length;
    if (own.filter((p) => p.x >= 0 && p.y >= 0 && p.x < T && p.y < T).length * COUNTIES.few >= houses) return null;
    const added = beyond(own, await points(x, y, m, priority)); return added.length ? { own, added } : null;
  }

  return {
    points,
    /** For HOMES (tile.js): the points of the square with the county's among them, or null where the register's own are all there is. buildings, addresses: the shelf's tiles. */
    async add(x, y, buildings, addresses, priority) { try { const got = await missing(x, y, buildings, addresses, priority); return got && got.own.concat(got.added); } catch { return null; } },
    /** For the finder (address/find.jobs.js): the addresses tile, with the county's points in it where they are needed. buildings(): the square's outlines, asked for only inside a county of the table. */
    async tile(x, y, addresses, buildings, priority) {
      try {
        if (!layersAt(await theTable(), x, y).length) return addresses;
        const got = await missing(x, y, await buildings(), addresses, priority); return got ? asTile(addresses, got.added, metresOf(y)) : addresses;
      } catch { return addresses; }
    },
  };
}
