// Server only. ESA WorldCover 10 m 2021 v200, CC BY 4.0, from the public
// copy on AWS Open Data: https://registry.opendata.aws/esa-worldcover-vito/
// 3 x 3 degree Cloud Optimized GeoTIFFs in EPSG:4326, one byte a pixel, 1/12000
// of a degree, with overviews at 2, 4, ... 64. No key; read by HTTP range.
import { deflate } from 'node:zlib';
import { promisify } from 'node:util';
import { fromCustomClient } from 'geotiff';
import { LAND_COVER_PX, LAND_COVER_SIDE, LAND_COVER_SIZE, isLandCoverBody, landCoverHead, landCoverURL } from './land-cover-tiles.js';
import { keptOnDisk } from './server-disk.mjs';
import { LAND_COVER_FILES } from './land-cover-files.mjs';

const zip = promisify(deflate);
const SOURCE = 'https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/';
const DEG = 3, FILE_PX = 36000, LEVELS = 7, EARTH_R = 6378137;
const OPEN_FILES = 6, KEPT_BLOCKS = 128, MAX_PENDING = 32;
const IMMUTABLE = 'public, max-age=31536000, s-maxage=31536000, immutable';

const files = Buffer.from(LAND_COVER_FILES, 'base64');
/** Is there a map for the 3 degree square whose south-west corner this is? Open ocean has none. */
export function landCoverFile(lat, lon) {
  const at = ((lat + 60) / DEG) * 120 + (lon + 180) / DEG;
  if (lat < -60 || lat > 81 || lon < -180 || lon > 177 || !(files[at >> 3] >> (at & 7) & 1)) return null;
  const name = (v, neg, pos, width) => (v < 0 ? neg : pos) + String(Math.abs(v)).padStart(width, '0');
  return `ESA_WorldCover_10m_2021_v200_${name(lat, 'S', 'N', 2)}${name(lon, 'W', 'E', 3)}_Map.tif`;
}

/**
 * Which overview the provider's own tile service draws a zoom from: the
 * coarsest under 1.2 times the wanted reduction plus 0.1 (GDAL's rule), where
 * the reduction is the tile's width in the file's own Mercator pixels. The
 * switch falls between files, at 48 degrees for the zooms the game reads.
 */
export function landCoverLevel(z, lat) {
  const north = (d) => EARTH_R * Math.asinh(Math.tan(d * Math.PI / 180));
  const width = EARTH_R * DEG * Math.PI / 180, height = north(lat + DEG) - north(lat);
  const pixel = Math.hypot(width, height) / (FILE_PX * Math.SQRT2);
  const want = Math.round(2 * Math.PI * EARTH_R / 2 ** z / pixel) / LAND_COVER_SIZE;
  let level = 0;
  while (level + 1 < LEVELS && 2 ** (level + 1) < 1.2 * want + .1) level++;
  return level;
}

// Never an unbounded or whole-file reply. S3 now and then sits on one request:
// a second one is asked for early, and the first answer of the two is used.
async function readRange(url, header, signal) {
  const range = /^bytes=(\d+)-(\d+)$/.exec(header);
  if (!range || range[2] - range[1] >= 2 * 1024 * 1024) throw new Error('Unexpected land cover range');
  const stop = new AbortController(), once = async () => {
    const response = await fetch(url, { headers: { Range: header }, cache: 'no-store', signal: AbortSignal.any([stop.signal, AbortSignal.timeout(6000), ...(signal ? [signal] : [])]) });
    if (response.status !== 206 || !response.headers.get('content-range')?.startsWith(`bytes ${range[1]}-`)) {
      await response.body?.cancel();
      throw new Error(`Land cover range ${response.status}`);
    }
    return { headers: response.headers, body: await response.arrayBuffer() };
  };
  const first = once(); let timer;
  const second = new Promise((late) => { timer = setTimeout(late, 1000); first.catch(late); }).then(once);
  try { return await Promise.any([first, second]); } finally { clearTimeout(timer); stop.abort(); }
}

const open = new Map();
function openFile(name, lat, lon) {
  let file = open.get(name);
  if (!file) {
    const url = SOURCE + name;
    file = fromCustomClient({ url, request: async ({ headers, signal }) => {
      const { headers: h, body } = await readRange(url, headers.Range, signal);
      return { ok: true, status: 206, getHeader: (key) => h.get(key), getData: async () => body };
    } }, { maxRanges: 0, blockSize: 32768, cacheSize: 512, allowFullFile: false }).then(async (tiff) => {
      const image = await tiff.getImage(0), [x, y] = image.getOrigin();
      if (image.getGeoKeys().GeographicTypeGeoKey !== 4326 || image.getWidth() !== FILE_PX || image.getHeight() !== FILE_PX || Math.round(x) !== lon || Math.round(y) !== lat + DEG) throw new Error('Unexpected land cover file');
      return tiff;
    });
    file.catch(() => { if (open.get(name) === file) open.delete(name); });
  }
  open.delete(name); open.set(name, file);
  if (open.size > OPEN_FILES) open.delete(open.keys().next().value);
  return file;
}

/** Runs of consecutive pixel centres inside one 3 degree band. */
function bands(at) {
  const runs = [];
  for (let i = 0; i < LAND_COVER_PX; i++) {
    const v = at(i), base = Math.floor(v / DEG) * DEG;
    if (runs.at(-1)?.base !== base) runs.push({ base, from: i, at: [] });
    runs.at(-1).at.push(v);
  }
  return runs;
}

/** 1024 x 1024 class codes: the nearest source pixel to every Web Mercator pixel centre. */
export async function readLandCover(z, bx, by, openAs = openFile) {
  const n = 2 ** z, out = new Uint8Array(LAND_COVER_PX ** 2), share = (b, i) => (b * LAND_COVER_SIDE + (i + .5) / LAND_COVER_SIZE) / n;
  const cols = bands((i) => share(bx, i) * 360 - 180);
  const rows = bands((j) => Math.atan(Math.sinh(Math.PI * (1 - 2 * share(by, j)))) * 180 / Math.PI);
  await Promise.all(rows.flatMap((row) => cols.map(async (col) => {
    const name = landCoverFile(row.base, col.base);
    if (!name) return;
    const part = async (file) => {
      const image = await (await file).getImage(landCoverLevel(z, row.base)), w = image.getWidth(), h = image.getHeight();
      const xs = col.at.map((lon) => Math.min(w - 1, Math.floor((lon - col.base) / DEG * w)));
      const ys = row.at.map((lat) => Math.min(h - 1, Math.floor((row.base + DEG - lat) / DEG * h)));
      const x0 = xs[0], y0 = ys[0], width = xs.at(-1) + 1 - x0;
      return { xs, ys, x0, y0, width, data: await image.readRasters({ window: [x0, y0, x0 + width, ys.at(-1) + 1], samples: [0], interleave: true, signal: AbortSignal.timeout(8000) }) };
    };
    // geotiff keeps a failed directory read inside the open file and refuses that tile from then on.
    // So a file that failed is closed, and one that failed fast is opened afresh and asked once more.
    const file = openAs(name, row.base, col.base), began = Date.now();
    const { xs, ys, x0, y0, width, data } = await part(file).catch((error) => {
      if (open.get(name) === file) open.delete(name);
      if (Date.now() - began > 3000) throw error;
      return part(openAs(name, row.base, col.base));
    });
    for (let j = 0; j < ys.length; j++) {
      const from = (ys[j] - y0) * width - x0, to = (row.from + j) * LAND_COVER_PX + col.from;
      for (let i = 0; i < xs.length; i++) out[to + i] = data[from + xs[i]];
    }
  })));
  return out;
}

/** load(block) -> Response. The last few answers are kept; the caller coalesces equal requests and limits clients. */
export function createLandCoverService({ read = readLandCover, keep = read === readLandCover ? keptOnDisk('cover-1', { most: 1500 }) : (_, make) => make() } = {}) {
  const kept = new Map(); let pending = 0;
  const fail = (status, retry) => new Response(null, { status, headers: { 'Cache-Control': 'no-store', 'Retry-After': String(retry) } });
  return async function load({ z, bx, by }) {
    const key = landCoverURL(z, bx, by); let body = kept.get(key);
    if (!body) {
      if (pending >= MAX_PENDING) return fail(429, 2);
      pending++;
      try { body = await keep(`${z}-${bx}-${by}`, async () => Buffer.concat([landCoverHead(z, bx, by), await zip(await read(z, bx, by), { level: 6 })])); if (!isLandCoverBody(body, { z, bx, by })) throw Error('not that block'); }
      catch { return fail(503, 20); }
      finally { pending--; }
    }
    kept.delete(key); kept.set(key, body);
    if (kept.size > KEPT_BLOCKS) kept.delete(kept.keys().next().value);
    return new Response(body, { status: 200, headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': IMMUTABLE } });
  };
}
