import { Box2, DataTexture, NearestFilter, RGBAIntegerFormat, UnsignedIntType, Vector2 } from 'three';
import { FOREST_CFG } from '../nature/forest-config.js';
import { HOME_CELLS, KEEP } from './build.js';
import { HallStore } from './hall-store.js';
import { LAMP_WORDS } from './lamps.js';
import { HomePaint, repaint } from './paint-pages.js';
import { HOMES_A_LINE, ROW_W, WORDS } from './row.js';
import { TILES } from './house-shader.js';
import { CELLS, THING_WORDS } from './props.js';
import { GARLAND_WORDS } from './garland-kinds.js';
import { WRAP_WORDS } from './wrap-kinds.js';

/**
 * Which tiles' homes are resident, and which homes each level draws. The
 * worker builds a tile once; its rows go into one texture, and from then on
 * the main thread only writes lists of numbers when the player has moved.
 */
const WORLD = 2 * Math.PI * 6378137, N = 2 ** 14, SPAN = WORLD / N, LINES = 288, RETRY_S = 9, HANGS_S = 45, WORKERS = globalThis.navigator?.hardwareConcurrency >= 12 ? 4 : 3; // where four tiles meet the first picture needs all of them
/** True metres: homes are asked for out to `ask`, let go beyond `drop`; near and middle lists reach a little past their bands. */
export const REACH = { near: 260, middle: 1100, rise: [2150, 2550], ask: 2900, drop: 4300, cast: 700, up: 3600, things: [230, 850], trees: [2700, 3500], cars: [1000, 1700], town: [240, 620] };
const NOBODY = { n: 0, rows: new Uint32Array(0) };
const MOVE = { near: 22, middle: 90, things: 45 };

export class HomesEngine {
  constructor() {
    this.tiles = new Map(); this.slots = new Array(TILES).fill(null); this.free = [[0, LINES]]; this.uploads = []; this.later = [];
    this.rows = new DataTexture(new Uint32Array(ROW_W * LINES * 4), ROW_W, LINES, RGBAIntegerFormat, UnsignedIntType);
    this.rows.internalFormat = 'RGBA32UI'; this.rows.minFilter = this.rows.magFilter = NearestFilter; this.rows.name = 'homes'; this.rows.needsUpdate = true;
    this.stats = { tiles: 0, homes: 0, near: 0, middle: 0, waiting: 0, asked: 0, buildMs: 0, listMs: 0, frameMs: 0, worstMs: 0, lost: 0, error: null };
    this.version = 0; this.kinds = 0; this.at = null; this.fine = null; this.busy = 0; this.now = 0; this.left = 0; this.hitMs = this.looks = this.asks = 0; // collect() since the last frame: milliseconds, houses looked at, questions about the ground
    this.workers = Array.from({ length: WORKERS }, () => this._worker());
    this.region = new Box2(); this.to = new Vector2(); this.halls = new HallStore();
  }

  _worker() { const w = new Worker(new URL('./homes.worker.js', import.meta.url), { type: 'module' }); w.job = null; w.onmessage = ({ data }) => { if (data.step) { w.since = this.now; const t = this.tiles.get(data.id); if (data.pave) this._pave(t, data.pave); else if (t && data.step === 'city') t.city = true; else if (t) t.computes = true; return; } w.job = null; this._land(data); }; w.onerror = () => this._lost(w); return w; }
  /** A worker that broke or hangs is replaced, and its tile asked for again. */
  _lost(w) {
    const i = this.workers.indexOf(w), t = this.tiles.get(w.job); if (i < 0) return;
    w.terminate(); this.workers[i] = this._worker(); if (!w.job) return;
    this.busy--; this.stats.lost++;
    if (t?.state === 'asked') Object.assign(t, { state: 'error', at: this.now }); else if (t?.redo === 'asked') Object.assign(t, { redo: null, at: this.now });
  }
  /** After a jump nobody waits for the last place: a worker that still builds one of its tiles begins anew, for its work cannot be interrupted. */
  _leave(x, z, reach) {
    this.workers.forEach((w, i) => { const t = w.job && this.tiles.get(w.job); if (!t || this._gap(t.tx, t.ty, x, z) <= reach) return; w.terminate(); this.workers[i] = this._worker(); if (t.state === 'asked') this.tiles.delete(w.job); else t.redo = null; this.busy--; });
  }

  /** x, z: the player on the map; look: where the camera looks, a heading too; k: map metres a true metre; photo: address of the aerial photograph; curtain: nobody sees anything yet. */
  update({ x, z, vx, vz, heading, look = heading, k, agl, now, dt, photo, curtain = false }) {
    if (Math.hypot(x - this.x, z - this.z) > REACH.ask * k) this._leave(x, z, REACH.drop * k);
    Object.assign(this, { x, z, now, curtain, low: agl < REACH.up, aim: [x + Math.sin(heading) * 400 * k, z - Math.cos(heading) * 400 * k] });
    for (const w of [...this.workers]) if (w.job && now - w.since > HANGS_S * (w.patient ? 4 : 1) * (1 + this.stats.lost)) this._lost(w); // each time more patient: a slow PC must get there
    const ask = Math.max(REACH.ask * k, 3800), wanted = []; // never less than CITY's detailed ring, which leaves the halls to us
    if (this.low && photo) {
      const ex = x + vx * 4 + Math.sin(heading) * 500 * k, ez = z + vz * 4 - Math.cos(heading) * 500 * k, x0 = Math.floor((Math.min(x, ex) - ask) / SPAN + N / 2), x1 = Math.floor((Math.max(x, ex) + ask) / SPAN + N / 2), y0 = Math.floor((Math.min(z, ez) - ask) / SPAN + N / 2), y1 = Math.floor((Math.max(z, ez) + ask) / SPAN + N / 2);
      for (let ty = Math.max(0, y0); ty <= Math.min(N - 1, y1); ty++) for (let tx = x0; tx <= x1; tx++) {
        const d = this._gap(tx, ty, x, z), ahead = this._gap(tx, ty, ex, ez);
        if (Math.min(d, ahead) > ask) continue;
        const key = `${tx}/${ty}`, t = this.tiles.get(key);
        if (!t) wanted.push({ key, tx, ty, d: Math.min(d, ahead) + (this._fore(tx, ty, x, z, heading) < -SPAN / 2 ? ask : 0) }); // what lies behind comes last
        else if (t.state === 'error' && now - t.at > (this._first(tx, ty, x, z, heading, k) ? 1 : RETRY_S)) { this.tiles.delete(key); wanted.push({ key, tx, ty, d }); }
      }
    }
    for (const w of wanted) if (this._first(w.tx, w.ty, x, z, heading, k)) w.d = -1; // the first picture first
    if (curtain) for (const t of [...this.tiles.values()]) if (t.draft && this._first(t.tx, t.ty, x, z, heading, k)) this._redo(t, photo, 0, true, true); // and its true homes before the ring around it
    wanted.sort((a, b) => a.d - b.d);
    // Behind the curtain the net belongs to the first picture: the ring round it is asked for when its photograph is here.
    const loading = curtain && [...this.tiles.values()].some((t) => t.state === 'asked' && !t.computes && this._first(t.tx, t.ty, x, z, heading, k));
    for (const w of wanted) {
      if (w.d >= 0 && (loading || (curtain && wanted[0].d < 0))) break;
      const worker = this.workers.find((q) => !q.job);
      if (!worker) break;
      this.tiles.set(w.key, { ...w, span: SPAN, state: 'asked', slot: -1, birth: 0, at: now });
      this._ask(worker, w, photo, this._first(w.tx, w.ty, x, z, heading, k));
    }
    for (const t of this.tiles.values()) {
      if (t.state !== 'asked' && !t.rising && this._gap(t.tx, t.ty, x, z) > REACH.drop * k) this._drop(t);
      else if (t.state === 'live' && t.birth < 1) t.birth = Math.min(1, t.birth + dt / 1.1);
      else if (t.draft && t.state === 'live') this._redo(t, photo, wanted.length, [heading, look].every((h) => this._fore(t.tx, t.ty, x, z, h) < -SPAN * 0.71 - 600 * k)); // all of it 600 m behind
    }
    this.stats.waiting = wanted.length + this.busy; this.stats.tiles = this.tiles.size;
    this.settled = !wanted.length && !this.busy && !this.uploads.length;
  }
  _ask(worker, { key, tx, ty }, photo, first, patient = false) { this.busy++; Object.assign(worker, { job: key, since: this.now, patient: patient || !first }); worker.postMessage({ id: key, x: tx, y: ty, photo, blocks: FOREST_CFG.worker.blocks, first, patient, near: [this.aim[0] / SPAN + N / 2 - tx, this.aim[1] / SPAN + N / 2 - ty] }); }
  /** Homes by rule give way to those of the photograph: asked for when nobody else waits, and put in their place where neither the player nor the camera looks. soon: behind the curtain, at once. */
  _redo(t, photo, wanted, unseen, soon = false) {
    if (t.redo?.rows && unseen && t.state === 'live') { const { key, tx, ty, redo } = t, n = { key, tx, ty, span: SPAN, slot: -1, birth: 0 }; this._drop(t); this.tiles.set(key, n); this._fill(n, redo); return; }
    const worker = !t.redo && !wanted && (t.asks ?? 0) < 3 && this.low && photo && (soon || this.now - t.at > 8) && this.workers.find((q) => !q.job);
    if (worker) { t.redo = 'asked'; t.asks = (t.asks ?? 0) + 1; this._ask(worker, t, photo, soon, true); }
  }
  /** Do the homes of the first 750 metres ahead stand, as far as anything is known to stand there? The curtain waits neither for the rest, which rises out of its picture, nor for the true homes where those by rule stand in for a late photograph, nor for a quarter of towers. */
  arrived(x, z, heading, k) {
    if (this.low === undefined) return false;
    if (!this.low) return true;
    const [x0, y0, x1, y1] = this._ahead(x, z, heading, k);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) { const t = this.tiles.get(`${tx}/${ty}`); if (!t || !t.city && (t.state === 'asked' || t.state === 'here')) return false; }
    return true;
  }
  /** The tiles of the first picture: 150 to 750 m ahead, 300 to either side. */
  _ahead(x, z, heading, k) { const ax = x + Math.sin(heading) * 450 * k, az = z - Math.cos(heading) * 450 * k, at = (v, by) => Math.floor((v + by * k) / SPAN + N / 2); return [at(ax, -300), at(az, -300), at(ax, 300), at(az, 300)]; }
  /** How much of a tile's homes stands, 0..1: beyond their reach far-homes.js shows the rest. */
  shown(key) { const t = this.tiles.get(key); return t?.state === 'live' ? t.birth : 0; }
  /** How far ahead of the player the middle of a tile lies. */
  _fore(tx, ty, x, z, heading) { return ((tx - N / 2 + 0.5) * SPAN - x) * Math.sin(heading) - ((ty - N / 2 + 0.5) * SPAN - z) * Math.cos(heading); }
  _first(tx, ty, ...from) { const [x0, y0, x1, y1] = this._ahead(...from); return tx >= x0 && tx <= x1 && ty >= y0 && ty <= y1; }
  _gap(tx, ty, x, z) { const cx = (tx - N / 2 + 0.5) * SPAN, cz = (ty - N / 2 + 0.5) * SPAN; return Math.hypot(Math.max(0, Math.abs(x - cx) - SPAN / 2), Math.max(0, Math.abs(z - cz) - SPAN / 2)); }

  _land({ id, stats, ...made }) {
    this.busy--;
    if (stats) { this.stats.asked += stats.asked; if (stats.homes) this.stats.buildMs = Math.round(stats.ms); }
    const t = this.tiles.get(id);
    if (t?.state === 'asked') this._fill(t, { ...made, stats }); else if (t?.redo) { t.redo = made.rows ? { ...made, stats } : null; t.at = this.now; }
  }
  _fill(t, { none, error, n, rows, far, kept, cells, lines, paint, lawns, lamps, things, trees, wraps, garlands, folk, halls, stats }) {
    t.at = this.now; if (!error) this.far?.setTile(t.tx, t.ty, far ?? NOBODY, true);
    if (error) { t.state = 'error'; this.stats.error = error; } else if (none) t.state = 'none'; else { Object.assign(t, { state: 'here', draft: stats.missing > 0.1 * stats.pages, n, rows, kept, cells, lines, lawns, lamps, things, trees, wraps, garlands, folk, halls, paint: new HomePaint(paint) }); this.uploads.push(t); }
  }

  /** The car parks of a tile of the first picture come after its homes. */
  _pave(t, kit) { if (!t?.paint) return; t.paint.pave(kit); this.later.push(t); }

  /** Brings arrived tiles to the graphics card, a piece a frame; behind the loading curtain all of them at once. */
  upload(renderer, all) {
    this.left = all ? 99 : 1; // of what a new tile brings (lists, things, mask, trees, cars) one job a frame in flight
    while (this.later.length && !this.uploads.length) { const [t] = this.later, step = (t.loading ??= t.paint.load(renderer)).next(); if (step.done) { t.loading = null; this.later.shift(); if (this.canvas && t.state === 'live') repaint(this.canvas, t.tx, t.ty); } if (!all) return; }
    while (this.uploads.length) {
      if (!this.rising) { const t = this._seat(); if (!t) return; this.rising = this._raise(renderer, t, all); }
      if (this.rising.next().done) this.rising = null;
      if (!all) return;
    }
  }
  /** The nearest arrived tile there is room for. Where there is none, standing tiles farther away than the nearest make way for it. */
  _seat() {
    const far = (q) => this._gap(q.tx, q.ty, this.x, this.z), fits = (t) => { const slot = this.slots.indexOf(null), line = slot < 0 ? -1 : this._take(t.lines); return line >= 0 && Object.assign(t, { slot, line, rising: true }); };
    this.uploads.sort((a, b) => far(a) - far(b));
    const [first] = this.uploads, rest = this.slots.filter((q) => q && far(q) > far(first)).sort((a, b) => far(a) - far(b));
    for (;;) { if (fits(first)) return first; const q = rest.pop(); if (!q) break; this._drop(q); }
    return this.uploads.find(fits);
  }
  /** One tile, in pieces: its homes, what is painted round them, its halls. It is drawn once all of it is there. */
  *_raise(renderer, t, all) {
    const { slot, line } = t, first = line * HOMES_A_LINE; t.kinds = 0; for (let i = 0; i < t.n; i++) { t.kinds |= t.kept[i * KEEP + 7] & 512 ? 4 : t.rows[i * WORDS + 3] >>> 28 & 1 ? 2 : 1; t.rows[i * WORDS + 3] |= slot << 8; }
    t.ids = new Float32Array(t.n); for (let i = 0; i < t.n; i++) t.ids[i] = first + i;
    t.lit = t.ids.filter((_, i) => t.kept[i * KEEP + 7] & 255); t.fires = t.ids.filter((_, i) => t.kept[i * KEEP + 7] & 256); t.lots = t.ids.filter((_, i) => t.kept[i * KEEP + 7] & 512); t.all = t.ids; if (t.lots.length) t.ids = t.ids.filter((_, i) => !(t.kept[i * KEEP + 7] & 512)); for (let i = 2; i < t.lamps.length; i += LAMP_WORDS) t.lamps[i] += slot * 8;
    if (t.things) for (let i = 0; i < t.things.rows.length; i += THING_WORDS) t.things.rows[i] += slot;
    if (t.wraps) for (let i = 0; i < t.wraps.length; i += WRAP_WORDS) t.wraps[i] += slot;
    if (t.garlands) for (let i = 0; i < t.garlands.length; i += GARLAND_WORDS) t.garlands[i] += slot;
    if (!renderer.properties.get(this.rows).__webglTexture) renderer.initTexture(this.rows);
    if (t.n) {
      const src = new DataTexture(t.rows, ROW_W, t.lines, RGBAIntegerFormat, UnsignedIntType); src.internalFormat = 'RGBA32UI';
      this.region.min.set(0, 0); this.region.max.set(ROW_W, t.lines);
      renderer.copyTextureToTexture(src, this.rows, this.region, this.to.set(0, line));
      src.dispose();
    }
    yield; yield* t.paint.load(renderer);
    if (this.canvas) repaint(this.canvas, t.tx, t.ty); yield;
    if (t.halls && this._clear(t)) { t.solid = t.halls.solid; t.stand = yield* this.halls.add(t.halls, slot); } t.halls = null; yield;
    Object.assign(t, { state: 'live', first, birth: all ? 1 : 0, rows: null, rising: false }); this.slots[slot] = t; this.version++; this.uploads = this.uploads.filter((u) => u !== t);
  }
  /** Room for a tile's halls: those of tiles farther than it go first. CITY's far boxes stand where they stood. */
  _clear(t) {
    const far = (q) => this._gap(q.tx, q.ty, this.x, this.z), own = far(t), rest = [...this.tiles.values()].filter((q) => q.stand && far(q) > own).sort((a, b) => far(a) - far(b));
    while (!this.halls.fits(t.halls)) { const q = rest.pop(); if (!q) return false; this.halls.drop(q.stand); q.stand = q.solid = null; }
    return true;
  }
  _take(n) { for (const f of this.free) if (f[1] >= n) { const at = f[0]; f[0] += n; f[1] -= n; return at; } return -1; }
  _give(at, n) {
    this.free.push([at, n]); this.free = this.free.filter((f) => f[1] > 0).sort((a, b) => a[0] - b[0]);
    for (let i = this.free.length - 1; i > 0; i--) if (this.free[i - 1][0] + this.free[i - 1][1] === this.free[i][0]) { this.free[i - 1][1] += this.free[i][1]; this.free.splice(i, 1); }
  }
  _drop(t) { if (t.stand) this.halls.drop(t.stand); t.felled?.(); t.towed?.(); t.gone?.(); t.paint?.dispose(); t.lawnMap?.dispose(); if (t.slot >= 0) { this.slots[t.slot] = null; this._give(t.line, t.lines); this.version++; } this.uploads = this.uploads.filter((u) => u !== t); this.later = this.later.filter((u) => u !== t); this.tiles.delete(t.key); }

  /** The graphics card has lost everything: build it again. */
  reset() { this.rising = null; for (const t of [...this.tiles.values()]) if (t.state !== 'asked') this._drop(t); this.halls.clear(); this.at = this.fine = null; this.version++; }

  /** Homes of the grid's squares within r of a place: visit(tile, from, to, corner x, corner z), stretches of a tile's homes; map metres. */
  _near(x, z, r, visit) {
    const step = SPAN / HOME_CELLS;
    for (const t of this.slots) if (t?.n && this._gap(t.tx, t.ty, x, z) < r) {
      const wx = (t.tx - N / 2) * SPAN, wz = (t.ty - N / 2) * SPAN, at = (v) => Math.min(HOME_CELLS - 1, Math.max(0, Math.floor(v / step))), i0 = at(x - r - wx), i1 = at(x + r - wx);
      for (let j = at(z - r - wz), end = at(z + r - wz); j <= end; j++) { const from = t.cells[j * HOME_CELLS + i0], to = t.cells[j * HOME_CELLS + i1 + 1]; if (to > from) visit(t, from, to, wx, wz); }
    }
  }

  /**
   * Lists of homes for the levels, and of those with Christmas lights. Written
   * only when the player has moved out of their margins or a tile has come.
   */
  lists(x, z, k, { near, middle, far, lights, lamps, wraps, smoke, garlands, town = null }) {
    const t0 = performance.now(), fresh = this.version !== this.listed;
    if (fresh) {
      this.left--; const live = this.slots.filter(Boolean); this.kinds = live.reduce((k, t) => k | t.kinds, 0); const all = live.reduce((n, t) => n + t.n, 0), copy = (level, of) => { const to = level.room(all); let n = 0; for (const t of live) { to.set(t[of], n); n += t[of].length; } level.write(n); };
      copy(far, 'ids'); if (town) copy(town[2], 'lots'); copy(lights, 'lit'); if (smoke) copy(smoke, 'fires'); lamps.write(live); wraps?.write(live); garlands?.write(live); this.stats.homes = all;
    }
    const moved = (p, m) => !p || Math.hypot(x - p[0], z - p[1]) > m * k;
    if (fresh || moved(this.at, MOVE.middle)) {
      this.at = [x, z]; this.fine = null;
      const r = (REACH.middle + MOVE.middle) * k, cast = (REACH.cast + MOVE.middle) * k; let most = 0, n = 0, shade = 0; this._near(x, z, r, (t, from, to) => { most += to - from; });
      if (!(this.around?.length >= most * 3)) this.around = new Float64Array(most * 4 + 300); const out = this.around; // number, place on the map
      this._near(x, z, r, (t, from, to, wx, wz) => { for (let i = from; i < to; i++) { if (t.kept[i * KEEP + 7] & 512) continue; const hx = wx + t.kept[i * KEEP] * SPAN, hz = wz + t.kept[i * KEEP + 1] * SPAN; if ((hx - x) ** 2 + (hz - z) ** 2 < r * r) { out[n * 3] = t.first + i; out[n * 3 + 1] = hx; out[n * 3 + 2] = hz; n++; } } });
      const ids = middle.room(n); let last = n; // those that cast come first
      for (let i = 0; i < n * 3; i += 3) if ((out[i + 1] - x) ** 2 + (out[i + 2] - z) ** 2 < cast * cast) ids[shade++] = out[i]; else ids[--last] = out[i];
      middle.write(n, shade); this.stats.middle = this.many = n;
      if (town) this._lots(x, z, k, town);
    }
    if (moved(this.fine, MOVE.near)) {
      this.fine = [x, z];
      const r = (REACH.near + MOVE.near) * k, ids = near.room(this.many), out = this.around; let n = 0;
      for (let i = 0; i < this.many * 3; i += 3) if ((out[i + 1] - x) ** 2 + (out[i + 2] - z) ** 2 < r * r) ids[n++] = out[i];
      near.write(n); this.stats.near = n;
    }
    this.listed = this.version;
    const ms = performance.now() - t0; this.stats.listMs += (ms - this.stats.listMs) * 0.03;
  }
  /** The lots of an old quarter for its two nearer levels: every one within reach, and those close by once more. */
  _lots(x, z, k, [close, near]) {
    if (!(this.kinds & 4)) { close.write(0); near.write(0); return; }
    const reach = REACH.town.map((v) => (v + MOVE.middle) * k); let most = 0; this._near(x, z, reach[1], (t, from, to) => { most += to - from; });
    [close, near].forEach((level, l) => { const ids = level.room(most), r = reach[l]; let n = 0; this._near(x, z, r, (t, from, to, wx, wz) => { for (let i = from; i < to; i++) if (t.kept[i * KEEP + 7] & 512 && (wx + t.kept[i * KEEP] * SPAN - x) ** 2 + (wz + t.kept[i * KEEP + 1] * SPAN - z) ** 2 < r * r) ids[n++] = t.first + i; }); level.write(n); });
    this.stats.lots = [close.all, near.all];
  }
  /** What stands round the homes, near with all its parts and farther out with the few one sees: whole cells of 230 m, copied when the player has moved on. */
  things(x, z, k, levels) {
    const fresh = this.thingsOf !== this.version; if (fresh ? this.left-- < 1 : this.thingsAt && Math.hypot(x - this.thingsAt[0], z - this.thingsAt[1]) < MOVE.things * k) return;
    this.thingsOf = this.version; this.thingsAt = [x, z]; const span = SPAN / CELLS;
    levels.forEach((level, l) => {
      const reach = (REACH.things[l] + MOVE.things) * k, runs = []; let n = 0;
      for (const t of this.slots) if (t?.things && this._gap(t.tx, t.ty, x, z) < reach) {
        const wx = (t.tx - N / 2) * SPAN, wz = (t.ty - N / 2) * SPAN, { from, rows } = t.things;
        for (let c = 0; c < CELLS * CELLS; c++) { if (from[c + 1] === from[c]) continue; const cx = wx + ((c % CELLS) + 0.5) * span, cz = wz + (Math.floor(c / CELLS) + 0.5) * span; if (Math.hypot(Math.max(0, Math.abs(x - cx) - span / 2), Math.max(0, Math.abs(z - cz) - span / 2)) < reach) { runs.push(rows.subarray(from[c] * THING_WORDS, from[c + 1] * THING_WORDS)); n += from[c + 1] - from[c]; } }
      }
      const a = level.room(n); let o = 0; for (const r of runs) { a.set(r, o); o += r.length; }
      level.write(n);
    });
    this.stats.things = levels.map((l) => l.all);
  }

  /** Garden trees go to NATURE's forest and cars to LAND's street life while their tile is near: { forest, park }, either may be missing; fair: there are people on the squares. One tile a call. */
  lend(x, z, k, { forest, park, fair = false }) {
    if (this.left > 0) for (const t of this.slots) if (t) {
      const d = this._gap(t.tx, t.ty, x, z) / k, key = `homes/${t.key}`;
      if (t.felled && (d > REACH.trees[1] || this.forest !== forest)) { if (this.forest === forest) t.felled(); t.felled = null; } else if (!t.felled && forest && t.trees && d < REACH.trees[0]) { forest.plant(key, { x: t.tx, y: t.ty }, t.trees); t.felled = () => forest.remove(key); break; }
      if (t.towed && d > REACH.cars[1]) { t.towed(); t.towed = null; } else if (!t.towed && park && t.things.cars.length && d < REACH.cars[0]) { t.towed = park([(t.tx - N / 2) * SPAN, (t.ty - N / 2) * SPAN], SPAN, t.things.cars); break; }
      if (t.gone && (!fair || d > REACH.cars[1])) { t.gone(); t.gone = null; } else if (!t.gone && fair && park && t.folk?.length && d < REACH.cars[0]) { t.gone = park([(t.tx - N / 2) * SPAN, (t.ty - N / 2) * SPAN], SPAN, t.folk); break; }
    }
    this.forest = forest;
  }

  /** LAND's canvas asks what of ours lies on a page. */
  paintInto(canvas) {
    this.canvas = canvas;
    canvas.guests = (page) => { const up = page.zoom - 14; return this.tiles.get(`${page.x >> up}/${page.y >> up}`)?.paint?.page(page); };
  }

  /**
   * Homes as columns for the crash test and the camera: map metres, top above the sea. heightAt(x, z) looks for the triangle of the
   * land under a place, and flight, air and camera ask for the same street over and over: a house keeps its ground, and is asked
   * again after three seconds, a few houses a call, for the land gets finer as one comes near.
   */
  collect(columns, x, z, radius, bottom, heightAt) {
    const t0 = performance.now(); let again = 6;
    const stand = (t, i, hx, hz, r, high) => {
      if (Math.hypot(hx - x, hz - z) > radius + r) return; const { land } = t, since = this.now - land[i * 2 + 1]; this.looks++;
      if (!(since < 3) && (!(since >= 0) || again-- > 0)) { land[i * 2] = heightAt(hx, hz) ?? NaN; land[i * 2 + 1] = land[i * 2] === land[i * 2] ? this.now : NaN; this.asks++; }
      const top = land[i * 2] + high; if (top >= bottom) columns.push({ x: hx, z: hz, topY: top, r });
    };
    const known = (t) => { t.land ??= new Float32Array((t.n + (t.solid?.length ?? 0) / 4) * 2).fill(NaN); };
    this._near(x, z, radius + 30, (t, from, to, wx, wz) => { known(t); for (let i = from; i < to; i++) { const o = i * KEEP; stand(t, i, wx + t.kept[o] * SPAN, wz + t.kept[o + 1] * SPAN, Math.min(t.kept[o + 2], t.kept[o + 3]) * 1.05, t.kept[o + 4]); } });
    for (const t of this.slots) if (t?.solid && this._gap(t.tx, t.ty, x, z) < radius + 60) { known(t); const s = t.solid, wx = (t.tx - N / 2) * SPAN, wz = (t.ty - N / 2) * SPAN; for (let i = 0; i < s.length; i += 4) stand(t, t.n + i / 4, wx + s[i] * SPAN, wz + s[i + 1] * SPAN, s[i + 2], s[i + 3]); }
    this.hitMs += performance.now() - t0;
  }
  dispose() { for (const w of this.workers) w.terminate(); this.rows.dispose(); this.halls.dispose(); if (this.canvas) this.canvas.guests = null; for (const t of this.tiles.values()) t.paint?.dispose(); }
}
