import '../pace/give-back.js';
import { VectorTile } from '@mapbox/vector-tile';
import { completeTile } from '../city/blocks/complete.js';
import { withUS } from '../landmarks/outlines.js';
import { PbfReader } from 'pbf';
import { TERRA_CACHE, TILE_PIPELINE } from '../../fly-constants.js';
import { isImageryGap } from '../../imagery-gap.js';
import { fetchTile } from '../pace/lines.js';
import { packFar } from './far-rows.js';
import { packLamps } from './lamps.js';
import { NOBODY } from './row.js';
import { amongTowers, takenHomes } from './taken.js';
import { PAD, SIDE, buildHomes, hallsOf, joinTiles, packHomes, pagesNeeded, paintHomes, paveTile, readSite, townOf } from './build.js';
import { quarterFar } from './quarter/home.js';

/**
 * The homes of one z14 tile off the main thread. Ask { id, x, y, photo, blocks (NATURE's, a tile side), first (it stands in the first picture), patient (it stands already by rule: wait for the whole photograph), near (where in the tile the player looks, 0..1) } with
 * the address of the aerial photograph ({z} {x} {y}), and truth { hide, signs, must (it stands with its photograph: without the open data there is nothing new) } where the open data shall say which houses there are (../numbers/tile.js). { id, step: 'city' } says that nobody lives in a house there and the first picture need not wait for it, { id, step: 'photo' } that its pictures are here and it computes from now on, { id, step: 'pave', pave } brings the car parks of the first picture, which did not wait for them; the answer is { id, n,
 * rows, kept, paint, lawns, lamps, things, trees, wraps, garlands, folk, halls, signs, plates, told, streets, stats } or { id, none } where nobody lives, or { id, error }.
 * Map and photograph come from the stores the ground fills, so what the
 * terrain has loaded is not asked for again.
 */
const Z = 14, N = 2 ** Z, EQUATOR = 2 * Math.PI * 6378137, TILEJSON = 'https://tiles.openfreemap.org/planet', PHOTO_Z = 17, PAGE = 256, AT_ONCE = 12, PATIENCE_MS = 5000, PAUSE_MS = 1500, TRUTH_MS = 3500, WIDE = SIDE + 2 * PAD;
const stores = new Map();
let template = null, rgba = null;

const open = (name) => stores.get(name) ?? stores.set(name, globalThis.caches ? caches.open(name).catch(() => null) : Promise.resolve(null)).get(name);
let priority = 'auto'; // what the first picture waits for goes before the ring around it
async function fetched(url, name, stats, ms = TILE_PIPELINE.fetchTimeoutMs) {
  const cache = await open(name), hit = await cache?.match(url).catch(() => null);
  if (hit && hit.headers.get('x-fly-nodata') !== '1') return hit;
  stats.asked++;
  const res = await fetchTile(url, { mode: 'cors', credentials: 'omit', priority, signal: AbortSignal.timeout(ms) });
  if (res.status === 404 || res.status === 204) return null;
  if (!res.ok) throw new Error(`http-${res.status}`);
  return Object.assign(res, { fresh: cache });
}
async function mapTile(x, y, stats, ms) {
  template ??= fetch(TILEJSON, { signal: AbortSignal.timeout(TILE_PIPELINE.fetchTimeoutMs) }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`TileJSON ${r.status}`)))).then((j) => j.tiles[0]).catch((e) => { template = null; throw e; });
  const url = (await template).replace('{z}', Z).replace('{x}', x).replace('{y}', y), res = await fetched(url, TILE_PIPELINE.cache.name, stats, ms), b = await res?.arrayBuffer();
  if (!b?.byteLength) return null;
  res.fresh?.put(url, new Response(b.slice(0), { headers: { 'x-cached-at': String(Date.now()) } })).catch(() => {});
  return completeTile(new VectorTile(new PbfReader(new Uint8Array(b))), Z, x, y);
}

const pen = new OffscreenCanvas(PAGE, PAGE).getContext('2d', { willReadFrequently: true });
/** One page of the photograph into its square of the tile's picture. False where there is none, or when the tile is through without it. */
let turn = 0;
async function photoPage(url, i, j, stats, ms, mine) {
  const res = await fetched(url, TERRA_CACHE.name, stats, ms), blob = await res?.blob();
  if (!blob || (await isImageryGap(blob))) return false;
  res.fresh?.put(url, new Response(blob, { headers: { 'content-type': blob.type } })).catch(() => {});
  const image = await createImageBitmap(blob); if (mine !== turn) { image.close(); return false; }
  pen.drawImage(image, 0, 0, PAGE, PAGE);
  image.close();
  const px = pen.getImageData(0, 0, PAGE, PAGE).data;
  const x0 = i * PAGE + PAD, y0 = j * PAGE + PAD, a = Math.max(0, -x0), b = Math.min(PAGE, WIDE - x0); // the pages beside the tile are cut
  for (let r = Math.max(0, -y0); r < Math.min(PAGE, WIDE - y0); r++) rgba.set(px.subarray((r * PAGE + a) * 4, (r * PAGE + b) * 4), ((y0 + r) * WIDE + x0 + a) * 4);
  return true;
}

/** The open data of a tile. Their code comes with the first question. */
let numbers = null;
const openData = (...tile) => (numbers ??= import('../numbers/tile.js').catch((e) => { numbers = null; throw Object.assign(e, { away: true }); })).then((n) => n.openTile(...tile));

const streetsOf = (vt) => { const l = vt.layers.transportation; let n = 0; for (let i = 0; i < l.length && n <= 40; i++) if (l.feature(i).properties.class === 'minor') n++; return n; };

let last = Promise.resolve(), came = 0; // when the last page came
self.onmessage = ({ data }) => { last = last.then(() => answer(data)); }; // one tile at a time: they share the arrays
async function answer({ id, x, y, photo, blocks, first, patient, near = [0.5, 0.5], truth = null, us, xmas }) {
  if (us) withUS();
  const stats = { asked: 0, pages: 0, missing: 0, ms: 0 }, mine = ++turn, t0 = came = performance.now(), have = new Set(), step = (name) => { (stats.at ??= {})[name] = Math.round(performance.now() - t0); }; priority = first ? 'high' : 'low';
  try {
    const own = await mapTile(((x % N) + N) % N, y, stats);
    if (!own?.layers.transportation) { self.postMessage({ id, none: true, stats }); return; }
    if (amongTowers(own)) self.postMessage({ id, step: 'city' });
    let open = null; if (truth && !amongTowers(own)) stats.truth = 'late'; // until it is here: what stands without it stands for the time being
    const asked = stats.truth && openData(((x % N) + N) % N, y, truth, { priority, anyway: truth.must }).then((o) => { open = o; stats.truth = 'here'; }, (e) => { stats.truth = e?.resting ? 'rests' : 'failed'; stats.away = !!e?.away; }); // the engine wants to know who is to blame
    // Where a page is missing the ground counts as lawn: nothing is found there (readGround knows it by the alpha).
    rgba ??= new Uint8ClampedArray(WIDE * WIDE * 4);
    for (let i = 0; i < rgba.length; i += 4) { rgba[i] = 80; rgba[i + 1] = 100; rgba[i + 2] = 60; rgba[i + 3] = 0; }
    const up = 2 ** (PHOTO_Z - Z), tries = first ? [5000, 9000] : [15000, 15000]; // each page twice if need be: a connection that hangs must not hold the tile
    const far = ([i, j]) => Math.hypot(i + 0.5 - near[0] * up, j + 0.5 - near[1] * up); // the pages nearest the player come first
    const load = (list) => { const queue = list.slice().sort((a, b) => far(b) - far(a)); return Promise.all(Array.from({ length: AT_ONCE }, async () => {
      for (let q; mine === turn && (q = queue.pop());) for (const ms of tries) { const ok = await photoPage(photo.replace('{z}', PHOTO_Z).replace('{x}', (((x % N) + N) % N) * up + q[0]).replace('{y}', y * up + q[1]), q[0], q[1], stats, ms, mine).catch(() => null); if (ok) { have.add(q[0] * 16 + q[1]); came = performance.now(); } if (ok !== null) break; }
    })); };
    // A tile full of streets needs nearly all of its pages: they come while the map is read.
    const ahead = streetsOf(own) > 40 ? Array.from({ length: up * up }, (_, k) => [k % up, Math.floor(k / up)]) : [], coming = load(ahead);
    const lat = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / N))), m = (EQUATOR / N / 4096) * Math.cos(lat);
    const round = await Promise.all(Array.from({ length: 9 }, (_, k) => (k === 4 ? own : mapTile((((x + (k % 3) - 1) % N) + N) % N, y + Math.floor(k / 3) - 1, stats, first ? PATIENCE_MS : undefined).catch(() => null)))); // what lies beside the tile is no reason to be late
    let t = performance.now(); step('map');
    const X = ((x % N) + N) % N, joined = joinTiles(round), at = { lat: (lat * 180) / Math.PI, lon: ((x + 0.5) / N) * 360 - 180 }, read = () => { const known = takenHomes(own, X, y), site = readSite(joined, m, PAD); return { known, halls: hallsOf(own, X, y, known, m), site, town: townOf(joined, site, at) }; }; let { known, halls, site, town } = read(); const need = pagesNeeded(site, halls, town);
    stats.ms += performance.now() - t; stats.pages = need.length;
    if (!need.length) { self.postMessage({ id, none: true, stats }); return; }
    // The first picture waits for its photograph while pages keep coming, nine seconds at most: homes are found once, with all of it. After five seconds a pause is the end. Where it lacks, homes stand by rule (rule.js), and the engine asks again.
    const tired = () => { const now = performance.now(); return now - t0 > PATIENCE_MS && (now - t0 > 1.8 * PATIENCE_MS || now - came > PAUSE_MS); };
    let all = false, seen = Infinity; const pictures = Promise.all([coming, load(ahead.length ? need.filter(([i, j]) => i < 0 || j < 0 || i >= up || j >= up) : need)]).then(() => { seen = performance.now(); }), rest = Promise.all([asked, pictures]).then(() => { all = true; });
    while (!all) { await Promise.race([rest, new Promise((r) => setTimeout(r, 200))]); if (!patient && ((first && tired()) || performance.now() - seen > TRUTH_MS)) break; } // nobody waits long for open data that are slower than the photograph: the next time they lie on this computer
    const late = new Set(need.map(([i, j]) => i * 16 + j).filter((q) => !have.has(q))); stats.missing = late.size;
    if ((!first || patient) && late.size > need.length / 2) throw new Error('photo');
    if (truth?.must && !open) throw new Error('truth');
    const pages = (v) => Math.floor((v / site.cell - PAD) / PAGE), lacks = late.size && ((X, Y) => late.has(pages(X) * 16 + pages(Y)));
    t = performance.now(); step('photo'); self.postMessage({ id, step: 'photo' });
    const build = () => buildHomes(site, rgba, { ...at, blocks, x: X, y, ...(xmas && { xmas }) }, known, halls, joined, lacks || null, round, town, open && ((s, ground) => open.homes({ vt: own, m, known, halls, site: s, ground, edge: PAD * s.cell }, (large) => hallsOf(own, X, y, known, m, large)))); let built, more = null;
    try { built = build(); more = built.truth && open.finish(built.homes, site, PAD * site.cell, built.halls?.solid); } catch (e) { // what the open data say today nobody can read (their next release comes without one of ours): the homes stand as without them
      if (!open) throw e; open = null; stats.truth = 'failed'; stats.unread = String(e?.message ?? e); if (truth.must) throw new Error('truth'); ({ known, halls, site, town } = read()); built = build();
    }
    const { homes, town: lots, open: lawns } = built;
    stats.ms += performance.now() - t; stats.homes = homes.length + lots.length; stats.lots = lots.length; stats.found = homes.filter((h) => h.found).length;
    if (!homes.length && !lots.length && !built.halls) { self.postMessage({ id, none: true, stats }); return; }
    step('homes'); const { garages, signs, plates, told, streets } = more ?? {}, out = packHomes(homes.concat(lots, garages ?? []), 4096 * m), wide = packFar(homes.concat(lots.flatMap(quarterFar)), 4096 * m), paint = { ...paintHomes(homes, m, site, { ...built, whose: !!truth?.roofs }), open: built.yard.open, tone: built.yard.tone, ...(built.yard.golf && { golf: built.yard.golf }) }, soon = first && !patient, pave = () => (late.size ? null : paveTile(site, joined, built)); if (!soon) paint.pave = pave();
    for (const list of [built.things, signs, plates]) if (list && !truth?.roofs) delete list.of; else list?.of.forEach((no, i) => { if (no !== NOBODY) list.of[i] = homes[no].at; }); // as their rows are counted: what goes with a home when it is exchanged
    const lamps = packLamps(built.lamps.concat(built.candles), (site.T - 4096 * m) / 2, 4096 * m);
    const { things, trees, wraps, garlands, folk } = built, big = built.halls && { ...built.halls.mesh, solid: built.halls.solid }, own_ = [big, things, trees, signs, plates, told, streets].flatMap((o) => Object.values(o ?? {}).filter((a) => a?.buffer).map((a) => a.buffer));
    self.postMessage({ id, ...out, far: wide, paint, lawns, lamps, things, trees, wraps, garlands, folk, halls: big, signs, plates, told, streets, stats }, [...own_, wide.rows.buffer, lamps.buffer, wraps.buffer, garlands.buffer, folk.buffer, out.rows.buffer, out.kept.buffer, out.cells.buffer, lawns.buffer, ...Object.values(paint).flatMap((q) => (!q ? [] : q.data ? [q.data.buffer, q.at.buffer] : q.edge ? [q.edge.buffer, q.tar.buffer] : [q.buffer]))]);
    if (soon) { const p = pave(); if (p) self.postMessage({ id, step: 'pave', pave: p }, [p.edge.buffer, p.tar.buffer]); }
  } catch (e) {
    self.postMessage({ id, error: String(e?.message ?? e), stats });
  }
}
