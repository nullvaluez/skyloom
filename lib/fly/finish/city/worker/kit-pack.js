import { KIT_BYTES, KIT_CELLS, PIECES } from '../kit.js';

/**
 * The pieces that stand on the tile's roofs, on the finished bundle: { n, data (16 bytes a piece, kit.js),
 * start (first piece of each kind and cell), span (the tile's side), lamps }. `kit` holds eleven numbers a piece (furnish.js),
 * `lights` nine a lit sign (signs.js); lamps: eight, x, height over the building's ground, z, its run, r, g, b, strength.
 */
export function packKit(sb, kit, span, transfer, lights = []) {
  const runs = sb.prep?.runAnchor;
  if (!kit.length || !runs) return;
  const K = 16, key = (x, z) => `${Math.round(x * K)},${Math.round(z * K)}`, runOf = new Map(), kept = [];
  for (let r = 0; r < runs.length / 2; r++) runOf.set(key(runs[r * 2], runs[r * 2 + 1]), r);
  const cell = (v) => Math.max(0, Math.min(KIT_CELLS - 1, Math.floor((v / span + 0.5) * KIT_CELLS)));
  for (let i = 0; i < kit.length; i += 11) {
    const run = runOf.get(key(kit[i + 9], kit[i + 10]));
    if (run === undefined || Math.abs(kit[i + 1]) > 2047 || Math.abs(kit[i + 3]) > 2047) continue;
    kept.push({ i, run, bin: (kit[i] * KIT_CELLS + cell(kit[i + 3])) * KIT_CELLS + cell(kit[i + 1]) });
  }
  kept.sort((a, b) => a.bin - b.bin);
  const start = new Uint32Array(PIECES.length * KIT_CELLS * KIT_CELLS + 1), data = new Uint8Array(kept.length * KIT_BYTES), at = new Int16Array(data.buffer), unit = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  kept.forEach(({ i, run, bin }, w) => {
    start[bin + 1]++;
    at[w * 8] = Math.round(kit[i + 1] * K); at[w * 8 + 1] = Math.round(kit[i + 2] * K); at[w * 8 + 2] = Math.round(kit[i + 3] * K); at[w * 8 + 3] = run;
    const o = w * KIT_BYTES + 8, turn = kit[i + 4] / (2 * Math.PI);
    data[o] = kit[i]; data[o + 1] = Math.round((turn - Math.floor(turn)) * 256) & 255; data[o + 2] = Math.max(1, Math.min(255, Math.round(kit[i + 5] * 100))); data[o + 3] = (Math.imul(Math.round(kit[i + 1] * 7) ^ Math.imul(Math.round(kit[i + 3] * 5), 40503), 2654435761) >>> 24) & 255;
    data[o + 4] = unit(kit[i + 6]); data[o + 5] = unit(kit[i + 7]); data[o + 6] = unit(kit[i + 8]);
  });
  for (let b = 1; b < start.length; b++) start[b] += start[b - 1];
  const lamps = new Float32Array((lights.length / 9) * 8);
  for (let i = 0, o = 0; i < lights.length; i += 9, o += 8) lamps.set([lights[i], lights[i + 1], lights[i + 2], runOf.get(key(lights[i + 7], lights[i + 8])) ?? -1, lights[i + 3], lights[i + 4], lights[i + 5], lights[i + 6]], o);
  sb.kit = { n: kept.length, data, start, span, lamps };
  transfer.push(data.buffer, start.buffer, lamps.buffer);
}
