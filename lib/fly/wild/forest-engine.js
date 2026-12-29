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
import { sceneryFlightPath } from '../scenery-flight-path.js';
import { WILD_COVER_ON } from '../wild-earth.js';
import { coverRequest } from './cover.js';
import { DECIDUOUS } from './forest-species.js';
import { PHOTO } from './forest-photo.js';
import { treeTops } from '../finish/physics/canopy.js';
import { US_LANDMARKS_ON } from '../finish-line.js';

const EARTH_R = 6378137, WORLD = 2 * Math.PI * EARTH_R;
export const ROW_W = 2048, MAX_TILES = 104, PHOTO_COLS = 8, PHOTO_ROWS = 13; // room for the tiles of others (setGuest)
export const ringZoom = { near: 14, far: 12 };
const FINE = WORLD / 2 ** 10 * 1.05; // a terrain tile up to z10 knows a mountain from a plain; the few that cover a continent do not
const PATIENCE = 5; // seconds a tile may wait for the cover map before the vector map alone draws it
const UPLOAD_LINES = 16; // 512 KiB of tree rows a frame at most
/** WILD_COVER: a tile's map, land cover and photo are fetched while the terrain settles its height, by whichever worker has room. The trees are the same. */
const EARLY = WILD_COVER_ON;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const mean = (a) => (a?.length ? a.reduce((x, y) => x + y, 0) / a.length : -1e4);

/** Best-fit line allocator over the tree texture. */
export class LinePool {
  constructor(lines) { this.free = [[0, lines]]; this.used = 0; }
  take(n) {
    let i = -1; for (let j = 0; j < this.free.length; j++) if (this.free[j][1] >= n && (i < 0 || this.free[j][1] < this.free[i][1])) i = j;
    if (i < 0) return -1;
    const f = this.free[i], at = f[0]; f[0] += n; f[1] -= n; if (!f[1]) this.free.splice(i, 1); this.used += n; return at;
  }
  give(at, n) {
    this.used -= n; let i = 0; while (i < this.free.length && this.free[i][0] < at) i++;
    this.free.splice(i, 0, [at, n]);
    for (i = this.free.length - 1; i > 0; i--) if (this.free[i - 1][0] + this.free[i - 1][1] === this.free[i][0]) { this.free[i - 1][1] += this.free[i][1]; this.free.splice(i, 1); }
  }
}

export class ForestEngine {
  /** ground: { range, height } (forest-ground.js); photoSource() -> imagery source; reference(z, x, y) -> colour region. */
  constructor({ cfg, tier, ground, photoSource, reference, lines }) {
    this.cfg = cfg; this.tier = tier; this.ground = ground; this.reference = reference; this.photoSource = photoSource;
    this.tiles = new Map(); this.slots = new Array(MAX_TILES).fill(null); this.lines = lines; this.pool = new LinePool(lines);
    this.rows = new DataTexture(null, ROW_W, lines, RGBAIntegerFormat, UnsignedIntType); this.rows.internalFormat = 'RGBA32UI'; this.rows.minFilter = this.rows.magFilter = NearestFilter; this.rows.unpackAlignment = 4; this.rows.name = 'wild-forest-trees'; this.rows.source.dataReady = false; this.rows.needsUpdate = true;
    this.photo = new DataTexture(null, PHOTO * PHOTO_COLS, PHOTO * PHOTO_ROWS, RGBAFormat, UnsignedByteType); this.photo.colorSpace = SRGBColorSpace; this.photo.minFilter = this.photo.magFilter = LinearFilter; this.photo.name = 'wild-forest-photo'; this.photo.source.dataReady = false; this.photo.needsUpdate = true;
    this.worker = { near: null, far: null }; this.building = { near: 0, far: 0 }; this.queue = []; this.uploads = [];
    this.lineSlot = new Uint8Array(lines); this.linesVersion = 0;
    this.disposed = false; this.at = { x: Infinity, z: Infinity, t: -Infinity }; this.parked = false; this.reqId = 0; this.version = 0; this.errors = 0; this.slowUntil = -1;
    this._region = new Box2(); this._to = new Vector2();
  }
  setWorkers(near, far) { this.worker.near = near; this.worker.far = far; this.disposed = false; this.at.t = -Infinity; }

  _tile(ring, x, y) {
    const z = ringZoom[ring], n = 2 ** z, span = WORLD / n, cx = -WORLD / 2 + (x + .5) * span, cz = -WORLD / 2 + (y + .5) * span;
    return { key: `${ring}/${x}/${y}`, ring, z, x, y, n, span, cx, cz, k: Math.cosh(cz / EARTH_R), state: 'queued', slot: -1, line: -1, nLines: 0, lane: EARLY ? ((this.turn = !this.turn) ? 'near' : 'far') : ring, count: 0, birth: 0, bornAt: null, dying: null, tries: 0, retryAt: 0 };
  }

  /** px, pz absolute scene metres; k scene units per metre. */
  update(now, px, pz, vx, vz, k, { held = false, off = false } = {}) {
    if (this.disposed || !this.worker.near) return;
    this.now = now; this.k = k;
    if (off) { if (!this.parked) { this.parked = true; this.queue.length = 0; } } else {
      this.parked = false;
      const moved = Math.hypot(px - this.at.x, pz - this.at.z) / k;
      if (moved > 220 || now - this.at.t > 1.5) { this.at = { x: px, z: pz, t: now }; this._select(now, px, pz, vx, vz, k); }
      this._pump(held);
    }
    for (const t of this.tiles.values()) {
      if (t.dying !== null) { t.birth = Math.max(0, t.birth - (now - t.dying) / (this.cfg.birthSec * .8)); t.dying = now; if (t.birth <= 0) this._free(t); }
      else if (t.state === 'live' && t.birth < 1) t.birth = Math.min(1, (now - t.bornAt) / this.cfg.birthSec);
      // The terrain refines under a resident tile: look again now and then, one tile a frame.
      if (t.state === 'live' && now - t.shapedAt > 1.5 && this.shaped !== now) { this.shaped = now; this._shape(t); if (t.dying === null) this._again(t); }
      if (t.sketch) { const own = this.tiles.get(t.sketch); if (t.dying === null && t.state === 'live' && (own?.state === 'live' && own.birth > .15 || own?.state === 'empty' && own.known)) t.dying = now; }
      else if (t.dying === null && !t.sketched && (t.state === 'building' || t.state === 'error') && now - t.askedAt > (now < this.slowUntil ? .3 : PATIENCE)) this._sketch(t);
    }
  }

  /**
   * The cover service is slow or down. Mapped woods and parks stand in until
   * it answers: a second tile over the same ground, which shrinks out as the
   * real one grows.
   */
  _sketch(t) {
    this.slowUntil = this.now + 60; t.sketched = true; this._done(t); this.sketches = (this.sketches ?? 0) + 1;
    const s = this._tile(t.ring, t.x, t.y); s.key = `${t.key}~`; s.sketch = t.key; this.tiles.set(s.key, s); s.state = 'building'; s.askedAt = this.now; s.released = true; this._request(s, t.elev);
  }
  /** Built on a coarse guess of the height, and the terrain now says otherwise: the old trees stand in, as a sketch does, until the right ones have grown. */
  _again(t) {
    if (!t.rough || t.sketch || this.tiles.has(`${t.key}~`) || !Number.isFinite(this.ground.height(t.cx, t.cz, FINE))) return;
    t.rough = false; if (Math.abs(mean(this._heights(t)) - mean(t.elev ?? [])) < 200) return;
    const n = this._tile(t.ring, t.x, t.y); n.sketched = true; t.sketch = t.key; t.key += '~'; this.tiles.set(t.key, t); this.tiles.set(n.key, n); this._build(n);
  }
  /**
   * FINISH LINE (NATURE): trees another area has placed in a z14 tile (finish/nature/guests.js), or none to take them away.
   * What stood under the key shrinks out as the new ones grow in.
   */
  setGuest(key, tile, made) {
    const name = `guest/${key}`, old = this.tiles.get(name); let n = 0;
    if (old) { while (this.tiles.has(`${name}~${n}`)) n++; this.tiles.delete(name); old.key = `${name}~${n}`; this.tiles.set(old.key, old); if (old.state === 'live') old.dying ??= this.now ?? 0; else this._free(old); }
    if (!made?.stats.trees) return;
    const t = this._tile('near', tile.x, tile.y); t.key = name; t.guest = true; t.released = true; this.tiles.set(name, t);
    Object.assign(t, { count: made.stats.trees, rowsData: made.rows, blocks: made.blocks, nearIds: made.nearIds, nearAt: made.nearAt, nearSpot: made.nearSpot, stats: made.stats, nLines: made.rows.length / 4 / ROW_W, cellDone: new Uint8Array(256), formsIn: made.stats.forms.map((c, i) => (c ? i : -1)).filter((i) => i >= 0), state: 'upload' });
    this.uploads.push(t);
  }
  /** Give back a build slot, once. */
  _done(t) { if (!t.released) { t.released = true; this.building[t.lane]--; } }

  _select(now, px, pz, vx, vz, k) {
    this.ahead = { x: px + vx * 1.5, z: pz + vz * 1.5 };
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
    for (const t of [...this.tiles.values()]) if (!t.guest && !keep.has(t.sketch ?? t.key) && t.dying === null) { if (t.state === 'live') { t.dying = now; this.version++; } else this._free(t); }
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
      this._early(t);
      if (this.building[t.lane] >= 2 || held && !EARLY && t.ring === 'near' && this.building.near >= 1) { i++; continue; }
      // Height decides the species: give the terrain a few seconds to say what it is.
      t.heldFrom ??= this.now; if (this.now - t.heldFrom < 4 && !Number.isFinite(this.ground.height(t.cx, t.cz, FINE))) { i++; continue; }
      this.queue.splice(i, 1);
      if (this.tiles.get(t.key) !== t || t.state !== 'queued' && t.state !== 'error') continue;
      this._build(t);
    }
  }

  /** Everything about a tile that its height does not decide, on its way now. */
  _early(t) {
    if (!EARLY || t.early || t.sketch) return; t.early = true;
    const urls = this._photoURLs(t); this.worker[t.lane].forestAhead({ z: t.z, x: t.x, y: t.y, urls, ...coverRequest() }).catch(() => {});
  }
  _photoURLs(t) { const src = this.photoSource(), urls = [0, 1, 2, 3].map((i) => src?.getUrl?.(t.x * 2 + (i & 1), t.y * 2 + (i >> 1), t.z + 1)); return urls.every((u) => u && !u.startsWith('data:')) ? urls : null; }

  /** Ground height at 5 x 5 points of a tile, or null where too little is resident. */
  _heights(t) {
    const H = Array.from({ length: 25 }, (_, i) => this.ground.height(t.cx + (i % 5 / 4 - .5) * t.span * .998, t.cz + ((i / 5 | 0) / 4 - .5) * t.span * .998)), ok = H.filter(Number.isFinite), m = mean(ok);
    return ok.length < 13 ? null : H.map((h) => (Number.isFinite(h) ? h : m));
  }
  /** FINISH LINE (NATURE): the lie of the land under a tile, for the worker (finish/nature/place-facts.js). */
  _relief(t) { const t0 = performance.now(), r = this.ground.relief(t.cx, t.cz, t.span, t.ring === 'near' ? 32 : 48); this._mark('relief', t0); return r; }
  _build(t) {
    t.state = 'building'; t.released = false; t.askedAt ??= this.now; this.building[t.lane]++; const t0 = performance.now();
    t.elev = this._heights(t); t.rough = !Number.isFinite(this.ground.height(t.cx, t.cz, FINE)); this._mark('climate', t0); this._request(t, t.elev);
  }
  _request(t, elev) {
    const id = t.req = ++this.reqId, W = this.cfg.worker, worker = this.worker[t.tries % 2 ? (t.lane === 'near' ? 'far' : 'near') : t.lane];
    worker.buildTile(t.z, t.x, t.y, 'wild-forest', { wildForest: { noCover: !!t.sketch, ...W, near: undefined, far: undefined, ...W[t.ring], ring: t.ring, elev, ...(W.nature && elev ? { relief: this._relief(t), urls: this._photoURLs(t) } : null) }, ...coverRequest(), ...(US_LANDMARKS_ON && { us: true }) }).then((r) => {
      this._done(t); if (this.disposed || this.tiles.get(t.key) !== t || t.req !== id) return;
      // The cover map did not answer. The other worker keeps its own memory of failures, so it asks at once.
      if (r.reason === 'cover') { this.coverMisses = (this.coverMisses ?? 0) + 1; t.tries++; t.state = 'error'; t.retryAt = this.now + (t.tries % 2 ? .5 : Math.min(120, 15 * t.tries)); this.slowUntil = this.now + 60; return; }
      if (!r.wildForest) { t.state = 'empty'; t.known = !t.sketch && (r.reason === 'zero' || r.reason === 'no-data'); this.version++; return; }
      const f = r.wildForest; t.count = f.stats.trees; t.rowsData = f.rows; t.blocks = f.blocks; t.nearIds = f.nearIds; t.nearAt = f.nearAt; t.nearSpot = f.nearSpot; t.cover = f.cover; t.stats = f.stats; t.nLines = f.rows.length / 4 / ROW_W; t.cellDone = f.nearAt && new Uint8Array(256);
      t.leafy = f.stats.forms.reduce((n, c, i) => n + (DECIDUOUS[i] ? c : 0), 0) > 0; t.formsIn = f.stats.forms.map((c, i) => (c ? i : -1)).filter((i) => i >= 0);
      t.state = 'photo'; this._photo(t);
    }, (error) => {
      this._done(t); if (this.disposed || this.tiles.get(t.key) !== t || t.req !== id) return;
      this.errors++; this.lastError = String(error?.message ?? error); t.state = 'error'; t.tries++; t.retryAt = this.now + Math.min(60, 3 * 2 ** t.tries);
    });
  }

  async _photo(t) {
    const gone = () => this.disposed || this.tiles.get(t.key) !== t, wait = (ms) => new Promise((r) => setTimeout(r, ms));
    // The terrain wears the regional colour reference; the trees must wear the same one, from birth.
    let ref = null;
    for (let i = 0; this.reference && i < (EARLY ? 60 : 12) && !ref; i++) { ref = this.reference(t.z, t.x, t.y); if (!ref) await wait(EARLY ? 50 : 250); if (gone()) return; }
    if (ref) { const n = ref.size, data = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) data.set(ref.data.subarray(ref.offset + y * ref.stride, ref.offset + y * ref.stride + n * 4), y * n * 4); ref = { size: n, data, offset: 0, stride: n * 4 }; }
    const urls = this._photoURLs(t); let r = null;
    for (let attempt = 0; attempt < 3 && !r && urls; attempt++) {
      if (attempt) await wait(1500 * attempt); if (gone()) return;
      r = await this.worker[t.lane].forestPhoto({ urls, ref, cover: t.cover, leafRatio: this.cfg.leafRatio }).catch(() => null);
    }
    if (gone()) return;
    t.photoData = r?.data ?? null; t.judged = !!r?.judged; t.green = r?.green; t.leaf = r?.judged ? r.leaf : 1;
    if (!t.judged) { let bd = Infinity; for (const o of this.tiles.values()) if (o.judged) { const d = Math.hypot(o.cx - t.cx, o.cz - t.cz); if (d < bd) { bd = d; t.leaf = o.leaf; } } }
    t.state = 'upload'; this.uploads.push(t);
  }

  /** One slice of uploads. The renderer must be free to bind textures (inside a frame callback). */
  upload(renderer, covered = false) {
    const t0 = performance.now(); if (!this.uploads.length) return;
    // Behind the loading curtain nobody sees a long frame: a few slices then, one in flight.
    do this._upload(renderer, this.uploads[0]); while (EARLY && covered && this.uploads.length && performance.now() - t0 < 3);
    this._mark('upload', t0);
  }
  _mark(name, t0) { const ms = performance.now() - t0, m = (this.cost ??= {}); m[name] = Math.max(m[name] ?? 0, +ms.toFixed(2)); }
  _upload(renderer, t) {
    if (this.tiles.get(t.key) !== t) { this.uploads.shift(); this._release(t); return; }
    if (t.slot < 0) {
      const slot = this.slots.indexOf(null), line = this.pool.take(t.nLines);
      if (slot < 0 || line < 0) { // No room for both: one too far out to draw anything gives way, then a sketch, its own first.
        const own = this.tiles.get(`${t.key}~`), s = this._unseen() ?? (own?.slot >= 0 ? own : t.sketch ? null : [...this.tiles.values()].find((q) => q.sketch && q.slot >= 0)); if (s) this._free(s);
        if (line >= 0) this.pool.give(line, t.nLines); this.uploads.push(this.uploads.shift()); this.starved = (this.starved ?? 0) + 1; return; }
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
    if (t.ring === 'near') t.tops = treeTops(t.rowsData, t.count, t.span / t.k); // FINISH LINE (PHYSICS): for wings that brush them
    t.rowsData = t.photoData = null; this.uploads.shift(); t.state = 'live'; t.birth = 0; t.bornAt = this.now; this._shape(t); this.version++;
  }
  _copy(renderer, dst, src, x, y, w, h) {
    if (!renderer.properties.has(dst) || !renderer.properties.get(dst).__webglTexture) renderer.initTexture(dst);
    this._region.min.set(0, 0); this._region.max.set(w, h); renderer.copyTextureToTexture(src, dst, this._region, this._to.set(x, y));
  }

  /** Block centres and height spans for culling, from the bounds of the drawn terrain tiles: never narrower than the ground. */
  _shape(t) {
    const t0 = performance.now(), B = t.B = Math.sqrt(t.blocks.length / 2), s = t.span / B, x0 = t.cx - t.span / 2, z0 = t.cz - t.span / 2; t.shapedAt = this.now; t.shape ??= new Float64Array(B * B * 4);
    for (let b = 0; b < B * B; b++) {
      const i = b % B, j = Math.floor(b / B), r = this.ground.range(x0 + i * s, z0 + j * s, x0 + (i + 1) * s, z0 + (j + 1) * s), o = b * 4;
      t.shape[o] = x0 + (i + .5) * s; t.shape[o + 2] = z0 + (j + .5) * s; t.shape[o + 1] = r ? (r.lo + r.hi) / 2 : NaN; t.shape[o + 3] = r ? r.hi - r.lo : 4000;
    }
    this._mark('shape', t0);
  }
  /** Near-list rows of a cell as numbers in the shared texture, converted the first time it is close. */
  nearCell(t, cell) { const forms = (t.nearAt.length - 1) / 256; if (!t.cellDone[cell]) { t.cellDone[cell] = 1; for (let i = t.nearAt[cell * forms]; i < t.nearAt[(cell + 1) * forms]; i++) t.nearIds[i] += t.start; } return t.nearIds; }

  /** The farthest resident tile past the distance where its last tree has thinned out, from here and from just ahead. */
  _unseen() {
    let far = null, best = 0; const past = (t, p) => Math.hypot(Math.max(0, Math.abs(t.cx - p.x) - t.span / 2), Math.max(0, Math.abs(t.cz - p.z) - t.span / 2)) / this.k;
    for (const t of this.tiles.values()) if (t.slot >= 0 && t.state === 'live' && !t.guest) { const d = past(t, this.at); if (d > best && d > this.tier[t.ring === 'far' ? 'edge' : 'hand'][1] && past(t, this.ahead) > this.tier[t.ring + 'R']) { best = d; far = t; } }
    return far;
  }
  _release(t) { if (t.slot >= 0) { this.slots[t.slot] = null; this.pool.give(t.line, t.nLines); t.slot = -1; } t.rowsData = t.photoData = null; }
  /** One that is still being asked for gives its lane back: four lost answers of the place one has left once kept a whole visit without a tree. */
  _free(t) { if (t.state === 'building') this._done(t); this.tiles.delete(t.key); if (!this.uploads.includes(t)) this._release(t); this.version++; }

  /** FINISH LINE (NATURE): do all the trees stand that this view shows? Single ones close by, stands to the edge; nothing behind the eye is waited for. */
  arrived({ x, z, heading }) {
    if (this.parked) return true;
    if (!this.tiles.size) return false;
    const fx = Math.sin(heading), fz = -Math.cos(heading);
    for (const t of this.tiles.values()) {
      if (t.guest || t.sketch || t.dying !== null || t.state === 'empty' || t.state === 'live' && t.birth >= 1 || this.tiles.get(`${t.key}~`)?.birth >= 1) continue;
      const dx = t.cx - x, dz = t.cz - z, d = Math.hypot(dx, dz);
      if (d < t.span || dx * fx + dz * fz > d * .2 && d - t.span * .7 < (t.ring === 'near' ? 1500 : this.tier.edge[0]) * this.k) return false;
    }
    return true;
  }

  /** How much of the far ring stands: trees as far as they have grown, and ground known to have none. */
  stood() {
    let n = 0, s = 0; const has = (t) => (t?.state === 'live' ? t.birth : t?.state === 'empty' ? 1 : 0);
    for (const t of this.tiles.values()) if (t.ring === 'far' && t.dying === null && !t.sketch) { n++; s += Math.max(has(t), has(this.tiles.get(`${t.key}~`))); }
    return n ? s / n : 0;
  }
  /** Share of the wanted tiles that have settled, per ring. */
  progress() {
    const r = { near: [0, 0], far: [0, 0] };
    for (const t of this.tiles.values()) if (t.dying === null && !t.sketch && !t.guest) { r[t.ring][1]++; if (t.state === 'live' || t.state === 'empty') r[t.ring][0]++; }
    return r;
  }
  stats() {
    let trees = 0, live = 0, ms = 0; for (const t of this.tiles.values()) { trees += t.state === 'live' ? t.count : 0; live += t.state === 'live'; ms = Math.max(ms, t.stats?.ms ?? 0); }
    const p = this.progress(); return { trees, live, cost: this.cost, near: p.near.join('/'), far: p.far.join('/'), queued: this.queue.length, building: this.building.near + this.building.far, uploads: this.uploads.length, lines: `${this.pool.used}/${this.lines}`, workerMs: ms, seasons: [...this.tiles.values()].filter((t) => t.leaf !== undefined).map((t) => `${t.ring[0]}${t.leaf.toFixed(2)}${t.judged ? `:${t.green}` : '?'}`).join(' '), coverMisses: this.coverMisses ?? 0, sketches: this.sketches ?? 0, errors: this.errors, lastError: this.lastError, starved: this.starved ?? 0 };
  }
  /** The GPU copy is gone (context loss): ask for everything again. */
  reset() { for (const t of this.tiles.values()) { t.dying = null; this._release(t); } this.tiles.clear(); this.uploads.length = this.queue.length = 0; this.building.near = this.building.far = 0; this.at.t = -Infinity; this.version++; }
  dispose() { this.disposed = true; this.tiles.clear(); this.uploads.length = this.queue.length = 0; this.rows.dispose(); this.photo.dispose(); }
}
