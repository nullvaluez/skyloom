import { KitGeometry } from './canvas.js';
import { TILE_UNITS } from './kit-format.js';

/** Street kits of the tiles the canvas asks for, built by a few workers, nearest first. */
const EQUATOR = 2 * Math.PI * 6378137, WORKERS = (globalThis.navigator?.hardwareConcurrency ?? 4) >= 12 ? 4 : 2, KEEP = [[true, 28], [false, 110]], RETRY_S = 6;

export class StreetKits {
  constructor() {
    this.kits = new Map(); // key -> { state: 'waiting' | 'building' | 'ready' | 'none' | 'error', geometry, used }
    this.queue = []; this.again = []; this.swept = 0; this.lanes = []; this.changes = 0; // raised when a kit comes or goes
    this.stats = { ready: 0, waiting: 0, ms: 0, errors: 0 };
    this.workers = Array.from({ length: WORKERS }, () => {
      const w = new Worker(new URL('./land.worker.js', import.meta.url), { type: 'module' });
      w.onmessage = ({ data }) => { if (data.done) w.busy--; this._land(data); };
      w.busy = 0;
      return w;
    });
  }

  /** The kit a page needs: ready, null while it is on its way, false for the seconds after a failure, undefined where the map has nothing. first: the picture waits for it. */
  need(page, now, first = false) {
    const up = page.zoom - 14, full = up >= 2, x = page.x >> up, y = page.y >> up, key = `${full ? 'full' : 'lite'}/${x}/${y}`;
    let k = this.kits.get(key);
    if (!k) this.kits.set(key, k = { key, x, y, full, state: 'waiting', at: 0 });
    if (k.state === 'error' && now - k.at > RETRY_S) k.state = 'waiting';
    if (k.state === 'waiting') { if (k.asked !== now) { this.queue.push(k); k.first = false; } k.first ||= first; }
    k.asked = k.used = now;
    return k.state === 'ready' ? k.geometry : k.state === 'none' ? undefined : k.state === 'error' ? false : null;
  }

  /** The best kit in memory of a tile, or undefined. */
  best(x, y) { return this.kits.get(`full/${x}/${y}`)?.geometry ?? this.kits.get(`lite/${x}/${y}`)?.geometry; }

  /** Metres of open water round a place on the map (Mercator metres): 0 on land, NaN where no kit is in memory. */
  room(x, z) {
    const span = EQUATOR / 2 ** 14, fx = (x + EQUATOR / 2) / span, fz = (z + EQUATOR / 2) / span, tx = Math.floor(fx), tz = Math.floor(fz), k = this.kits.get(`lite/${tx}/${tz}`), room = k?.geometry?.room;
    return room ? room[Math.floor((fz - tz) * 64) * 64 + Math.floor((fx - tx) * 64)] * 8 : NaN;
  }

  /** Is the water at a place on the map a lake, with no way to it from the sea? */
  fresh(x, z) { const span = EQUATOR / 2 ** 14; return this.kits.get(`lite/${Math.floor((x + EQUATOR / 2) / span)}/${Math.floor((z + EQUATOR / 2) / span)}`)?.geometry?.fresh === true; }

  /** Does a tile in memory that touches this square (Mercator metres) hold water? */
  wet(x0, z0, x1, z1) {
    const span = EQUATOR / 2 ** 14, a = (x0 + EQUATOR / 2) / span - 1, b = (z0 + EQUATOR / 2) / span - 1, c = (x1 + EQUATOR / 2) / span, d = (z1 + EQUATOR / 2) / span;
    for (const k of this.kits.values()) if (k.geometry?.water && k.x > a && k.y > b && k.x < c && k.y < d) return true;
    return false;
  }

  /** The tiles in memory that have lamps beside water: { key, x, y, quay }. */
  quays() { return [...this.kits.values()].filter((k) => k.geometry?.quay?.length).map((k) => ({ key: k.key, x: k.x, y: k.y, quay: k.geometry.quay })); }

  /** The ferry lines of the tiles in memory, each [x, z, ...] in map metres. */
  ferries() {
    if (this.lanesOf === this.changes) return this.lanes;
    const tiles = [...this.kits.values()].filter((k) => k.geometry?.ferries?.length), sign = tiles.map((k) => k.key).join(); this.lanesOf = this.changes; if (sign === this.ferrySign) return this.lanes;
    const span = EQUATOR / 2 ** 14; this.ferrySign = sign; this.lanes = [];
    for (const { x, y, geometry: { ferries: f } } of tiles) for (let i = 0; i < f.length; i += 1 + f[i] * 2) this.lanes.push(Float64Array.from({ length: f[i] * 2 }, (_, j) => ((j & 1 ? y : x) + f[i + 1 + j] / TILE_UNITS) * span - EQUATOR / 2));
    return this.lanes;
  }

  /** The ships that lie at the quays of the tiles in memory: { x, z (map metres), dx, dz (the way of the bow), kind, dice }. A new list only when it has changed. */
  berths() {
    if (this.berthsOf === this.changes) return this.moored;
    const tiles = [...this.kits.values()].filter((k) => k.geometry?.berths?.length), sign = tiles.map((k) => k.key).join(); this.berthsOf = this.changes; if (sign === this.berthSign) return this.moored;
    const span = EQUATOR / 2 ** 14, at = (tile, v) => (tile + v / TILE_UNITS) * span - EQUATOR / 2; this.berthSign = sign; this.moored = [];
    for (const { x, y, geometry: { berths: b } } of tiles) for (let i = 0; i < b.length; i += 6) this.moored.push({ x: at(x, b[i]), z: at(y, b[i + 1]), dx: b[i + 2] / 1000, dz: b[i + 3] / 1000, kind: b[i + 4], dice: b[i + 5] / 1000 });
    return this.moored;
  }

  /** The full kits that have quays or piers, nearest to a place on the map first: { key, x, y, sea }. */
  seaside(x, z) {
    const span = EQUATOR / 2 ** 14, d = (k) => Math.hypot(k.x + 0.5 - (x + EQUATOR / 2) / span, k.y + 0.5 - (z + EQUATOR / 2) / span);
    return [...this.kits.values()].filter((k) => k.geometry?.sea).map((k) => ({ key: k.key, x: k.x, y: k.y, sea: k.geometry.sea, d: d(k) })).sort((a, b) => a.d - b.d);
  }

  /**
   * The tiles with cars round a place on the map, nearest first, each from its best kit: { key, x, y, traffic }.
   * Films are big, so a tile well out of reach gives them up; should one come back, they are driven again.
   */
  traffic(x, z) {
    const span = EQUATOR / 2 ** 14, fx = (x + EQUATOR / 2) / span - 0.5, fz = (z + EQUATOR / 2) / span - 0.5, best = new Map();
    for (const k of this.kits.values()) {
      if (k.state !== 'ready') continue;
      const d = Math.hypot(k.x - fx, k.y - fz), at = `${k.x}/${k.y}`;
      if (d > 6) { if (k.traffic) k.traffic = null; } else if (d < 3.6 && k.traffic === null) { k.traffic = undefined; this.again.push(k); }
      if (d < 3.6 && k.traffic && (k.full || !best.has(at))) best.set(at, { key: k.key, x: k.x, y: k.y, traffic: k.traffic, d });
    }
    return [...best.values()].sort((a, b) => a.d - b.d);
  }

  /** Hands the frame's wanted kits to the workers, in the order they were asked for. */
  update(now) {
    if (this.queue.some((k) => k.first)) this.queue.sort((a, b) => b.first - a.first);
    for (const k of this.queue) {
      // A tile needs to know its eight neighbours: the worker that has just been there knows most of them.
      let w = null, least = Infinity; for (const q of this.workers) { const far = q.busy < 2 ? 3.5 * q.busy + Math.min(4, Math.hypot(k.x - (q.x ?? Infinity), k.y - q.y)) : Infinity; if (far < least) { least = far; w = q; } }
      if (!w) break;
      w.busy++; w.x = k.x; w.y = k.y;
      k.state = 'building';
      w.postMessage({ id: k.key, x: k.x, y: k.y, full: k.full });
    }
    for (let w; this.again.length && (w = this.workers.find((q) => q.busy < 1));) { const k = this.again.shift(); w.busy++; w.postMessage({ id: k.key, x: k.x, y: k.y, full: k.full, only: true }); }
    this.stats.waiting = this.queue.length;
    this.queue.length = 0;
    if (now - this.swept < 1) return;
    this.swept = now;
    for (const [full, keep] of KEEP) {
      const held = [...this.kits.values()].filter((k) => k.full === full && k.state !== 'building').sort((a, b) => a.used - b.used);
      for (const k of held.slice(0, Math.max(0, held.length - keep))) if (now - k.used > 5) { k.geometry?.dispose(); this.kits.delete(k.key); this.changes++; }
    }
  }

  _land({ id, kit, traffic, none, error }) {
    const k = this.kits.get(id);
    if (!k) return;
    if (traffic) { k.traffic = traffic; this.stats.drive = (this.stats.drive ?? 0) + (traffic.ms - (this.stats.drive ?? 0)) * 0.2; return; }
    k.at = k.used;
    if (kit) {
      const m = (EQUATOR / 2 ** 14 / 4096) * Math.cos(Math.atan(Math.sinh(Math.PI * (1 - (2 * (k.y + 0.5)) / 2 ** 14))));
      k.geometry = new KitGeometry(kit, k.x, k.y, m); k.state = 'ready'; k.stats = kit.stats; this.changes++;
      this.stats.ready++; this.stats.ms += (kit.ms - this.stats.ms) * 0.2;
    } else { k.state = none ? 'none' : 'error'; if (error) { this.stats.errors++; this.stats.error = error; } }
  }

  /** After a lost context the arrays are gone from the GPU: three uploads them again by itself. */
  dispose() { for (const w of this.workers) w.terminate(); for (const k of this.kits.values()) k.geometry?.dispose(); this.kits.clear(); }
}
