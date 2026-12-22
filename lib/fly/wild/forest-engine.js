/**
 * WILD EARTH B (FOREST): which tiles of forest are resident, and their bytes.
 *
 * Two rings of 'wild-forest' worker tiles (worker/wild-forest.js): z14 single
 * trees near the eye, z12 stands to the horizon of the forest. A tile's rows go
 * once into one shared texture, its photo colours into one shared atlas, and
 * nothing is written again until it leaves: every choice that depends on the
 * camera is made in the vertex shader or per block of trees.
 *
 * A tile is born (its trees grow in) when its rows, photo and ground are all
 * there, and leaves by shrinking before its slot is reused.
 */
import { Box2, DataTexture, LinearFilter, NearestFilter, RGBAFormat, RGBAIntegerFormat, SRGBColorSpace, UnsignedByteType, UnsignedIntType, Vector2 } from 'three';
import { beginGroundBatch, endGroundBatch } from '../terrain-ground-query.js';
import { sceneryFlightPath } from '../scenery-flight-path.js';
import { DECIDUOUS } from './forest-species.js';
import { PHOTO } from './forest-photo.js';

const EARTH_R = 6378137, WORLD = 2 * Math.PI * EARTH_R, DEG = 180 / Math.PI;
export const ROW_W = 2048, MAX_TILES = 72, PHOTO_COLS = 8, PHOTO_ROWS = 9;
export const ringZoom = { near: 14, far: 12 };
const UPLOAD_LINES = 16; // 512 KiB of tree rows a frame at most
const GROUND_MS = .7; // main-thread ground queries a frame
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function latOf(z) { return (2 * Math.atan(Math.exp(-z / EARTH_R)) - Math.PI / 2) * DEG; }

/** First-fit line allocator over the tree texture. */
export class LinePool {
  constructor(lines) { this.free = [[0, lines]]; this.used = 0; }
  take(n) {
    for (let i = 0; i < this.free.length; i++) { const f = this.free[i]; if (f[1] < n) continue; const at = f[0]; f[0] += n; f[1] -= n; if (!f[1]) this.free.splice(i, 1); this.used += n; return at; }
    return -1;
  }
  give(at, n) {
    this.used -= n; let i = 0; while (i < this.free.length && this.free[i][0] < at) i++;
    this.free.splice(i, 0, [at, n]);
    for (i = this.free.length - 1; i > 0; i--) if (this.free[i - 1][0] + this.free[i - 1][1] === this.free[i][0]) { this.free[i - 1][1] += this.free[i][1]; this.free.splice(i, 1); }
  }
}

export class ForestEngine {
  /** groundAt(lon, lat) -> { elev, tileZ } | null; photoSource() -> imagery source; reference(z, x, y) -> colour region. */
  constructor({ cfg, tier, groundAt, photoSource, reference, lines }) {
    this.cfg = cfg; this.tier = tier; this.groundAt = groundAt; this.reference = reference; this.photoSource = photoSource; this.jobs = [];
    this.tiles = new Map(); this.slots = new Array(MAX_TILES).fill(null); this.lines = lines; this.pool = new LinePool(lines);
    this.rows = new DataTexture(null, ROW_W, lines, RGBAIntegerFormat, UnsignedIntType); this.rows.internalFormat = 'RGBA32UI'; this.rows.minFilter = this.rows.magFilter = NearestFilter; this.rows.unpackAlignment = 4; this.rows.name = 'wild-forest-trees'; this.rows.source.dataReady = false; this.rows.needsUpdate = true;
    this.photo = new DataTexture(null, PHOTO * PHOTO_COLS, PHOTO * PHOTO_ROWS, RGBAFormat, UnsignedByteType); this.photo.colorSpace = SRGBColorSpace; this.photo.minFilter = this.photo.magFilter = LinearFilter; this.photo.name = 'wild-forest-photo'; this.photo.source.dataReady = false; this.photo.needsUpdate = true;
    this.worker = { near: null, far: null }; this.building = { near: 0, far: 0 }; this.photosActive = 0; this.queue = []; this.uploads = [];
    this.lineSlot = new Uint8Array(lines); this.linesVersion = 0;
    this.disposed = false; this.at = { x: Infinity, z: Infinity, t: -Infinity }; this.parked = false; this.reqId = 0; this.version = 0; this.errors = 0;
    this._region = new Box2(); this._to = new Vector2();
  }
  setWorkers(near, far) { this.worker.near = near; this.worker.far = far; this.disposed = false; this.at.t = -Infinity; }

  _tile(ring, x, y) {
    const z = ringZoom[ring], n = 2 ** z, span = WORLD / n, cx = -WORLD / 2 + (x + .5) * span, cz = -WORLD / 2 + (y + .5) * span;
    return { key: `${ring}/${x}/${y}`, ring, z, x, y, n, span, cx, cz, lat: latOf(cz), k: Math.cosh(cz / EARTH_R), state: 'queued', slot: -1, line: -1, nLines: 0, count: 0, birth: 0, bornAt: null, dying: null, tries: 0, retryAt: 0 };
  }

  /** Drawn ground on an n x n grid over a tile, a slice a frame; `done(heights)`, NaN where nothing is resident. */
  _ground(t, n, done, drop) { this.jobs.push({ t, n, i: 0, out: new Float64Array(n * n), done, drop }); }
  _groundStep() {
    if (!this.jobs.length) return; const t0 = performance.now(); beginGroundBatch();
    try {
      while (this.jobs.length) {
        const j = this.jobs[0], { t, n } = j; if (this.tiles.get(t.key) !== t) { this.jobs.shift(); j.drop?.(); continue; }
        for (; j.i < n * n; j.i++) {
          if ((j.i & 3) === 3 && performance.now() - t0 > GROUND_MS) return;
          const x = t.cx + ((j.i % n) / (n - 1) - .5) * t.span, z = t.cz + (Math.floor(j.i / n) / (n - 1) - .5) * t.span, g = this.groundAt(x / EARTH_R * DEG, latOf(z));
          j.out[j.i] = g && Number.isFinite(g.elev) && g.tileZ >= 8 ? g.elev : NaN;
        }
        this.jobs.shift(); j.done(j.out);
      }
    } finally { endGroundBatch(); this._mark('ground', t0); }
  }

  /** px, pz absolute scene metres; k scene units per metre. */
  update(now, px, pz, vx, vz, k, { held = false, off = false } = {}) {
    if (this.disposed || !this.worker.near) return;
    this.now = now;
    if (off) { if (!this.parked) { this.parked = true; this.queue.length = 0; } } else {
      this.parked = false;
      const moved = Math.hypot(px - this.at.x, pz - this.at.z) / k;
      if (moved > 220 || now - this.at.t > 1.5) { this.at = { x: px, z: pz, t: now }; this._select(now, px, pz, vx, vz, k); }
      this._pump(held);
    }
    this._groundStep();
    for (const t of this.tiles.values()) {
      if (t.dying !== null) { t.birth = Math.max(0, t.birth - (now - t.dying) / (this.cfg.birthSec * .8)); t.dying = now; if (t.birth <= 0) this._free(t); }
      else if (t.state === 'live' && t.birth < 1) t.birth = Math.min(1, (now - t.bornAt) / this.cfg.birthSec);
      // The terrain refines under a resident tile: look again now and then, one tile a frame.
      if (t.state === 'live' && now - t.shapedAt > 6 && this.jobs.length === 0) this._shape(t);
    }
  }

  _select(now, px, pz, vx, vz, k) {
    const keep = new Set(), order = [];
    for (const ring of ['far', 'near']) {
      const z = ringZoom[ring], span = WORLD / 2 ** z, R = this.tier[ring + 'R'] * k, max = this.tier[ring + 'Tiles'], path = sceneryFlightPath(px, pz, vx, vz, span), list = [];
      const cx = px + vx * 1.5, cz = pz + vz * 1.5, n = 2 ** z;
      for (let y = Math.floor((cz - R) / span + n / 2); y <= Math.floor((cz + R) / span + n / 2); y++) for (let x = Math.floor((cx - R) / span + n / 2); x <= Math.floor((cx + R) / span + n / 2); x++) {
        if (y < 0 || y >= n || x < 0 || x >= n) continue;
        const x0 = (x - n / 2) * span, z0 = (y - n / 2) * span, d = Math.hypot(Math.max(x0 - cx, 0, cx - x0 - span), Math.max(z0 - cz, 0, cz - z0 - span)), key = `${ring}/${x}/${y}`;
        const t = this.tiles.get(key); if (d > R * (t ? 1.12 : 1)) continue;
        list.push({ key, ring, x, y, d: d + (t && t.dying === null ? -span * .15 : 0), rank: path ? path.rank(x, y) : (x + .5 - px / span - n / 2) ** 2 + (y + .5 - pz / span - n / 2) ** 2 });
      }
      list.sort((a, b) => a.d - b.d); list.length = Math.min(list.length, max);
      for (const e of list) { keep.add(e.key); order.push(e); }
    }
    for (const t of [...this.tiles.values()]) if (!keep.has(t.key) && t.dying === null) { if (t.state === 'live') { t.dying = now; this.version++; } else this._free(t); }
    // The far ring first: a few tiles give the whole forest its outline.
    order.sort((a, b) => a.rank * (a.ring === 'far' ? .5 : 1) - b.rank * (b.ring === 'far' ? .5 : 1));
    this.queue = [];
    for (const e of order) {
      let t = this.tiles.get(e.key);
      if (t?.dying !== null && t) { t.dying = null; t.bornAt = now - t.birth * this.cfg.birthSec; continue; }
      if (!t) this.tiles.set(e.key, t = this._tile(e.ring, e.x, e.y));
      if (t.state === 'queued' || t.state === 'error' && now >= t.retryAt) this.queue.push(t);
    }
  }

  _pump(held) {
    for (let i = 0; i < this.queue.length;) {
      const t = this.queue[i];
      if (this.building[t.ring] >= 2 || held && t.ring === 'near' && this.building.near >= 1) { i++; continue; }
      this.queue.splice(i, 1);
      if (this.tiles.get(t.key) !== t || t.state !== 'queued' && t.state !== 'error') continue;
      this._build(t);
    }
  }

  _build(t) {
    t.state = 'building'; this.building[t.ring]++;
    this._ground(t, 5, (H) => {
      const ok = H.filter(Number.isFinite); if (this.disposed) return;
      if (ok.length < 13) { this._request(t, null); return; }
      const mean = ok.reduce((a, b) => a + b, 0) / ok.length; this._request(t, Array.from(H, (h) => (Number.isFinite(h) ? h : mean)));
    }, () => { this.building[t.ring]--; });
  }
  _request(t, elev) {
    const id = t.req = ++this.reqId, W = this.cfg.worker, worker = this.worker[t.tries % 2 ? (t.ring === 'near' ? 'far' : 'near') : t.ring];
    worker.buildTile(t.z, t.x, t.y, 'wild-forest', { wildForest: { anyCover: t.tries > 3, ...W, near: undefined, far: undefined, ...W[t.ring], ring: t.ring, elev } }).then((r) => {
      this.building[t.ring]--; if (this.disposed || this.tiles.get(t.key) !== t || t.req !== id) return;
      // The cover map did not answer. The other worker keeps its own memory of failures, so it asks at once.
      if (r.reason === 'cover') { this.coverMisses = (this.coverMisses ?? 0) + 1; t.tries++; t.state = 'error'; t.retryAt = this.now + (t.tries % 2 ? .5 : 31); return; }
      if (!r.wildForest) { t.state = 'empty'; t.known = r.reason === 'zero' || r.reason === 'no-data'; this.version++; return; }
      const f = r.wildForest; t.count = f.stats.trees; t.rowsData = f.rows; t.blocks = f.blocks; t.nearIds = f.nearIds; t.nearAt = f.nearAt; t.cover = f.cover; t.stats = f.stats; t.nLines = f.rows.length / 4 / ROW_W; t.cellDone = f.nearAt && new Uint8Array(256);
      t.leafy = f.stats.forms.reduce((n, c, i) => n + (DECIDUOUS[i] ? c : 0), 0) > 0; t.formsIn = f.stats.forms.map((c, i) => (c ? i : -1)).filter((i) => i >= 0);
      t.state = 'photo'; this._photo(t);
    }, (error) => {
      this.building[t.ring]--; if (this.disposed || this.tiles.get(t.key) !== t || t.req !== id) return;
      this.errors++; this.lastError = String(error?.message ?? error); t.state = 'error'; t.tries++; t.retryAt = this.now + Math.min(60, 3 * 2 ** t.tries);
    });
  }

  async _photo(t) {
    const gone = () => this.disposed || this.tiles.get(t.key) !== t, wait = (ms) => new Promise((r) => setTimeout(r, ms)), src = this.photoSource();
    // The terrain wears the regional colour reference; the trees must wear the same one, from birth.
    let ref = null;
    for (let i = 0; this.reference && i < 12 && !ref; i++) { ref = this.reference(t.z, t.x, t.y); if (!ref) await wait(250); if (gone()) return; }
    if (ref) { const n = ref.size, data = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) data.set(ref.data.subarray(ref.offset + y * ref.stride, ref.offset + y * ref.stride + n * 4), y * n * 4); ref = { size: n, data, offset: 0, stride: n * 4 }; }
    const urls = [0, 1, 2, 3].map((i) => src?.getUrl?.(t.x * 2 + (i & 1), t.y * 2 + (i >> 1), t.z + 1)); let r = null;
    for (let attempt = 0; attempt < 3 && !r && urls.every((u) => u && !u.startsWith('data:')); attempt++) {
      if (attempt) await wait(1500 * attempt); if (gone()) return;
      r = await this.worker[t.ring].forestPhoto({ urls, ref, cover: t.cover, leafRatio: this.cfg.leafRatio }).catch(() => null);
    }
    if (gone()) return;
    t.photoData = r?.data ?? null; t.judged = !!r?.judged; t.green = r?.green; t.leaf = r?.judged ? r.leaf : 1;
    if (!t.judged) { let bd = Infinity; for (const o of this.tiles.values()) if (o.judged) { const d = Math.hypot(o.cx - t.cx, o.cz - t.cz); if (d < bd) { bd = d; t.leaf = o.leaf; } } }
    t.state = 'upload'; this.uploads.push(t);
  }

  /** One slice of uploads. The renderer must be free to bind textures (inside a frame callback). */
  upload(renderer) {
    const t = this.uploads[0]; if (!t) return; const t0 = performance.now(); this._upload(renderer, t); this._mark('upload', t0);
  }
  _mark(name, t0) { const ms = performance.now() - t0, m = (this.cost ??= {}); m[name] = Math.max(m[name] ?? 0, +ms.toFixed(2)); }
  _upload(renderer, t) {
    if (this.tiles.get(t.key) !== t) { this.uploads.shift(); this._release(t); return; }
    if (t.slot < 0) {
      const slot = this.slots.indexOf(null), line = this.pool.take(t.nLines);
      if (slot < 0 || line < 0) { if (line >= 0) this.pool.give(line, t.nLines); this.uploads.push(this.uploads.shift()); this.starved = (this.starved ?? 0) + 1; return; }
      t.slot = slot; t.line = line; t.start = line * ROW_W; this.slots[slot] = t; t.sent = 0; this.lineSlot.fill(slot, line, line + t.nLines); this.linesVersion++;
      return;
    }
    if (t.sent < t.nLines) {
      const n = Math.min(UPLOAD_LINES, t.nLines - t.sent);
      this._copy(renderer, this.rows, new DataTexture(t.rowsData.subarray(t.sent * ROW_W * 4, (t.sent + n) * ROW_W * 4), ROW_W, n, RGBAIntegerFormat, UnsignedIntType), 0, t.line + t.sent, ROW_W, n);
      t.sent += n; return;
    }
    const data = t.photoData ?? new Uint8Array(PHOTO * PHOTO * 4);
    this._copy(renderer, this.photo, new DataTexture(data, PHOTO, PHOTO), (t.slot % PHOTO_COLS) * PHOTO, Math.floor(t.slot / PHOTO_COLS) * PHOTO, PHOTO, PHOTO);
    t.rowsData = t.photoData = null; this.uploads.shift(); t.state = 'live'; t.birth = 0; t.bornAt = this.now; this._shape(t); this.version++;
  }
  _copy(renderer, dst, src, x, y, w, h) {
    if (!renderer.properties.has(dst) || !renderer.properties.get(dst).__webglTexture) renderer.initTexture(dst);
    this._region.min.set(0, 0); this._region.max.set(w, h); renderer.copyTextureToTexture(src, dst, this._region, this._to.set(x, y));
  }

  /** Block centres and height spans (true height, unbent) for culling, from the drawn ground at every block corner. */
  _shape(t) {
    const B = t.B = Math.sqrt(t.blocks.length / 2), W = B + 1, s = t.span / B; t.shapedAt = this.now;
    if (!t.shape) { t.shape = new Float64Array(B * B * 4); for (let b = 0; b < B * B; b++) { t.shape[b * 4] = t.cx - t.span / 2 + (b % B + .5) * s; t.shape[b * 4 + 1] = NaN; t.shape[b * 4 + 2] = t.cz - t.span / 2 + (Math.floor(b / B) + .5) * s; t.shape[b * 4 + 3] = 4000; } }
    this._ground(t, W, (H) => {
      for (let b = 0; b < B * B; b++) {
        const i = Math.floor(b / B) * W + b % B, lo = Math.min(H[i], H[i + 1], H[i + W], H[i + W + 1]), hi = Math.max(H[i], H[i + 1], H[i + W], H[i + W + 1]);
        // A ridge or gully between the corners may stand as far out again as they differ.
        if (Number.isFinite(lo)) { t.shape[b * 4 + 1] = (lo + hi) / 2; t.shape[b * 4 + 3] = (hi - lo) * 1.8 + s / t.k * .16; }
      }
      t.shapedAt = this.now;
    });
  }
  /** Near-list rows of a cell as numbers in the shared texture, converted the first time it is close. */
  nearCell(t, cell) { if (!t.cellDone[cell]) { t.cellDone[cell] = 1; for (let i = t.nearAt[cell * 16]; i < t.nearAt[cell * 16 + 16]; i++) t.nearIds[i] += t.start; } return t.nearIds; }

  _release(t) { if (t.slot >= 0) { this.slots[t.slot] = null; this.pool.give(t.line, t.nLines); t.slot = -1; } t.rowsData = t.photoData = null; }
  _free(t) { this.tiles.delete(t.key); if (!this.uploads.includes(t)) this._release(t); this.version++; }

  /** Share of the wanted tiles that have settled, per ring. */
  progress() {
    const r = { near: [0, 0], far: [0, 0] };
    for (const t of this.tiles.values()) if (t.dying === null) { r[t.ring][1]++; if (t.state === 'live' || t.state === 'empty') r[t.ring][0]++; }
    return r;
  }
  stats() {
    let trees = 0, live = 0, ms = 0; for (const t of this.tiles.values()) { trees += t.state === 'live' ? t.count : 0; live += t.state === 'live'; ms = Math.max(ms, t.stats?.ms ?? 0); }
    const p = this.progress(); return { trees, live, cost: this.cost, near: p.near.join('/'), far: p.far.join('/'), queued: this.queue.length, building: this.building.near + this.building.far, uploads: this.uploads.length, lines: `${this.pool.used}/${this.lines}`, workerMs: ms, seasons: [...this.tiles.values()].filter((t) => t.leaf !== undefined).map((t) => `${t.ring[0]}${t.leaf.toFixed(2)}${t.judged ? `:${t.green}` : '?'}`).join(' '), coverMisses: this.coverMisses ?? 0, errors: this.errors, lastError: this.lastError, starved: this.starved ?? 0 };
  }
  /** The GPU copy is gone (context loss): ask for everything again. */
  reset() { for (const t of this.tiles.values()) { t.dying = null; this._release(t); } this.tiles.clear(); this.uploads.length = this.queue.length = this.jobs.length = 0; this.building.near = this.building.far = 0; this.at.t = -Infinity; this.version++; }
  dispose() { this.disposed = true; this.tiles.clear(); this.uploads.length = this.queue.length = 0; this.rows.dispose(); this.photo.dispose(); }
}
