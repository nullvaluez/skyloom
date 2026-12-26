/**
 * The cloud map: where clouds stand and how high, over one tile that repeats.
 * Built once per page in cloud-map.worker.js, read by the shaders (cloud-glsl.js)
 * and by the CPU (field.js), so both know the same clouds.
 *
 * Four numbers a texel, all lengths in metres:
 *   0  distance to a cumulus edge, positive inside
 *   1  distance to the border between two closed cells (stratocumulus)
 *   2  top height, 0..1 of the layer's tallest cloud, with every turret in it
 *   3  how steep its top is there: the way straight up to it, times this, is the way to its nearest wall
 * and how far it dissolves there: 0 grows, 1 is a veil. Its towers grow; downwind, and in its low heaps, it frays out (highestTops, alpha)
 *
 * Real cumulus fields have many small clouds, few large ones, families, rows
 * along the wind and clear lanes. Random dots of one size read as speckle.
 */
export const TILE_M = 47186;
export const MAP_SIZE = 1024;
export const TOPS_SIZE = 256;

const N = MAP_SIZE, WRAP = N - 1, TX = TILE_M / N;
const NEAR = 500; // beyond this the distance to an edge only steers empty steps
const WIND = 0.35; // the way the wind blows over the tile, radians from +x to +z

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const smax = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.max(a, b) + h * h * k * 0.25;
};
export function random(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Smooth value noise with n cells over the tile. */
function valueNoise(n, seed) {
  const r = random(seed);
  const v = Float32Array.from({ length: n * n }, r);
  return (x, z) => {
    x *= n;
    z *= n;
    const i = Math.floor(x), j = Math.floor(z);
    const fx = smooth(0, 1, x - i), fz = smooth(0, 1, z - j);
    const at = (a, b) => v[((a % n) + n) % n + n * (((b % n) + n) % n)];
    return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fz) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fz;
  };
}

/**
 * Discs [x, z, radius, top, age, flat] in metres; a cloud is the union of its
 * discs. A great cloud every seventeen kilometres with a family of lower ones round it, some
 * middling ones, and hundreds of small: that is what an eye knows as a summer sky. Great ones
 * that stood alone on a low sheet were rocks on the horizon. A large cloud
 * is a wide low heap, on it a body half as high as the whole, full to its
 * shoulders, and out of the body swell heads, each its own height, one or two
 * of them towers. Heads that stood on the ground were columns, and a crowd of
 * them that sank with the distance from the middle a pyramid.
 */
function layout() {
  const r = random(4242), between = (a, b) => a + (b - a) * r(), pick = (n) => Math.floor(n * r());
  const wide = valueNoise(4, 301), fine = valueNoise(9, 302);
  // From above one sees how a sky is ordered: streets along the wind, five kilometres apart, over some regions, and clear land between.
  const warm = (x, z) => {
    const u = x / TILE_M, v = z / TILE_M, land = wide(u, v), street = 0.5 + 0.5 * Math.cos(2 * Math.PI * (8 * v - 3 * u) + 5 * (fine(u, v) - 0.5));
    return (0.16 + 0.84 * smooth(0.34, 0.6, land)) * (0.24 + 0.76 * smooth(0.22, 0.78, street));
  };
  const large = [], discs = [];
  const apart = (x, z, d) => large.every(([a, b, w]) => {
    const dx = Math.abs(x - a), dz = Math.abs(z - b);
    return Math.hypot(Math.min(dx, TILE_M - dx), Math.min(dz, TILE_M - dz)) > d + w;
  });
  // Warm ground carries more cloud; large ones keep their distance, small ones may stand anywhere outside them.
  const place = (power, d) => {
    let x = 0, z = 0;
    for (let i = 0; i < 400; i++) {
      x = r() * TILE_M; z = r() * TILE_M;
      if (r() < warm(x, z) ** power && apart(x, z, d)) break;
    }
    return [x, z];
  };
  const along = (x, z, a, b, dir) => [x + a * Math.cos(dir) - b * Math.sin(dir), z + a * Math.sin(dir) + b * Math.cos(dir)];
  const old = (own, dx, dz, reach) => clamp(own + 0.55 * smooth(0.1, 0.85, (dx * Math.cos(WIND) + dz * Math.sin(WIND)) / reach));
  const cloud = (reach, high, { heap, domes, towers, heads, knobs, puffs, at: beside = null }) => {
    const [x, z] = beside ?? place(high > 0.7 ? 0.5 : 1.3, reach * (high > 0.7 ? 3.2 : 0.9)), long = between(1.1, high > 0.7 ? 1.9 : 1.6), dir = WIND + (r() - 0.5) * 0.9, age = 0.45 * r() ** 2;
    large.push([x, z, reach]);
    const add = (n, spread, radius, top, flat) => {
      for (let i = 0; i < n; i++) {
        const q = spread * reach * Math.sqrt(r()), a = r() * 6.283, at = along(x, z, Math.cos(a) * q * long, (Math.sin(a) * q) / long, dir);
        discs.push([...at, reach * between(...radius), high * between(...top), old(age * between(0.5, 1.2) + (flat ? 0.15 : 0), at[0] - x, at[1] - z, reach), flat]);
      }
    };
    add(heap, 0.62, [0.34, 0.55], [0.1, 0.22], true);
    add(domes, 0.55, [0.22, 0.42], [0.2, 0.56], false);
    add(knobs, 0.68, [0.15, 0.29], [0.18, 0.46], false);
    towers.forEach((share, i) => {
      const q = i ? reach * between(0.34, 0.6) : 0.3 * reach, a = r() * 6.283, at = along(x, z, Math.cos(a) * q * long, Math.sin(a) * q, dir);
      discs.push([...at, reach * between(0.31, 0.42) * share ** 0.35, high * share, old(0, at[0] - x, at[1] - z, reach), high < 0.7 && long > 1.3]);
    });
    for (let i = 0, turn = r() * 6.283; i < heads; i++) {
      const q = reach * between(0.16, 0.52), a = turn + i * 2.4 + between(-0.4, 0.4), share = 0.6 - 0.62 * (q / reach) + 0.5 * r(), at = along(x, z, Math.cos(a) * q * long, Math.sin(a) * q, dir);
      discs.push([...at, reach * between(0.14, 0.27) * (1.15 - 0.35 * (q / reach)), high * share, old(0, at[0] - x, at[1] - z, reach), true]);
    }
    for (let i = 0; i < puffs; i++) {
      const q = reach * between(1.15, 2.1), a = r() * 6.283;
      discs.push([...along(x, z, Math.cos(a) * q * long, Math.sin(a) * q, dir), between(60, 60 + 0.16 * reach), between(0.04, 0.1), between(0.3, 0.95), false]);
    }
    return [x, z];
  };
  for (let i = 0; i < 8; i++) {
    const reach = between(1250, 2300), high = between(0.66, 1), [x, z] = cloud(reach, high, { heap: 12, domes: 10, knobs: 14, towers: [1, between(0.64, 0.86), between(0.44, 0.66), between(0.3, 0.5)], heads: 10 + pick(5), puffs: 5 + pick(6) });
    for (let k = 4 + pick(4), turn = r() * 6.283; k > 0; k--) {
      const out = reach * between(0.9, 2.3), a = turn + k * 1.9 + between(-0.4, 0.4);
      cloud(reach * between(0.32, 0.6), high * between(0.24, 0.62), { heap: 5, domes: 4, knobs: 5, towers: [1, between(0.6, 0.9)], heads: 2 + pick(3), puffs: pick(4), at: along(x, z, Math.cos(a) * out * 1.35, Math.sin(a) * out * 0.8, WIND) });
    }
  }
  for (let i = 0; i < 120; i++) {
    const q = r() ** 1.35;
    cloud(480 + 860 * q, 0.15 + 0.3 * q + 0.16 * r(), { heap: 4 + pick(4), domes: 2 + pick(4), knobs: 3 + pick(6), towers: [1, between(0.6, 0.85)].slice(0, 1 + pick(2)), heads: 2 + pick(4), puffs: pick(6) });
  }
  // Small cumulus: single heads and pairs, half of them lined up along the wind.
  const small = (x, z) => {
    const q = r() ** 1.9, reach = 180 + 560 * q, top = 0.02 + 0.17 * q * between(0.5, 1.4), age = r() ** 1.3; // wider than high: flat cakes, not balls; a third of them only a veil
    const cake = age > 0.3; // most of them flat on top, or far off they are one pointed head after the other
    if (age > 0.6) { // what is left of a cloud: a thin sheet, wider than it was
      discs.push([x, z, reach * 1.35, 0.01, age, true], [...along(x, z, between(0.5, 1.4) * reach, between(-0.5, 0.5) * reach, WIND), reach * between(0.5, 1), 0.006, 0.95, true]);
      return;
    }
    discs.push([x, z, reach, top, age, cake]);
    for (let i = pick(3); i > 0; i--) discs.push([...along(x, z, between(-0.9, 0.9) * reach, between(-0.6, 0.6) * reach, WIND), reach * between(0.4, 0.8), top * between(0.5, 0.95), age, cake]);
  };
  for (let i = 0; i < 520; i++) small(...place(1.4, 240));
  for (let i = 0; i < 26; i++) {
    const [x, z] = place(1, 400), dir = WIND + (r() - 0.5) * 0.25, length = between(5000, 15000);
    for (let d = 0; d < length; d += 420 + 1700 * r() * r()) {
      const at = along(x, z, d, between(-1, 1) * between(0, 1) * 700, dir);
      if (apart((at[0] + TILE_M) % TILE_M, (at[1] + TILE_M) % TILE_M, 150)) small(...at);
    }
  }
  return discs;
}

/** [1 2 1] both ways, `times` over, across the tile's seam. */
function blur(f, times) {
  const o = new Float32Array(f.length);
  for (let p = 0; p < times; p++) {
    for (let z = 0; z < N; z++) for (let x = 0, row = z * N; x < N; x++) o[row + x] = (f[row + ((x - 1) & WRAP)] + 2 * f[row + x] + f[row + ((x + 1) & WRAP)]) / 4;
    for (let z = 0; z < N; z++) {
      const up = ((z - 1) & WRAP) * N, down = ((z + 1) & WRAP) * N, row = z * N;
      for (let x = 0; x < N; x++) f[row + x] = (o[up + x] + 2 * o[row + x] + o[down + x]) / 4;
    }
  }
}

/** What stands up narrower than a disc of `r` texels goes: a spire of cloud falls apart into a string of balls. A disc, for a square leaves straight walls. */
function level(f, r) {
  const o = new Float32Array(f.length), disc = [];
  for (let z = -r; z <= r; z++) for (let x = -r; x <= r; x++) if (x * x + z * z <= r * r + r) disc.push([x, z]);
  for (const [from, to, pick] of [[f, o, Math.min], [o, f, Math.max]]) for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    let v = from[z * N + x];
    if (pick === Math.max || v > 0) for (const [a, b] of disc) v = pick(v, from[((z + b) & WRAP) * N + ((x + a) & WRAP)]);
    to[z * N + x] = v;
  }
}

/** Fill the open sky with (a little less than) the distance to the nearest known texel. */
function spread(d) {
  const a = TX * 0.95, b = a * Math.SQRT2;
  for (let round = 0; round < 2; round++) {
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      const up = ((z - 1) & WRAP) * N, row = z * N, l = (x - 1) & WRAP, r = (x + 1) & WRAP, v = Math.max(d[row + l] - a, d[up + x] - a, d[up + l] - b, d[up + r] - b);
      if (v > d[row + x]) d[row + x] = v;
    }
    for (let z = N - 1; z >= 0; z--) for (let x = N - 1; x >= 0; x--) {
      const down = ((z + 1) & WRAP) * N, row = z * N, l = (x - 1) & WRAP, r = (x + 1) & WRAP, v = Math.max(d[row + r] - a, d[down + x] - a, d[down + r] - b, d[down + l] - b);
      if (v > d[row + x]) d[row + x] = v;
    }
  }
}

function closedCells() {
  const n = 24, r = random(99), size = TILE_M / n;
  const seeds = Array.from({ length: n * n }, () => [(r() - 0.5) * 0.95 + 0.5, (r() - 0.5) * 0.95 + 0.5, r()]);
  const bendX = valueNoise(43, 7), bendZ = valueNoise(43, 8), wide = valueNoise(5, 9);
  const out = new Float32Array(N * N);
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const u = x / N, v = z / N, X = (u + 0.5 / N) * n + (bendX(u, v) - 0.5) * 0.5, Z = (v + 0.5 / N) * n + (bendZ(u, v) - 0.5) * 0.5, ix = Math.floor(X), iz = Math.floor(Z);
    let first = 9, second = 9, rise = 0;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const s = seeds[((ix + i + n) % n) + n * ((iz + j + n) % n)], d = Math.hypot(ix + i + s[0] - X, iz + j + s[1] - Z);
      if (d < first) {
        second = first;
        first = d;
        rise = s[2];
      } else if (d < second) second = d;
    }
    // Each cell has a size of its own, but none on the border it shares: a step there would stand as a wall in the sky.
    out[z * N + x] = (second - first) * 0.5 * size - 130 + (rise - 0.5) * 420 * smooth(0, 0.4, second - first) + (wide(u, v) - 0.5) * 520;
  }
  return out;
}

/** offsets[i]: metres to add to a distance field so that i/16 of the sky is covered. gone: veils do not count as cover, they come on top. */
function coverOffsets(f, gone = null) {
  const s = Float32Array.from({ length: (f.length / 4) | 0 }, (_, i) => { const k = i * 4 + (i & 3); return gone && gone[k] > 0.6 ? Math.min(f[k], -NEAR) : f[k]; }).sort();
  return Array.from({ length: 17 }, (_, i) => -s[Math.floor((1 - clamp(i / 16, 0.002, 0.995)) * (s.length - 1))]);
}

export function buildCloudMap() {
  const edge = new Float32Array(N * N).fill(-1e5), top = new Float32Array(N * N), age = new Float32Array(N * N).fill(0.5);
  // Seen from above no cloud is a union of circles: the ground plan is pulled about, by 230 m over a kilometre and by 90 over a third of one.
  const [bendX, bendZ, foldX, foldZ] = [[48, 71], [48, 72], [140, 73], [140, 74]].map((q) => valueNoise(...q));
  const pull = (bend, fold) => Float32Array.from({ length: N * N }, (_, i) => { const u = (i & WRAP) / N, v = Math.floor(i / N) / N; return 460 * (bend(u, v) - 0.5) + 180 * (fold(u, v) - 0.5); });
  const pullX = pull(bendX, foldX), pullZ = pull(bendZ, foldZ);
  for (const [cx, cz, rad, high, old, flat] of layout()) {
    // The distance to the edge peaks like a tent: a small cloud would be a cone. It gets a round head.
    const reach = rad + NEAR + 200, wide = rad * 1.06, round = 1 - smooth(450, 900, rad);
    for (let z = Math.floor((cz - reach) / TX); z <= Math.ceil((cz + reach) / TX); z++) for (let x = Math.floor((cx - reach) / TX); x <= Math.ceil((cx + reach) / TX); x++) {
      const k = (x & WRAP) + N * (z & WRAP), q = Math.hypot((x + 0.5) * TX + pullX[k] - cx, (z + 0.5) * TX + pullZ[k] - cz), d = rad - q - (q < rad ? (round * (rad - q) ** 2) / (2 * rad) : 0);
      if (d < -NEAR) continue;
      if (d > edge[k]) age[k] = old;
      if (d > edge[k] - 120) edge[k] = smax(edge[k], d, 120);
      if (q < wide) {
        const e = (q / wide) ** 2;
        top[k] = smax(top[k], high * (flat ? Math.sqrt(1 - e * e) : (1 - e) ** 0.44), 0.045);
      }
    }
  }
  spread(edge);
  level(top, 4);
  blur(edge, 3);
  blur(top, 6); // a steep wall must be several texels wide, or their edges stand in it as upright lines
  blur(age, 6);
  const cells = closedCells(), offsets = { cumulus: coverOffsets(edge, age), cells: coverOffsets(cells) };
  return { edge, cells, top, age, lean: leaning(edge, top, offsets.cumulus[3]), offsets };
}

/** What cloud-glsl.js makes of the two: the height of the top (m) over a place `d` metres inside. */
export const WALL = { rim: 0.21, least: 70, bend: 0.6 };
/**
 * Every cloud lives: its outline and its heads grow for a minute and shrink for the next, one side while the other does not,
 * and a small one is gone and comes again. rise: how fast the billows climb (m/s), the clock of it all; m: how far the outline goes,
 * turns: how often in the time the billows need to climb through a whole tile, waves: of its phase over the land, two and two.
 */
export const LIFE = { rise: 2.6, m: 60, high: 0.1, turns: 172, waves: [17, 9, 19, 11] };
/** -1..1 at a place of the map (m), `rise` metres after the start. The GLSL twin is skyLife. */
export function cloudLife(x, z, rise = 0) {
  const k = (2 * Math.PI) / TILE_M, [a, b, c, d] = LIFE.waves, u = x * k, v = z * k;
  return Math.sin(2.4 * (Math.sin(u * a + Math.sin(v * b)) + Math.sin(v * c + Math.sin(u * d))) + rise * k * LIFE.turns);
}
function leaning(edge, top, offset) {
  const high = Float32Array.from(top, (t, i) => {
    const tall = 2300 * (t + 0.055 * Math.exp(-7 * t));
    return edge[i] + offset > -60 ? tall * clamp((edge[i] + offset) / (WALL.rim * tall + WALL.least), 0.1) ** WALL.bend : 0;
  });
  blur(high, 2);
  const lean = Float32Array.from(high, (_, i) => {
    const x = i & WRAP, row = i - x, z = row / N, dx = high[row + ((x + 1) & WRAP)] - high[row + ((x - 1) & WRAP)], dz = high[((z + 1) & WRAP) * N + x] - high[((z - 1) & WRAP) * N + x];
    return clamp(1 / Math.hypot(1, dx / (2 * TX), dz / (2 * TX)), 0.2, 0.8);
  });
  blur(lean, 1);
  return lean;
}

/**
 * The highest top within 700, 2,500 and 5,500 metres of each place, as bytes of 1.2: how far a ray may leap there. The distance to
 * the nearest edge alone does not tell whether what stands there is a scrap or a tower. And how far the cloud dissolves there.
 */
function highestTops(top, age) {
  const S = TOPS_SIZE, c = N / S, out = new Uint8Array(S * S * 4);
  let f = new Float32Array(S * S);
  for (let i = 0; i < N * N; i++) {
    const k = Math.floor(i / N / c) * S + Math.floor((i % N) / c);
    f[k] = Math.max(f[k], top[i]);
  }
  const widen = (from, r) => [[1, 0], [0, 1]].reduce((g, [dx, dz]) => Float32Array.from(g, (_, i) => {
    const x = i % S, z = Math.floor(i / S);
    let most = 0;
    for (let q = -r; q <= r; q++) most = Math.max(most, g[((z + q * dz + S) % S) * S + ((x + q * dx + S) % S)]);
    return most;
  }), from);
  [4, 10, 16].forEach((r, channel) => {
    f = widen(f, r);
    for (let i = 0; i < S * S; i++) out[i * 4 + channel] = Math.min(255, Math.ceil((f[i] / 1.2) * 255));
  });
  for (let i = 0; i < S * S; i++) { // the mean of the texels it covers, so that the picture between them is soft
    let sum = 0;
    for (let q = 0; q < c * c; q++) sum += age[(Math.floor(i / S) * c + Math.floor(q / c)) * N + (i % S) * c + (q % c)];
    out[i * 4 + 3] = Math.round((sum / (c * c)) * 255);
  }
  return out;
}

const f32 = new Float32Array(1);
const u32 = new Uint32Array(f32.buffer);
function half(v) {
  f32[0] = v;
  const x = u32[0], sign = (x >>> 16) & 0x8000, e = ((x >>> 23) & 255) - 112;
  if (e <= 0) return sign;
  return e > 30 ? sign | 0x7bff : sign | (e << 10) | ((x >>> 13) & 1023);
}

/** The map as the texture holds it (half floats), and at half the size for the CPU, which asks for single points only. */
export function packCloudMap() {
  const { edge, cells, top, age, lean, offsets } = buildCloudMap(), M = N / 2;
  const texels = new Uint16Array(N * N * 4);
  for (let i = 0; i < N * N; i++) [edge, cells, top, lean].forEach((f, c) => { texels[i * 4 + c] = half(f[i]); });
  const small = (f) => Float32Array.from({ length: M * M }, (_, i) => {
    const k = Math.floor(i / M) * 2 * N + (i % M) * 2;
    return (f[k] + f[k + 1] + f[k + N] + f[k + N + 1]) / 4;
  });
  return { texels, cpu: { size: M, edge: small(edge), cells: small(cells), top: small(top), lean: small(lean), tops: highestTops(top, age), offsets } };
}
