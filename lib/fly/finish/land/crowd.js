import { DECK, SHORE } from './kit-format.js';
import { hash, place } from './streets.js';
import { KIND_OF } from './traffic-lanes.js';

/** How much of the rush hour's traffic is out, by the sun's clock. */
export const BUSY = [[0, 0.36], [2, 0.17], [4, 0.12], [5.5, 0.35], [7, 0.95], [8.5, 1], [10.5, 0.76], [13, 0.8], [15, 0.92], [16.5, 1], [18.5, 0.95], [20, 0.82], [22, 0.6], [24, 0.36]];

/** People on foot, as rows of still things that walk by themselves (traffic-shaders.js, STATE): x z, the way they go, kind + dice, metres to the next corner, -, m/s. */

/** On the pavements of a tile's streets: thick between towers, a few before houses. At most `most` a tile. */
export function pavementRows(chains, districtAt, u, most = 3600) {
  const spots = []; let sum = 0;
  for (const c of chains) {
    if (!c.urban || c.ramp || c.cls === 'motorway' || c.cls === 'service') continue;
    const [x, y] = place(c, c.lenM / 2), weight = (c.core ? 1 : 0.12) * (0.55 + 0.25 * Math.min(4, c.rank)) * Math.min(1, districtAt(x, y) / 0.25);
    if (weight < 0.02) continue;
    for (const [side, wide] of [[-1, c.walkLeftM], [1, c.walkRightM]]) if (wide > 1) for (const [a, b] of c.ground) if (b - a > 14) { spots.push({ c, side, wide, a, b, weight }); sum += weight * (b - a); }
  }
  const out = [], scale = Math.min(0.17, most / Math.max(1, sum)); // people a metre of the busiest pavement
  for (const { c, side, wide, a, b, weight } of spots) for (let s = a + 6 * hash(c.seed, side, 2), i = 0; s < b - 6; i++) {
    const r = hash(c.seed, i * 2 + (side > 0 ? 1 : 0), 41); s += 0.4 + (-Math.log(1 - r * 0.999)) / (scale * weight); if (s > b - 6) break;
    // Straight on until the street bends.
    const dir = hash(c.seed, i, 42 + side) < 0.5 ? 1 : -1, off = side * (c.widthM / 2 + 0.5 + (wide - 0.9) * hash(c.seed, i, 44 + side)), p = place(c, s, off); let span = 0;
    while (span < 90) { const q = s + dir * (span + 8); if (q < a + 1 || q > b - 1) break; const n = place(c, q); if (n[2] * p[2] + n[3] * p[3] < 0.9994) break; span += 8; }
    if (span < 8) continue;
    out.push([p[0] * u, p[1] * u, p[2] * dir, p[3] * dir, KIND_OF.person + hash(c.seed, i, 46 + side) * 0.999, span, 0, 1.05 + 0.6 * hash(c.seed, i, 48 + side)]);
  }
  return out;
}

/** On a beach: parasols in loose rows behind the wet sand, people round them and along the water. sandAt(x, y): is it sand and free. */
export function beachRows(lines, sandAt, u, most = 2600) {
  const out = [];
  for (const [x0, y0, x1, y1, kind, deck] of lines) {
    if (kind !== SHORE.beach || deck !== DECK.wall) continue;
    const l = Math.hypot(x1 - x0, y1 - y0) || 1, dx = (x1 - x0) / l, dy = (y1 - y0) / l; // the water is on the side of (-dy, dx)
    for (let a = 1.5; a < l; a += 3.6) {
      const at = (b, k) => { const j = 1.6 * (hash(x0 * 4 + a, y0 * 4, k) - 0.5); return [x0 + dx * (a + j) + dy * (b + j), y0 + dy * (a + j) - dx * (b + j)]; }, dice = (k) => hash(x0 * 4 + a * 8, y0 * 4, k), put = (p, id, span, speed, turn) => { if (out.length < most && sandAt(p[0], p[1])) out.push([p[0] * u, p[1] * u, dx * turn, dy * turn, id + dice(out.length) * 0.999, span, 0, speed]); };
      const thick = 0.35 + 0.65 * hash(Math.floor((x0 + dx * a) / 70), Math.floor((y0 + dy * a) / 70), 5); // groups, and gaps between them
      if (dice(1) < 0.10) put(at(6 + 4 * dice(2), 3), KIND_OF.person, 0, 0, 1);
      for (let b = 15, row = 0; b < 62; b += 5.2, row++) { const r = dice(10 + row); if (r < 0.34 * thick * (1 - b / 90)) put(at(b, 20 + row), KIND_OF.parasol, 0, 0, 1); if (r > 1 - 0.42 * thick * (1 - b / 90)) put(at(b + 1.4, 30 + row), KIND_OF.person, 0, 0, r > 0.9 ? 1 : -1); }
    }
  }
  return out;
}
