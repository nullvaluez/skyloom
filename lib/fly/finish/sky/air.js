import { readReducedMotion } from '../../immersive.js';
import { cloudHere, insideCloud, rainAt } from './field.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const GREY = [0.97, 1, 1.06]; // the light inside a cloud, a breath of blue in it
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const TOWARD_SUN = [60, 180, 380, 700, 1150, 1800, 2700, 4000]; // m along the ray
const OVERHEAD = [40, 120, 260, 480, 800];
const RAG_M = 64; // the holes at a cloud's rim: at three hundred knots the sun comes and goes through them twice a second
const RUN_S = 0.24; // light takes so long from the nose to the tail: longer than in truth, or nobody sees it run

const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
/** Smooth noise 0..1, one cell to a unit. */
function rag(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j), w = smooth(0, 1, z - k);
  let sum = 0;
  for (let n = 0; n < 8; n++) sum += hash(i + (n & 1), j + ((n >> 1) & 1), k + (n >> 2)) * (n & 1 ? u : 1 - u) * (n & 2 ? v : 1 - v) * (n & 4 ? w : 1 - w);
  return sum;
}

const PAST = 48, past = new Float32Array(PAST).fill(1), ages = new Float32Array(PAST).fill(9);
let at = 0;
/** Eight looks back over RUN_S seconds into `run`, newest first. */
function runOver(run, value, dt) {
  if (dt <= 0) return;
  for (let i = 0; i < PAST; i++) ages[i] += dt;
  at = (at + 1) % PAST; past[at] = value; ages[at] = 0;
  for (let i = 0, n = 0; i < run.length; i++) {
    const t = (i * RUN_S) / (run.length - 1);
    while (n < PAST - 2 && ages[(at - n - 1 + PAST) % PAST] < t) n++;
    const a = (at - n + PAST) % PAST, b = (at - n - 1 + PAST) % PAST, f = clamp((t - ages[a]) / Math.max(1e-4, ages[b] - ages[a]));
    run[i] = past[a] + (past[b] - past[a]) * f;
  }
}

/** What light is left inside a cloud with so many metres of it toward the sun and overhead: read out of the drawn picture (sky-pass.js) and laid as a curve. */
function innerLight(field, toSun, over) {
  const { sunBase, sunTop, dome, inner, layer } = field, high = clamp(0.4 * layer.tall / Math.max(1, layer.top)), sun = sunBase.map((v, i) => mix(v, sunTop[i], high));
  const l = lum(sun), left = 0.47 * Math.exp(-toSun / 95) + 0.05 * Math.exp(-toSun / 1500), d = lum(dome) * (0.1 + 0.4 * Math.exp(-over / 260)), gold = 0.5 * Math.exp(-toSun / 160);
  for (let i = 0; i < 3; i++) inner[i] = left * mix(l * GREY[i], sun[i], gold) + d * GREY[i];
}

/**
 * The air the aircraft flies in, from the clouds as they are drawn: runtime.sky.air (names in state.js).
 * Everything eases, so that nobody who flies or sounds by it meets a step.
 */
export function updateAir(air, field, wx, pos, groundM, dt) {
  const [x, z] = field.airOf(pos.x, pos.z), h = pos.y - field.base, { map, layer, key, day } = field;
  const inside = (dx, dh, dz) => (map ? insideCloud(map, layer, x + dx, h + dh, z + dz) : -1000);
  const deep = inside(0, 0, 0), here = map ? cloudHere(map, layer, x, h, z) : 0, ease = (from, to, sec) => from + (to - from) * (1 - Math.exp(-dt / sec));
  air.inCloud = ease(air.inCloud, here, 0.17);
  field.close = clamp((deep + 210) / 90); // 0 in clear air, 1 within 120 m of cloud: shreds may stream past

  // Direct sun: metres of cloud toward it, thinned as in the shadow the pass draws.
  let cloud = 0;
  if (key[1] > 0.02) TOWARD_SUN.forEach((d, i) => { if (inside(key[0] * d, key[1] * d, key[2] * d) > 0) cloud += (d - (TOWARD_SUN[i - 1] ?? 0)); });
  // Near its rim a cloud is torn: the sun flickers through before it is back.
  const near = field.close > 0, torn = near && cloud > 0 && !readReducedMotion() ? 0.25 + 1.5 * rag(x / RAG_M, h / RAG_M, z / RAG_M) : 1;
  air.sunEye = ease(air.sunEye, Math.max(0.06, Math.exp(-0.019 * cloud * torn)), near ? 0.1 : 0.25);
  runOver(field.run, air.sunEye, dt);
  if (near) innerLight(field, cloud, OVERHEAD.reduce((sum, d, i) => sum + (inside(0, d, 0) > 0 ? d - (OVERHEAD[i - 1] ?? 0) : 0), 0));

  // Cumulus stands on rising air: strongest just below its base and in its core, by day. Between clouds air sinks a little.
  const above = clamp((inside(0, h < 200 ? 300 - h : 0, 0) + 40) / 160), lift = above * day * (h < 0 ? smooth(-field.base + groundM, -100, h) : 1.6 * (1 - smooth(0.6, 1.1, h / layer.tall)));
  air.updraftMps = ease(air.updraftMps, 3.4 * lift - 0.5 * day * (1 - above) * smooth(layer.top, 0, h), 1.5);
  const wind = Math.hypot(wx?.windX ?? 5, wx?.windZ ?? 0), agl = Math.max(0, pos.y - groundM);
  air.turb = ease(air.turb, clamp(0.04 + 0.3 * lift + 0.5 * here + 0.018 * wind * Math.exp(-agl / 250)), 1);

  // Humidity climbs to saturation at the cloud base and drops above the layer; high up it comes in regions.
  const depth = Math.max(300, field.base - groundM), dry = clamp(1 - 0.047 * (depth / 125), 0.15, 0.95), high = 0.42 + 0.3 * Math.sin(x / 41000 + 1) * Math.sin(z / 53000);
  const outside = h < 0 ? dry + (0.97 - dry) * clamp(1 + h / depth) ** 1.3 : 0.97 + (high - 0.97) * smooth(0, 1800, h);
  air.humid = ease(air.humid, outside + (1 - outside) * here, 0.6);
  air.tempC = Math.max(-56.5, (wx?.tempC ?? 15 - 0.0065 * groundM) - 0.0065 * (pos.y - groundM));

  // It falls under the dark bases that shed it, not everywhere.
  const falls = map ? ease(field.falling, rainAt(map, layer, field.falls(), x, h, z), 0.6) : 0, snows = field.snow > field.rain;
  field.falling = falls;
  air.rain = snows ? 0 : falls;
  air.snow = snows ? falls : 0;
  air.moisture = Math.max(air.inCloud, air.rain);
}
