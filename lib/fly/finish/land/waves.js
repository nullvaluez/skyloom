/**
 * The sea as a sum of real waves, without three.js so that Node can check it.
 *
 * Three square tiles, each repeating every `periodM`, hold 96 waves apiece.
 * Every wave fits its tile a whole number of times, so tiles join and the
 * floating origin's 4,096 m phase never shows. Wind changes how high a wave
 * is, never where it lies: a turning wind cannot make the pattern jump.
 */
export const G = 9.81, WAVES = 96;
export const CASCADES = [
  { periodM: 1024, from: 20, to: 420 },
  { periodM: 128, from: 2.5, to: 20 },
  { periodM: 16, from: 0.32, to: 2.5 },
];
/** Octaves of wavelength between the longest wind wave and the capillaries: each carries the same share of the slope (Phillips). */
const OCTAVES = 11;

function random(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** The waves of one tile: { kx, kz } in radians a metre, w in radians a second, phase, octaves it stands for. */
function lattice({ periodM, from, to }, seed) {
  const rnd = random(seed), out = [], step = (2 * Math.PI) / periodM, span = Math.log2(to / from), seen = new Set();
  for (let i = 0; i < WAVES; i++) {
    // Lengths and headings by the golden ratio: even in both, regular in neither.
    for (let tries = 0; tries < 40; tries++) {
      const length = from * 2 ** (span * ((i + 0.15 + 0.7 * rnd()) / WAVES)), heading = 2 * Math.PI * ((i * 0.6180339887 + rnd() * 0.04) % 1), k = (2 * Math.PI) / length;
      const m = Math.round((k * Math.cos(heading)) / step), n = Math.round((k * Math.sin(heading)) / step), key = `${m},${n}`;
      if ((!m && !n) || seen.has(key)) continue;
      seen.add(key);
      const kx = m * step, kz = n * step, kk = Math.hypot(kx, kz);
      out.push({ kx, kz, k: kk, w: Math.sqrt(G * kk * (1 + (kk / 370) ** 2)), phase: rnd() * 2 * Math.PI, octaves: span / WAVES });
      break;
    }
  }
  return out;
}
export const LATTICE = CASCADES.map((c, i) => lattice(c, 4711 + i * 97));

/** Cox and Munk (1954): mean square slope of a sea under this wind. */
export const slopeVariance = (u) => 0.003 + 0.00512 * Math.min(30, Math.max(0, u));
/** Length of the highest waves of a full sea under this wind (m). */
export const peakLength = (u) => (2 * Math.PI * u * u) / (G * 0.774);

/**
 * Amplitude of every wave (m) for a wind (m/s, toward x east, z south), as
 * [Float32Array x 3]. The first tile carries the ocean's swell as well: it has
 * come from far off, so it does not ask the local wind.
 */
export function amplitudes(windX, windZ, out = LATTICE.map(() => new Float32Array(WAVES))) {
  const u = Math.max(0.6, Math.hypot(windX, windZ)), ax = windX / u, az = windZ / u, peak = (2 * Math.PI) / peakLength(u), each = slopeVariance(u) / OCTAVES;
  LATTICE.forEach((waves, c) => {
    // Shares of the headings, so that each tile keeps its variance however few waves point downwind.
    let sum = 0; const weight = waves.map((w) => {
      const along = (w.kx * ax + w.kz * az) / w.k, near = Math.min(1, peak / w.k), s = 2 + 6 * near;
      const v = 0.04 * (1 - near) + (Math.max(0, 1 + along) / 2) ** s; // dead against the wind the rounding goes below 0
      sum += v; return v;
    });
    waves.forEach((w, i) => {
      const energy = Math.exp(-1.25 * (peak / w.k) ** 2), slope2 = each * w.octaves * WAVES * (weight[i] / sum) * energy;
      let a = Math.sqrt(2 * slope2) / w.k;
      if (c === 0) { // swell from a storm far away, 35 degrees off the wind, 70 to 170 m long
        const length = (2 * Math.PI) / w.k, sx = 0.82 * ax - 0.57 * az, sz = 0.57 * ax + 0.82 * az, along = (w.kx * sx + w.kz * sz) / w.k;
        if (along > 0) a = Math.hypot(a, 0.34 * along ** 14 * Math.exp(-(((length - 115) / 45) ** 2)));
      }
      out[c][i] = a;
    });
  });
  return out;
}

/** Phase of every wave at a time, small enough for a shader's 32 bits. */
export function phases(seconds, out = LATTICE.map(() => new Float32Array(WAVES))) {
  LATTICE.forEach((waves, c) => waves.forEach((w, i) => { out[c][i] = (w.phase - w.w * seconds) % (2 * Math.PI); }));
  return out;
}

/** Share of the sea that is white (Monahan and O'Muircheartaigh 1980). */
export const whitecaps = (u) => Math.min(0.25, 3.84e-6 * Math.max(0, u) ** 3.41) * Math.min(1, Math.max(0, (u - 3.5) / 5)); // none in a light breeze
/** Standard deviations a crest must stand out for a share p of the sea to break (Abramowitz and Stegun 26.2.23). */
export function breaking(p) {
  const t = Math.sqrt(-2 * Math.log(Math.min(0.5, Math.max(1e-9, p))));
  return t - (2.515517 + 0.802853 * t + 0.010328 * t * t) / (1 + 1.432788 * t + 0.189269 * t * t + 0.001308 * t * t * t);
}

/** Height and slope of the drawn long waves at a point (metres, modulo 4,096), for whoever floats or skims there. */
export function surfaceAt(x, z, amp, phase, gains, out) {
  out.height = out.dx = out.dz = out.velocity = 0;
  for (let c = 0; c < 2; c++) for (let i = 0; i < WAVES; i++) {
    const a = amp[c][i] * gains[c]; if (a < 0.004) continue;
    const w = LATTICE[c][i], p = w.kx * x + w.kz * z + phase[c][i], s = Math.sin(p);
    out.height += a * Math.cos(p); out.dx -= a * w.kx * s; out.dz -= a * w.kz * s; out.velocity += a * w.w * s;
  }
  return out;
}

/** How grown the sea is after `fetchM` of open water, 0 to 1 of a full sea's height (JONSWAP). */
export const grown = (fetchM, u) => Math.min(1, (0.0016 * Math.sqrt(G * Math.max(0, fetchM))) / Math.max(1, u) / 0.243);
