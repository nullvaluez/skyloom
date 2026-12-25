import { smooth } from '../core.js';

/**
 * What the director's cameras find behind the aircraft. A long lens against open sea or bare haze shows nothing at
 * all, so a shot is worth taking only where the picture holds land, a cloud, sun on water or the horizon. One look
 * round a place serves every shot planned within the next kilometre.
 */
const WAYS = 20;
const REACH = [1200, 3000, 7000, 16000]; // m
const SLOPES = [0.07, 0.26]; // up into the sky, where clouds are looked for
const SERVES = 1000; // m
const KEPT = 12;

export class Backdrop {
  constructor(around) {
    this.around = around;
    this.looks = [];
  }
  /** Look round a scene point at the height y. A generator: one question to the ground a step, the clouds beside it. */
  * survey({ x, y, z }, k, sky) {
    const known = this.looks.find((l) => Math.hypot(l.x - x, l.z - z) < SERVES * k && Math.abs(l.y - y) < 600);
    if (known) return known;
    const { around } = this;
    const spot = (px, pz, far) => {
      const h = around.groundAt(px, pz);
      return { far, h, kind: around.kindAt(px, pz, h) };
    };
    const look = { x, y, z, here: spot(x, z, 0), ways: [] };
    for (let i = 0; i < WAYS; i++) {
      const a = (2 * Math.PI * i) / WAYS;
      const way = { land: [], cloud: [0, 0] };
      for (const far of REACH) {
        const px = x + Math.sin(a) * far * k;
        const pz = z - Math.cos(a) * far * k;
        way.land.push(spot(px, pz, far));
        if (sky?.cloudAt && far > 2000 && far < 9000) SLOPES.forEach((slope, j) => { way.cloud[j] = Math.max(way.cloud[j], sky.cloudAt(px, y + slope * far, pz)); });
        yield;
      }
      look.ways.push(way);
    }
    this.looks = [look, ...this.looks.slice(0, KEPT - 1)];
    return look;
  }
}

/** What one line of the picture meets, 0 nothing to 1: from the height y toward (dx, dz), falling or climbing by slope. */
function meets(look, w, y, dx, dz, slope) {
  const way = look.ways[Math.round((Math.atan2(dx, -dz) / (2 * Math.PI) + 1) * WAYS) % WAYS];
  const air = 11000 - 4500 * w.low; // m until the haze has half of it, less into a low sun
  let last = look.here;
  for (const spot of way.land) {
    const { far, h } = spot;
    if (h == null) break;
    if (y + slope * far > h) {
      last = spot;
      continue;
    }
    // It comes down somewhere between two places we know: what is there is as at the closer one.
    const off = slope < -0.01 ? Math.min(far, (y - h) / -slope) : far;
    const on = off < Math.sqrt(Math.max(200, last.far) * far) ? last.kind : spot.kind;
    const clear = Math.exp((-0.7 * off) / air);
    if (on === 'city') return 0.15 + 0.85 * clear;
    if (on === 'land') return (0.1 + (slope > -0.02 ? 0.9 : 0.65) * clear) * (1 - 0.6 * w.dark); // a ridge as high as the eye is the best there is
    // Open water is a wall, but for the sun on it.
    const { x, y: up, z } = w.sun;
    const toSun = (dx * x + dz * z) / Math.max(1e-3, Math.hypot(x, z));
    return 0.06 + 0.75 * smooth(0.88, 0.98, toSun) * smooth(0.5, 0.2, up) * smooth(-0.03, 0.03, up);
  }
  if (slope < -0.004) return 0.08; // farther off than anybody sees
  return 0.1 + 0.8 * way.cloud[slope > 0.16 ? 1 : 0] * smooth(0.6, 0.35, slope);
}

/** 0 a wall of sea or haze, about 0.4 a bare horizon, 1 a picture. fwd: where the camera looks, half: the tangent of half its lens. */
export function backdropOf(look, w, y, fwd, half) {
  const flat = Math.max(1e-3, Math.hypot(fwd.x, fwd.z));
  const pitch = Math.atan2(fwd.y, flat);
  let sum = Math.abs(Math.tan(pitch)) < 0.92 * half ? 0.3 : 0;
  for (const [v, share] of [[-0.6, 0.3], [0, 0.4], [0.6, 0.3]]) {
    const angle = Math.max(-1.5, Math.min(1.5, pitch + Math.atan(v * half)));
    sum += share * meets(look, w, y, fwd.x / flat, fwd.z / flat, Math.tan(angle));
  }
  return sum;
}
