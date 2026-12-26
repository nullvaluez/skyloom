import { HalfFloatType, LinearFilter, NoColorSpace, RGBAFormat, Vector3, Vector4, WebGLArrayRenderTarget } from 'three';
import { BED_CELLS, BED_WINDOWS } from './bed-glsl.js';
import { HEARD } from './swell.js';
import { seasOf } from './swells.js';

/**
 * What lies under the water round the camera and how the swell runs over it:
 * two windows of 4 x 4 map tiles, one of zoom 14 (some 9 km, a cell of 6 to 9 m)
 * and one of zoom 12 (four times that), made by bed.worker.js and faded in when
 * they are on the card. A third place in the texture takes the next one, and
 * after a jump the first of all: the middle quarter of the wide one, which
 * needs a quarter of the arithmetic and tiles the ground has long loaded.
 */
export const BED_UNIFORMS = {
  uSeaBed: { value: null },
  uSeaBedAt: { value: Array.from({ length: BED_WINDOWS }, () => new Vector4()) }, // uv of the scene's origin x z, uv a scene unit, how far it has come in
  uSeaBedOf: { value: Array.from({ length: BED_WINDOWS }, () => new Vector4()) }, // its first layer and, behind the point, the share of the layer's width it leaves empty; phase of the swell at the scene's origin, metres a cell, periods the swell needs for a scene unit
  uSeaRise: { value: new Vector3(1, 1, 1) }, // how high the swell of each window stands
  uSeaSwell: { value: Array.from({ length: BED_WINDOWS }, () => new Vector4(1, 0, 9, 0.07)) }, // of each window: the way its swell runs x z, period (s), 1 / speed over deep water
};
const WORLD = 2 * Math.PI * 6378137, N = 4, FIRST = 2, ZOOMS = [14, 12], ROWS = 128, FADE_S = 1.6, RETRY_S = 2, BELOW_M = 9000;
/** A window made while some of its photograph was still on its way is asked for again after so long, so often. */
const AGAIN_S = 5, AGAIN = 3;
/** The sea is asked for so often (s); after a jump the first question waits so long for the wind of the new place; and a worker that has said nothing for so long, or fails so often, will not. */
const SEA_S = 2, WIND_S = 1.8, DEAF_S = 14, FAILS = 2, REST_S = 30;
const rested = (periodS) => (9.81 * periodS) / (2 * Math.PI); // m/s over deep water
/** Whether one would see that this is another sea: from elsewhere, longer, or higher. */
const other = (a, b) => { const tall = Math.max(a.height, b.height); return (tall > 0.15 && Math.abs(((a.from - b.from + 900) % 360) - 180) > 25) || Math.abs(a.periodS - b.periodS) > 1.3 || Math.abs(a.height - b.height) > 0.3 * tall + 0.12; };
const wrap = (v, m) => v - Math.floor(v / m) * m;

export class BedMap {
  constructor(photoUrl) { this.photoUrl = photoUrl; this.slots = Array.from({ length: BED_WINDOWS }, (_, i) => ({ layer: 2 * i, state: 'free' })); this.next = 1; this.epoch = 0; this.swell = null; this.settled = false; this.waitUntil = 0; this.fails = 0; this.since = null; this.now = 0; this.heard = 0; this.stats = { jobs: 0, ms: null, seen: 0, dry: 0, short: 0, errors: 0, uploadMs: 0 }; }
  start(renderer) {
    this.target = new WebGLArrayRenderTarget(BED_CELLS, BED_CELLS, 2 * BED_WINDOWS, { type: HalfFloatType, format: RGBAFormat, depthBuffer: false, generateMipmaps: false, minFilter: LinearFilter, magFilter: LinearFilter, colorSpace: NoColorSpace }); this.target.texture.name = 'sea-bed';
    renderer.initRenderTarget(this.target); BED_UNIFORMS.uSeaBed.value = this.target.texture; this._hire();
  }
  _hire() {
    this.worker?.terminate(); this.worker = new Worker(new URL('./bed.worker.js', import.meta.url), { type: 'module' });
    this.worker.onmessage = ({ data }) => this._land(data); this.worker.onerror = this.worker.onmessageerror = (e) => { e.preventDefault?.(); this._fail(e.message ?? 'worker'); };
  }
  /** The worker did not come, or it broke: what it was asked for is asked again, twice at once, then after a rest. The curtain does not wait for it any longer. */
  _fail(why) {
    this.stats.errors++; this.stats.error = why; this.fails++; this.waitUntil = this.now + (this.fails < FAILS ? RETRY_S : REST_S); this.hire = this.waitUntil;
    for (const s of this.slots) if (s.state === 'asked') { this._lost(s); s.id = 0; }
  }
  /** Nothing came of a window. If it was to better one that stands, with a coarse photograph, that one is due again. */
  _lost(s) {
    s.state = 'free'; const best = this.slots.find((q) => q.state === 'live' && q.z === s.z && q.n === s.n && q.x === s.x && q.y === s.y);
    if (best) { best.tries = s.tries; best.again = s.tries < AGAIN ? this.now + AGAIN_S : Infinity; }
  }
  /** The card has forgotten everything: its texture is made anew before anything is sent to it. */
  restore(renderer) { this.reset(); renderer.initRenderTarget(this.target); }
  /** Everything known is stale: a new place, or a lost context. */
  reset() { this.since = null; this.fails = 0; if (this.hire) { this.hire = 0; this._hire(); } for (const s of this.slots) { s.state = 'free'; s.data = null; s.fade = 0; s.id = 0; s.tries = 0; } this.epoch++; this.settled = false; this.swell = null; this.waitUntil = 0; for (const v of BED_UNIFORMS.uSeaBedAt.value) v.w = 0; }

  _land({ id, busy, bare, data, surf, dry, error, seen, ms, short }) {
    this.heard = this.now; if (busy) return; // slow, not dead
    const s = this.slots.find((q) => q.id === id); if (!s || s.state !== 'asked') return;
    if (s.n === FIRST) this.waitUntil = 0;
    if (error) { this.stats.errors++; this.stats.error = error; this._lost(s); this.fails++; this.waitUntil = this.now + (this.fails < FAILS ? RETRY_S : REST_S); return; }
    // None of its photographs has come: laid in, it would be a dark blue lagoon. Until there is a better one the water goes by the photograph on the ground.
    if (bare) { this._lost(s); if (s.n !== FIRST) this.waitUntil = this.now + RETRY_S; return; }
    this.fails = 0;
    this.stats.ms = ms; this.stats.seen = seen ?? this.stats.seen; if (dry) { s.state = 'dry'; s.fade = 0; this.stats.dry++; return; }
    s.again = short && s.tries < AGAIN ? this.now + AGAIN_S : Infinity; this.stats.short += short ? 1 : 0; s.data = data; s.surf = surf; s.row = 0; s.state = 'here';
  }

  /** ctx: { renderer, now, time (the waves' clock), dt, eye: absolute map x z, look, high (m over the sea), k, lat, lon, day, wind, windFrom, clear, anchor, held, wet: whether there is any water about } */
  update({ renderer, now, time, dt, eye, look, high, k, lat, lon, day, wind, windFrom, clear, anchor, held, wet, known = true }) {
    this.now = now; if (!this.target) return;
    this.since ??= now; if (!known && !this.swell && now < this.since + WIND_S) return; // the wind is still that of the place one has left
    // A new sea, when the report has come or the wind has turned: the windows that are there keep theirs until new ones stand over them.
    if (!this.swell || now > this.seaAt + SEA_S) {
      const sea = seasOf(lat, lon, day, wind, windFrom), a = ((sea.from + 180) * Math.PI) / 180; this.seaAt = now;
      if (!this.swell || other(sea, this.swell)) this.swell = { ...sea, x: eye.x, z: eye.z, toward: [Math.sin(a), -Math.cos(a)], k };
    }
    if (this.hire && now > this.hire) { this.hire = 0; this._hire(); }
    if (this.slots.some((s) => s.state === 'asked' && now > Math.max(s.at, this.heard) + DEAF_S)) this._fail('no answer');
    const { toward, periodS } = this.swell, flat = Math.hypot(look.x, look.z) || 1, photo = this.photoUrl();
    // The two windows load beside each other. After a jump nobody knows yet whether there is water: the near one asks, that answer costs no more than its map tiles.
    const ask = (slot, z, x, y, n, first) => { this.stats.jobs++; this.worker.postMessage({ id: slot.id, epoch: this.epoch, z, x, y, n, first, photo, cell: WORLD / 2 ** z / 256 / k, clear, wet, swell: { toward, periodS, height: this.swell.height, local: this.swell.local, wind: this.swell.wind } }); slot.swell = this.swell; slot.at = now; };
    if (photo && high < BELOW_M && now > this.waitUntil && this.slots.every((s) => s.state === 'free' && !s.id)) {
      const z = ZOOMS[1], span = WORLD / 2 ** z, half = (v, l) => Math.round((((v + WORLD / 2) / span) + 0.35 * l - FIRST / 2) * 2) / 2, x = half(eye.x, look.x / flat), y = half(eye.z, look.z / flat);
      Object.assign(this.slots[0], { state: 'asked', id: this.next++, z, x, y, n: FIRST, k, fade: 0, again: Infinity, tries: 0 }); ask(this.slots[0], z, x, y, FIRST, true); this.waitUntil = now + 2.5; // the others would only hold it up
    }
    if (photo && high < BELOW_M && now > this.waitUntil) for (const z of ZOOMS) {
      if (!wet && (z !== ZOOMS[0] || this.slots.some((s) => s.z === z && s.state !== 'free')) || this.slots.some((s) => s.z === z && s.n === N && (s.state === 'asked' || s.state === 'here'))) continue;
      const span = WORLD / 2 ** z, ahead = 0.55 * Math.min(1, Math.abs(look.y) < 0.8 ? 1 : 0), cx = (eye.x + WORLD / 2) / span + (look.x / flat) * ahead, cy = (eye.z + WORLD / 2) / span + (look.z / flat) * ahead, x = Math.round(cx - N / 2), y = Math.round(cy - N / 2);
      const best = this.slots.reduce((a, s) => (s.z === z && s.n === N && s.state !== 'free' && !(a?.id > s.id) ? s : a), null), off = best ? Math.max(Math.abs(cx - best.x - N / 2), Math.abs(cy - best.y - N / 2)) : 9, again = off < 0.95, old = best?.state === 'live' && best.swell !== this.swell; // a sea that is no longer the one that runs here
      if (again && !old && !(now > best.again)) continue;
      const slot = this.slots.find((s) => s.state === 'free' || s.state === 'dry') ?? null; if (!slot) break;
      Object.assign(slot, { state: 'asked', id: this.next++, z, x: again ? best.x : x, y: again ? best.y : y, n: N, k, fade: 0, again: Infinity, tries: again ? best.tries + (old ? 0 : 1) : 0 }); if (again) best.again = Infinity;
      ask(slot, z, slot.x, slot.y, N, false);
    }
    // To the card in strips, then in over what is there; what it covers goes.
    const s = this.slots.find((q) => q.state === 'here'); if (s) this._send(renderer, s, held);
    const live = this.slots.filter((q) => q.state === 'live').sort((a, b) => b.z - a.z || b.id - a.id), U = BED_UNIFORMS;
    for (const q of live) { q.fade = Math.min(1, q.fade + (held ? 1 : dt / FADE_S)); const over = live.find((o) => o !== q && o.z === q.z && o.id > q.id); if (over && over.fade >= 1) q.state = 'free'; }
    // Another sea over the old one: first the old waves run out, then the new ones rise. The bottom is the same, so the window itself can change in between, and never does one pattern of waves leap into another.
    for (const q of live) { q.show = q.fade; q.rise = 1; }
    for (const q of live) { const o = live.find((p) => p.z === q.z && p.id < q.id && p.state === 'live' && p.swell !== q.swell); if (!o || q.fade >= 1) continue; const t = 2 * q.fade; q.show = t < 1 ? 0 : 1; o.show = 1 - q.show; o.rise = Math.max(0, 1 - t); q.rise = Math.max(0, t - 1); }
    const done = (z) => this.slots.some((q) => q.z === z && (q.state === 'dry' || (q.state === 'live' && q.fade >= 1))); this.settled = high >= BELOW_M || this.fails >= FAILS || done(ZOOMS[0]) || done(ZOOMS[1]);
    for (let i = 0; i < BED_WINDOWS; i++) {
      const q = live[i], at = U.uSeaBedAt.value[i]; if (!q || q.state !== 'live') { at.w = 0; continue; }
      const span = WORLD / 2 ** q.z, wide = span * q.n, part = q.n / N, corner = [q.x * span - WORLD / 2, q.y * span - WORLD / 2], from = q.swell, c0 = rested(from.periodS), rest = 1 / (q.k * c0 * from.periodS);
      at.set((anchor.x - corner[0]) / wide, (anchor.z - corner[1]) / wide, 1 / wide, q.show); U.uSeaRise.value.setComponent(i, q.rise * q.rise * (3 - 2 * q.rise));
      U.uSeaBedOf.value[i].set(q.layer + 1 - part, wrap(time / from.periodS - ((anchor.x - from.x) * from.toward[0] + (anchor.z - from.z) * from.toward[1]) * rest, 1024), wide / (BED_CELLS * part) / q.k, rest); U.uSeaSwell.value[i].set(from.toward[0], from.toward[1], from.periodS, 1 / c0);
    }
  }

  /**
   * The breakers round a place on the map (absolute x z) within `reach` metres, one of each square that has any: each(dx, dz (m from there), height (m), s since
   * a crest last went over there, the square, the number of that crest). time: the waves' clock.
   */
  breakersNear(x, z, reach, time, each) {
    const s = this.slots.reduce((a, q) => (q.state === 'live' && q.surf && !(a && (a.z > q.z || (a.z === q.z && a.id > q.id))) ? q : a), null); if (!s?.swell) return;
    const wide = (WORLD / 2 ** s.z) * s.n, x0 = s.x * (WORLD / 2 ** s.z) - WORLD / 2, z0 = s.y * (WORLD / 2 ** s.z) - WORLD / 2, side = wide / HEARD, cell = wide / (256 * s.n), r = Math.ceil((reach * s.k) / side), { toward, periodS } = s.swell, rest = 1 / (s.k * rested(periodS) * periodS), i0 = Math.floor((x - x0) / side), j0 = Math.floor((z - z0) / side);
    for (let j = Math.max(0, j0 - r); j <= Math.min(HEARD - 1, j0 + r); j++) for (let i = Math.max(0, i0 - r); i <= Math.min(HEARD - 1, i0 + r); i++) {
      const o = (j * HEARD + i) * 4, tall = s.surf[o + 3]; if (!(tall > 0)) continue; const X = x0 + (s.surf[o] + 0.5) * cell, Z = z0 + (s.surf[o + 1] + 0.5) * cell, dx = (X - x) / s.k, dz = (Z - z) / s.k; if (Math.hypot(dx, dz) > reach) continue;
      const turns = time / periodS - ((X - s.swell.x) * toward[0] + (Z - s.swell.z) * toward[1]) * rest - s.surf[o + 2] / periodS, crest = Math.floor(turns); each(dx, dz, tall, (turns - crest) * periodS, s.id * 8192 + o / 4, crest);
    }
  }

  _send(renderer, s, held) {
    const gl = renderer.getContext(), texture = renderer.properties.get(this.target.texture).__webglTexture, t0 = performance.now(); if (!texture) return;
    renderer.state.activeTexture(gl.TEXTURE0); renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, texture); renderer.state.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); renderer.state.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); renderer.state.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    const cells = (BED_CELLS * s.n) / N, rows = held ? 2 * cells : ROWS;
    for (let left = rows; left > 0 && s.row < 2 * cells;) {
      const layer = Math.floor(s.row / cells), y = s.row % cells, n = Math.min(left, cells - y);
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, y, s.layer + layer, cells, n, 1, gl.RGBA, gl.HALF_FLOAT, s.data, s.row * cells * 4); s.row += n; left -= n;
    }
    if (s.row >= 2 * cells) { s.data = null; s.state = 'live'; s.fade = 0; }
    this.stats.uploadMs = Math.max(this.stats.uploadMs * 0.99, performance.now() - t0);
  }
  dispose() { this.worker?.terminate(); this.target?.dispose(); BED_UNIFORMS.uSeaBed.value = null; this.reset(); }
}
