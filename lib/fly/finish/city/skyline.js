import { BufferGeometry, Group, Mesh, Vector2 } from 'three';
import { decodeCityHeight } from '../../city-height-grid.mjs';
import { S, latOf, lonOf, rectDist, tileIndex, tileMinX, tileMinZ } from '../../horizon-fill/carpet-grid.js';
import { fillSkylineGrid } from '../../skyline-drape.js';
import { fadeRamp } from '../../toy-world/chunk-fade.js';
import { createStandInGeometry, drapeStandIns, mergeStandInParts } from '../../toy-world/sat-stand-ins.js';
import { boxChangedSince, groundChanges, worldBoxLonLat } from '../../terrain-ground-query.js';

/**
 * The skyline: every mapped tower over TALL_M, from where the mapped boxes end
 * (sat-skyline-engine.js, some 14 km) out to REACH_M. The height survey says
 * which tiles have towers, so a metropolis is thirty tiles and not two thousand.
 * The far ring's workers build the boxes, all of them are one draw, and a second
 * one lives while new tiles fade in. A frame writes a few numbers and asks one
 * tile whether its ground has changed.
 */
const TALL_M = 60, REACH_M = 45000, RIM_M = 6000; // over the last RIM_M they shrink into the haze
const FROM_M = 10000; // nearer than this the far ring always has them
const CELL_M = 15; // a survey cell this high on average means towers: 30 tiles round Kennedy hold 99 % of them
const MAX_TILES = 56, IN_FLIGHT = 2, WAVE = 8, FADE_SEC = 1.4;
const COVERED = { inFlight: 12, fadeSec: 0.05 }; // behind a curtain: nobody sees them come
const FINE_Z = 8, FAIR_Z = 7, PATIENCE = 10; // far land arrives coarse and hundreds of metres off: towers wait for a level that knows its hills, after PATIENCE seconds for the one before it
const SOFT_M = 6; // the ground may move this much under a tower in one step
const GRID = 4, B = S / 8, WEST = tileMinX(0), NORTH = tileMinZ(0); // a z14 tile; its ground is asked at 5 x 5 points

export class Skyline {
  constructor(runtime) {
    this.runtime = runtime;
    this.object = new Group();
    this.survey = new Map(); // z11 tile: [z14 tile in it, metres] of what is high there | 0 asked | when to ask again
    this.tiles = new Map(); // z14 tile: { cx, cz, done, boxes, base }
    this.want = [];
    this.fresh = []; // built, not drawn yet
    this.waiting = this.next = this.turn = this.ripe = 0;
    this.hole = { value: new Vector2(0, 1) };
    this.band = { value: new Vector2(0, 1) };
    this.stats = runtime.city.stats.skyline = { tiles: 0, towers: 0, waves: 0, moved: 0, worst: 0 };
  }

  /** now in seconds; x, z the player in absolute scene units, k units a true metre. */
  update(now, x, z, k) {
    const { satSkyline: far, horizonFill: carpet } = this.runtime;
    if (!carpet?.material) return;
    const t0 = performance.now();
    this.main ??= this._mesh(carpet, carpet._fadeU);
    this.wave ??= this._mesh(carpet, { value: 0 });
    // The far ring's boxes shrink away over the last quarter of their reach: from there on the skyline stands complete, nearer it hides inside them.
    const end = far?._horizonLiveEnd ?? 0;
    this.hole.value.set(end * 0.62, Math.max(1, end * 0.14));
    this.band.value.set((REACH_M - RIM_M) * k, REACH_M * k);
    if (now >= this.next) { this.next = now + 0.5; this._plan(now, x, z, k); }
    if (this.wave.visible) {
      const t = fadeRamp((now - this.wave.since) / (this.runtime.worldLoading ? COVERED.fadeSec : FADE_SEC));
      this.wave.fade.value = t * carpet._fadeU.value;
      if (t >= 1) { this._fill(this.main, [...this.tiles.values()].filter((q) => q.drawn), x, z); this.wave.visible = false; }
    } else {
      this._follow();
      const bare = this.fresh.length ? this.fresh.filter((t) => !t.base) : this.fresh, whole = this.fresh.length - bare.length;
      if (bare.length) { // one a frame, and only when its ground has changed since
        const t = bare[this.turn % bare.length], least = now - (t.since ??= now) > PATIENCE ? FAIR_Z : FINE_Z;
        if (t.least !== least || this._changed(t)) { t.least = least; if ((t.base = this._ground(t, least))) this.ripe = now; }
      }
      if (whole >= WAVE || (whole && !this.waiting && now - this.ripe > 0.4)) { // land behind the eye may stay coarse: nobody waits for it
        const list = this.fresh.filter((t) => t.base);
        this.fresh = this.fresh.filter((t) => !t.base);
        this._fill(this.wave, list, x, z);
        this.wave.since = now;
        this.wave.fade.value = 0;
        this.stats.waves++;
      }
    }
    this.turn++;
    this.stats.worst = Math.max(this.stats.worst, performance.now() - t0);
  }

  /** For the curtain: does this view show all the far city it will show? No towers in reach is an answer too. Without a view: all round. */
  ready(view) {
    const carpet = this.runtime.horizonFill;
    if (!carpet) return true;
    if (!this.at || this.blank || (view && Math.hypot(this.at.x - view.x, this.at.z - view.z) > 4000)) return false;
    const ring = this.runtime.satSkyline?.far; // the same rule as in _plan: what is not asked for is not waited for
    const ahead = ({ cx, cz, span = B }) => !view || (ring ? ring.sees(cx, cz, span) : (cx - view.x) * Math.sin(view.heading) - (cz - view.z) * Math.cos(view.heading) > 0);
    return !this.want.some((t) => ahead(t) && !this.tiles.get(t.id)?.drawn) && !carpet.ready?.some(ahead); // surveyed blocks that wait for their ground
  }

  /** Which tiles have towers in reach, the most of them first, and who is asked next. */
  _plan(now, x, z, k) {
    const { satSkyline: far, horizonFill: carpet } = this.runtime, reach = REACH_M * k, list = [];
    if (this.at && Math.hypot(this.at.x - x, this.at.z - z) > reach) this._letGo(); // the world has jumped
    this.at = { x, z };
    this.blank = 0;
    for (let ty = tileIndex(z - reach); ty <= tileIndex(z + reach); ty++) for (let tx = tileIndex(x - reach); tx <= tileIndex(x + reach); tx++) {
      if (rectDist(x, z, tileMinX(tx), tileMinZ(ty), S) > reach) continue;
      const id = `${tx}/${ty}`, high = this.survey.get(id);
      if (Array.isArray(high)) for (const [i, m] of high) list.push({ id: `${tx * 8 + (i & 7)}/${ty * 8 + (i >> 3)}`, cx: tileMinX(tx) + ((i & 7) + 0.5) * B, cz: tileMinZ(ty) + ((i >> 3) + 0.5) * B, m });
      else {
        if (!high) this.blank++;
        if (high !== 0 && !(high > now) && carpet.api) this._ask(carpet.api, tx, ty, now); // all at once: they share a few long reads
      }
    }
    for (const t of list) { t.d = rectDist(x, z, t.cx - B / 2, t.cz - B / 2, B) / k; t.worth = t.m * t.m / (t.d + 8000); }
    this.want = list.filter((t) => t.d > FROM_M && t.d < REACH_M).sort((a, b) => b.worth - a.worth).slice(0, MAX_TILES);
    const covered = this.runtime.worldLoading === true, ahead = covered && far?.far ? (t) => far.far.sees(t.cx, t.cz, B) : () => true; // one looks at it, or it comes later
    if (far?.farOptions) for (const t of this.want) if (this.waiting < (covered ? COVERED.inFlight : IN_FLIGHT) && !this.tiles.has(t.id) && ahead(t)) this._load(far, t);
    for (const [id, t] of this.tiles) if (t.done && Math.hypot(t.cx - x, t.cz - z) > reach * 1.2) this.tiles.delete(id); // out of sight; out of the draw with the next wave
    this.stats.tiles = this.tiles.size;
  }

  /** Nothing of the place before is drawn at the new one. */
  _letGo() {
    this.tiles.clear();
    this.fresh.length = 0;
    this.main.list = null;
    this.main.visible = this.wave.visible = false;
  }

  _ask(api, tx, ty, now) {
    const id = `${tx}/${ty}`, again = this.survey.has(id);
    this.survey.set(id, again ? Infinity : 0); // the sea has no survey: asked again, but nobody waits for it
    Promise.resolve(api.peaks(tx, ty)).catch(() => null).then((codes) => {
      this.survey.set(id, codes ? [...codes].map((c, i) => [i, decodeCityHeight(c)]).filter(([, m]) => m >= CELL_M) : now + (again ? 120 : 8));
      this.next = 0;
    });
  }

  _load(far, { id, cx, cz }) {
    const t = { cx, cz, done: false, drawn: false, boxes: null, base: null }, o = far.farOptions, { reach } = o.worldPass;
    this.tiles.set(id, t);
    this.waiting++;
    // The far ring's own request, so a tower wears the same face in both; only the low houses stay away.
    const towers = { ...o, worldPass: { ...o.worldPass, reach: { ...reach, worker: { ...reach.worker, minSizeM: TALL_M, footprintK: 0, maxPerTile: 1500, maxNeighborhoodPerTile: 0 } } } };
    far.borrow(14, Math.floor((cx - WEST) / B), Math.floor((cz - NORTH) / B), towers).catch(() => null).then((r) => {
      this.waiting--;
      this.next = 0;
      if (this.tiles.get(id) !== t) return;
      t.done = true;
      if (r?.satStandIns?.n) { t.boxes = mergeStandInParts([{ si: r.satStandIns, dx: 0, dz: 0 }]); t.area = worldBoxLonLat(cx - B / 2, cz - B / 2, cx + B / 2, cz + B / 2); this.fresh.push(t); } else t.drawn = true;
    });
  }

  /** Has the land under a tile changed since it was last asked? */
  _changed(t) { return groundChanges.live() ? boxChangedSince(groundChanges, t.epoch, t.area) : this.turn % 40 === 0; }

  /** The ground under a tile's towers, from the terrain that is drawn, or null while that is coarser than level `least`. */
  _ground(t, least) {
    const w = GRID + 1, grid = new Float32Array(w * w), zoom = new Uint8Array(w * w);
    t.epoch = groundChanges.epoch();
    for (let i = 0; i < w * w; i++) {
      const s = this.runtime.engine?.getGroundAt(lonOf(t.cx + ((i % w) / GRID - 0.5) * B), latOf(t.cz + (Math.floor(i / w) / GRID - 0.5) * B));
      if (s && Number.isFinite(s.elev) && s.tileZ >= least) { grid[i] = s.elev; zoom[i] = s.tileZ; }
    }
    if (!fillSkylineGrid(grid, zoom, GRID)) return null;
    return drapeStandIns(t.boxes, grid, GRID, B, new Float32Array(t.boxes.n));
  }

  /** The terrain far away gets finer as one comes near, and its towers go with it: one tile a frame is asked, and answers only when its ground has changed. */
  _follow() {
    const list = this.main.list, t = list?.length ? list[this.turn % list.length] : null;
    if (!t || !this._changed(t)) return;
    const to = this._ground(t, FAIR_Z), a = this.main.geometry.attributes.aStandInBase;
    if (!to) return;
    let most = 0;
    for (let i = 0; i < to.length; i++) most = Math.max(most, Math.abs(to[i] - t.base[i]));
    if (most < 0.5) return;
    const share = most < SOFT_M || this.runtime.worldLoading ? 1 : 0.35;
    if (share < 1) t.epoch = -1; // the rest at its next turns
    for (let i = 0; i < to.length; i++) a.array[t.first + i] = t.base[i] += (to[i] - t.base[i]) * share;
    a.addUpdateRange(t.first, to.length);
    a.needsUpdate = true;
    this.stats.moved++;
  }

  _mesh(carpet, fade) {
    const mesh = new Mesh(new BufferGeometry(), carpet.materialFor(fade, this.hole, this.band));
    mesh.name = 'city-skyline';
    mesh.fade = fade;
    mesh.frustumCulled = false; // it lies all round the player
    mesh.matrixAutoUpdate = false;
    mesh.visible = false;
    this.object.add(mesh);
    return mesh;
  }

  /** The boxes of these tiles behind each other in one geometry, measured from (x, z). */
  _fill(mesh, list, x, z) {
    const towers = list.filter((t) => t.boxes), n = towers.reduce((s, t) => s + t.boxes.n, 0), four = () => new Uint8Array(n * 4);
    const m = { n, ax: new Float32Array(n), az: new Float32Array(n), dim: new Uint16Array(n * 4), wall: four(), roof: four(), gnd: four(), size: new Float32Array(n), bottom: new Uint16Array(n), maxH: 0 }, base = new Float32Array(n);
    let o = 0;
    for (const t of towers) {
      const { cx, cz, boxes: q, base: ground } = t;
      t.first = o;
      for (let i = 0; i < q.n; i++) { m.ax[o + i] = q.ax[i] + cx - x; m.az[o + i] = q.az[i] + cz - z; }
      for (const name of ['dim', 'wall', 'roof', 'gnd']) m[name].set(q[name], o * 4);
      m.size.set(q.size, o);
      if (q.bottom) m.bottom.set(q.bottom, o);
      base.set(ground, o);
      m.maxH = Math.max(m.maxH, q.maxH);
      o += q.n;
    }
    for (const t of list) t.drawn = true;
    mesh.geometry.dispose();
    mesh.geometry = createStandInGeometry(m, base, 2 * REACH_M);
    mesh.geometry.instanceCount = n;
    mesh.position.set(x, 0, z);
    mesh.updateMatrix();
    mesh.visible = n > 0;
    if (mesh === this.main) { mesh.list = towers; this.stats.towers = n; }
  }

  dispose() {
    for (const mesh of [this.main, this.wave]) { mesh?.geometry.dispose(); mesh?.material.dispose(); }
    this.object.clear();
  }
}
