import { VectorTile } from '@mapbox/vector-tile';
import Lerc from 'lerc';
import { PbfReader } from 'pbf';
import { given, shelf } from '../pace/serve.js';
import { STORE, createSource } from '../numbers/source.js';
import { createCounties } from '../numbers/counties.js';
import { readOutlines } from '../numbers/open.js';
import { areasOf, houseOf, look, metresOf, order, roofUnder } from './look.js';
import { squareOf } from './square.js';
import { readPlaces } from './places.js';

/**
 * For the workshop (finish/pace/workshop.js): from an address to its roof, beside the page. All that goes out over the line is which squares of the open register are
 * wanted, as with every map tile; the address itself stays here.
 */
const read = (bytes) => bytes && new VectorTile(new PbfReader(new Uint8Array(bytes)));
/** The squares of a search are kept in memory only: a town full of them would push out those of the places one has flown over. What says where they lie in the file is kept with the game's own. */
function lean(keep) {
  const mine = shelf(240), whose = async (url) => (/\/dir\/|\/release$/.test(url) ? (await keep()) ?? mine : mine);
  return { match: async (url) => (await mine.match(url)) ?? (await keep())?.match(url), put: async (url, answer) => (await whose(url)).put(url, answer), delete: async (url) => (await keep())?.delete(url), keys: async () => [] };
}
let shared = null; const kept = () => (shared ??= globalThis.caches ? caches.open(STORE.name).catch(() => null) : Promise.resolve(null));
let source = null, places = null, counties = null;
const sourceOf = (fetch) => (source ??= createSource({ fetch, store: lean(kept) })), shelved = (fetch) => async (name, x, y) => read((await sourceOf(fetch).tile(name, x, y, 'high', true)).bytes);
/** As the shelf has a square; its addresses with the county's where they are few (numbers/counties.js), so that a search and a roof see what HOMES sees. */
const tile = (fetch) => { const get = shelved(fetch); return async (name, x, y) => (name !== 'addresses' ? get(name, x, y) : (counties ??= createCounties({ fetch, store: lean(kept) })).tile(x, y, await get(name, x, y), () => get('buildings', x, y), 'high')); };

/** Metres of the ground over the sea, from the same relief the game stands on. */
const RELIEF = (z, x, y) => `https://server.arcgisonline.com/arcgis/rest/services/WorldElevation3D/Terrain3D/ImageServer/tile/${z}/${y}/${x}`, FINE = 13;
async function ground(fetch, lat, lon) {
  try {
    const n = 2 ** (FINE - 14), [u, v] = squareOf(lat, lon), x = u * n, y = v * n, r = await fetch(RELIEF(FINE, Math.floor(x), Math.floor(y)), { mode: 'cors', credentials: 'omit', signal: AbortSignal.timeout(8000) }); if (!r.ok) return null;
    const d = Lerc.decode(await r.arrayBuffer()), h = d.pixels[0][Math.min(d.height - 1, Math.floor((y % 1) * d.height)) * d.width + Math.min(d.width - 1, Math.floor((x % 1) * d.width))]; return Number.isFinite(h) && Math.abs(h) < 9000 ? Math.round(h) : null;
  } catch { return null; }
}

export const jobs = {
  /** ask: ask.js; near: what the globe shows; world: towns the map knows by that name; table: the address of us.bin. Returns { rows, beside, any, told, squares, areas, table } of look(), each row with its house and the height of its ground. */
  async find({ ask, near = null, world = [], table }, { fetch, say }) {
    if (table && !ask.after) places ??= fetch(table).then(async (r) => { if (!r.ok) throw new Error(`places ${r.status}`); return readPlaces(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); }).catch(() => { places = null; return null; });
    const areas = areasOf(ask, { places: await places, near, world }); if (!areas.length) return { rows: [], beside: [], any: false, told: false, squares: 0, areas };
    const get = tile(fetch), out = await look(ask, areas, { tile: get, said: say }), whole = async (h) => {
      const x = Math.floor(h.u), y = Math.floor(h.v); let house = null; try { const [b, a] = await Promise.all([get('buildings', x, y), get('addresses', x, y)]); house = houseOf(b, a, x, y, h); } catch { /* the number is there, its outline is not */ }
      const { fit, number, street, town, zip, country, state } = h; return { fit, number, street, town, zip, country, state, entry: [h.lat, h.lon], ...(house ?? { lat: h.lat, lon: h.lon, ring: null, on: 'point' }), ground: await ground(fetch, h.lat, h.lon) };
    };
    const [rows, beside] = await Promise.all([Promise.all(out.rows.map(whole)), Promise.all(out.beside.map(whole))]);
    return { ...out, rows: order(rows, ask), beside, areas }; // two entries of one roof are one house
  },
  /** The roof under a place, and its ground. */
  async roof({ lat, lon, reach = 6 }, { fetch }) { const [u, v] = squareOf(lat, lon), x = Math.floor(u), y = Math.floor(v); let r = null; try { r = roofUnder(await tile(fetch)('buildings', x, y), x, y, lat, lon, reach); } catch { /* no line: the place as it is */ } return { lat, lon, ring: null, on: 'point', ...r, ground: await ground(fetch, lat, lon) }; },
  /** Every roof of a square, for whoever points at one from above: { xy: corners in 0..1 of its side, two each, ends: where each roof's corners end }. */
  async roofs({ x, y }, { fetch }) {
    const vt = await tile(fetch)('buildings', x, y), T = 4096 * metresOf(y), list = vt ? readOutlines(vt, metresOf(y), 0).filter((o) => o.area > 25) : [], xy = new Float32Array(list.reduce((s, o) => s + o.ring.length, 0) * 2), ends = new Uint32Array(list.length); let n = 0;
    list.forEach((o, i) => { for (const [a, b] of o.ring) { xy[n++] = a / T; xy[n++] = b / T; } ends[i] = n / 2; }); return given({ xy, ends }, [xy.buffer, ends.buffer]);
  },
  /** The height of the ground, m over the sea, or null. */
  ground: ({ lat, lon }, { fetch }) => ground(fetch, lat, lon),
};
