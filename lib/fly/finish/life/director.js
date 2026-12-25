import { hashU, hash2 } from '../../toy-world/worker/ground-canopy.js';
import { factsOf, placeOf } from '../atlas/index.js';
import { LIFE } from '../atlas/life.js';
import { belongs, belongsHere, belongsNow, KINDS } from './kinds.js';
import { MODE } from './modes.js';
import { BALLOONS, CRATERS, GEYSERS, balloonsAt } from './sites.js';
import { ACROSS, GROUPS, MOST, WORDS } from './table.js';

/**
 * Who is about, round the aircraft. The land is cut into cells; what a cell
 * holds is thrown from its number, so the same herd stands there when one comes
 * back. A cell or two is asked a frame, groups are the smallest thing the main
 * thread ever knows.
 */
export const CELL = 2600; // scene units, some two kilometres at Ohio's latitude
const BLOCK = 8, BLOCKS = MOST / BLOCK, MOVES = new Set([MODE.wedge, MODE.cruise, MODE.trek]);

export class Director {
  constructor(table, rows = null) { this.table = table; this.rows = rows; this.sites = new Map(); this.cells = new Map(); this.groups = new Array(GROUPS).fill(null); this.taken = new Uint8Array(BLOCKS); this.base = [0, 0]; this.version = 0; this.here = []; this.hereAt = null; this.wants = new Set(); this.line = []; this.look = 0; this.greet = 0; }

  reset() { this.groups.forEach((g, i) => g && this._free(i)); this.cells.clear(); this.sites.clear(); this.line.length = 0; this.hereAt = null; this.greet = 0; this.version++; }

  /** Who lives here, by the atlas and the season. */
  _who(c) { const f = factsOf(LIFE, placeOf(c.lat, c.lon)); return [...new Set(Object.values(f).flat())].map((name) => KINDS[name]).filter((r) => r && belongs(r, c)); }

  /** c: { x, z the eye on the map, y, k, t, lat, lon, month, now (atlas.js), landAt(x, z), groundAt(x, z), curtain } */
  update(c) {
    const { x, z, k, t } = c;
    if (!this.hereAt || Math.hypot(x - this.hereAt[0], z - this.hereAt[1]) > 20000 || this.hereAt[2] !== c.month) { this.hereAt = [x, z, c.month]; this.here = this.rows ?? this._who(c); this.wants = new Set(this.here.map((r) => r.model)); this.far = this.here.reduce((m, r) => Math.max(m, r.reach), 0); this._rebase(x, z); }
    if (t - (this.asked ?? -9) > 2) { this.asked = t; this._balloons(c); this._smokes(c); }
    if (this.here.length) { this._cells(c, x, z, k, t); if (!this.line.length && t - (this.greeted ?? -9) > 0.3) { this.greeted = t; if (this.greet < 40 || (c.agl < 1100 && Math.hypot(x - (this.metAt?.[0] ?? x), z - (this.metAt?.[1] ?? z)) > 3500 * k)) this._meet(c); else this.metAt ??= [x, z]; } }
    // One group a frame: has it gone too far, is it still its hour?
    const i = this.look++ % GROUPS, g = this.groups[i]; if (!g) return;
    if (g.death < t - 1.5) { this._free(i); return; }
    if (g.death > 1e8 && !g.fixed) { const [px, pz] = this.place(g, t); if (Math.hypot(px - x, pz - z) > g.row.reach * 1.25 * k + g.row.wide * k || !belongsNow(g.row, c.now)) this.end(g, t); }
  }

  _cells(c, x, z, k, t) {
    // Which cells are in reach, the nearest first; asked for anew when the eye has crossed into another one.
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), at = `${cx},${cz}`;
    if (at !== this.at) {
      this.at = at; const r = Math.ceil((this.far * k) / CELL); this.line.length = 0;
      for (const [key, cell] of this.cells) if (Math.max(Math.abs(cell.i - cx), Math.abs(cell.j - cz)) > r + 1) { for (const g of cell.groups) this.end(g, t); this.cells.delete(key); }
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const key = `${cx + i},${cz + j}`; if (!this.cells.get(key)?.done) this.line.push([i * i + j * j, key, cx + i, cz + j]); } this.line.sort((a, b) => b[0] - a[0]);
    }
    for (let n = c.curtain ? 40 : 2; n-- && this.line.length;) { const [, key, i, j] = this.line.pop(); this._fill(key, i, j, c); }
  }

  /** Where a group is on the map now. */
  place(g, t) { const s = MOVES.has(g.row.mode) && g.row.mode !== MODE.trek ? g.v * (t - g.born) * g.k : 0; return [g.x + Math.sin(g.yaw) * s, g.z - Math.cos(g.yaw) * s]; }

  _fill(key, i, j, c) {
    const cell = this.cells.get(key) ?? { i, j, done: false, groups: [], tries: 0 }, share = (CELL / c.k / 2000) ** 2; this.cells.set(key, cell); let blind = false;
    this.here.forEach((row, q) => {
      if (!belongsNow(row, c.now)) return;
      for (let m = 0; m < Math.ceil(row.often * share); m++) {
        const s = hashU(hashU(i, j ^ 0x51f7), q * 31 + m + 7 * row.kind.length); if (hash2(s, 1) >= (row.often * share) / Math.ceil(row.often * share)) continue;
        for (let tries = 0; tries < 5; tries++) {
          const x = (i + hash2(s, 2 + tries * 2)) * CELL, z = (j + hash2(s, 3 + tries * 2)) * CELL, away = Math.hypot(x - c.x, z - c.z) / c.k; if (away > row.reach) { blind = true; break; }
          const land = this._land(c, x, z, cell.tries > 12), elev = c.groundAt(x, z); if (land < 0 || !Number.isFinite(elev)) { blind = true; break; } // -1: that part of the map is still coming, -2: beyond it; 0: the map says nothing
          if (cell.groups.some((g) => g.seed === s)) break;
          if (!belongsHere(row, { land, elev })) continue;
          if (!this._level(row, c, x, z, elev)) continue;
          const yaw = row.mode === MODE.sail || row.mode === MODE.leap || row.mode === MODE.whale ? this._course(row, s, x, z, c) : undefined; if (yaw === null) continue;
          const g = this._begin(row, s, x, z, elev, c, row.mode === MODE.farm ? { p: [...row.p.slice(0, 3), c.windYaw + Math.PI] } : yaw === undefined ? {} : { yaw }); if (g) cell.groups.push(g); break;
        }
      }
    });
    cell.tries++; cell.done = !blind; if (blind) this.again = true;
  }

  /** The class of the ground; what has not come after a while (a tile that failed) counts as silent, not as unknown for ever. */
  _land(c, x, z, late) { const land = c.landAt(x, z); return land === -1 && late ? 0 : land; }
  _level(row, c, x, z, elev) { return !row.where.flat || [[60, 0], [-60, 0], [0, 60], [0, -60]].every(([a, b]) => Math.abs(c.groundAt(x + a * c.k, z + b * c.k) - elev) < 60 * row.where.flat); }

  /**
   * Whoever comes to a place finds what lives there before them, not two miles off: two kinds, 260 to 900 m ahead, where the
   * ground suits them. And every few kilometres flown low the next ones stand on the way, begun so far off that nobody sees it.
   */
  _meet(c) {
    const kinds = this.here.filter((r) => ([MODE.herd, MODE.sail, MODE.trek, MODE.leap].includes(r.mode) || r.with) && belongsNow(r, c.now)), first = this.greet < 40, reach = first ? 1000 : 2600, met = (row) => this.groups.some((g) => g && g.death > 1e8 && g.row === row && this._ahead(c, g) < reach); let missing = Math.min(3, kinds.length) - kinds.filter(met).length; this.greet++;
    for (const row of kinds) {
      if (missing <= 0) break; if (met(row)) continue; const s = hashU(hashU(Math.round(c.x / 900), Math.round(c.z / 900)), row.kind.length * 7 + row.kind.charCodeAt(0));
      for (let i = 0; i < 14; i++) {
        const d = first ? 260 + 46 * i + row.wide : 1500 + 70 * i, a = c.heading + (hash2(s, i) - 0.5) * (first ? 0.95 : 0.4), x = c.x + Math.sin(a) * d * c.k, z = c.z - Math.cos(a) * d * c.k, land = this._land(c, x, z, this.greet > 14), elev = c.groundAt(x, z); if (land < 0 || !Number.isFinite(elev) || !belongsHere(row, { land, elev }) || !this._level(row, c, x, z, elev)) continue;
        const yaw = row.mode === MODE.sail || row.mode === MODE.leap ? this._course(row, s + i, x, z, c) : row.mode === MODE.trek ? c.heading + 1.1 + hash2(s, 30) : undefined; if (yaw === null) continue;
        if (this._begin(row, s + i, x, z, elev, c, yaw === undefined ? {} : { yaw })) { missing--; break; }
      }
    }
    if (missing <= 0 || !first || this.greet === 40) { this._overhead(c, first); this.greet = 99; this.metAt = [c.x, c.z]; }
  }
  /** Birds at the height one flies at, beside the way: a hawk or a wedge of geese a mile below is a few dark pixels. */
  _overhead(c, first) {
    const kinds = this.here.filter((r) => (r.mode === MODE.soar || r.mode === MODE.wedge) && belongsNow(r, c.now)), s = hashU(Math.round(c.x / 700) ^ 0x2b7, Math.round(c.z / 700)); if (!kinds.length || !(c.agl < 2400)) return;
    for (let i = 0; i < 12; i++) {
      const row = kinds[Math.floor(hash2(s, 40 + i) * kinds.length)], d = first ? 230 + 40 * i : 1500 + 80 * i, a = c.heading + (hash2(s, i) - 0.5) * (first ? 0.75 : 0.12), x = c.x + Math.sin(a) * d * c.k, z = c.z - Math.cos(a) * d * c.k, land = this._land(c, x, z, true), elev = c.groundAt(x, z); if (land < 0 || !Number.isFinite(elev) || !belongsHere(row, { land, elev })) continue;
      const base = Math.min(elev + row.high[1] * 1.6, Math.max(elev + 50, c.y - 14 + (hash2(s, 20 + i) - 0.5) * 36)); if (this._begin(row, s + i, x, z, elev, c, { base, yaw: c.heading + (hash2(s, 30 + i) < 0.5 ? 1 : -1) * (0.5 + 0.7 * hash2(s, 31 + i)) })) return;
    }
  }
  _ahead(c, g) { const [x, z] = this.place(g, c.t), dx = (x - c.x) / c.k, dz = (z - c.z) / c.k; return dx * Math.sin(c.heading) - dz * Math.cos(c.heading) > 0 ? Math.hypot(dx, dz) : 1e9; }

  /** Cells that could not see their ground yet, or whose animals were still too far: asked again twice a second. */
  retry() { if (this.again) { this.again = false; this.at = null; } }

  /** A heading along which a boat's whole lap lies in open water, or null. */
  _course(row, seed, x, z, c) {
    const [a, r] = row.p, spread = row.wide / 2, first = hash2(seed, 24) * Math.PI;
    for (let turn = 0; turn < 6; turn++) {
      const yaw = first + (turn * Math.PI) / 6, fx = Math.sin(yaw), fz = -Math.cos(yaw), wet = (ahead, side) => { const land = c.landAt(x + (fx * ahead - fz * side) * c.k, z + (fz * ahead + fx * side) * c.k); return land === 8 || land === 11; };
      if ([-1, -0.5, 0, 0.5, 1].every((q) => wet(q * (a + r + spread), r + spread) && wet(q * (a + r + spread), -r - spread))) return yaw;
    }
    return null;
  }

  /** Balloons over the places of sites.js, while it is their hour. */
  _balloons(c) {
    for (const [name, [lat, lon, , wide, great]] of Object.entries(BALLOONS)) {
      const away = Math.hypot((lat - c.lat) * 111.2, (lon - c.lon) * 111.2 * Math.cos((lat * Math.PI) / 180)), up = this.sites.get(name); if (away > 24 + (up ? 4 : 0) && !up) continue;
      const n = away > 28 ? 0 : balloonsAt(name, { ...c.now, rises: c.rises, month: c.month, day: c.day, vis: c.vis });
      if (!n) { if (up) { for (const g of up) this.end(g, c.t); this.sites.delete(name); } continue; } if (up) continue;
      const R = 6378137, x = (lon * Math.PI * R) / 180, z = -Math.asinh(Math.tan((lat * Math.PI) / 180)) * R, elev = c.groundAt(x, z), list = []; if (!Number.isFinite(elev)) continue;
      for (let left = Math.min(n, 480), i = 0; left > 0; i++) { const s = hashU(Math.round(lat * 1000), i * 7 + 3), row = KINDS[great && i % 3 !== 2 ? 'greatballoon' : 'balloon'], many = Math.min(left, 16), a = hash2(s, 1) * 6.283, d = wide * 0.55 * Math.sqrt(hash2(s, 2)); left -= many; this.wants.add(row.model); const g = this.fix(row, s, x + Math.cos(a) * d * c.k, z + Math.sin(a) * d * c.k, many, { elev, wide: Math.min(row.wide, wide * 0.6), yaw: c.windYaw }, c); if (g) list.push(g); }
      if (list.length) this.sites.set(name, list);
    }
  }
  /** Smoke over the volcanoes of sites.js; geysers, each by the clock on the wall. */
  _smokes(c) {
    const now = Date.now() / 1000;
    for (const [list, far] of [[CRATERS, 42], [GEYSERS, 14]]) for (const [name, [lat, lon, a, b, high]] of Object.entries(list)) {
      const away = Math.hypot((lat - c.lat) * 111.2, (((lon - c.lon + 540) % 360) - 180) * 111.2 * Math.cos((lat * Math.PI) / 180)), up = this.sites.get(name), plays = list === CRATERS || now % (a * 60) < b; if (!up && away > far) continue;
      if (up) { if (away > far + 8 || !plays) { for (const g of up) this.end(g, c.t); this.sites.delete(name); } continue; } if (!plays) continue;
      const R = 6378137, x = (lon * Math.PI * R) / 180, z = -Math.asinh(Math.tan((lat * Math.PI) / 180)) * R, elev = c.groundAt(x, z); if (!Number.isFinite(elev)) continue;
      const size = list === CRATERS ? a : high, row = KINDS[list === CRATERS ? b : 'geyser'], g = this.fix({ ...row, size: [size, size] }, hashU(Math.round(lat * 1000), Math.round(lon * 1000)), x, z, row.n[0], { elev, k: 1 / Math.cos((lat * Math.PI) / 180) }, c); if (g) this.sites.set(name, [g]);
    }
  }
  /** A group that a list or the map puts there; it goes when `end` says so. */
  fix(row, seed, x, z, n, more, c) { this.wants.add(row.model); const g = this._begin(row, seed >>> 0, x, z, 0, c, { ...more, fixed: true, n }); return g; }

  _begin(row, seed, x, z, elev, c, more = {}) {
    const i = this.groups.indexOf(null), n = more.n ?? Math.round(row.n[0] + (row.n[1] - row.n[0]) * hash2(seed, 21) ** 1.3), need = Math.ceil(n / BLOCK); if (i < 0 || (!more.fixed && this.groups.reduce((k, g) => k + (g ? 1 : 0), 0) > GROUPS - 64)) return null; // room is kept for what the map and the lists put there: two thousand cones had left none for a hundred balloons
    let at = 0, run = 0; for (; at < BLOCKS && run < need; at++) run = this.taken[at] || (at % (ACROSS / BLOCK) === 0 && need <= ACROSS / BLOCK && run) ? (this.taken[at] ? 0 : 1) : run + 1; if (run < need) return null; at -= need; this.taken.fill(1, at, at + need);
    const g = { row, seed, i, first: at * BLOCK, blocks: [at, need], n, x, z, k: c.k, yaw: this._yaw(row, seed, c), v: row.v * (0.92 + 0.16 * hash2(seed, 22)), born: c.curtain ? c.t - 5 : c.t, death: 1e9, base: row.high ? row.high[0] + (row.high[1] - row.high[0]) * hash2(seed, 23) + (row.mode === MODE.herd || row.mode === MODE.trek ? 0 : elev) : 0, ...more };
    this.groups[i] = g; this._write(g);
    if (row.trail && !more.plain) this._along(KINDS[row.trail[0]], g, { n: row.trail[1], yaw: g.yaw, v: g.v }, c);
    if (row.with && !more.plain) row.with.forEach(([kind, many, far], q) => { const a = hash2(seed, 50 + q) * 6.283; if (!this.rows) this._along(KINDS[kind], g, { n: Math.round(many * (0.6 + 0.8 * hash2(seed, 60 + q))), x: x + Math.sin(a) * far * c.k, z: z + Math.cos(a) * far * c.k, wide: far * 0.45 }, c); });
    return g;
  }
  /** One that belongs to another: it comes and goes with it. */
  _along(row, g, more, c) { this.wants.add(row.model); const o = this._begin(row, g.seed, more.x ?? g.x, more.z ?? g.z, 0, c, { plain: true, ...more }); if (o) (g.too ??= []).push(o); }
  _yaw(row, seed, c) { return row.mode === MODE.farm ? 0.35 + hash2(seed, 24) * 0.5 : row.mode === MODE.wedge ? (c.lat > 0 === [9, 10, 11, 12, 1].includes(c.month) ? Math.PI : 0) + (hash2(seed, 24) - 0.5) * 2.2 : hash2(seed, 24) * 2 * Math.PI; }

  _write(g) {
    const { row } = g, a = this.table.groups.image.data, s = this.table.seats.image.data, clip = (name, every) => { const [from, n] = this.films?.[row.model]?.[name] ?? [0, 1]; return [from, n, every, 0]; };
    a.set([g.x - this.base[0], g.z - this.base[1], g.base, row.mode, g.yaw, g.v, g.wide ?? row.wide, (g.seed % 9973) / 100, g.born, g.death, g.n, 1, ...clip(row.clips[0], row.clips[1]), ...clip(row.clips[2], row.clips[3]), row.heel ?? 0, g.elev ?? 0, g.elev === undefined ? 0 : 1, 0, ...(g.p ?? row.p), 0, row.tilt ?? 0, ...row.size], g.i * WORDS * 4);
    for (let q = 0; q < g.blocks[1] * BLOCK; q++) s.set(q < g.n ? [g.i, q, hash2(g.seed, q + 40) * 61.7 + 0.31, 0] : [-1, 0, 0, 0], (g.first + q) * 4);
    this.table.dirty = true; this.version++;
  }
  end(g, t) { for (const o of g.too ?? []) this.end(o, t); if (this.groups[g.i] === g && g.death > 1e8) { g.death = t; this.table.groups.image.data[g.i * WORDS * 4 + 9] = t; this.table.dirty = true; } }
  _free(i) { const g = this.groups[i], s = this.table.seats.image.data; this.taken.fill(0, g.blocks[0], g.blocks[0] + g.blocks[1]); s.fill(-1, g.first * 4, (g.first + g.blocks[1] * BLOCK) * 4); this.groups[i] = null; this.table.dirty = true; this.version++; }
  _rebase(x, z) { this.base = [Math.round(x), Math.round(z)]; for (const g of this.groups) if (g) this._write(g); }
  /** A model has come: its film's rows are known now. */
  dress(films) { this.films = films; for (const g of this.groups) if (g) this._write(g); }
}
