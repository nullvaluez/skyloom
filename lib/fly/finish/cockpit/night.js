import { Vector3 } from 'three';
import { getTrueScaleK } from '../../true-scale.js';
import { massAt } from '../image/town.js';
import { skyToCabin } from './attitude.js';

/**
 * What lights a cabin after dark: its own lamps, each aircraft in its colours, and the city outside. Linear colours,
 * strongest channel about 1. ink: legends lit from behind. lamp: floodlights and what the legends throw on their plates.
 * dial: what the painted faces of round instruments are lit by; none: the ink, half way to white.
 * flood, legend: how strong, 1 as in a fighter whose crew looks outside. A deck keeps more light than a fighter, and has
 * dome: a soft lamp overhead, so that one sees seat, pedestal and hands. A file of the second edition may bring a colour
 * for its legends; what stands here counts before it.
 */
const AQUA = { ink: [0.42, 1, 0.74], lamp: [0.40, 0.92, 0.80] }; // night-vision green: no red in it, and the city outside is all red and gold
const RED = { ink: [1, 0.17, 0.05], lamp: [1, 0.13, 0.045], dial: [1, 0.20, 0.07], flood: 1.25 };
const WARM = { ink: [1, 0.66, 0.34], lamp: [1, 0.70, 0.42], flood: 1.2, dome: 0.26, legend: 0.85 };
export const LAMPS = {
  vector: AQUA, grey: AQUA,
  bane: { ink: [1, 0.62, 0.24], lamp: [1, 0.54, 0.20], dome: 0.12 }, shrike: { ink: [0.40, 0.90, 1], lamp: [0.23, 0.83, 1], flood: 0.8 },
  f35: { ink: [0.62, 0.92, 1], lamp: [0.45, 0.78, 1], flood: 0.7 },
  talon: RED, dart: RED,
  umbra: { ink: [0.30, 1, 0.46], lamp: [0.26, 0.86, 0.44], dome: 0.10 },
  c17: { ink: [0.55, 1, 0.62], lamp: [0.55, 0.95, 0.70], dome: 0.16 },
  stratoliner: WARM, leviathan: WARM,
  meridian: { ink: [0.92, 0.95, 1], lamp: [0.95, 0.80, 0.62], flood: 1.1, dome: 0.26, legend: 0.85 },
  concorde: { ink: [1, 0.74, 0.44], lamp: [1, 0.52, 0.26], flood: 1.3, dome: 0.32, legend: 0.9 },
  skylark: { ink: [1, 0.72, 0.44], lamp: [1, 0.42, 0.20], flood: 0.9, dome: 0.10 },
  mustang: { ink: [0.70, 1, 0.42], lamp: [1, 0.50, 0.20], flood: 0.9 }, // radium paint and two orange lamps
  whisper: { ink: [1, 0.22, 0.08], lamp: [1, 0.20, 0.07], flood: 0.35 }, // a torch with a red filter
};

/** A second edition (`talon2`) keeps the row of the first until it has one of its own. */
export const rowOf = (table, name) => table[name] ?? table[name.replace(/2$/, '')];

/** The colour of a painted dial by day and by night, for pages that are squared on the glass. */
export function dialLight(out, { ink, dial }, night) { for (let i = 0; i < 3; i++) out[i] = 1 + (Math.sqrt(dial?.[i] ?? 0.5 + 0.5 * ink[i]) - 1) * night; return out; }

const SECTORS = 8;
const STEEP = { up: -Math.sin(40 * (Math.PI / 180)), share: 0.33 }, FLAT = { up: -Math.sin(9 * (Math.PI / 180)), share: 0.17 }; // two bands under the horizon: where their middle lies, and how much of the whole sphere each holds
const HAZE = { up: Math.sin(8 * (Math.PI / 180)), share: 0.14, dim: 0.38 }; // the lit air over a town, just above the horizon: what still comes in over the sill in level flight
const from = new Vector3();
const EVEN = 0.10; // what a dark land sends up, beside a town's 1

/** The town round the aircraft, in eight directions and two bands of depth: one direction a frame, followed within half a second. */
export class CityRing {
  constructor() { this.next = 0; this.steep = new Float32Array(SECTORS); this.flat = new Float32Array(SECTORS); this.want = new Float32Array(SECTORS * 2); }
  /** How much town lies r metres off in the direction (e, n), 0..1. */
  town(at, e, n, r) { const k = getTrueScaleK(); return 1 - Math.exp(-massAt(at.x + e * r * k, at.z - n * r * k) / 9); }
  step(runtime, dt) {
    const pos = runtime.flight?.pos, anchor = runtime.origin?.anchor;
    if (pos && anchor) {
      const i = this.next, a = (i / SECTORS) * 2 * Math.PI, e = Math.sin(a), n = Math.cos(a), h = Math.max(120, runtime.flightState?.agl ?? 500);
      from.set(pos.x - anchor.x, 0, pos.z - anchor.z);
      this.want[i] = 0.5 * (this.town(from, e, n, 0.8 * h) + this.town(from, e, n, 1.6 * h));
      this.want[i + SECTORS] = 0.5 * (this.town(from, e, n, 3.5 * h) + this.town(from, e, n, 8 * h));
      this.next = (i + 1) % SECTORS;
    }
    const k = 1 - Math.exp(-dt / 0.45);
    for (let i = 0; i < SECTORS; i++) { this.steep[i] += (this.want[i] - this.steep[i]) * k; this.flat[i] += (this.want[i + SECTORS] - this.flat[i]) * k; }
  }
  /** Adds the light from under the horizon to a cabin's sky (L0, Lx, Ly, Lz). ground: its mean radiance, three numbers. */
  into(light, ground, body, gain) {
    let mean = 0;
    for (let i = 0; i < SECTORS; i++) mean += (2 * this.steep[i] + this.flat[i]) / (3 * SECTORS);
    for (let j = 0; j < 3 * SECTORS; j++) {
      const i = j % SECTORS, band = j < SECTORS ? STEEP : j < 2 * SECTORS ? FLAT : HAZE, b = j < SECTORS ? this.steep[i] : (band.dim ?? 1) * this.flat[i], a = (i / SECTORS) * 2 * Math.PI, side = Math.sqrt(1 - band.up * band.up);
      const w = (gain * (band.share / SECTORS) * (b + EVEN)) / (mean + EVEN);
      skyToCabin(from, from.set(Math.sin(a) * side, band.up, -Math.cos(a) * side), body);
      for (let c = 0; c < 3; c++) {
        const k = 'xyz'[c], L = w * ground[c];
        light.L0[k] += L; light.Lx[k] += 3 * L * from.x; light.Ly[k] += 3 * L * from.y; light.Lz[k] += 3 * L * from.z;
      }
    }
  }
}
