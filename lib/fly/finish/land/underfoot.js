import { PLOT } from '../homes/plot-kinds.js';
import { CELLS, FIRST_MARK, GROUND, KIND, POLY, SAND_REACH, SHARE, SHORE, TILE_UNITS } from './kit-format.js';

/**
 * What the ground is made of under a wheel: the very things the ground canvas
 * paints there, looked up in the street kits in memory. Nothing is asked of the
 * card, which stood the page still for 15 to 61 ms at a time.
 */
const HALF_WORLD = Math.PI * 6378137, SPAN = (2 * HALF_WORLD) / 2 ** 14, NEAR_M = 60;
const LAND = { [GROUND.asphalt]: 'asphalt', [GROUND.track]: 'asphalt', [GROUND.court]: 'asphalt', [GROUND.concrete]: 'concrete', [GROUND.plaza]: 'concrete', [GROUND.timber]: 'concrete', [GROUND.lawn]: 'grass', [GROUND.pitch]: 'grass', [GROUND.garden]: 'soil', [GROUND.wood]: 'soil', [GROUND.dirt]: 'soil', [GROUND.gravel]: 'soil', [GROUND.rail]: 'soil', [GROUND.sand]: 'sand' };
const STREET = { [KIND.path]: 'concrete', [KIND.rail]: 'soil', [KIND.walk]: 'concrete', [KIND.service]: 'asphalt', [KIND.kerb]: 'concrete', [KIND.road]: 'asphalt' };
const HOME = { [PLOT.lot]: 'asphalt', [PLOT.walk]: 'concrete', [PLOT.path]: 'concrete', [PLOT.drive]: 'concrete', [PLOT.kerb]: 'concrete', [PLOT.street]: 'asphalt', [PLOT.track]: 'asphalt', [PLOT.tennis]: 'asphalt', [PLOT.hoops]: 'asphalt', [PLOT.sand]: 'sand' }; // the rest is lawn
/** What lies along a shore where nothing is painted, and how far up it (m). */
const RIM = { [SHORE.beach]: ['sand', SAND_REACH], [SHORE.rock]: ['rock', 5], [SHORE.marsh]: ['soil', 9], [SHORE.bank]: ['soil', 2.5] };

const inFace = (a, i, u, v) => {
  const x0 = a[i], z0 = a[i + 1], x1 = a[i + POLY], z1 = a[i + POLY + 1], x2 = a[i + 2 * POLY], z2 = a[i + 2 * POLY + 1];
  const p = (x1 - x0) * (v - z0) - (z1 - z0) * (u - x0), q = (x2 - x1) * (v - z1) - (z2 - z1) * (u - x1), r = (x0 - x2) * (v - z2) - (z0 - z2) * (u - x2);
  return (p >= 0 && q >= 0 && r >= 0) || (p <= 0 && q <= 0 && r <= 0);
};
/** Squared distance from a line of a kit, Infinity beyond an end that is not round. */
const fromLine = (a, o, u, v, caps) => {
  const x = a[o], z = a[o + 1], ex = a[o + 2] - x, ez = a[o + 3] - z, s = ((u - x) * ex + (v - z) * ez) / (ex * ex + ez * ez || 1), t = Math.min(1, Math.max(0, s));
  return (s < 0 && !(caps & 1)) || (s > 1 && !(caps & 2)) ? Infinity : (x + ex * t - u) ** 2 + (z + ez * t - v) ** 2;
};

export class Underfoot {
  /** canvas: GroundCanvas, for what HOMES paints; kits: StreetKits. */
  constructor(canvas, kits) { this.canvas = canvas; this.kits = kits; this.kit = null; this.cell = -1; this.u = this.v = 0; this.strips = []; this.faces = []; this.shores = []; }

  /** What lies within NEAR_M of a place, in painter's order. */
  _gather(kit, tx, tz, u, v) {
    const step = TILE_UNITS / CELLS, i = Math.floor(u / step), j = Math.floor(v / step), cell = j * CELLS + i;
    if (this.kit === kit && this.cell === cell && Math.max(Math.abs(u - this.u), Math.abs(v - this.v)) < (NEAR_M / 2) * kit.unit) return;
    Object.assign(this, { kit, cell, u, v }); const { strips, faces, shores } = this, near = NEAR_M * kit.unit; strips.length = faces.length = shores.length = 0;
    const off = (a, b, c, pad) => Math.min(a, b) - pad > c + near || Math.max(a, b) + pad < c - near;
    const lines = (g, take) => { if (!g) return; const { data: { array: a, stride }, offset } = g.attributes.aLine; for (let n = 0, o = offset; n < g.instanceCount; n++, o += stride) take(a, o); };
    const street = (what, last) => (a, o) => { const kind = a[o + 6], half = a[o + 4] * 0.005 * kit.unit; if (kind < last && !off(a[o], a[o + 2], u, half) && !off(a[o + 1], a[o + 3], v, half)) strips.push(a, o, half * half, what[kind] ?? 'grass'); };
    const own = kit.full ? cell : 0, home = this.canvas.guests?.({ x: tx * CELLS + i, y: tz * CELLS + j, zoom: 16 });
    lines(home?.lots, street(HOME, Infinity)); lines(kit.strips[own], street(STREET, FIRST_MARK)); lines(home?.strips, street(HOME, Infinity));
    lines(kit.shores[own], (a, o) => { const rim = RIM[a[o + 4]]; if (rim && !off(a[o], a[o + 2], u, 0) && !off(a[o + 1], a[o + 3], v, 0)) shores.push(a, o, (rim[1] * kit.unit) ** 2, rim[0]); });
    const { data: p, end } = kit.polys, clear = (a, b, c, at) => Math.min(a, b, c) > at + near || Math.max(a, b, c) < at - near;
    for (let o = 0; o < end * POLY; o += 3 * POLY) if (!clear(p[o], p[o + POLY], p[o + 2 * POLY], u) && !clear(p[o + 1], p[o + POLY + 1], p[o + 2 * POLY + 1], v)) faces.push(o);
  }

  /** x, z: a place on the map (Mercator metres). 'asphalt', 'concrete', 'grass', 'soil', 'sand', 'rock', 'water', or null where nothing is painted or known. */
  at(x, z) {
    const fx = (x + HALF_WORLD) / SPAN, fz = (z + HALF_WORLD) / SPAN, tx = Math.floor(fx), tz = Math.floor(fz), u = (fx - tx) * TILE_UNITS, v = (fz - tz) * TILE_UNITS;
    const kit = this.kits.best(tx, tz); if (!kit) return null;
    this._gather(kit, tx, tz, u, v);
    const { strips, faces, shores } = this, { data: p, ground, piers, dry } = kit.polys; let water = false, dries = false, paint = -1;
    for (const o of faces) if (inFace(p, o, u, v)) { const n = o / POLY; if (n >= dry) water = true; else { dries ||= n >= ground; if (n < piers) paint = o; } } // the canvas' own order: land and piers, marsh, water
    if (water && !dries) return 'water';
    for (let i = strips.length - 4; i >= 0; i -= 4) if (fromLine(strips[i], strips[i + 1], u, v, strips[i][strips[i + 1] + 9]) <= strips[i + 2]) return strips[i + 3];
    const cell = (q) => Math.min(SHARE - 1, Math.floor((q / TILE_UNITS) * SHARE)), id = paint < 0 ? 0 : p[paint + 2] & 31;
    if (id && (p[paint + 3] || id === GROUND.timber || kit.share.image.data[(cell(v) * SHARE + cell(u)) * 4 + 1] > 29)) return LAND[id] ?? null; // out of town the photograph knows better
    for (let i = 0; i < shores.length; i += 4) if (fromLine(shores[i], shores[i + 1], u, v, 3) < shores[i + 2]) return shores[i + 3];
    return null;
  }
}
