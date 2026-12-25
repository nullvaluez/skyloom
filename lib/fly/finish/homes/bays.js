import { place, rnd16 } from '../land/streets.js';

/**
 * Car parks: bays on both sides of an aisle. paint.js draws them on the ground
 * with every car seen from above, and lotCars() stands the same cars there for
 * LAND to draw near by. The dice are those of plot-shader.js (P_LOT).
 */
export const LANE_M = 5.6, DEEP_M = 5.2, BAY_M = 2.7, TAKEN = 0.66;
export const LOT_M = LANE_M + 2 * DEEP_M;

/** Stretches of a street between the roads that take part of it: half(other) = metres either side of the other's line, null = none. */
export function stretches(chains, c, half) {
  const cuts = c.cross.flatMap((q) => { const h = half(chains[q.other]); return h == null ? [] : [[q.s - h / Math.max(0.5, q.sin), q.s + h / Math.max(0.5, q.sin)]]; }).sort((a, b) => a[0] - b[0]), out = []; let from = 0;
  for (const [a, b] of cuts) { if (a - from > 1) out.push([from, a]); from = Math.max(from, b); }
  if (c.lenM - from > 1) out.push([from, c.lenM]);
  return out;
}
/** The stretches of an aisle that have bays. */
export const bays = (chains, c) => stretches(chains, c, (o) => (o.cls === 'service' && o.service !== 'parking_aisle' ? 3.4 : o.service === 'parking_aisle' ? 3 : o.widthM / 2 + 3)).filter(([a, b]) => b - a > 5);

/** Cars that stand in the bays, as rows for LAND's street life (props.js): place in the tile 0..1, heading, kind and paint 0..1. */
export function lotCars({ chains, solid, n, cell }, T, shift) {
  const out = [];
  for (const c of chains) if (c.lot) for (const [from, to] of bays(chains, c)) for (let k = Math.ceil((from + 1.2) / BAY_M - 0.5); (k + 0.5) * BAY_M < to - 1.2; k++) for (const way of [1, -1]) {
    const r = rnd16(k, c.id & 32767, way > 0 ? 21 : 22); if (r >= TAKEN) continue;
    const [x, y, dx, dy] = place(c, (k + 0.5) * BAY_M, way * (LANE_M / 2 + DEEP_M / 2)), q = Math.floor(y / cell) * n + Math.floor(x / cell), X = x - shift, Y = y - shift, nose = r < 0.4 ? 1 : -1;
    if (X < 0 || Y < 0 || X >= T || Y >= T || solid[q] === 1 || solid[q] === 3) continue; // a road, a building
    out.push([X / T, Y / T, -dy * nose, dx * nose, (r * 7.9) % 1, (r * 13.7) % 1]);
  }
  return out;
}
