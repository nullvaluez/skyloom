import { canopyColorReference } from '../../r25-ground.js';
import { LEVELS, WINDOW } from '../land/canvas.js';
import { underTheNose } from '../pace/lines.js';
import { PX } from './photo-balance.js';

/**
 * Sharp ground: the photo in LAND's ground canvas (../land/canvas.js), as a
 * third kind of layer over the same windows. A page is one web map tile,
 * fetched and balanced by two workers (photo.worker.js) and written straight
 * into the array. Its alpha says when it came: 0 nothing here, 255 long ago,
 * else the time in tenths of a second, round and round.
 */
export const PHOTO_LAYER = LEVELS * 2, STAMP_S = 25.4;
const WORKERS = 2, FLIGHT = 14, UPLOADS = 2, UPLOADS_HELD = 16, SETTLED_S = 8, RETRY_S = 5, BASE = 16, REF_WAIT_S = 4;
/** The finest photo worth asking for, by height above the ground: up high the terrain's own tiles are enough. */
const finest = (agl) => (agl < 700 ? 19 : agl < 1600 ? 17 : 0);

export const NATURE_PHOTO_UNIFORMS = { uNatPhoto: { value: [0, 0] } }; // on, time

/** The regional colour under a tile and one ring beyond it: { n, data } linear, or null. */
export function regionRing(z, x, y, region = canopyColorReference) {
  const own = region(z, x, y);
  if (!own) return null;
  const n = own.size, w = n + 2, data = new Float32Array(w * w * 3), lin = (v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const near = new Map([['0,0', own]]);
  for (let j = -1; j <= n; j++) for (let i = -1; i <= n; i++) {
    const tx = i < 0 ? -1 : i >= n ? 1 : 0, ty = j < 0 ? -1 : j >= n ? 1 : 0, key = `${tx},${ty}`;
    if (!near.has(key)) near.set(key, region(z, x + tx, y + ty));
    // Past the edge of what is known the nearest known cell stands in.
    const r = near.get(key), cx = r ? i - tx * n : Math.min(n - 1, Math.max(0, i)), cy = r ? j - ty * n : Math.min(n - 1, Math.max(0, j)), from = r ?? own, p = from.offset + cy * from.stride + cx * 4, a = from.data[p + 3] || 255;
    for (let k = 0; k < 3; k++) data[((j + 1) * w + i + 1) * 3 + k] = lin(Math.min(255, (from.data[p + k] * 255) / a));
  }
  return { n, data };
}

export class PhotoPages {
  constructor(urlOf) {
    this.urlOf = urlOf;
    this.slots = Array.from({ length: LEVELS }, () => Array.from({ length: WINDOW * WINDOW }, () => ({ x: NaN, y: NaN, zoom: 0, state: 'none', at: 0, id: 0 })));
    this.asked = new Map(); this.arrived = []; this.next = 1;
    this.stats = { pages: 0, missing: 0, asked: 0, gaps: 0, errors: 0, uploadMs: 0 };
    this.workers = Array.from({ length: WORKERS }, () => {
      const w = new Worker(new URL('./photo.worker.js', import.meta.url), { type: 'module' });
      w.onmessage = ({ data }) => this._land(data);
      return w;
    });
  }

  /** A slot's page, moved with LAND's window; the picture that stood there is gone at once. */
  _follow(canvas, renderer) {
    const stale = [];
    for (let l = 0; l < LEVELS; l++) for (let i = 0; i < WINDOW * WINDOW; i++) {
      const page = canvas.pages[l][i], s = this.slots[l][i];
      if (s.x === page.x && s.y === page.y && s.zoom === page.zoom || page.zoom === undefined) continue;
      if (s.state === 'asked') this.asked.delete(s.id);
      if (s.state === 'live' || s.state === 'old') stale.push([l, i]);
      Object.assign(s, { x: page.x, y: page.y, zoom: page.zoom, state: 'none', at: 0, id: 0, since: null });
    }
    if (stale.length) this._stamp(canvas, renderer, stale, 0);
  }

  /** One value over the alpha of whole pages. */
  _stamp(canvas, renderer, pages, value) {
    const gl = renderer.getContext(), target = canvas.target, was = renderer.getRenderTarget(), auto = renderer.autoClear, every = pages.length > LEVELS * WINDOW * 4;
    gl.colorMask(value === 0 && every, value === 0 && every, value === 0 && every, true);
    target.scissorTest = true;
    try {
      for (let l = 0; l < LEVELS; l++) {
        const mine = pages.filter((p) => p[0] === l);
        if (!mine.length) continue;
        const boxes = every ? [[0, 0, PX * WINDOW, PX * WINDOW]] : mine.map(([, i]) => [(i % WINDOW) * PX, Math.floor(i / WINDOW) * PX, PX, PX]);
        target.scissor.set(...boxes[0]);
        renderer.setRenderTarget(target, PHOTO_LAYER + l);
        for (const [x, y, w, h] of boxes) { gl.enable(gl.SCISSOR_TEST); gl.scissor(x, y, w, h); gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, value]); }
      }
    } finally {
      gl.colorMask(true, true, true, true);
      renderer.setRenderTarget(was); renderer.autoClear = auto;
    }
  }

  /** ctx: { canvas: LAND's GroundCanvas after its own update, renderer, now, dt, agl, held: behind the loading curtain }. */
  update({ canvas, renderer, now, dt, agl, held }) {
    const texture = renderer.properties.get(canvas.target.texture)?.__webglTexture;
    if (!texture) return; // LAND has not painted its first page
    this.now = now;
    this._follow(canvas, renderer);
    const wanted = [], settled = [], best = finest(agl), late = dt > 1.5 * (this.pace ??= dt); // late against its own pace: a slow machine still gets its pages
    this.pace += (Math.min(dt, 0.1) - this.pace) * 0.05;
    for (let l = 0; l < LEVELS; l++) for (let i = 0; i < WINDOW * WINDOW; i++) {
      const s = this.slots[l][i], page = canvas.pages[l][i];
      if (s.state === 'live' && now - s.at > SETTLED_S) { s.state = 'old'; settled.push([l, i]); }
      if (s.state !== 'none' || s.zoom > best || s.at > now || !(s.y >= 0 && s.y < 2 ** s.zoom)) continue;
      s.rank = page.rank; s.level = l; s.slot = i; wanted.push(s);
    }
    if (settled.length) this._stamp(canvas, renderer, settled, 1);
    wanted.sort((a, b) => a.rank - b.rank);
    for (const s of wanted) { if (this.asked.size >= FLIGHT) break; this._ask(s, now); }
    if (held || !late) this._upload(renderer, texture, now, held ? UPLOADS_HELD : UPLOADS);
    const u = NATURE_PHOTO_UNIFORMS.uNatPhoto.value; u[0] = 1; u[1] = now % STAMP_S;
    this.stats.missing = wanted.length; this.stats.asked = this.asked.size;
  }

  _ask(s, now) {
    const n = 2 ** s.zoom, x = ((s.x % n) + n) % n, up = s.zoom - BASE;
    const url = this.urlOf(x, s.y, s.zoom);
    if (!url || url.startsWith('data:')) return;
    const at = up > 0 ? { x: x >> up, y: s.y >> up } : { x, y: s.y }, ref = regionRing(Math.min(BASE, s.zoom), at.x, at.y);
    // The region's colour arrives with the terrain. Without it a page would be born in the wrong light.
    if (!ref) { s.since ??= now; if (now - s.since < REF_WAIT_S) return; }
    const id = this.next++, side = 2 ** Math.max(0, up), size = PX / side;
    const message = up > 0
      ? { id, url, base: { url: this.urlOf(at.x, at.y, BASE), ref, at: { ox: (x - at.x * side) * size, oy: (s.y - at.y * side) * size, size } } }
      : { id, url, ref };
    s.state = 'asked'; s.id = id; this.asked.set(id, s);
    // Pages over one z16 tile go to one worker: it keeps that tile.
    message.near = underTheNose(message.url);
    this.workers[(at.x + at.y) % WORKERS].postMessage(message);
  }

  _land({ id, data, gap, error }) {
    const s = this.asked.get(id);
    if (!s) return; // the window has moved on
    this.asked.delete(id);
    if (data) { s.state = 'here'; s.data = data; this.arrived.push(s); s.id = id; } else if (gap) { s.state = 'gap'; this.stats.gaps++; } else { s.state = 'none'; s.at = this.now + RETRY_S; this.stats.errors++; this.stats.error = error; }
  }

  _upload(renderer, texture, now, most) {
    if (!this.arrived.length) return;
    const gl = renderer.getContext(), t0 = performance.now(), stamp = 1 + Math.round(((now % STAMP_S) / STAMP_S) * 253);
    renderer.state.activeTexture(gl.TEXTURE0); renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
    renderer.state.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); renderer.state.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); renderer.state.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    for (let n = 0; n < most && this.arrived.length;) {
      const s = this.arrived.shift(), data = s.data; s.data = null;
      if (s.state !== 'here' || !data) continue;
      for (let i = 3; i < data.length; i += 4) data[i] = stamp;
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, (s.slot % WINDOW) * PX, Math.floor(s.slot / WINDOW) * PX, PHOTO_LAYER + s.level, PX, PX, 1, gl.RGBA, gl.UNSIGNED_BYTE, data);
      s.state = 'live'; s.at = now; n++; this.stats.pages++;
    }
    this.stats.uploadMs += (performance.now() - t0 - this.stats.uploadMs) * 0.05;
  }

  /** The array is gone or belongs to another place. */
  reset() { for (const l of this.slots) for (const s of l) { s.x = s.y = NaN; s.state = 'none'; s.data = null; s.at = 0; } this.asked.clear(); this.arrived.length = 0; }
  dispose() { for (const w of this.workers) w.terminate(); this.reset(); NATURE_PHOTO_UNIFORMS.uNatPhoto.value[0] = 0; }
}
