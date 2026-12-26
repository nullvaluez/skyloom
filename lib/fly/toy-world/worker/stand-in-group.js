/**
 * PACE: one group of the far city out of its sixteen tiles, ready for the graphics card. The same arrays, byte for byte, as
 * sat-stand-in-prep.js makes on the page, in a worker: ninety thousand boxes over Manhattan are a quarter of a second of
 * work, and the page did them in slices between its pictures.
 */
import { HALL_BIT } from '../../finish/homes/hall-kinds.js';

const TAU = Math.PI * 2;
const quantize = (v, scale) => Math.max(0, Math.min(65535, Math.round((v / scale) * 65535)));

/** The boxes of all parts, the largest first; equals stay in the order of the parts. Each part is in order already. */
function bySize(parts, n) {
  const size = new Float32Array(n), ends = [0];
  for (const { si } of parts) { size.set(si.size.length === si.n ? si.size : si.size.subarray(0, si.n), ends.at(-1)); ends.push(ends.at(-1) + si.n); }
  let from = Uint32Array.from({ length: n }, (_, i) => i), to = new Uint32Array(n), runs = ends;
  while (runs.length > 2) { // two neighbouring runs become one
    const next = [0];
    for (let r = 0; r + 1 < runs.length; r += 2) {
      let a = runs[r], o = a, b = runs[r + 1];
      const endA = b, endB = runs[r + 2] ?? b;
      while (a < endA && b < endB) to[o++] = size[from[b]] > size[from[a]] ? from[b++] : from[a++];
      while (a < endA) to[o++] = from[a++];
      while (b < endB) to[o++] = from[b++];
      next.push(endB);
    }
    [from, to, runs] = [to, from, next];
  }
  return { order: from, size, ends };
}

/**
 * parts: [{ si: { n, pos, dim, col, gnd, size, bottom, parentOffsets }, dx, dz }]; grid: the group's own ground, (gridN + 1)^2 heights.
 * side: bounds are kept for side x side squares (0: none); radii: with the widest box in each; halls: and which of them hold one of HOMES' halls (sat-stand-in-prep.js).
 */
export function groupStandIns({ parts, grid, gridN, gspan, side, radii: wide, halls: marked }) {
  const n = parts.reduce((sum, p) => sum + p.si.n, 0), { order, size: unsorted, ends } = bySize(parts, n);
  const partOf = new Uint8Array(n);
  for (let p = 0; p < parts.length; p++) partOf.fill(p, ends[p], ends[p + 1]);
  const m = { n, maxH: 0, ax: new Float32Array(n), az: new Float32Array(n), dim: new Uint16Array(n * 4), wall: new Uint8Array(n * 4), roof: new Uint8Array(n * 4), gnd: new Uint8Array(n * 4), size: new Float32Array(n) };
  if (parts.some((p) => p.si.bottom)) m.bottom = new Uint16Array(n);
  const baseY = new Float32Array(n), anchor = new Float32Array(n * 2), hx = new Float32Array(n), step = gspan / gridN, half = gspan / 2, w = gridN + 1;
  const occupied = side ? new Float32Array(side * side * 4) : null, radii = side && wide ? new Float32Array(side * side) : null, halls = side && marked ? new Uint8Array(side * side) : null;
  if (occupied) for (let j = 0; j < occupied.length; j += 4) { occupied[j] = occupied[j + 1] = Infinity; occupied[j + 2] = occupied[j + 3] = -Infinity; }
  let lo = Infinity, hi = -Infinity;
  for (let o = 0; o < n; o++) {
    const { si, dx, dz } = parts[partOf[order[o]]], i = order[o] - ends[partOf[order[o]]], o4 = o * 4, i4 = i * 4, i8 = i * 8;
    m.size[o] = unsorted[order[o]];
    const x = m.ax[o] = anchor[o * 2] = Math.fround(si.pos[i * 2] + dx), z = m.az[o] = anchor[o * 2 + 1] = Math.fround(si.pos[i * 2 + 1] + dz);
    const wide0 = m.dim[o4] = quantize(si.dim[i4], 1000), wide1 = m.dim[o4 + 1] = quantize(si.dim[i4 + 1], 1000);
    m.dim[o4 + 2] = quantize(si.dim[i4 + 2], 1000);
    m.dim[o4 + 3] = quantize(((si.dim[i4 + 3] % TAU) + TAU) % TAU, TAU);
    if (si.dim[i4 + 2] > m.maxH) m.maxH = si.dim[i4 + 2];
    for (let c = 0; c < 4; c++) {
      m.wall[o4 + c] = si.col[i8 + c];
      m.roof[o4 + c] = si.col[i8 + 4 + c];
      m.gnd[o4 + c] = si.gnd ? si.gnd[i4 + c] : m.roof[o4 + c];
    }
    if (m.bottom) m.bottom[o] = si.bottom?.[i] ?? 0;
    hx[o] = (Math.sqrt(wide0 * wide0 + wide1 * wide1) / 65535) * 1000;
    // Its ground, between four points of the grid (skyline-drape.js skylineHeight). A part of a building stands on its first part's.
    const back = si.parentOffsets?.[i];
    if (back) { (m.parent ??= new Map()).set(o, o - back); baseY[o] = baseY[o - back]; } else {
      const fx = Math.max(0, Math.min(gridN, (x + half) / step)), fz = Math.max(0, Math.min(gridN, (z + half) / step)), ix = Math.min(gridN - 1, Math.floor(fx)), iz = Math.min(gridN - 1, Math.floor(fz)), tx = fx - ix, tz = fz - iz, g = iz * w + ix;
      baseY[o] = (grid[g] * (1 - tx) + grid[g + 1] * tx) * (1 - tz) + (grid[g + w] * (1 - tx) + grid[g + w + 1] * tx) * tz;
    }
    if (baseY[o] < lo) lo = baseY[o];
    if (baseY[o] > hi) hi = baseY[o];
    if (!occupied) continue;
    const cell = Math.min(side - 1, Math.max(0, Math.floor(side * 0.5 + side * z / gspan))) * side + Math.min(side - 1, Math.max(0, Math.floor(side * 0.5 + side * x / gspan))), q = cell * 4;
    if (radii && hx[o] > radii[cell]) radii[cell] = hx[o];
    if (halls && m.gnd[o4] & HALL_BIT) halls[cell] = 1;
    if (x < occupied[q]) occupied[q] = x;
    if (z < occupied[q + 1]) occupied[q + 1] = z;
    if (x > occupied[q + 2]) occupied[q + 2] = x;
    if (z > occupied[q + 3]) occupied[q + 3] = z;
  }
  return { m, baseY, anchor, hx, gz: new Uint8Array(n), lo, hi, ...(occupied && { occupied }), ...(radii && { radii }), ...(halls && { halls }) };
}

/** Every buffer of such a group, or of a tile's boxes: they change hands and are not copied. */
export const buffersOf = (o) => Object.values(o).flatMap((v) => (ArrayBuffer.isView(v) ? [v.buffer] : v && typeof v === 'object' && !(v instanceof Map) ? buffersOf(v) : []));
