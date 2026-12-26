import { factsOf, placeOf } from '../atlas/index.js';
import { EARTH } from '../atlas/earth.js';

/**
 * What lies under the clouds, for their bases: they are lit from below as much as from above. Over snow a base is nearly
 * as bright as the sky, over the sea it is dark and blue, over sand it is warm. Asked of the terrain a point at a time.
 */
const LAND = [0.085, 0.1, 0.105], SEA = [0.03, 0.045, 0.062], SNOW = [0.6, 0.64, 0.68], SAND = [0.3, 0.24, 0.17];
const RINGS = [[4000, 5], [11000, 8], [20000, 11]], POINTS = RINGS.flatMap(([m, n]) => Array.from({ length: n }, (_, i) => [m * Math.cos((2 * Math.PI * (i + m / 9000)) / n), m * Math.sin((2 * Math.PI * (i + m / 9000)) / n)]));
const R = 6378137, DEG = 180 / Math.PI, EASE_S = 6;

export class Below {
  constructor() { this.albedo = [...LAND]; this.wet = new Float32Array(POINTS.length).fill(NaN); this.next = 0; this.at = [NaN, NaN]; this.sand = this.arid = 0; } // arid: 1 where the land has no water to make mist of (living-ground.js)

  /** engine: the terrain; x, z: absolute scene place; k: scene units a metre; snow: how much of the open land lies under it, 0..1. Returns what the land sends back of the light, by colour. */
  update(engine, x, z, k, snow, covered, dt) {
    if (!(Math.hypot(x - this.at[0], z - this.at[1]) < 60000 * k)) { this.wet.fill(NaN); this.at = [x, z]; this.sand = this.dry(x, z); }
    for (let asks = covered ? POINTS.length : 1; engine?.getGroundAt && asks > 0; asks--) {
      const i = this.next, [dx, dz] = POINTS[i], elev = engine.getGroundAt(((x + dx * k) * DEG) / R, (2 * Math.atan(Math.exp(-(z + dz * k) / R)) - Math.PI / 2) * DEG)?.elev;
      this.next = (i + 1) % POINTS.length; if (this.next === 0) this.sand = this.dry(x, z);
      if (Number.isFinite(elev)) this.wet[i] = elev <= 0.3 ? 1 : 0;
    }
    let sea = 0, n = 0; for (const v of this.wet) if (v === v) { sea += v; n++; }
    sea = n ? sea / n : 0; const ease = covered ? 1 : 1 - Math.exp(-dt / EASE_S), white = 0.75 * snow;
    for (let i = 0; i < 3; i++) { const land = LAND[i] + (SAND[i] - LAND[i]) * this.sand, dry = land + (SNOW[i] - land) * white; this.albedo[i] += (dry + (SEA[i] - dry) * sea - this.albedo[i]) * ease; }
    return this.albedo;
  }

  /** How much of the land is bare and pale: the atlas knows where it hardly ever rains or snows. */
  dry(x, z) {
    const place = placeOf((2 * Math.atan(Math.exp(-z / R)) - Math.PI / 2) * DEG, (x * DEG) / R); this.arid = place?.climate === 'desert' ? 1 : 0; if (!this.arid) return 0;
    return 0.8 * (1 - (factsOf(EARTH, place).grass ?? 0));
  }
}
