/**
 * ONE WORLD GROUND: the coast fitted to the photo (lib/fly/ground/coast.js), on
 * synthetic fixtures (the reference's own cases, fableflight src/coast.rs tests).
 *
 *   node scripts/verify-ow-ground-coast.mjs
 *
 *   1. the line moves to the photo's shore from either side (polygons 6 texels
 *      out to sea or 6 inland), and newly wet texels take the ocean kind
 *   2. a finer photo (2x the mask) works the same
 *   3. a photo that cannot tell the sides apart leaves the polygons alone
 *   4. a coarse tile (texels wider than BAND_M / 2) is left alone
 *   5. a white boat off the shore stays water; a sea-coloured car park inland
 *      stays land
 *   6. a river across the sand stays a river
 *   7. a harbour basin joined to the sea becomes ocean; an inland lake and a
 *      river do not
 *   8. the mask's rows: buildTileMask's rasteriser accepts a photo and moves the
 *      edge there too (rasterizeMask with `photo`)
 */
import { fitCoast, harbours } from '../lib/fly/ground/coast.js';
import { rasterizeMask } from '../lib/fly/ground/mask.js';

let fails = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
  if (!ok) fails++;
};

const N = 256;

/** Sea (blue, smooth) left of edgePx, sand (bright, speckled) right of it, plus extra(x, y). */
function photo(s, edgePx, extra = () => null) {
  const img = new Uint8Array(s * s * 4);
  let h = 12345;
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      h = (Math.imul(h, 1103515245) + 12345) >>> 0;
      const r = (h >>> 16) % 40;
      const c = extra(x, y) ?? (x < edgePx ? [20 + (r >> 3), 60 + (r >> 3), 90 + (r >> 3)] : [170 + r, 150 + r, 110 + r]);
      img.set([c[0], c[1], c[2], 255], (y * s + x) * 4);
    }
  }
  return img;
}

/** Ocean polygons left of `edge` texels: { cov, kind }. */
function mask(edge) {
  const cov = new Uint8Array(N * N), kind = new Uint8Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < edge; x++) { cov[y * N + x] = 255; kind[y * N + x] = 1; }
  return { cov, kind };
}
const wet = (m, x, y) => m.cov[y * N + x] > 127;

// 1
for (const poly of [122, 134]) {
  const m = mask(poly);
  const r = fitCoast(m.cov, m.kind, N, photo(N, 128), N, 4);
  const ok = [10, 128, 240].every((y) => wet(m, 125, y) && wet(m, 126, y) && !wet(m, 129, y) && !wet(m, 130, y) && m.kind[y * N + 126] === 1);
  check(`polygons at ${poly}: the line moves to the photo's shore at 128`, r.moved > 0 && ok, `moved ${r.moved} (${r.reason})`);
}
// 2
{
  const m = mask(134);
  const r = fitCoast(m.cov, m.kind, N, photo(N * 2, 256), N * 2, 4);
  check('a photo twice the mask size', r.moved > 0 && wet(m, 126, 50) && !wet(m, 129, 50), `moved ${r.moved}`);
}
// 3
{
  const m = mask(128);
  const before = m.cov.slice();
  const r = fitCoast(m.cov, m.kind, N, photo(N, 0), N, 4);
  check('all sand: the polygons stay', r.moved === 0 && m.cov.every((v, i) => v === before[i]), r.reason);
}
// 4
{
  const m = mask(134);
  const r = fitCoast(m.cov, m.kind, N, photo(N, 128), N, 30);
  check('coarse texels (30 m): left alone', r.moved === 0 && r.reason === 'coarse', r.reason);
}
// 5
{
  const img = photo(N, 128, (x, y) => (x >= 122 && x < 125 && y >= 60 && y < 64 ? [235, 235, 230] : x >= 133 && x < 136 && y >= 150 && y < 154 ? [22, 62, 92] : null));
  const m = mask(128);
  fitCoast(m.cov, m.kind, N, img, N, 4);
  check('a boat is not an island', wet(m, 123, 62));
  check('a car park is not a pond', !wet(m, 134, 152));
}
// 6
{
  const m = mask(128);
  for (let y = 0; y < N; y++) for (let x = 160; x < 166; x++) { m.cov[y * N + x] = 255; m.kind[y * N + x] = 3; }
  fitCoast(m.cov, m.kind, N, photo(N, 128), N, 4);
  check('a river across the sand stays', wet(m, 162, 100) && m.kind[100 * N + 162] === 3);
}
// 7
{
  const n = 64;
  const c = new Uint8Array(n * n);
  const put = (x0, x1, y0, y1, v) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) c[y * n + x] = v; };
  put(0, 20, 0, n, 1);
  put(20, 30, 5, 15, 2);
  put(40, 50, 40, 50, 2);
  put(52, 56, 0, n, 3);
  const moved = harbours(c, n);
  check('harbour basin joins the sea; inland lake and river keep their kind', moved && c[10 * n + 25] === 1 && c[45 * n + 45] === 2 && c[45 * n + 54] === 3 && !harbours(c, n));
}

// 8
{
  // One ocean polygon over the west of a z16 tile near the equator (2.4 m texels,
  // a band of 12) in its z14 vector tile: its edge at texel 134, the photo's shore at 128.
  const E = 4096, edge = (134 / N) * (E / 4);
  const ring = [{ x: -64, y: -64 }, { x: edge, y: -64 }, { x: edge, y: E + 64 }, { x: -64, y: E + 64 }, { x: -64, y: -64 }];
  const layers = { water: { extent: E, length: 1, feature: () => ({ type: 3, properties: { class: 'ocean' }, loadGeometry: () => [ring] }) } };
  const args = { z: 16, x: 32768, y: 32767, size: N, vz: 14, layers };
  const at = (m, x, row) => m.rgba[(row * N + x) * 4];
  const kindAt = (m, x, row) => m.rgba[(row * N + x) * 4 + 1] >> 6;
  const plain = rasterizeMask(args);
  const fitted = rasterizeMask({ ...args, photo: { rgba: photo(N, 128), size: N } });
  check('mask without a photo: the polygon edge stands', at(plain, 132, 100) > 127 && plain.stats.coast === 'off');
  check('mask with a photo: the edge moves to the photo', fitted.stats.coast === 'fit' && fitted.stats.coastMoved > 0 &&
    [20, 128, 230].every((r) => at(fitted, 126, r) > 127 && kindAt(fitted, 126, r) === 1 && at(fitted, 130, r) <= 127 && at(fitted, 132, r) <= 127),
  `${fitted.stats.coast}, moved ${fitted.stats.coastMoved}`);
  const sd = (m, x, r) => m.rgba[(r * N + x) * 4 + 1] & 63;
  check('shore distance measured from the moved edge', sd(fitted, 126, 128) <= 8 && sd(fitted, 110, 128) >= 30 && sd(plain, 126, 128) >= 15,
    `126: ${sd(fitted, 126, 128)} m, 110: ${sd(fitted, 110, 128)} m`);
}

console.log(fails ? `\n${fails} FAILED` : '\nOK');
process.exit(fails ? 1 : 0);
