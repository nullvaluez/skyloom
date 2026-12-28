import { clamp, mix, smooth } from '../calc.js';

/**
 * The wind where one stands: the one that is reported, thinner between houses and trees, in gusts that come every few seconds and run over the place
 * with it. Blades, twigs, leaves on the road and the sounds of them all ask here, so a gust one hears is the gust one sees. Pure.
 */
const cell = (n, seed) => { const x = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453; return x - Math.floor(x); };
const wave = (t, seed) => { const i = Math.floor(t), f = t - i, s = f * f * f * (f * (6 * f - 15) + 10); return mix(cell(i, seed), cell(i + 1, seed), s); };
/** 0 (a lull) to 1 (the height of a gust), .4 on average: slow swells with quicker ones in them; the harder it blows, the faster they come. */
export const gustAt = (t, speed) => { const pace = 0.75 + 0.05 * speed, a = wave((t * pace) / 7.5, 1), b = wave((t * pace) / 2.7, 2), c = wave((t * pace) / 1.1, 3); return clamp(1.9 * (0.58 * a + 0.3 * b + 0.12 * c) - 0.55, 0, 1); };

export const createWind = () => ({ x: 0, z: 0, speed: 0, mean: 0, gust: 0, dir: { x: 1, z: 0 }, flat: [0, 0] });
/** One picture on. from: { x, z } m/s as reported, 10 m over open land; shelter 0..1: houses and trees round one; t: s, the clock the plants go by. */
export function stepWind(w, from, shelter, t, dt) {
  const mean = Math.hypot(from.x, from.z) * mix(0.82, 0.5, clamp(shelter, 0, 1)), k = 1 - Math.exp(-dt / 2), way = Math.atan2(from.x, from.z) + 0.35 * (wave(t / 9, 4) - 0.5) * smooth(0.5, 3, mean);
  w.mean += (mean - w.mean) * (w.mean ? k : 1); w.gust = gustAt(t, w.mean); w.speed = w.mean * (0.5 + 1.25 * w.gust);
  w.dir.x = Math.sin(way); w.dir.z = Math.cos(way); w.x = w.flat[0] = w.dir.x * w.speed; w.z = w.flat[1] = w.dir.z * w.speed;
  return w;
}
/** How far a crown gives, against the sway it has in the pictures from the air: almost still in a calm, twice in a stiff wind. */
export const swayOf = (speed) => 0.12 + 1.9 * smooth(0, 13, speed);
