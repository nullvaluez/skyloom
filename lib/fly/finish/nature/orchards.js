import { factsOf, placeOf } from '../atlas/index.js';
import { TREES } from '../atlas/trees.js';
import { hash2, hashU } from '../../toy-world/worker/ground-canopy.js';
import { F, SHRUB, mixOf } from './species.js';

/**
 * NATURE, in the vector worker: vineyards and orchards, tree by tree in their
 * rows. The map draws the fields; what stands in them is what people plant in
 * that part of the world: olives round the Mediterranean, oil palms in Borneo,
 * vines wherever it says vineyard. Rows run along a field's longest side.
 * And what tells a plain by its rows: trees along its canals, ditches and farm
 * tracks (palms on the Nile, cypresses in Tuscany, poplars in the Po valley), and
 * the crops that stand as tall as a man.
 */
const WET = new Set(['canal', 'ditch', 'drain', 'stream']), TRACK = new Set(['track', 'service', 'minor', 'unclassified', 'tertiary']);
/** [form, metres of width, size] out of 'form*size~width'. */
const one = (text) => { const [f, , size, width] = mixOf(text)[0]; return { form: f, size, width }; };
const MOST_IN_ONE = 22000; // in one tile; where a tile is all vines the rows stand further apart

/** Trees in rows along water and tracks through the fields: { u, v, form, size, width, s }. field(x, y): is it open land there? */
export function lines(vt, trueSpan, lines_, seed, clear, field, shore = 0) {
  const out = []; if (!lines_) return out; const [what, gap, often] = lines_, tree = one(what); let number = 0;
  for (const [name, kinds] of [['water', null], ['waterway', WET], ['transportation', TRACK]]) {
    const layer = vt.layers[name], bank = name === 'water', share = bank ? shore : often; if (!layer || !share) continue; const m = trueSpan / layer.extent, rim = (p) => p.x <= 0 || p.y <= 0 || p.x >= layer.extent || p.y >= layer.extent;
    for (let i = 0; i < layer.length; i++) {
      const f = layer.feature(i); if (bank ? f.type !== 3 || f.properties.class === 'swimming_pool' || f.properties.brunnel : f.type !== 2 || !kinds.has(f.properties.class) || f.properties.brunnel === 'tunnel') continue; const off = bank ? 4 : name === 'waterway' ? (f.properties.class === 'canal' ? 9 : 4.5) : f.properties.class === 'tertiary' ? 7 : 5;
      for (const line of f.loadGeometry()) {
        const h = hashU(seed ^ 0x3c1f, number++); let walked = hash2(h, 1) * gap;
        for (let j = 1; j < line.length; j++) {
          const x0 = line[j - 1].x * m, y0 = line[j - 1].y * m, dx = line[j].x * m - x0, dy = line[j].y * m - y0, long = Math.hypot(dx, dy); if (long < 1 || bank && rim(line[j - 1]) && rim(line[j])) continue; const ux = dx / long, uy = dy / long;
          for (; walked < long; walked += gap) {
            const run = Math.floor((walked + x0 * 0.7 + y0 * 0.7) / 170), r = hashU(h, run); if (hash2(r, 2) > share) continue; const both = hash2(r, 3) < 0.45, first = hash2(r, 4) < 0.5 ? 1 : -1;
            for (const side of bank || both ? [1, -1] : [first]) { // which side of a bank is land the cover tells
              const s = hashU(hashU(h, Math.round(walked * 4)), side + 5 + j * 7); if (hash2(s, 1) < 0.07) continue; const a = walked + (hash2(s, 2) - 0.5) * gap * 0.22, e = side * (off + hash2(s, 3) * 1.2), x = x0 + ux * a - uy * e, y = y0 + uy * a + ux * e;
              if (x < 0 || y < 0 || x >= trueSpan || y >= trueSpan || !clear(x, y) || !field(x, y)) continue; out.push({ u: x / trueSpan, v: y / trueSpan, form: tree.form, size: tree.size * (0.80 + 0.34 * hash2(s, 4)), width: tree.width, s }); if (out.length > 9000) return out;
            }
          }
          walked -= long;
        }
      }
    }
  }
  return out;
}

/** Sugar cane and what else stands as tall as a man, in strips: green(x, y) is what the photograph says of the field. mx, mz: true metres of the tile's corner on the map. */
export function crops(trueSpan, crop, turn, mx, mz, clear, green) {
  const out = []; if (!crop) return out; const [what, share, size] = crop, tree = one(what), c = Math.cos(turn), s = Math.sin(turn), gap = 8.2, n = Math.ceil((trueSpan * 1.5) / gap), ca = Math.floor(((mx + trueSpan / 2) * c + (mz + trueSpan / 2) * s) / gap), cb = Math.floor((-(mx + trueSpan / 2) * s + (mz + trueSpan / 2) * c) / gap);
  for (let j = -n >> 1; j < n >> 1; j++) for (let i = -n >> 1; i < n >> 1; i++) {
    const a = (ca + i) * gap, b = (cb + j) * gap, strip = Math.floor(b / 82), long = 240 + 260 * hash2(hashU(strip, 91), 1), piece = Math.floor(a / long + hash2(hashU(strip, 17), 2)), h = hashU(hashU(strip, piece), 5); if (hash2(h, 1) >= share) continue;
    const edge = Math.abs(((b / 82) % 1 + 1) % 1 - 0.5); if (edge > 0.455) continue; const x = a * c - b * s - mx, y = a * s + b * c - mz; if (x < 0 || y < 0 || x >= trueSpan || y >= trueSpan || !green(x, y) || !clear(x, y)) continue; const q = hashU(ca + i, cb + j);
    out.push({ u: x / trueSpan, v: y / trueSpan, form: tree.form, size: size * (0.72 + 0.42 * hash2(h, 2)), width: 1.28 / (0.72 + 0.42 * hash2(h, 2)), s: q }); if (out.length > 16000) return out;
  }
  return out;
}

/** clear(x, y): is nothing in the way there (true metres from the tile's corner)? Returns { u, v, form, size, turn, s }. */
export function orchards(vt, trueSpan, lat, lon, seed, clear) {
  const layer = vt.layers.landcover, fields = [], out = []; if (!layer) return out;
  const facts = factsOf(TREES, placeOf(lat, lon)); let sum = 0;
  for (let i = 0; i < layer.length; i++) {
    const f = layer.feature(i), vine = f.properties.subclass === 'vineyard'; if (f.properties.class !== 'farmland' || !vine && f.properties.subclass !== 'orchard') continue;
    const m = trueSpan / layer.extent, rings = f.loadGeometry().map((r) => r.map((p) => [p.x * m, p.y * m])); let long = 0, turn = 0, area = 0;
    for (const r of rings) for (let j = 1; j < r.length; j++) { const dx = r[j][0] - r[j - 1][0], dy = r[j][1] - r[j - 1][1], l = Math.hypot(dx, dy); area += r[j - 1][0] * r[j][1] - r[j][0] * r[j - 1][1]; if (l > long) { long = l; turn = Math.atan2(dy, dx); } }
    const [form, gap, size] = facts.orchard, [across, along] = vine ? facts.vines : [gap, gap]; sum += Math.abs(area) / 2 / (across * along); fields.push({ rings, turn, vine, across, along, form: vine ? SHRUB : F[form], size: vine ? 0.52 : size });
  }
  const wider = Math.sqrt(Math.max(1, sum / MOST_IN_ONE));
  for (const q of fields) {
    const c = Math.cos(q.turn), s = Math.sin(q.turn), across = q.across * wider * (q.vine ? wider : 1), along = q.along * (q.vine ? 1 : wider), rings = q.rings.map((r) => r.map(([x, y]) => [x * c + y * s, -x * s + y * c])); let lo = 1e9, hi = -1e9; for (const r of rings) for (const [, b] of r) { lo = Math.min(lo, b); hi = Math.max(hi, b); }
    for (let row = Math.ceil(lo / across); row * across < hi; row++) {
      const b = row * across, cuts = []; for (const r of rings) for (let j = 1; j < r.length; j++) { const [a0, b0] = r[j - 1], [a1, b1] = r[j]; if (b0 <= b !== b1 <= b) cuts.push(a0 + ((b - b0) / (b1 - b0)) * (a1 - a0)); }
      cuts.sort((a, z) => a - z);
      for (let j = 1; j < cuts.length; j += 2) for (let n = Math.ceil((cuts[j - 1] + 1.5) / along); n * along < cuts[j] - 1.5; n++) {
        const h = hashU(hashU(seed, row), n), wild = q.vine ? 0.12 : 0.35; if (hash2(h, 1) < (q.vine ? 0.02 : 0.05)) continue;
        const a = n * along + (hash2(h, 2) - 0.5) * wild + (q.vine || row % 2 ? 0 : along / 2), e = b + (hash2(h, 3) - 0.5) * wild, x = a * c - e * s, y = a * s + e * c; if (x < 0 || y < 0 || x >= trueSpan || y >= trueSpan || !clear(x, y)) continue;
        out.push({ u: x / trueSpan, v: y / trueSpan, form: q.form, size: q.size * (0.84 + 0.32 * hash2(h, 4)), s: h });
      }
    }
  }
  return out;
}
