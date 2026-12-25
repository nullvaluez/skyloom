import { hashU } from '../../toy-world/worker/ground-canopy.js';
import { belongsNow, KINDS } from './kinds.js';
import { FIRST } from './stands.js';

/**
 * Ski lifts and cable cars, where the map draws them: towers every hundred
 * metres on the ground as it is drawn, the rope over them, chairs and cabins on
 * it by day, skiers beside it while there is snow, a groomer with its lamps by
 * night. The lines come from a worker, the rest is five groups of the director.
 */
const SPAN = (2 * Math.PI * 6378137) / 4096, HIGH = { chair_lift: 11.5, mixed_lift: 12, gondola: 15, cable_car: 26 }, EVERY = { chair_lift: 95, mixed_lift: 100, gondola: 130, cable_car: 420 }, GAP = { chair_lift: 24, mixed_lift: 40, gondola: 95, cable_car: 5000 };

export class Lifts {
  constructor(director, table) { this.director = director; this.table = table; this.tiles = new Map(); this.lines = []; this.free = 0; this.look = 0; }
  dispose() { this.worker?.terminate(); this.worker = null; }
  reset() { for (const l of this.lines) this._down(l, 0); this.lines.length = 0; this.tiles.clear(); this.free = 0; this.at = null; }

  /** c: the director's, with `snow` (is there snow on the slopes of this season) and high (metres of the land here). */
  update(c) {
    const { x, z, k } = c, tx = Math.floor(x / SPAN + 2048), ty = Math.floor(z / SPAN + 2048), at = `${tx}/${ty}`;
    if (at !== this.at && c.high > 250) {
      this.at = at; this.worker ??= this._hire();
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const key = `${tx + i}/${ty + j}`; if (!this.tiles.has(key)) { this.tiles.set(key, true); this.worker.postMessage({ x: tx + i, y: ty + j }); } }
    }
    // One line a frame: is it near enough to stand, has its ground changed, is it still its hour?
    const l = this.lines[this.look++ % Math.max(1, this.lines.length)]; if (!l) return;
    const d = Math.hypot(l.cx - x, l.cz - z) / k - l.long / 2; if (d > 5600) return void (l.up && d > 6500 && this._down(l, c.t)); if (!l.up && d < 5200) return this._up(l, c); if (l.up && c.t - l.seen > 1.5) this._check(l, c);
  }
  _hire() { const w = new Worker(new URL('./life.worker.js', import.meta.url), { type: 'module' }); w.onmessage = ({ data }) => { for (const { way, points } of data.lifts ?? []) this._add(way, points); if (data.error) this.tiles.delete(`${data.x}/${data.y}`); }; return w; }
  _add(way, points) {
    const n = points.length / 2, along = [0]; for (let i = 1; i < n; i++) along.push(along[i - 1] + Math.hypot(points[i * 2] - points[i * 2 - 2], points[i * 2 + 1] - points[i * 2 - 1]));
    const cx = (points[0] + points[n * 2 - 2]) / 2, cz = (points[1] + points[n * 2 - 1]) / 2, k = Math.cosh((cz / 6378137)), long = along[n - 1] / k; if (long < 220) return; // k: scene units a true metre at that latitude
    this.lines.push({ way, points, along, k, cx, cz, long, up: false, seed: hashU(Math.round(points[0]), Math.round(points[1])), groups: [] });
  }
  /** Heights of its towers' feet on the drawn ground, or null while the ground is not there. */
  _feet(l, c) {
    const n = Math.max(2, Math.round(l.long / EVERY[l.way]) + 1), out = []; let j = 1;
    for (let i = 0; i < n; i++) { const s = (l.along[l.along.length - 1] * i) / (n - 1); while (j < l.along.length - 1 && l.along[j] < s) j++; const u = (s - l.along[j - 1]) / Math.max(1e-6, l.along[j] - l.along[j - 1]), x = l.points[j * 2 - 2] + (l.points[j * 2] - l.points[j * 2 - 2]) * u, z = l.points[j * 2 - 1] + (l.points[j * 2 + 1] - l.points[j * 2 - 1]) * u, y = c.groundAt(x, z); if (!Number.isFinite(y)) return null; out.push([x, z, y]); }
    if (out[0][2] > out[n - 1][2]) out.reverse(); return out; // it climbs from its first tower to its last
  }
  _write(l, feet) {
    const a = this.table.ways.image.data, high = HIGH[l.way]; feet.forEach(([x, z, y], i) => a.set([(x - l.cx) / l.k, y + high, (z - l.cz) / l.k, (l.long * i) / (feet.length - 1)], (l.first + i) * 4)); this.table.ways.needsUpdate = true; l.feet = feet;
  }
  _up(l, c) {
    const feet = this._feet(l, c); if (!feet) return; const { director: D } = this; l.seen = c.t; l.up = true;
    if (this.free + feet.length > FIRST) { const keep = this.lines.filter((o) => o.up && o !== l); this.free = 0; for (const o of keep) this._down(o, c.t); }
    l.first = this.free; this.free += feet.length; l.room = feet.length; this._write(l, feet);
    l.day = c.now.sun > 2;
    const add = (row, n, gap, more = {}) => { if (!belongsNow(row, c.now)) return; const g = D.fix(row, l.seed ^ n, l.cx, l.cz, n, { p: [l.first, feet.length, l.long, gap], k: l.k, v: row.v, ...more }, c); if (g) l.groups.push(g); }, ride = l.way === 'gondola' || l.way === 'cable_car' ? KINDS.cabin : KINDS.chair;
    add(KINDS.pylon, feet.length, l.long / (feet.length - 1) - 1e-3);
    if (ride === KINDS.cabin || c.snow) add(ride, Math.max(2, Math.min(120, Math.floor((2 * l.long) / GAP[l.way]))), Math.max(GAP[l.way], (2 * l.long) / Math.max(2, Math.min(120, Math.floor((2 * l.long) / GAP[l.way])))));
    const yaw = (i, j) => Math.atan2(feet[j][0] - feet[i][0], -(feet[j][1] - feet[i][1])), last = feet.length - 1;
    for (const [i, j] of [[0, 1], [last, last - 1]]) { const g = D.fix(KINDS.station, l.seed + i, feet[i][0], feet[i][1], 1, { k: l.k, yaw: yaw(i, j) }, c); if (g) l.groups.push(g); }
    if (c.snow && feet[last][2] - feet[0][2] > 70) { add(KINDS.skier, Math.min(48, Math.round(l.long / 32)), 41); add(KINDS.groomer, 1, 300); }
  }
  /** The ground under it is drawn finer as one comes near: then its towers stand anew. When the day ends or begins others take the slope. */
  _check(l, c) { l.seen = c.t; if (l.day !== c.now.sun > 2) return void this._down(l, c.t); const feet = this._feet(l, c); if (feet && feet.length === l.room && feet.some((f, i) => Math.abs(f[2] - l.feet[i][2]) > 0.4)) this._write(l, feet); }
  _down(l, t) { for (const g of l.groups) this.director.end(g, t); l.groups = []; l.up = false; }
}
