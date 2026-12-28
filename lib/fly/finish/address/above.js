import { isImageryGap } from '../../imagery-gap.js';
import { SPAN, placeOf, squareOf } from './square.js';

/**
 * A house from straight above, on the photograph the game itself lies on: one falls to it out of the sky, sees its roof in amber, and points at another where that is
 * not the one. Drawn on a canvas of the page, beside the words; its squares of outlines come from the finder (find.jobs.js roofs).
 *
 * The eye: u, v in squares of z14, m: true metres to a CSS pixel. The house stands at `at` of the picture, right of the words. wide: where only its town is known.
 */
export const ABOVE = { house: 0.085, wide: 1.1, sky: 60, least: 0.03, most: 200, fall: 2.1, roofs: 0.75, at: [0.64, 0.5], finest: 20 };
const RAD = Math.PI / 180, TILE = 256, KEEP = 420, AT_ONCE = 12, FADE = 260;
const PHOTO = (z, x, y) => `https://server.arcgisonline.com/arcgis/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
const ease = (t) => { const x = Math.min(1, Math.max(0, t)); return x * x * x * (x * (6 * x - 15) + 10); };
const inside = (xy, from, to, x, y) => { let hit = false; for (let i = from, j = to - 1; i < to; j = i++) { const ay = xy[2 * i + 1], by = xy[2 * j + 1]; if (ay > y !== by > y && x < ((xy[2 * j] - xy[2 * i]) * (y - ay)) / (by - ay) + xy[2 * i]) hit = !hit; } return hit; };

/** The levels of the photograph to draw, the coarse one first, for `px` device pixels to a square of z14. */
export const levelsFor = (px) => { const fine = Math.min(ABOVE.finest, Math.max(3, Math.ceil(14 + Math.log2(px / TILE) - 0.35))); return [...new Set([Math.max(2, fine - 5), Math.max(2, fine - 2), fine])]; };

export class AboveView {
  /** roofsOf(x, y): the outlines of a square; onRoof(ring or null): the one under the hand; still: whoever wants no motion is there at once. */
  constructor(canvas, { roofsOf, still = false, now = () => performance.now(), frame = requestAnimationFrame.bind(globalThis) }) {
    Object.assign(this, { canvas, g: canvas.getContext('2d'), roofsOf, still, now, frame, tiles: new Map(), waiting: [], busy: 0, roofs: new Map(), eye: null, to: null, trip: null, house: null, hover: null, pointer: null, held: null, ended: false, lit: 0, was: now() });
    this.tick = () => { if (this.ended) return; this.draw(); this.frame(this.tick); }; this.frame(this.tick);
  }
  /** The house one looks at. The first one is fallen to out of the sky, another is gone to. */
  show(house, wide = false) {
    const [u, v] = squareOf(house.lat, house.lon), first = !this.eye, m = wide ? ABOVE.wide : ABOVE.house; this.house = { ...house, u, v }; this.lit = 0;
    if (first) this.eye = { u, v, m: this.still ? m : ABOVE.sky };
    this.trip = this.still ? null : { from: { ...this.eye }, to: { u, v, m: first ? m : Math.min(this.eye.m, 0.16) }, t: 0, sec: first ? ABOVE.fall : 0.7 }; if (this.still) Object.assign(this.eye, { u, v });
  }
  size() {
    const { canvas } = this, w = canvas.clientWidth, h = canvas.clientHeight, dpr = Math.min(2, globalThis.devicePixelRatio || 1); if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    return { w, h, dpr, px: (SPAN * Math.cos(placeOf(0, this.eye.v)[0] * RAD)) / this.eye.m }; // px: CSS pixels to a square
  }
  /** The place under a point of the picture, in squares. */
  under(x, y) { const { w, h, px } = this.size(); return [this.eye.u + (x - ABOVE.at[0] * w) / px, this.eye.v + (y - ABOVE.at[1] * h) / px]; }

  grab(x, y) { this.trip = null; this.held = [...this.under(x, y)]; this.pointer = [x, y]; this.moved = 0; }
  move(x, y) { if (this.held) { this.moved += Math.hypot(x - this.pointer[0], y - this.pointer[1]); this.pointer = [x, y]; const [u, v] = this.under(x, y); this.eye.u += this.held[0] - u; this.eye.v += this.held[1] - v; } else this.pointer = [x, y]; }
  /** Lets go: { lat, lon, ring } of what was clicked, or null where the picture was only moved. */
  drop() { const { held } = this; this.held = null; if (!held || this.moved > 6) return null; const [lat, lon] = placeOf(...held); return { lat, lon, ring: this.hover }; }
  leave() { if (!this.held) this.pointer = null; }
  /** dy: pixels of the wheel, minus is nearer, toward the hand. */
  wheel(dy, x, y) { this.trip = null; const [u, v] = this.under(x, y); this.eye.m = Math.min(ABOVE.most, Math.max(ABOVE.least, this.eye.m * Math.exp(dy * 0.0014))); const [a, b] = this.under(x, y); this.eye.u += u - a; this.eye.v += v - b; }
  stick(x, y, zoom) { this.push = Math.hypot(x, y) > 0.14 || Math.abs(zoom) > 0.05 ? [x, y, zoom] : null; }

  /** A tile of the photograph, or null while it is on its way; 'gap' where there is none so fine. */
  tile(z, x, y, first) {
    const n = 2 ** z, key = `${z}/${((x % n) + n) % n}/${y}`; if (y < 0 || y >= n) return null; let t = this.tiles.get(key);
    if (t) { this.tiles.delete(key); this.tiles.set(key, t); } else { t = { z, x: ((x % n) + n) % n, y, image: null, at: 0, state: 'waits', first }; this.tiles.set(key, t); this.waiting.push(t); }
    t.seen = this.was; return t;
  }
  ask() {
    if (!this.waiting.length || this.busy >= AT_ONCE) return; this.waiting = this.waiting.filter((t) => t.seen >= this.was - 1 || (this.tiles.delete(`${t.z}/${t.x}/${t.y}`), false)).sort((a, b) => a.first - b.first);
    while (this.busy < AT_ONCE && this.waiting.length) {
      const t = this.waiting.shift(); this.busy++; t.state = 'asked';
      fetch(PHOTO(t.z, t.x, t.y), { mode: 'cors', credentials: 'omit' }).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(r.status)))).then(async (b) => { if (await isImageryGap(b)) { t.state = 'gap'; return; } t.image = await createImageBitmap(b); t.at = this.now(); t.state = 'here'; if (this.ended) t.image.close(); })
        .catch(() => { t.state = 'gap'; }).finally(() => { this.busy--; });
    }
    if (this.tiles.size > KEEP) for (const [k, t] of this.tiles) { if (this.tiles.size <= KEEP) break; if (t.seen < this.was - 1000 && t.state !== 'asked') { t.image?.close(); this.tiles.delete(k); } }
  }

  steer(dt) {
    const { eye, trip } = this;
    if (this.push) { const [x, y, zoom] = this.push, { px, h } = this.size(); this.trip = null; eye.u += (x * h * 0.9 * dt) / px; eye.v += (y * h * 0.9 * dt) / px; eye.m = Math.min(ABOVE.most, Math.max(ABOVE.least, eye.m * Math.exp(-zoom * 1.6 * dt))); return; }
    if (!trip) return; trip.t = Math.min(1, trip.t + dt / trip.sec); const k = ease(trip.t); eye.m = trip.from.m * (trip.to.m / trip.from.m) ** k; eye.u = trip.from.u + (trip.to.u - trip.from.u) * k; eye.v = trip.from.v + (trip.to.v - trip.from.v) * k; if (trip.t === 1) this.trip = null;
  }

  draw() {
    const now = this.now(), dt = Math.min(0.1, (now - this.was) / 1000); this.was = now; if (!this.eye || !this.canvas.clientWidth) return; this.steer(dt);
    const { g, eye, house } = this, { w, h, dpr, px } = this.size(), X = (u) => ABOVE.at[0] * w + (u - eye.u) * px, Y = (v) => ABOVE.at[1] * h + (v - eye.v) * px;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#12181c'; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = 'high';
    const levels = levelsFor(px * dpr);
    levels.forEach((z, l) => {
      const s = 2 ** (z - 14), side = px / s, x0 = Math.floor((eye.u - (ABOVE.at[0] * w) / px) * s), x1 = Math.floor((eye.u + ((1 - ABOVE.at[0]) * w) / px) * s), y0 = Math.floor((eye.v - (ABOVE.at[1] * h) / px) * s), y1 = Math.floor((eye.v + ((1 - ABOVE.at[1]) * h) / px) * s); if ((x1 - x0 + 1) * (y1 - y0 + 1) > 260) return;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const t = this.tile(z, x, y, l * 1e4 + Math.hypot((x + 0.5) / s - eye.u, (y + 0.5) / s - eye.v) * s); if (!t?.image) continue; const a = Math.min(1, (now - t.at) / FADE), left = X(x / s), top = Y(y / s);
        g.globalAlpha = a; g.drawImage(t.image, left, top, side + 0.6, side + 0.6);
      }
    });
    g.globalAlpha = 1; this.ask(); this.hover = null;
    if (eye.m < ABOVE.roofs) this.outlines(g, X, Y, px, w, h);
    if (house) { this.lit = Math.min(1, this.lit + (this.trip && this.trip.t < 0.8 ? 0 : dt / 0.45)); this.mark(g, X(house.u), Y(house.v), house.ring, eye.m); }
    // The words stand on the dark side of the picture, as beside the Earth.
    const shade = g.createLinearGradient(0, 0, w * 0.56, 0); shade.addColorStop(0, 'rgba(9,12,14,.86)'); shade.addColorStop(0.45, 'rgba(9,12,14,.62)'); shade.addColorStop(1, 'rgba(9,12,14,0)'); g.fillStyle = shade; g.fillRect(0, 0, w * 0.56, h);
  }
  /** The roof under the hand lights up. */
  outlines(g, X, Y, px, w, h) {
    const x0 = Math.floor(this.eye.u - (ABOVE.at[0] * w) / px), x1 = Math.floor(this.eye.u + ((1 - ABOVE.at[0]) * w) / px), y0 = Math.floor(this.eye.v - (ABOVE.at[1] * h) / px), y1 = Math.floor(this.eye.v + ((1 - ABOVE.at[1]) * h) / px), at = this.pointer && !this.held && this.under(...this.pointer);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const key = `${x}/${y}`; if (!this.roofs.has(key)) { this.roofs.set(key, null); if (this.roofs.size > 40) this.roofs.delete(this.roofs.keys().next().value); this.roofsOf(x, y).then((r) => { if (!this.ended) this.roofs.set(key, r); }, () => {}); }
      const r = this.roofs.get(key); if (!r || !at || at[0] < x || at[0] >= x + 1 || at[1] < y || at[1] >= y + 1) continue; const a = at[0] - x, b = at[1] - y;
      for (let i = 0, from = 0; i < r.ends.length; from = r.ends[i++]) if (inside(r.xy, from, r.ends[i], a, b)) {
        const ring = []; g.beginPath(); for (let k = from; k < r.ends[i]; k++) { const p = [x + r.xy[2 * k], y + r.xy[2 * k + 1]]; ring.push(p); g.lineTo(X(p[0]), Y(p[1])); } g.closePath(); g.fillStyle = 'rgba(246,247,243,.16)'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = 'rgba(246,247,243,.95)'; g.stroke(); this.hover = ring; break;
      }
    }
    this.canvas.style.cursor = this.held ? 'grabbing' : this.hover ? 'pointer' : 'grab';
  }
  /** The chosen house: its outline in amber, drawn round once, or a ring where nobody knows it. */
  mark(g, x, y, ring, m) {
    const k = ease(this.lit); if (k <= 0) return; g.save(); g.lineJoin = 'round'; g.lineCap = 'round'; const pts = ring?.length > 2 ? ring.map(([a, b]) => [x + a / m, y + b / m]) : null;
    g.beginPath(); if (pts) { pts.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.closePath(); } else g.arc(x, y, Math.max(16, 9 / m) * (1.7 - 0.7 * k), 0, 7);
    if (pts) { g.fillStyle = `rgba(255,194,31,${0.14 * k})`; g.fill(); const long = pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0); g.setLineDash([long * k, long]); }
    g.lineWidth = 8; g.strokeStyle = `rgba(9,12,14,${0.5 * k})`; g.stroke(); g.lineWidth = 4; g.strokeStyle = `rgba(255,194,31,${k})`; g.stroke(); g.restore();
  }
  end() { this.ended = true; for (const t of this.tiles.values()) t.image?.close(); this.tiles.clear(); this.waiting.length = 0; }
}
