/**
 * The parts of a house that are turned, carved or cast (art/finish/doorstep/kit.py), copied into its mesh. Each knows how its corners move with
 * its width and height, so a door of any size keeps its mouldings, and how much of the light round it each corner sees. Pure.
 *
 * kit.bin: a head of JSON, then for each part and each of its three levels its corners, 20 whole numbers each (place, what a metre more of width and
 * of height adds to it, normal, slot, what it sees, place on a pane and how that moves), then its triangles.
 */
const STRIDE = 20;
/** Parts no larger than a hand or two: from afar they are a few pixels, so they come one level plainer than what is large. */
const SMALL = new Set(['lantern', 'vent', 'boxvent', 'flue', 'letter', 'gablevent']);
/** Garage doors whose joints and panels are drawn by rule from afar (dRule in doorstep-glsl.js): panels across, 32 with a row of lights. */
export const PANELS = { garage: 4, garage8: 8, garagelit: 4 + 32 };
export function readKit(buffer) {
  const size = new DataView(buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size))), base = 4 + size;
  const parts = Object.fromEntries(Object.entries(head.parts).map(([name, p]) => [name, { ...p, levels: p.levels.map((l) => ({ ...l, v: new Int16Array(buffer, base + l.at, l.corners * STRIDE), idx: new Uint16Array(buffer, base + l.at + l.corners * STRIDE * 2, l.triangles * 3) })) }]));
  return {
    parts,
    /** Puts a part into mesh M. at: its foot; X, Z: its own right and outwards; W, H: its size (its own where none is given); id: of the thing it is; slots: { from: to } numbers, what is made of something else here. */
    put(M, name, { at, X, Y = [0, 1, 0], Z, W, H, id = 0, slots = null }) {
      const p = parts[name]; if (!p) throw new Error(`doorstep: no part ${name}`); M.mark();
      const { v, idx } = p.levels[M.level && SMALL.has(name) ? 2 : M.level], w = (W ?? p.W) - p.W, h = (H ?? p.H) - p.H, first = M.n, bw = Math.min(255, Math.round((W ?? p.W) / 0.02)), bh = Math.min(255, Math.round((H ?? p.H) / 0.02));
      for (let o = 0; o < v.length; o += STRIDE) {
        const q = (k) => v[o + k] * 2e-4 + (w * v[o + 3 + k] + h * v[o + 6 + k]) / 16384, x = q(0), y = q(1), z = q(2), a = v[o + 9] / 32767, b = v[o + 10] / 32767, c = v[o + 11] / 32767, slot = v[o + 12], see = v[o + 13] / 255;
        M.corner([0, 1, 2].map((k) => at[k] + X[k] * x + Y[k] * y + Z[k] * z), [0, 1, 2].map((k) => X[k] * a + Y[k] * b + Z[k] * c), slots?.[slot] ?? slot, v[o + 14] * 2e-4 + (w * v[o + 16] + h * v[o + 18]) / 16384, v[o + 15] * 2e-4 + (w * v[o + 17] + h * v[o + 19]) / 16384, id, see, see, bw, bh);
      }
      for (let i = 0; i < idx.length; i += 3) M.tri(first + idx[i], first + idx[i + 1], first + idx[i + 2]);
      if (M.level && PANELS[name]) M.rule(first, PANELS[name], W ?? p.W, H ?? p.H);
    },
  };
}
