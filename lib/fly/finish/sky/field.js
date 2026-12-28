import { LIFE, TILE_M, TOPS_SIZE, WALL, cloudLife, packCloudMap, random } from './cloud-map.js';
import { steady } from '../pace/steady.js';
import { workshop } from '../pace/workshop.js';

/**
 * The cloud field on the CPU: the shapes the shader draws, without their billows.
 * Positions are true metres in the air frame (x east, z south, drifting with the
 * wind), heights are metres above the cloud base.
 */
let loading;
export function loadCloudMap() {
  loading ??= new Promise((resolve) => {
    // Without a worker the page builds it itself: a second behind the curtain is better than no sky.
    const alone = () => resolve(packCloudMap());
    if (steady.workshop) { workshop.kind('cloud map', { once: true, open: () => new Worker(new URL('./cloud-map.hand.js', import.meta.url), { type: 'module' }) }).ask('cloud map', 'pack').then(resolve, alone); return; }
    try {
      const worker = new Worker(new URL('./cloud-map.worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }) => {
        worker.terminate();
        resolve(data);
      };
      worker.onerror = alone;
    } catch {
      alone();
    }
  });
  return loading;
}

const wrap = (v) => ((v % TILE_M) + TILE_M) % TILE_M;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/** Metres to add to a distance field so that `cover` (0..1) of the sky is cloud. The table leaves the veils out; over the last hundredths they go too, so nothing is nothing. */
export function coverOffset(table, cover) {
  const x = clamp(cover) * 16, i = Math.min(15, Math.floor(x));
  return table[i] + (table[i + 1] - table[i]) * (x - i) - 1500 * (1 - smooth(0, 0.02, cover));
}

const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Metres inside a cloud `tall` high whose wall leans back with height; the GLSL twin is skyDome. */
function dome(h, d, tall, rim, lean) {
  const up = (tall * clamp(d / rim) ** WALL.bend - h) * lean;
  const side = h < tall ? d - rim * (h / tall) ** 1.667 : -Math.hypot((h - tall) * 0.7, Math.max(0, rim - d));
  const n = Math.hypot(up, side) + 0.001, near = (up * side) / n;
  if (up > 0 && side > 0) return near;
  if (up > 0 || side > 0) return Math.min(up, side);
  const skirt = smooth(0, -70, side) * smooth(-380, -80, d);
  return -(n + (near - n) * skirt);
}

/** How far the base stands above its lowest there (m); the GLSL twin is skyLift. */
export function baseLift(x, z) {
  const a = (x * 2 * Math.PI) / TILE_M, b = (z * 2 * Math.PI) / TILE_M;
  return 105 + 80 * Math.sin(a * 3 + 1.3 + Math.sin(b * 2)) * Math.sin(b * 5 + 0.7) + 45 * Math.sin(a * 21 + 2 * Math.sin(b * 13)) * Math.sin(b * 26 + 2 * Math.sin(a * 17 + 1));
}

/** The way the wind blows at the height of an anvil (x, z), and how wide an anvil spreads against the radius of its tower. */
export const ANVIL = [0.96, 0.28, 3.9];
/** Metres inside a thunderstorm, negative outside; the GLSL twin is skyStorm. */
function insideStorm(cells, x, h, z) {
  let best = -1e5;
  cells.forEach((c, i) => {
    if (c.top <= 700) return;
    const dx = x - c.x, dz = z - c.z, v = clamp(h / c.top), R = c.radius, wide = ANVIL[2] * R, down = dx * ANVIL[0] + dz * ANVIL[1], over = dz * ANVIL[0] - dx * ANVIL[1];
    const t = down - c.top * 0.1 * v, off = Math.hypot(t, over), nx = t / Math.max(off, 1), ny = over / Math.max(off, 1);
    const lump = 0.16 * (nx * nx - ny * ny) * Math.sin(v * 8 + i * 2 + 1) + 0.24 * nx * ny * Math.cos(v * 6 - i);
    let body = Math.min(R * (1.04 - 0.3 * v + 0.55 * smooth(0.66, 0.97, v) + lump) - off, (c.top * 1.03 - h) * 0.7);
    for (const [size, a, b, high] of [[0.8, -1.2, 0.62, 0.62 + 0.05 * i], [0.6, -1.95, -0.3, 0.4], [0.58, 0.25, -1.28, 0.48 - 0.06 * i]]) {
      body = Math.max(body, Math.min(size * R * Math.sqrt(1 - clamp(h / (c.top * high)) ** 2) - Math.hypot(down - a * R, over - b * R), (c.top * high - h) * 0.6));
    }
    const r = Math.hypot((down - wide * 0.42) / wide, over / (wide * 0.62)), top = c.top * (0.975 - 0.03 * r), thick = c.top * 0.19 * Math.max(0, 1 - r) ** 0.85;
    const lid = Math.min((1 - r) * wide * 0.45, Math.min(top - h, h - top + thick) * 0.8), k = Math.max(1400 - Math.abs(body - lid), 0) / 1400;
    best = Math.max(best, Math.max(body, lid) + k * k * 350);
  });
  return best;
}

/** Metres inside the nearest cloud, negative outside. rough: from the nearest texel, for the many questions of an arrival. */
export function insideCloud(map, layer, x, h, z, rough = false) {
  if (h < -70 || h > layer.top) return -1000;
  const n = map.size, px = x - h * layer.leanX, pz = z - h * layer.leanZ;
  const u = (wrap(px) / TILE_M) * n - 0.5, v = (wrap(pz) / TILE_M) * n - 0.5, i = Math.floor(rough ? u + 0.5 : u), j = Math.floor(rough ? v + 0.5 : v);
  const a = (i + n) % n, b = (i + 1) % n, c = ((j + n) % n) * n, e = ((j + 1) % n) * n, fx = rough ? 0 : u - i, fz = rough ? 0 : v - j;
  const at = (f) => (rough ? f[a + c] : (f[a + c] * (1 - fx) + f[b + c] * fx) * (1 - fz) + (f[a + e] * (1 - fx) + f[b + e] * fx) * fz);
  const up = h - baseLift(px, pz), y = Math.max(up, 0), top = at(map.top);
  const life = cloudLife(px, pz, layer.rise), rim = at(map.edge) + layer.cumulus, tall = (Math.min(layer.tall, 2300) * (top + 0.055 * Math.exp(-7 * top)) + Math.max(layer.tall - 2300, 0) * top * top) * (1 + LIFE.high * life);
  let d = dome(y, rim + LIFE.m * life * smooth(-90, 30, rim), tall, WALL.rim * tall + WALL.least, at(map.lean));
  if (layer.cellsTall > 0) {
    const cell = at(map.cells), t = layer.cellsTall * (0.72 + 0.5 * clamp(cell / 700 + 0.5));
    d = Math.max(d, dome(y, cell + layer.cells, t, 0.8 * t + 90, 0.55));
  }
  if (layer.storms) d = Math.max(d, insideStorm(layer.storms, x, y, z));
  return Math.min(d, up * 0.9 + 6);
}

/** How thick the cloud at a place is, 0..1: 1 within its walls, next to nothing in a veil that is left of one. */
export function cloudHere(map, layer, x, h, z) {
  const at = (v) => Math.floor((wrap(v) / TILE_M) * TOPS_SIZE), gone = map.tops[(at(x - h * layer.leanX) + at(z - h * layer.leanZ) * TOPS_SIZE) * 4 + 3] / 255;
  return clamp((insideCloud(map, layer, x, h, z) + 20) / 90) * (1 - 0.8 * smooth(0.4, 0.9, gone));
}

/** How much of the rain falls at a point h metres above the base, 0..1; falls: SkyField.falls(). The GLSL twin is in fall-map.js. */
export function rainAt(map, layer, falls, x, h, z) {
  const under = layer.storms?.some((c) => c.top > 5000 && Math.hypot(x + falls[2] * h - c.x, z + falls[3] * h - c.z) < 0.75 * c.radius);
  if (h > 0 || (falls[0] + falls[1] <= 0 && !under)) return 0;
  if (under) return 1;
  const n = map.size, i = Math.floor((wrap(x + falls[2] * h) / TILE_M) * n), j = Math.floor((wrap(z + falls[3] * h) / TILE_M) * n), k = j * n + i;
  const heap = smooth(0.12, 0.42, map.top[k]) * smooth(-20, 260, map.edge[k] + layer.cumulus) * falls[0];
  return Math.min(1, Math.max(heap, (0.5 + 0.5 * smooth(-60, 320, map.cells[k] + layer.cells)) * falls[1])); // what falls out of a deck drifts: some of it comes down everywhere
}

/**
 * Where to stand under the map on arrival. The report says how much cloud there is, never where, so the
 * arrangement is ours, composed as the player will see it: blue from 25 degrees up, one or two towers that
 * reach into it four kilometres off and more, a full band low over the horizon, nothing close round the eye.
 * h0: the eye's height above the cloud base. Returns an air position. It takes 80 ms, so it can be asked a place at a time (.next()).
 */
const RISE = [3, 7, 12, 18, 25, 33, 43].map((deg) => Math.tan((deg * Math.PI) / 180));
const REACH = Array.from({ length: 10 }, (_, i) => 700 * 1.33 ** i);
export function* arrange(map, layer, h0, heading, seed) {
  const r = random(seed);
  let best = [0, 0], score = -Infinity;
  for (let i = 0; i < 136; i++) {
    const x = r() * TILE_M, z = r() * TILE_M, seen = RISE.map(() => 0);
    const cloud = (w, d, h) => insideCloud(map, layer, x + Math.sin(w) * d, h, z - Math.cos(w) * d, true) > -30;
    for (let a = -8; a <= 8; a++) RISE.forEach((rise, e) => {
      if (REACH.some((d) => cloud(heading + a * 0.13, d, h0 + d * rise))) seen[e] += 1 / 17;
    });
    let over = 0, close = 0;
    for (let a = 0; a < 12; a++) {
      if ([200, 700, 1300, 2000].some((h) => cloud(a * 0.524, a % 2 ? 300 : 500, h))) over += 1 / 12;
      for (const d of [500, 1000, 1600, 2300, 3100]) if ([-700, -350, 0, 350, 700].some((h) => cloud(a * 0.524, d, Math.max(h0, 300) + h))) close += 1 / 60;
    }
    const s = -5 * over - 5 * close - 3 * (seen[5] + seen[6]) - 3 * Math.abs(seen[4] - 0.12) - 2 * Math.abs(seen[3] - 0.25) - Math.abs(seen[1] - 0.75) - 0.5 * Math.abs(seen[2] - 0.5);
    if (s > score) {
      score = s;
      best = [x, z];
    }
    yield;
  }
  return best;
}
