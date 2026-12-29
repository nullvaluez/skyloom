import { signedArea } from '../../../toy-world/worker/geom.js';
import { FAMILIES, FORMS, crownOf, roofFormOf } from '../families.js';
import { fill } from './fields.js';

/**
 * A footprint as few rectangles, all turned alike, for the far boxes: one where one fits,
 * else up to four that fill its wings and leave its courts and corners open. A single
 * box round an L, a bent slab or a wedge between two streets is another building, and
 * one would see it change when the detailed tile takes over.
 *
 * frame: the outline's smallest rectangle { x, y, hu, hv, yaw } in tile units. split: false for one box in any case.
 * Returns [{ x, y, hu, hv, yaw }], largest first, together as large as the outline.
 */
const STEP_M = 2.6, CELLS = 16, MOST = 4;

/** The middle of an outline's area. */
function middle(ring) {
  let a = 0, x = 0, y = 0;
  const o = ring[0];
  ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length], c = (p.x - o.x) * (q.y - o.y) - (q.x - o.x) * (p.y - o.y); a += c; x += (p.x + q.x - 2 * o.x) * c; y += (p.y + q.y - 2 * o.y) * c; });
  return Math.abs(a) < 1e-9 ? o : { x: o.x + x / (3 * a), y: o.y + y / (3 * a) };
}

export function boxesOf(poly, frame, unitsPerMetre, split = true) {
  const { x, y, hu, hv, yaw } = frame, cs = Math.cos(yaw), sn = Math.sin(yaw);
  const area = (Math.abs(signedArea(poly.outer)) - poly.holes.reduce((s, h) => s + Math.abs(signedArea(h)), 0)) / 2, fit = area / (4 * hu * hv);
  // One box: a row house keeps its front and gives up depth, so its row stays closed; a stout plan shrinks on all sides.
  const one = () => {
    const f = Math.min(1, Math.max(0.3, fit)), c = middle(poly.outer), u = (c.x - x) * cs + (c.y - y) * sn, v = (c.y - y) * cs - (c.x - x) * sn, long = hu > 1.25 * hv, tall = hv > 1.25 * hu, all = long || tall ? 1 : Math.sqrt(f);
    const p = tall ? 0 : Math.max(-hu * (1 - f), Math.min(hu * (1 - f), u)), q = long ? 0 : Math.max(-hv * (1 - f), Math.min(hv * (1 - f), v));
    return [{ x: x + p * cs - q * sn, y: y + p * sn + q * cs, hu: hu * (long ? f : all), hv: hv * (tall ? f : all), yaw }];
  };
  const nu = Math.min(CELLS, Math.round((2 * hu) / unitsPerMetre / STEP_M)), nv = Math.min(CELLS, Math.round((2 * hv) / unitsPerMetre / STEP_M));
  if (!split || fit > 0.93 || nu < 3 || nv < 3) return one();
  // Each cell is asked at four points, a row of points at a time along the outline's crossings.
  const du = (2 * hu) / nu, dv = (2 * hv) / nv, grid = new Uint8Array(nu * nv), xs = [];
  const rings = [poly.outer, ...poly.holes].map((r) => r.map((p) => [((p.x - x) * cs + (p.y - y) * sn + hu) / du, ((p.y - y) * cs - (p.x - x) * sn + hv) / dv]));
  for (let row = 0; row < 2 * nv; row++) {
    const v = row / 2 + 0.25;
    xs.length = 0;
    for (const r of rings) for (let i = 0, k = r.length - 1; i < r.length; k = i++) if ((r[k][1] > v) !== (r[i][1] > v)) xs.push(r[k][0] + ((v - r[k][1]) * (r[i][0] - r[k][0])) / (r[i][1] - r[k][1]));
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) for (let q = Math.max(0, Math.ceil(xs[i] * 2 - 0.5)), end = Math.min(2 * nu, xs[i + 1] * 2 - 0.5); q < end; q++) grid[(row >> 1) * nu + (q >> 1)]++;
  }
  let left = 0;
  for (let i = 0; i < grid.length; i++) left += grid[i] = grid[i] > 1 ? 1 : 0;
  const all = left, list = [];
  while (list.length < MOST && left > 0.07 * all) {
    let best = 0, at;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      if (!grid[j * nu + i]) continue;
      let w = nu - i;
      for (let q = j; q < nv; q++) {
        let run = 0;
        while (run < w && grid[q * nu + i + run]) run++;
        w = run;
        if (!w) break;
        if (w * (q - j + 1) > best) { best = w * (q - j + 1); at = [i, j, w, q - j + 1]; }
      }
    }
    if (best < 0.05 * all) break;
    const [i, j, w, h] = at;
    for (let q = j; q < j + h; q++) grid.fill(0, q * nu + i, q * nu + i + w);
    left -= best;
    list.push({ u: (i + w / 2) * du - hu, v: (j + h / 2) * dv - hv, a: (w / 2) * du, b: (h / 2) * dv });
  }
  if (!list.length || (list.length < 2 && fit > 0.8)) return one();
  // Together they hold the outline's area. What a cell lost or won at a slanted edge is a few per cent.
  const f = Math.sqrt(Math.min(1.15, Math.max(0.85, area / list.reduce((s, q) => s + 4 * q.a * q.b, 0))));
  return list.map(({ u, v, a, b }) => ({ x: x + u * cs - v * sn, y: y + u * sn + v * cs, hu: a * f, hv: b * f, yaw }));
}

/**
 * A building of the far ring as the generator (near.js) builds it: its wings, its setbacks and
 * plant rooms, and a gable's bulk in place of its ridge. style: { cityFamily, seed, family }.
 * Returns { boxes: [{ x, y, hu, hv, yaw, top }], steep }: tops in metres, steep a slate mansard.
 */
export function farBuilding(poly, frame, unitsPerMetre, hM, { style, region, part }) {
  const area = Math.abs(signedArea(poly.outer)) / 2 / unitsPerMetre ** 2, wings = boxesOf(poly, frame, unitsPerMetre, area > 150 || hM > 20).map((b) => ({ ...b, top: hM }));
  if (part || !style) return { boxes: wings, steep: false };
  const half = poly.outer.reduce((s, p, i, r) => { const q = r[(i + 1) % r.length]; return s + Math.hypot(q.x - p.x, q.y - p.y); }, 0) / 2 / unitsPerMetre;
  const narrow = (2 * area) / Math.max(1, half + Math.sqrt(Math.max(0, half * half - 4 * area))), form = style.look?.flat ? 'flat' : roofFormOf(region, FAMILIES[style.cityFamily].name, style.family, hM, area, narrow, style.seed);
  if (form === 'gable' || form === 'hip') for (const b of wings) b.top = hM - Math.min(2.3, 0.21 * hM, 0.14 * narrow);
  if (form !== 'flat') return { boxes: wings, steep: form === 'mansard' };
  const steps = crownOf(style.cityFamily, style.seed, hM, narrow, style.towers), boxes = [...wings];
  for (const w of wings) {
    const room = Math.min(w.hu, w.hv) / unitsPerMetre;
    steps.forEach((q, i) => {
      if (room < q.inset + 1.5) return;
      if (!i) w.top = q.from;
      boxes.push({ ...w, hu: w.hu - q.inset * unitsPerMetre, hv: w.hv - q.inset * unitsPerMetre, top: steps[i + 1]?.from ?? hM });
    });
  }
  return { boxes, steep: false };
}

const SIZE = 1024; // cells a tile, 1.8 m at 40 degrees north
let cells = null;
/**
 * Which walls of the tile's boxes stand against a neighbour: those are bare brick above its roof,
 * as near.js builds them, and a row of houses shows its colour. items: [{ polys, h }] that stand on
 * the ground. Returns (box, index into items, family) -> bits 1 +u, 2 -u, 4 +v, 8 -v in the box's own frame.
 */
export function partyWalls(items, extent, unitsPerMetre) {
  cells ??= new Uint16Array(SIZE * SIZE);
  cells.fill(0);
  items.forEach((it, i) => { if (it) fill(cells, SIZE, extent, it.polys, i + 1); });
  const out = 1.8 * unitsPerMetre, s = SIZE / extent;
  return ({ x, y, hu, hv, yaw, top }, me, family) => {
    if (!FORMS[FAMILIES[family].name].party) return 0;
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    let bits = 0;
    for (let side = 0; side < 4; side++) {
      const way = side & 1 ? -1 : 1;
      let hits = 0;
      for (const t of [-0.6, 0, 0.6]) {
        const u = side < 2 ? way * (hu + out) : t * hu, v = side < 2 ? t * hv : way * (hv + out), i = Math.floor((x + u * cs - v * sn) * s), j = Math.floor((y + u * sn + v * cs) * s);
        const it = i < 0 || j < 0 || i >= SIZE || j >= SIZE ? 0 : cells[j * SIZE + i];
        if (it && it - 1 !== me && items[it - 1].h > 3 && top - items[it - 1].h < 30) hits++;
      }
      if (hits > 1) bits |= 1 << side;
    }
    return bits;
  };
}
