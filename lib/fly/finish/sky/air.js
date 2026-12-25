import { cloudHere, insideCloud, rainAt } from './field.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const TOWARD_SUN = [60, 180, 380, 700, 1150, 1800, 2700, 4000]; // m along the ray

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
  air.sunEye = ease(air.sunEye, Math.max(0.06, Math.exp(-0.019 * cloud)), 0.25);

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
