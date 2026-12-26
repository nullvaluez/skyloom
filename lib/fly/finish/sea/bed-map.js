import { HalfFloatType, LinearFilter, NoColorSpace, RGBAFormat, Vector4, WebGLArrayRenderTarget } from 'three';
import { BED_CELLS, BED_WINDOWS } from './bed-glsl.js';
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
  uSeaSwell: { value: new Vector4(1, 0, 9, 0.07) }, // the way it runs x z, period (s), 1 / speed over deep water
};
const WORLD = 2 * Math.PI * 6378137, N = 4, FIRST = 2, ZOOMS = [14, 12], ROWS = 128, FADE_S = 1.6, RETRY_S = 2, BELOW_M = 9000;
/** A window made while some of its photograph was still on its way is asked for again after so long, so often. */
const AGAIN_S = 5, AGAIN = 3;
const wrap = (v, m) => v - Math.floor(v / m) * m;

export class BedMap {
  constructor(photoUrl) { this.photoUrl = photoUrl; this.slots = Array.from({ length: BED_WINDOWS }, (_, i) => ({ layer: 2 * i, state: 'free' })); this.next = 1; this.epoch = 0; this.swell = null; this.settled = false; this.waitUntil = 0; this.stats = { jobs: 0, ms: null, seen: 0, dry: 0, short: 0, errors: 0, uploadMs: 0 }; }
  start(renderer) {
    this.target = new WebGLArrayRenderTarget(BED_CELLS, BED_CELLS, 2 * BED_WINDOWS, { type: HalfFloatType, format: RGBAFormat, depthBuffer: false, generateMipmaps: false, minFilter: LinearFilter, magFilter: LinearFilter, colorSpace: NoColorSpace }); this.target.texture.name = 'sea-bed';
    renderer.initRenderTarget(this.target); BED_UNIFORMS.uSeaBed.value = this.target.texture;
    this.worker = new Worker(new URL('./bed.worker.js', import.meta.url), { type: 'module' }); this.worker.onmessage = ({ data }) => this._land(data);
  }
  /** Everything known is stale: a new place, or a lost context. */
  reset() { for (const s of this.slots) { s.state = 'free'; s.data = null; s.fade = 0; s.id = 0; s.tries = 0; } this.epoch++; this.settled = false; this.swell = null; this.waitUntil = 0; for (const v of BED_UNIFORMS.uSeaBedAt.value) v.w = 0; }

  _land({ id, data, dry, error, seen, ms, short }) {
    const s = this.slots.find((q) => q.id === id); if (!s || s.state !== 'asked') return;
    if (s.n === FIRST) this.waitUntil = 0;
    if (error) { this.stats.errors++; this.stats.error = error; s.state = 'free'; this.waitUntil = this.now + RETRY_S; return; }
    this.stats.ms = ms; this.stats.seen = seen ?? this.stats.seen; if (dry) { s.state = 'dry'; s.fade = 0; this.stats.dry++; return; }
    s.again = short && s.tries < AGAIN ? this.now + AGAIN_S : Infinity; this.stats.short += short ? 1 : 0; s.data = data; s.row = 0; s.state = 'here';
  }

  /** ctx: { renderer, now, time (the waves' clock), dt, eye: absolute map x z, look, high (m over the sea), k, lat, lon, day, wind, windFrom, clear, anchor, held, wet: whether there is any water about } */
  update({ renderer, now, time, dt, eye, look, high, k, lat, lon, day, wind, windFrom, clear, anchor, held, wet }) {
    this.now = now; if (!this.target) return;
    if (!this.swell || Math.hypot(eye.x - this.swell.x, eye.z - this.swell.z) > 250000 * k) {
      const sea = seasOf(lat, lon, day, wind, windFrom), a = ((sea.from + 180) * Math.PI) / 180; this.swell = { ...sea, x: eye.x, z: eye.z, toward: [Math.sin(a), -Math.cos(a)], k };
      for (const s of this.slots) if (s.state !== 'asked') s.state = 'free';
    }
    const { toward, periodS } = this.swell, c0 = (9.81 * periodS) / (2 * Math.PI), flat = Math.hypot(look.x, look.z) || 1, photo = this.photoUrl();
    // The two windows load beside each other. After a jump nobody knows yet whether there is water: the near one asks, that answer costs no more than its map tiles.
    const ask = (slot, z, x, y, n, first) => { this.stats.jobs++; this.worker.postMessage({ id: slot.id, epoch: this.epoch, z, x, y, n, first, photo, cell: WORLD / 2 ** z / 256 / k, clear, wet, swell: { toward, periodS, height: this.swell.height, local: this.swell.local, wind: this.swell.wind } }); };
    if (photo && high < BELOW_M && this.slots.every((s) => s.state === 'free' && !s.id)) {
      const z = ZOOMS[1], span = WORLD / 2 ** z, half = (v, l) => Math.round((((v + WORLD / 2) / span) + 0.35 * l - FIRST / 2) * 2) / 2, x = half(eye.x, look.x / flat), y = half(eye.z, look.z / flat);
      Object.assign(this.slots[0], { state: 'asked', id: this.next++, z, x, y, n: FIRST, k, fade: 0, again: Infinity, tries: 0 }); ask(this.slots[0], z, x, y, FIRST, true); this.waitUntil = now + 2.5; // the others would only hold it up
    }
    if (photo && high < BELOW_M && now > this.waitUntil) for (const z of ZOOMS) {
      if (!wet && (z !== ZOOMS[0] || this.slots.some((s) => s.z === z && s.state !== 'free')) || this.slots.some((s) => s.z === z && s.n === N && (s.state === 'asked' || s.state === 'here'))) continue;
      const span = WORLD / 2 ** z, ahead = 0.55 * Math.min(1, Math.abs(look.y) < 0.8 ? 1 : 0), cx = (eye.x + WORLD / 2) / span + (look.x / flat) * ahead, cy = (eye.z + WORLD / 2) / span + (look.z / flat) * ahead, x = Math.round(cx - N / 2), y = Math.round(cy - N / 2);
      const best = this.slots.reduce((a, s) => (s.z === z && s.n === N && s.state !== 'free' && !(a?.id > s.id) ? s : a), null), off = best ? Math.max(Math.abs(cx - best.x - N / 2), Math.abs(cy - best.y - N / 2)) : 9, again = off < 0.95;
      if (again && !(now > best.again)) continue;
      const slot = this.slots.find((s) => s.state === 'free' || s.state === 'dry') ?? null; if (!slot) break;
      Object.assign(slot, { state: 'asked', id: this.next++, z, x: again ? best.x : x, y: again ? best.y : y, n: N, k, fade: 0, again: Infinity, tries: again ? best.tries + 1 : 0 }); if (again) best.again = Infinity;
      ask(slot, z, slot.x, slot.y, N, false);
    }
    // To the card in strips, then in over what is there; what it covers goes.
    const s = this.slots.find((q) => q.state === 'here'); if (s) this._send(renderer, s, held);
    const live = this.slots.filter((q) => q.state === 'live').sort((a, b) => b.z - a.z || b.id - a.id), U = BED_UNIFORMS;
    for (const q of live) { q.fade = Math.min(1, q.fade + (held ? 1 : dt / FADE_S)); const over = live.find((o) => o !== q && o.z === q.z && o.id > q.id); if (over && over.fade >= 1) q.state = 'free'; }
    const done = (z) => this.slots.some((q) => q.z === z && (q.state === 'dry' || (q.state === 'live' && q.fade >= 1))); this.settled = high >= BELOW_M || done(ZOOMS[0]) || done(ZOOMS[1]);
    U.uSeaSwell.value.set(toward[0], toward[1], periodS, 1 / c0);
    for (let i = 0; i < BED_WINDOWS; i++) {
      const q = live[i], at = U.uSeaBedAt.value[i]; if (!q || q.state !== 'live') { at.w = 0; continue; }
      const span = WORLD / 2 ** q.z, wide = span * q.n, part = q.n / N, corner = [q.x * span - WORLD / 2, q.y * span - WORLD / 2], rest = 1 / (q.k * c0 * periodS), from = this.swell;
      at.set((anchor.x - corner[0]) / wide, (anchor.z - corner[1]) / wide, 1 / wide, q.fade);
      U.uSeaBedOf.value[i].set(q.layer + 1 - part, wrap(time / periodS - ((anchor.x - from.x) * toward[0] + (anchor.z - from.z) * toward[1]) * rest, 1024), wide / (BED_CELLS * part) / q.k, rest);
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
