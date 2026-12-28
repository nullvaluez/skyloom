import { KIND, codes, put, shareOut, widthOf } from '../numbers/signs.js';
import { bodyOf, roofAt } from './shell.js';

/**
 * Where a whole house wears its number: laid into its own roof, and at its door. The simple home of the rows has another roof, so its places do not fit
 * here. Pure: runs beside the page (house.jobs.js), where a large roof takes it 20 ms; the sheet's frame (x to the right of somebody on the street, y up from the ground, z to the street, metres).
 */
const MOST = 3.8, LEAST = 1, STEP = 0.93; // m, height of a capital; from one size tried to the next
const CELL = 0.2, BESIDE = 0.25, ABOVE = 0.15; // m: a slope is asked in squares; free round a line
const PLATE = 0.14, HANGS = 1.62; // m: height of the figures at a door, and of their middle where they hang on the wall

/** On every slope the places where a line can lie largest with nothing over it, as near to the middle as that allows: along the gutter, and up and down it for whoever looks along the ridge (turn: ../numbers/signs.js): [{ x, y, z, yaw, tilt, turn, size }]. wide: of the line, in heights of a capital. */
export function roofPlaces(sheet, wide) {
  const bodies = sheet.bodies.map(bodyOf), things = (sheet.things ?? []).filter((t) => t.at && /^(flue|vent|boxvent)$/.test(t.part)).map((t) => [t.at[0], t.at[2]]), out = [];
  for (const B of bodies) for (const face of B.slopes) {
    const { top: h } = face, e = B.edges[h.k]; if (B.open || h.tip || !(h.t > 0.25)) continue;
    const l = Math.hypot(1, h.t), long = ((Math.max(...face.p.map((p) => p[1])) - e.y) * l) / h.t, [nx, nz] = e.n, mx = (e.p[0] + e.q[0]) / 2, mz = (e.p[1] + e.q[1]) / 2;
    const at = (p, q) => [mx + nz * p - (nx * q) / l, e.y + (q * h.t) / l, mz - nx * p - (nz * q) / l], W = Math.floor(e.l / CELL), H = Math.floor(long / CELL); if (W < 1 || H < 1) continue;
    // A square is free when its corners and its middle are. How many are, summed from the corner on: any oblong of them is then asked at once.
    const open = (i, j) => { const [x, y, z] = at((i - W / 2) * CELL, j * CELL); return Math.abs(roofAt(bodies, x, z) - y) < 0.015 && !things.some(([a, b]) => Math.hypot(a - x, b - z) < 0.4); }, corner = Uint8Array.from({ length: (W + 1) * (H + 1) }, (_, n) => (open(n % (W + 1), Math.floor(n / (W + 1))) ? 1 : 0));
    const sum = new Int32Array((W + 1) * (H + 1)); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const o = j * (W + 1) + i, free = corner[o] && corner[o + 1] && corner[o + W + 1] && corner[o + W + 2] && open(i + 0.5, j + 0.5); sum[o + W + 2] = (free ? 1 : 0) + sum[o + 1] + sum[o + W + 1] - sum[o]; }
    for (const over of [false, true]) {
    let best = null;
    for (let size = Math.min(MOST, over ? (0.86 * long) / wide : 0.62 * long); size >= LEAST && !best; size *= STEP) {
      const a = Math.ceil((wide * size + 2 * BESIDE) / CELL), b = Math.ceil((size + 2 * ABOVE) / CELL), [w, d] = over ? [b, a] : [a, b]; let near = Infinity;
      for (let j = 0; j + d <= H; j++) for (let i = 0; i + w <= W; i++) {
        if (sum[(j + d) * (W + 1) + i + w] - sum[j * (W + 1) + i + w] - sum[(j + d) * (W + 1) + i] + sum[j * (W + 1) + i] < w * d) continue;
        const p = (i + w / 2 - W / 2) * CELL, q = (j + d / 2) * CELL, off = Math.hypot(p, 1.5 * (q - long / 2)); if (off < near) { near = off; const [x, y, z] = at(p, q); best = { x, y, z, yaw: Math.atan2(nx, nz), tilt: Math.atan(h.t), size }; }
      }
    }
    if (best) for (const turn of over ? [1, 3] : [0]) out.push({ ...best, turn });
    }
  }
  return out;
}

/** At the door: on the beam before it, else on the wall beside it clear of windows and lanterns. Null where there is no room. ink: 0 black, 1 steel. */
export function doorPlace(sheet, wide) {
  const { bodies, things = [] } = sheet, at = { yaw: 0, tilt: Math.PI / 2 }, B = bodies.find((b) => b.at && b.holes?.f?.some((h) => /^(door|entry)/.test(h.door ?? ''))), door = B?.holes.f.find((h) => /^(door|entry)/.test(h.door ?? '')); if (!door) return null;
  for (const t of things) { // the bay before the door, as wide as its posts leave it
    const line = t.arcade ? t.arcade.map(([x, z]) => [x, z]) : t.beam?.map(([x, , z]) => [x, z]); if (!line) continue;
    for (let i = 1; i < line.length; i++) { const [a, b] = [line[i - 1], line[i]]; if (Math.abs(a[1] - b[1]) > 0.02 || door.x < Math.min(a[0], b[0]) || door.x > Math.max(a[0], b[0])) continue; const low = t.arcade ? t.y + (t.rise ?? 0.32) : t.beam[0][1], high = t.arcade ? t.top : low + (t.h ?? 0.3); if (high - low > PLATE + 0.08) return { ...at, x: door.x, y: (low + high) / 2, z: a[1] + (t.arcade ? (t.t ?? 0.24) / 2 : 0.1), size: PLATE, ink: 0 }; }
  }
  const over = typeof B.over === 'object' ? B.over.f ?? 0.4 : B.over ?? 0.4, half = (wide * PLATE) / 2 + 0.05, taken = [...B.holes.f.filter((h) => h !== door).map((h) => [h.x, h.w / 2 + (h.shutters ? 0.45 : 0.15)]), ...things.filter((t) => t.part === 'lantern').map((t) => [t.at[0], 0.15])];
  for (const side of [1, -1]) { const x = door.x + side * (door.w / 2 + 0.3 + half); if (x - half > B.at[0] + 0.3 && x + half < B.at[2] - 0.3 && !taken.some(([q, r]) => Math.abs(q - x) < half + r)) return { ...at, x, y: HANGS, z: B.at[3] - over, size: PLATE, ink: 1 }; }
  return null;
}

/** Rows for ../numbers/sign-shader.js. carrier: as for put(); x, z: how far the sheet's own zero lies from the carrier's place, in the sheet's frame. */
export function rowsOf(sheet, text, carrier, x, z) {
  const out = [], wide = widthOf(codes(text)), roof = sheet.paints?.roof?.[1] ?? [0, 0, 0], from = (p) => ({ ...p, x: p.x + x, z: p.z + z });
  for (const [p, a, b] of shareOut(roofPlaces(sheet, wide))) put(out, carrier, from(p), text, KIND.roof, { tone: (roof[0] + roof[1] + roof[2]) / 3, from: a, to: b });
  const door = doorPlace(sheet, wide); if (door) put(out, carrier, from(door), text, KIND.door, { ink: door.ink });
  return out;
}
