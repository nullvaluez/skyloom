import { hashU, hash2 } from '../../toy-world/worker/ground-canopy.js';
import { FINISH_LIFE_CFG } from '../../finish-line.js';
import { factsOf, placeOf } from '../atlas/index.js';
import { LIFE } from '../atlas/life.js';
import { belongs, belongsHere, belongsNow, KINDS } from './kinds.js';
import { MODE } from './modes.js';
import { BALLOONS, CRATERS, GEYSERS, VENTS, balloonsAt, greatHerds } from './sites.js';
import { ACROSS, GROUPS, MOST, WORDS } from './table.js';

/**
 * Who is about, round the aircraft. The land is cut into cells; what a cell
 * holds is thrown from its number, so the same herd stands there when one comes
 * back. A cell or two is asked a frame, groups are the smallest thing the main
 * thread ever knows.
 */
export const CELL = 2600; // scene units, some two kilometres at Ohio's latitude
/** Something new comes to meet the player every so many metres of low flight: eight seconds at a cruise. */
const PACE = 1500;
/** What flies at the player's own height comes in turn: whichever has waited longest for its size of a pause (s). After the first two minutes the pauses grow, so that it stays an event. */
const PAUSE = { geese: 27, plane: 21, hawk: 12, airship: 1500 };
const BLOCK = 8, BLOCKS = MOST / BLOCK, MOVES = new Set([MODE.wedge, MODE.cruise]);

export class Director {
  constructor(table, rows = null) { this.table = table; this.rows = rows; this.sites = new Map(); this.cells = new Map(); this.groups = new Array(GROUPS).fill(null); this.taken = new Uint8Array(BLOCKS); this.base = [0, 0]; this.version = 0; this.here = []; this.hereAt = null; this.wants = new Set(); this.line = []; this.look = 0; this.greet = 0; }

  reset() { this.groups.forEach((g, i) => g && this._free(i)); this.cells.clear(); this.sites.clear(); this.line.length = 0; this.hereAt = null; this.greet = 0; this.sky = 0; this.roostAt = -1e9; this.metIn = {}; this.from = null; this.metAt = null; this.version++; }

  /** Who lives here, by the atlas and the season. */
  _who(c) { const f = factsOf(LIFE, placeOf(c.lat, c.lon)); return [...new Set(Object.values(f).flat())].filter((name) => !FINISH_LIFE_CFG.unseen?.includes(name)).map((name) => KINDS[name]).filter((r) => r && belongs(r, c)); }

  /** c: { x, z the eye on the map, y, k, t, lat, lon, month, now (atlas.js), landAt(x, z), groundAt(x, z), curtain } */
  update(c) {
    const { x, z, k, t } = c;
    if (!this.hereAt || Math.hypot(x - this.hereAt[0], z - this.hereAt[1]) > 20000 || this.hereAt[2] !== c.month) { this.hereAt = [x, z, c.month]; this.here = this.rows ?? this._who(c); this.wants = new Set(this.here.map((r) => r.model)); this.far = this.here.reduce((m, r) => Math.max(m, r.reach), 0); this._rebase(x, z); }
    if (t - (this.asked ?? -9) > 2) { this.asked = t; this._balloons(c); this._smokes(c); this._vents(c); }
    this._scare(c);
    if (this.here.length) { this._cells(c, x, z, k, t); if (!this.line.length && t - (this.greeted ?? -9) > 0.3) { this.greeted = t; if (this.greet < 40 || (c.agl < 1100 && Math.hypot(x - (this.metAt?.[0] ?? x), z - (this.metAt?.[1] ?? z)) > (c.agl < 900 ? PACE : 3500) * k)) this._meet(c); else this.metAt ??= [x, z]; } }
    if (this.sky && !c.curtain) { this._overhead(c, this.sky === 2); this.sky = 0; } // not behind the curtain: they would be past before one sees them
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
  place(g, t) {
    if (g.row.mode === MODE.stream) { const s = g.p[0] + g.v * (t - g.at), w = (g.seed % 9973) / 100, aside = 70 * Math.sin(s * 0.0031 + w * 2) + 26 * Math.sin(s * 0.0097 + w * 3), f = Math.sin(g.yaw), q = Math.cos(g.yaw); return [g.x + (f * s + q * aside) * g.k, g.z + (f * aside - q * s) * g.k]; } // `beaten` in table.js
    const s = MOVES.has(g.row.mode) ? g.v * (t - g.born) * g.k : 0; return [g.x + Math.sin(g.yaw) * s, g.z - Math.cos(g.yaw) * s];
  }

  /** A jet comes in low: a herd bolts away from it in one cloud of dust, a march breaks into a gallop along its way. */
  _scare(c) {
    const dt = Math.min(0.1, c.t - (this.ran ?? c.t)), loud = c.agl < 330 && !c.curtain; this.ran = c.t; if (!(dt > 0)) return;
    const a = this.table.groups.image.data;
    for (const g of this.groups) {
      if (!g || !g.row.runs || g.death < 1e8) continue; const march = g.row.mode === MODE.stream, { runs } = g.row;
      if (loud && !(g.fear > c.t + 2)) {
        const [x, z] = this.place(g, c.t), dx = (x - c.x) / c.k, dz = (z - c.z) / c.k;
        if (Math.hypot(dx, dz) < 300 + (march ? 60 : g.row.wide)) {
          if (!g.haste && !march) { // away from the noise, but not into a lake or a village
            const away = Math.atan2(dx + 260 * Math.sin(c.heading), -(dz - 260 * Math.cos(c.heading))); g.flee = [0, 0.7, -0.7, 1.4, -1.4].map((b) => away + b + 0.3 * (hash2(g.seed, 71) - 0.5)).find((b) => { const land = c.landAt(x + Math.sin(b) * 130 * c.k, z - Math.cos(b) * 130 * c.k); return land <= 0 || !g.row.where.land || g.row.where.land.includes(land); }) ?? away;
            if (c.now.temp > 8 && !c.now.wet) { this.wants.add(KINDS.marchdust.model); const n = Math.min(44, 10 + g.n), d = this._begin(KINDS.marchdust, hashU(g.seed, 5), x, z, 0, c, { plain: true, n, yaw: g.flee, v: runs * 0.8, p: [-0.4 * g.row.wide, 5, 1.5 * g.row.wide, 1.5 * g.row.wide], wide: g.row.wide }); if (d) { d.brief = c.t + 7; } }
          }
          g.fear = c.t + 5 + 4 * hash2(g.seed, 70);
        }
      }
      if (g.brief && c.t > g.brief) { this.end(g, c.t); continue; }
      const on = g.fear > c.t; if (!on && !g.haste) continue; g.haste = on ? Math.min(1, (g.haste ?? 0) + dt / 1.3) : Math.max(0, g.haste - dt / 3.2); const w = g.i * WORDS * 4;
      if (march) { g.p[0] += g.v * (c.t - g.at); g.at = c.t; g.v = g.pace + (runs - g.pace) * g.haste; a[w + 5] = g.v; a[w + 23] = g.at; a[w + 24] = g.p[0]; }
      else { const s = runs * g.haste * dt; g.x += Math.sin(g.flee) * s * g.k; g.z -= Math.cos(g.flee) * s * g.k; g.ran = (g.ran ?? 0) + s; a[w] = g.x - this.base[0]; a[w + 1] = g.z - this.base[1]; a[w + 23] = g.haste; a[w + 25] = g.row.leap; a[w + 26] = g.ran % 4000; a[w + 27] = g.flee; }
      this.table.dirty = true;
    }
  }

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
   * Whoever comes to a place finds what lives there before them, not two miles off: the great march first, then the water and who
   * stands round it, then the rest, three to six seconds of flight ahead, where the ground suits them. And every few kilometres
   * flown low the next ones stand on the way, begun so far off that nobody sees it.
   */
  _meet(c) {
    const rank = (r) => (r.mode === MODE.stream ? 0 : r.with ? 1 : 2), first = this.greet < 40, v = Math.max(50, c.speed ?? 100), near = first ? Math.max(240, v * 2.6) : 1500, reach = first ? near + 700 : 2600;
    const kinds = this.here.filter((r) => ([MODE.herd, MODE.sail, MODE.trek, MODE.stream, MODE.leap].includes(r.mode) || r.with) && belongsNow(r, c.now)).sort((a, b) => rank(a) - rank(b)), met = (row) => this.groups.some((g) => g && g.death > 1e8 && g.row === row && this._ahead(c, g) < reach);
    // There is one great march at a time, and it takes most of the seats: one that lies behind us makes room, and we ask again when it has gone.
    const old = first ? [] : this.groups.filter((g) => g && g.row.mode === MODE.stream && g.row.bunches && this._ahead(c, g) > 4e3); if (old.length) { for (const g of old) this.end(g, c.t); return; }
    let missing = Math.min(4, kinds.length) - kinds.filter(met).length; this.greet++;
    for (const row of kinds) {
      if (missing <= 0) break; if (met(row)) continue; const s = hashU(hashU(Math.round(c.x / 900), Math.round(c.z / 900)), row.kind.length * 7 + row.kind.charCodeAt(0)), march = row.mode === MODE.stream, side = hash2(s, 30) < 0.5 ? 1 : -1;
      for (let i = 0; i < 14; i++) {
        // The water and who drinks there comes first, a little beside the way; three seconds later the march crosses under the nose; the rest stands farther to the sides.
        const d = first ? v * (march ? 6.4 : row.with ? 3.6 : 4.6) + 44 * i : near + 70 * i + (march ? 260 : row.with ? 0 : row.wide), a = c.heading + (march ? 0 : row.with ? Math.atan2(118 + 34 * hash2(s, i), d) /* to the right: on the left our own aircraft hides it */ : (hash2(s, i) < 0.5 ? 1 : -1) * (0.3 + 0.4 * hash2(s, i + 50))), x = c.x + Math.sin(a) * d * c.k, z = c.z - Math.cos(a) * d * c.k, land = this._land(c, x, z, this.greet > 14), elev = c.groundAt(x, z); if (land < 0 || !Number.isFinite(elev) || !belongsHere(row, { land, elev }) || !this._level(row, c, x, z, elev)) continue;
        // The march comes from one side, passes under the nose and draws away on the other.
        const yaw = row.mode === MODE.sail || row.mode === MODE.leap ? this._course(row, s + i, x, z, c) : march ? c.heading + side * (0.46 + 0.16 * hash2(s, 31)) /* slanting away: a river of them, not a line across */ : row.mode === MODE.trek ? c.heading + 1.1 + 0.8 * hash2(s, 30) : undefined; if (yaw === null) continue;
        if (this._begin(row, s + i, x, z, elev, c, yaw === undefined ? {} : { yaw })) { missing--; break; }
      }
    }
    if (missing <= 0 || !first || this.greet === 40) { this.sky = first ? 2 : 1; this.greet = 99; this.metAt = [c.x, c.z]; }
  }
  /** Birds at the height one flies at: a hawk or a wedge of geese a mile below is a few dark pixels. first: the player has only just come. */
  _overhead(c, first) {
    const kinds = this.here.filter((r) => (r.mode === MODE.soar || r.mode === MODE.wedge || r.mode === MODE.cruise || r.mode === MODE.flock) && belongsNow(r, c.now)), s = hashU(Math.round(c.x / 700) ^ 0x2b7, Math.round(c.z / 700)), geese = kinds.find((r) => r.mode === MODE.wedge), v = Math.max(50, c.speed ?? 100); if (!kinds.length || !(c.agl < 2600)) return;
    // Starlings before they sleep: one cloud of them, beside the way.
    const roost = this.here.find((r) => r.mode === MODE.flock && belongsNow(r, c.now)); if (roost && c.t - (this.roostAt ?? -1e9) > 75) {
      const lead = Math.min(2600, v * (first ? 9 : 14)), gap = (hash2(s, 64) < 0.5 ? 1 : -1) * (150 + 90 * hash2(s, 65)), dx = Math.sin(c.heading), dz = -Math.cos(c.heading), x = c.x + (dx * lead - dz * gap) * c.k, z = c.z + (dz * lead + dx * gap) * c.k, elev = c.groundAt(x, z), land = this._land(c, x, z, true);
      if (land >= 0 && Number.isFinite(elev) && belongsHere(roost, { land, elev }) && this._begin(roost, s, x, z, elev, c, { base: Math.max(elev + 95, c.y - 20 - 70 * hash2(s, 66)) })) { this.roostAt = c.t; return; }
    }
    const met = (this.metIn ??= {}), planes = kinds.filter((r) => r.mode === MODE.cruise && r.kind !== 'airship'), ship = kinds.find((r) => r.kind === 'airship'), today = this.sure || hash2(hashU(Math.round(c.lat * 2.5), Math.round(c.lon * 2)), c.day ?? 1) < 0.22, /* one day in five there is one over this county */ soars = c.agl > 1500 ? [] : kinds.filter((r) => r.mode === MODE.soar), slow = 1 + Math.min(1.6, Math.max(0, (c.t - (this.from ??= c.t) - 60) / 110));
    const ways = { geese: () => geese && this._geese(geese, c, first, s), plane: () => !first && planes.length && this._crosses(planes[hashU(s, 39) % planes.length], c, s), airship: () => !first && ship && today && this._ship(ship, c, s), hawk: () => soars.length && this._soars(soars, c, first, s) };
    const waits = (name) => (c.t - (met[name] ?? (name === 'geese' ? -2e9 : -1e9))) / (PAUSE[name] * slow);
    for (const name of Object.keys(ways).sort((a, b) => waits(b) - waits(a))) if (waits(name) >= 1 && ways[name]()) { met[name] = c.t; return; }
  }
  /** An airship: two miles off to the side, a silver seed that grows for a minute and hardly moves. */
  _ship(row, c, s) {
    const lead = 2700 + 900 * hash2(s, 90), side = hash2(s, 91) < 0.5 ? 1 : -1, gap = side * (360 + 380 * hash2(s, 92)), dx = Math.sin(c.heading), dz = -Math.cos(c.heading), x = c.x + (dx * lead - dz * gap) * c.k, z = c.z + (dz * lead + dx * gap) * c.k, elev = c.groundAt(x, z); if (!Number.isFinite(elev) || !belongsHere(row, { land: 0, elev })) return false;
    return !!this._begin(row, s, x, z, elev, c, { base: Math.min(elev + 900, Math.max(elev + 290, c.y + 25)), yaw: c.heading - side * (0.9 + 0.8 * hash2(s, 93)), v: row.v, p: row.p });
  }
  /** A bird of prey in rising air, beside the way and at one's own height. */
  _soars(soars, c, first, s) {
    const v = Math.max(50, c.speed ?? 100);
    for (let i = 0; i < 12; i++) {
      const row = soars[Math.floor(hash2(s, 40 + i) * soars.length)], d = v * (first ? 3 : 7.5) + 60 * i, a = c.heading + (hash2(s, i) - 0.5) * (first ? 0.5 : 0.16), x = c.x + Math.sin(a) * d * c.k, z = c.z - Math.cos(a) * d * c.k, land = this._land(c, x, z, true), elev = c.groundAt(x, z); if (land < 0 || !Number.isFinite(elev) || !belongsHere(row, { land, elev })) continue;
      if (this._begin(row, s + i, x, z, elev, c, { base: Math.min(elev + row.high[1] * 1.6, Math.max(elev + 50, c.y - 14 + (hash2(s, 20 + i) - 0.5) * 36)), yaw: c.heading + 1 })) return true;
    }
    return false;
  }
  /** Somebody out for an afternoon's flight: he crosses ahead, a little below, near enough to read which way his wheels hang. */
  _crosses(row, c, s) {
    const v = Math.max(50, c.speed ?? 100), lead = Math.min(2600, v * 9), side = hash2(s, 60) < 0.5 ? 1 : -1, course = c.heading + side * (1.0 + 0.7 * hash2(s, 61)), gap = side * -(105 + 70 * hash2(s, 62)), late = (lead / v) * row.v, dx = Math.sin(c.heading), dz = -Math.cos(c.heading);
    const x = c.x + (dx * lead - dz * gap - Math.sin(course) * late) * c.k, z = c.z + (dz * lead + dx * gap + Math.cos(course) * late) * c.k, elev = c.groundAt(x, z); if (!Number.isFinite(elev) || !belongsHere(row, { land: 0, elev })) return false;
    return !!this._begin(row, s, x, z, elev, c, { base: Math.max(elev + 170, c.y - 34 - 40 * hash2(s, 63)), yaw: course, v: row.v, p: [12, row.p[1], 0, 0] });
  }
  /**
   * Geese on their way are never one V but a flight of them, strung over a kilometre of sky. They cross the player's own way at the
   * player's own height, so that one has them before one for some seconds as fine lines that beat, and flies through a gap of theirs.
   */
  _geese(row, c, first, s) {
    const v = Math.max(50, c.speed ?? 100), lead = Math.min(2700, v * (first ? 7 : 10.5)), side = hash2(s, 30) < 0.5 ? 1 : -1, course = c.heading + side * (0.85 + 0.55 * hash2(s, 31)), many = 6 + Math.floor(4 * hash2(s, 32)), dx = Math.sin(c.heading), dz = -Math.cos(c.heading), gx = Math.sin(course), gz = -Math.cos(course);
    const elev = c.groundAt(c.x + dx * lead * c.k, c.z + dz * lead * c.k); if (!Number.isFinite(elev) || !belongsHere(row, { land: 0, elev })) return false; let lead1 = null; // what lies under them is all one to geese
    for (let q = 0; q < many; q++) {
      // The gap: so far to the side of our way each is when we come to it; q % 2 which side.
      const along = Math.max(v * 2, lead + (q - many * 0.3) * (100 + 90 * hash2(s, 40 + q))), gap = (q % 2 ? 1 : -1) * (q < 2 ? 80 + 34 * hash2(s, 50 + q) : 105 + 260 * hash2(s, 50 + q)), late = (along / v) * row.v;
      const x = c.x + (dx * along - dz * gap - gx * late) * c.k, z = c.z + (dz * along + dx * gap - gz * late) * c.k, more = { x, z, n: q ? 7 + 2 * Math.floor(17 * hash2(s, 60 + q) ** 1.4) : 37, base: Math.max(elev + 42, c.y + (q < 2 ? 24 + 16 * hash2(s, 70 + q) : (hash2(s, 70 + q) - 0.22) * 105)) /* seen from below against the sky a V is a V, at eye level it is a line */, yaw: course + (hash2(s, 80 + q) - 0.5) * 0.10, v: row.v };
      if (!q) { lead1 = this._begin(row, s, x, z, elev, c, more); if (!lead1) return false; } else this._along(row, lead1, { ...more, cast: q }, c);
    }
    return true;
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
      const size = list === CRATERS ? a : high, seed = hashU(Math.round(lat * 1000), Math.round(lon * 1000)), k = 1 / Math.cos((lat * Math.PI) / 180), put = (kind, much, more) => this.fix({ ...KINDS[kind], size: [much, much] }, seed, x, z, KINDS[kind].n[0], { elev, k, ...more }, c), lake = list === CRATERS && high > 1 ? high : 0, fire = list === CRATERS ? (high ? 1 : 0.12) : 0;
      const all = [put(list === CRATERS ? b : 'geyser', size, { yaw: fire }), lake && put('lava', lake / 54, { base: 3 }), high && list === CRATERS && put('sparks', lake ? 0.5 * size : size, { yaw: lake ? 2 : 1 })].filter(Boolean); if (all.length) this.sites.set(name, all);
    }
  }
  /** Hot springs: on a cold day each stands under a column of its own. */
  _vents(c) {
    const cold = c.now.temp < 9;
    for (const [name, list] of Object.entries(VENTS)) {
      const [lat, lon] = list[0], away = Math.hypot((lat - c.lat) * 111.2, (((lon - c.lon + 540) % 360) - 180) * 111.2 * Math.cos((lat * Math.PI) / 180)), key = `vents ${name}`, up = this.sites.get(key);
      if (up && (away > 22 || !cold)) { for (const g of up) this.end(g, c.t); this.sites.delete(key); } if (up || away > 16 || !cold) continue; const R = 6378137, k = 1 / Math.cos((lat * Math.PI) / 180), all = [];
      for (const [la, lo, size] of list) { const x = (lo * Math.PI * R) / 180, z = -Math.asinh(Math.tan((la * Math.PI) / 180)) * R, elev = c.groundAt(x, z); if (!Number.isFinite(elev)) break; const g = this.fix({ ...KINDS.steam, size: [size, size] }, hashU(Math.round(la * 1e4), Math.round(lo * 1e4)), x, z, 40, { elev, k, yaw: 0 }, c); if (g) all.push(g); }
      if (all.length) this.sites.set(key, all);
    }
  }
  /** A group that a list or the map puts there; it goes when `end` says so. */
  fix(row, seed, x, z, n, more, c) { this.wants.add(row.model); const g = this._begin(row, seed >>> 0, x, z, 0, c, { ...more, fixed: true, n }); return g; }

  _begin(row, seed, x, z, elev, c, more = {}) {
    const i = this.groups.indexOf(null), n = more.n ?? Math.round(row.n[0] + (row.n[1] - row.n[0]) * hash2(seed, 21) ** 1.3), need = Math.ceil(n / BLOCK); if (i < 0 || (!more.fixed && this.groups.reduce((k, g) => k + (g ? 1 : 0), 0) > GROUPS - 64)) return null; // room is kept for what the map and the lists put there: two thousand cones had left none for a hundred balloons
    let at = 0, run = 0; for (; at < BLOCKS && run < need; at++) run = this.taken[at] || (at % (ACROSS / BLOCK) === 0 && need <= ACROSS / BLOCK && run) ? (this.taken[at] ? 0 : 1) : run + 1; if (run < need) return null; at -= need; this.taken.fill(1, at, at + need);
    const g = { row, seed, i, first: at * BLOCK, blocks: [at, need], n, x, z, k: c.k, yaw: this._yaw(row, seed, c), v: row.v * (0.92 + 0.16 * hash2(seed, 22)), born: c.curtain ? c.t - 5 : c.t, death: 1e9, level: more.elev ?? (elev || undefined), base: row.high ? row.high[0] + (row.high[1] - row.high[0]) * hash2(seed, 23) + (row.mode === MODE.herd || row.mode === MODE.trek ? 0 : elev) : 0, at: c.t, ...more };
    if (row.high) g.level = g.base; // what flies is as far off as it is, not as far as the ground below it
    if (row.mode === MODE.stream) { g.p = [...(more.p ?? row.p)]; g.pace = g.v; } this.groups[i] = g; this._write(g); if (row.bunches && !more.plain) this._march(g, c);
    if (row.trail && !more.plain) this._along(KINDS[row.trail[0]], g, { n: row.trail[1], yaw: g.yaw, v: g.v }, c);
    if (row.with && !more.plain) row.with.forEach(([kind, many, far], q) => { const a = hash2(seed, 50 + q) * 6.283; if (!this.rows) this._along(KINDS[kind], g, { n: Math.round(many * (0.6 + 0.8 * hash2(seed, 60 + q))), x: x + Math.sin(a) * far * c.k, z: z + Math.cos(a) * far * c.k, wide: far * 0.45 }, c); });
    return g;
  }
  /** The rest of a march, before and behind its first bunch: zebra among them, dust over all. In thousands where the great herds are this month (sites.js), in hundreds elsewhere. */
  _march(g, c) {
    const { row, seed, yaw, v } = g, [, files, broad] = g.p, many = greatHerds(c.lat, c.lon, c.month) ? row.bunches : 4, end = [g.p[3] / 2, -g.p[3] / 2], put = (kind, n, off, long, cast) => this._along(KINDS[kind], g, { n, yaw, v, cast, p: [off, files, broad, long], wide: broad }, c);
    put('marchdust', 48, g.p[0], g.p[3] * 1.1, 900);
    for (let b = 1; b < many; b++) { const way = b % 2 ? 1 : 0, long = 90 + 130 * hash2(seed, 100 + b), gap = 14 + 130 * hash2(seed, 130 + b) ** 3, off = end[way] + (way ? -1 : 1) * (gap + long / 2); end[way] += (way ? -1 : 1) * (gap + long); put(row.kind, Math.round(long * (0.85 + 0.6 * hash2(seed, 160 + b))), off, long, b); put('marchdust', Math.round(long * 0.3), off, long * 1.1, 900 + b); if (hash2(seed, 190 + b) < 0.36) put('zebramarch', 12 + Math.round(20 * hash2(seed, 220 + b)), off + 20, long, 500 + b); }
  }
  /** One that belongs to another: it comes and goes with it. */
  _along(row, g, more, c) { this.wants.add(row.model); const o = this._begin(row, g.seed, more.x ?? g.x, more.z ?? g.z, 0, c, { plain: true, level: more.base ?? g.level, ...more }); if (o) (g.too ??= []).push(o); }
  _yaw(row, seed, c) { return row.mode === MODE.farm ? 0.35 + hash2(seed, 24) * 0.5 : row.mode === MODE.wedge ? (c.lat > 0 === [9, 10, 11, 12, 1].includes(c.month) ? Math.PI : 0) + (hash2(seed, 24) - 0.5) * 2.2 : hash2(seed, 24) * 2 * Math.PI; }

  _write(g) {
    const { row } = g, a = this.table.groups.image.data, s = this.table.seats.image.data, clip = (name, every) => { const [from, n] = this.films?.[row.model]?.[name] ?? [0, 1]; return [from, n, every, 0]; };
    const { films } = this, from = row.runs ? films?.[row.model]?.run?.[0] ?? 0 : 0, herd = row.mode === MODE.herd, own = g.p ?? row.p, last = row.mode === MODE.stream ? g.at : herd ? g.haste ?? 0 : 0, p = herd ? [own[0], row.leap ?? 1, (g.ran ?? 0) % 4000, g.flee ?? 0] : own;
    a.set([g.x - this.base[0], g.z - this.base[1], g.base, row.mode, g.yaw, g.v, g.wide ?? row.wide, (g.seed % 9973) / 100, g.born, g.death, g.n, 1, ...clip(row.clips[0], row.clips[1]), ...clip(row.clips[2], row.clips[3]), row.heel ?? 0, g.elev ?? 0, g.elev === undefined ? 0 : 1, last, ...p, from, row.tilt ?? 0, ...row.size], g.i * WORDS * 4);
    for (let q = 0; q < g.blocks[1] * BLOCK; q++) s.set(q < g.n ? [g.i, q, hash2(g.seed + (g.cast ?? 0) * 7919, q + 40) * 61.7 + 0.31, 0] : [-1, 0, 0, 0], (g.first + q) * 4);
    this.table.dirty = true; this.version++;
  }
  end(g, t) { for (const o of g.too ?? []) this.end(o, t); if (this.groups[g.i] === g && g.death > 1e8) { g.death = t; this.table.groups.image.data[g.i * WORDS * 4 + 9] = t; this.table.dirty = true; } }
  _free(i) { const g = this.groups[i], s = this.table.seats.image.data; this.taken.fill(0, g.blocks[0], g.blocks[0] + g.blocks[1]); s.fill(-1, g.first * 4, (g.first + g.blocks[1] * BLOCK) * 4); this.groups[i] = null; this.table.dirty = true; this.version++; }
  _rebase(x, z) { this.base = [Math.round(x), Math.round(z)]; for (const g of this.groups) if (g) this._write(g); }
  /** A model has come: its film's rows are known now. */
  dress(films) { this.films = films; for (const g of this.groups) if (g) this._write(g); }
}
