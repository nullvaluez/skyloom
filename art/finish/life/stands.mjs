/**
 * LIFE: where the rocks of Cappadocia and Bryce Canyon stand. Reads the same heights as the game (dem.mjs of the review tools keeps
 * them on disk), finds gullies, the feet of slopes and the places where the plateau breaks off, and writes
 * public/finish/life/stands-<name>.json: { at: [lat, lon], models, items: [model, east, south (m), way, size, red, green, blue of the ground there] ... flat }.
 *
 *   node art/finish/life/stands.mjs <path of dem.mjs> [name]
 */
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';

const MODELS = ['tuffcrowd', 'tuffrow', 'tuffwall', 'tuffstep', 'tuffcaps', 'tuffhouse', 'uchisar', 'ortahisar'], [CROWD, ROW, WALL, STEP, CAPS, HOUSE, UCHISAR, ORTAHISAR] = MODELS.keys();
/** The valleys: [lat, lon, how far round (m), { how many of each }]. */
const PLACES = {
  // No walls: where the plateau breaks off the height data has the folds themselves.
  goreme: { at: [38.645, 34.840], hearts: [
    [38.6431, 34.8289, 620, { [HOUSE]: 5, [CROWD]: 2, [STEP]: 3 }], // the town itself, at its rims
    [38.6400, 34.8453, 420, { [CROWD]: 4, [HOUSE]: 2 }], // the open-air museum
    [38.6585, 34.8175, 760, { [ROW]: 6, [CROWD]: 4, [CAPS]: 1 }], // Love Valley
    [38.6480, 34.8080, 600, { [ROW]: 4, [STEP]: 2 }], // White Valley
    [38.6345, 34.8155, 760, { [ROW]: 4, [CROWD]: 2 }], // Pigeon Valley
    [38.6298, 34.8052, 420, { [CROWD]: 2, [HOUSE]: 3, [STEP]: 2 }], // under Uchisar
    [38.6320, 34.8380, 680, { [ROW]: 5, [CROWD]: 3 }], // Zemi
    [38.6462, 34.8440, 480, { [ROW]: 3, [STEP]: 1 }], // Swords
    [38.6560, 34.8560, 900, { [CROWD]: 5, [ROW]: 4, [STEP]: 2 }], // Rose Valley
    [38.6500, 34.8720, 900, { [CROWD]: 3, [ROW]: 4, [STEP]: 2 }], // Red Valley
    [38.6440, 34.8590, 520, { [ROW]: 3, [CROWD]: 1 }], // Meskendir
    [38.6735, 34.8385, 420, { [HOUSE]: 2, [CROWD]: 1 }], // Cavusin
    [38.6775, 34.8545, 330, { [CAPS]: 6, [STEP]: 2 }], // Pasabag
    [38.6685, 34.8640, 500, { [CROWD]: 2, [ROW]: 2, [CAPS]: 1 }], // Zelve
    [38.6720, 34.8930, 500, { [CROWD]: 4, [STEP]: 3, [CAPS]: 1 }], // Devrent
    [38.6245, 34.8640, 400, { [CROWD]: 2, [HOUSE]: 2, [STEP]: 1 }], // under Ortahisar
  ], fixed: [[UCHISAR, 38.6305, 34.8053, 0.4, 1], [ORTAHISAR, 38.6247, 34.8642, 2.2, 1]] },
  // The hoodoos of Bryce Canyon: the same rain in orange limestone. Fins that break up into rows of chimneys under the rim.
  bryce: { at: [37.617, -112.160], close: 0.72, hearts: [
    [37.6262, -112.1640, 620, { [WALL]: 9, [ROW]: 11, [CROWD]: 5 }], // Sunrise and Sunset Point
    [37.6165, -112.1590, 640, { [WALL]: 10, [ROW]: 13, [CROWD]: 7 }], // Inspiration Point, the Silent City
    [37.6075, -112.1530, 620, { [WALL]: 8, [ROW]: 10, [CROWD]: 5 }], // Bryce Point
    [37.6360, -112.1545, 700, { [WALL]: 6, [ROW]: 8, [CROWD]: 5, [CAPS]: 2 }], // toward Fairyland
  ], fixed: [] },
};
const APART = { [CROWD]: 66, [ROW]: 72, [WALL]: 84, [STEP]: 48, [CAPS]: 44, [HOUSE]: 52 }, Z = 14;

const { tile, WORLD } = await import(pathToFileURL(process.argv[2]).href), heights = new Map();
async function heightAt(lat, lon) { // bilinear in the tile
  const n = 2 ** Z, u = (lon / 360 + 0.5) * n, v = ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n, x = Math.floor(u), y = Math.floor(v), key = `${x}/${y}`; if (!heights.has(key)) heights.set(key, await tile(Z, x, y));
  const t = heights.get(key), w = t.width - 1, a = (u - x) * w, b = (v - y) * w, i = Math.min(w - 1, Math.floor(a)), j = Math.min(w - 1, Math.floor(b)), p = a - i, q = b - j, g = (k, l) => t.dem[l * t.width + k]; return (g(i, j) * (1 - p) + g(i + 1, j) * p) * (1 - q) + (g(i, j + 1) * (1 - p) + g(i + 1, j + 1) * p) * q;
}
/** The ground's own colour round a point, linear, out of the same photograph as the game's: its lighter half, for the darker is shade and bushes. */
const pictures = new Map(), LIN = Float64Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
async function colourAt(lat, lon) {
  const z = 16, n = 2 ** z, u = (lon / 360 + 0.5) * n, v = ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n, x = Math.floor(u), y = Math.floor(v), key = `${x}/${y}`;
  if (!pictures.has(key)) pictures.set(key, await sharp(Buffer.from(await (await fetch(`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`)).arrayBuffer())).removeAlpha().raw().toBuffer({ resolveWithObject: true }));
  const { data, info } = pictures.get(key), cx = (u - x) * info.width, cy = (v - y) * info.height, all = [];
  for (let j = -22; j <= 22; j += 2) for (let i = -22; i <= 22; i += 2) { const px = Math.round(cx + i), py = Math.round(cy + j); if (px < 0 || py < 0 || px >= info.width || py >= info.height || i * i + j * j > 484) continue; const o = (py * info.width + px) * 3; all.push([LIN[data[o]], LIN[data[o + 1]], LIN[data[o + 2]]]); }
  const light = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; all.sort((a, b) => light(b) - light(a)); const best = all.slice(0, Math.ceil(all.length / 2)), mean = [0, 1, 2].map((k) => best.reduce((s, c) => s + c[k], 0) / best.length), l = light(mean), want = Math.min(0.37, Math.max(0.25, l * 1.1));
  return mean.map((c) => +(c * want / l).toFixed(3));
}
let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
for (const name of process.argv[3] ? [process.argv[3]] : Object.keys(PLACES)) {
  const { at, hearts, fixed, close = 1 } = PLACES[name], M = 111320, kx = Math.cos((at[0] * Math.PI) / 180) * M, taken = fixed.map(([m, la, lo]) => [(lo - at[1]) * kx, (at[0] - la) * M, 95]), items = [];
  for (const [m, la, lo, yaw, size] of fixed) items.push([m, (lo - at[1]) * kx, (at[0] - la) * M, yaw, size]);
  const h = (x, z) => heightAt(at[0] - z / M, at[1] + x / kx);
  for (const [la, lo, R, many] of hearts) {
    const cx = (lo - at[1]) * kx, cz = (at[0] - la) * M, spots = [];
    for (let j = -R; j <= R; j += 34) for (let i = -R; i <= R; i += 34) {
      const x = cx + i + (rnd() - 0.5) * 26, z = cz + j + (rnd() - 0.5) * 26, away = Math.hypot(x - cx, z - cz) / R; if (away > 1) continue;
      const D = 32, e = await h(x, z), E = await h(x + D, z), W = await h(x - D, z), S = await h(x, z + D), N = await h(x, z - D), gx = (E - W) / (2 * D), gz = (S - N) / (2 * D), s = Math.hypot(gx, gz), hollow = (E + W + S + N) / 4 - e, up = await h(x + (gx / (s || 1)) * 55, z + (gz / (s || 1)) * 55), down = await h(x - (gx / (s || 1)) * 55, z - (gz / (s || 1)) * 55);
      spots.push({ x, z, s, hollow, edge: (e - down) - (up - e), away, down: Math.atan2(-gx, gz), e });
    }
    // edge > 0: it falls more steeply below than above: here the plateau breaks off. hollow > 0: a gully, or the foot of a slope.
    const want = { [WALL]: (q) => (q.s > 0.17 ? q.s * 2.2 + q.edge * 0.05 : -9), [STEP]: (q) => (q.s > 0.11 ? q.s * 1.6 + q.edge * 0.03 : -9), [ROW]: (q) => (q.hollow > 0.4 && q.s > 0.04 ? q.hollow * 0.5 + 0.4 : -9), [CROWD]: (q) => (q.s < 0.42 && q.s > 0.05 ? q.hollow * 0.35 + 0.8 : -9), [CAPS]: (q) => (q.s < 0.3 ? 0.9 : -9), [HOUSE]: (q) => (q.s < 0.28 ? 0.6 + q.s : -9) };
    for (const [m, n] of Object.entries(many).map(([a, b]) => [+a, b]).sort((a, b) => [WALL, ROW, CROWD, STEP, CAPS, HOUSE].indexOf(a[0]) - [WALL, ROW, CROWD, STEP, CAPS, HOUSE].indexOf(b[0]))) {
      const line = spots.map((q) => [want[m](q) - 0.55 * q.away + 0.7 * rnd(), q]).filter((q) => q[0] > -2).sort((a, b) => b[0] - a[0]); let left = n;
      for (const [, q] of line) {
        if (!left) break; if (taken.some(([x, z, r]) => Math.hypot(x - q.x, z - q.z) < ((r + APART[m]) / 2) * (m === CAPS ? 0.8 : 1) * close)) continue; left--; taken.push([q.x, q.z, APART[m]]);
        const yaw = m === WALL || m === STEP ? q.down + (rnd() - 0.5) * 0.3 : m === ROW ? q.down + Math.PI / 2 + (rnd() - 0.5) * 0.5 : rnd() * 6.283, size = m === WALL ? Math.min(1.35, 0.6 + q.s * 1.5) * (0.85 + 0.3 * rnd()) : 0.72 + 0.62 * rnd(); items.push([m, q.x, q.z, yaw, size]);
      }
      if (left) console.log(`${name}: ${MODELS[m]} at ${la} ${lo}: ${left} found no place`);
    }
  }
  const flat = []; for (const [m, x, z, y, size] of items) flat.push(m, Math.round(x), Math.round(z), +(((y % 6.2832) + 6.2832) % 6.2832).toFixed(2), +size.toFixed(2), ...(await colourAt(at[0] - z / M, at[1] + x / kx)));
  const file = `public/finish/life/stands-${name}.json`;
  fs.writeFileSync(file, JSON.stringify({ at, models: MODELS, items: flat })); console.log(name, items.length, 'stand,', MODELS.map((q, i) => `${q} ${items.filter((k) => k[0] === i).length}`).join(', '), `${(fs.statSync(file).size / 1024).toFixed(1)} KB`);
}
