import { arrivalDisplay } from '../../cloud-arrival.js';
import { FINISH_ARRIVAL_CFG, FINISH_ARRIVAL_ON } from '../../finish-line.js';
import { readReducedMotion } from '../../immersive.js';
import { heroSlug } from '../aircraft/models.js';
import { PassageView } from '../screens/passage.js';
import { useFlyStore } from '@/stores/fly-store';
import { drawnBy } from './client.js';

/**
 * A long way in the middle of a flight, drawn by the worker of the fall (fall.js): up through a cloud, over the curve of the Earth and
 * down through another. The same words as PassageView, which draws the Earth in the game's own pictures and still does for those
 * who want no motion or have no worker; HudRig.jsx asks one or the other.
 */
const now = () => performance.timeOrigin + performance.now(), HOLD_MS = 560;

export class JumpView {
  constructor(renderer, runtime) {
    this.runtime = runtime; this.old = new PassageView(renderer); this.worker = null; this.now = null; this.last = null; this.box = document.getElementById('sk-fall') ?? document.documentElement.appendChild(Object.assign(document.createElement('div'), { id: 'sk-fall' }));
    runtime.jumpNow = (way) => { if (!this.able) return; if (this.last) runtime.lastPictureUntil = performance.now() + HOLD_MS; this.begin(way); };
  }
  get able() { return !this.lost && !!this.box && !!globalThis.OffscreenCanvas && !readReducedMotion(); }

  /** In a calm moment: its programs, its aircraft and the grain of its cloud. The windows of land only when one goes. */
  warm() { this.old.warm(); if (this.able) void this.make(); }
  /** The map (screens/map-view.js) is drawn on the globe of the old view. */
  get globe() { return this.old.globe; }
  get ready() { return this.old.ready; }
  dark() { return this.old.dark(); }
  async make() {
    if (this.worker || this.making) return this.making; let ready; this.making = new Promise((r) => { ready = r; });
    const url = window.__flyFall?.url ?? URL.createObjectURL(new Blob([(await import('./worker-text.js')).workerText()], { type: 'text/javascript' })), canvas = document.createElement('canvas'), dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.size = () => [Math.max(2, Math.round(window.innerWidth * dpr)), Math.max(2, Math.round(window.innerHeight * dpr))]; this.canvas = canvas; this.box.appendChild(canvas);
    const off = canvas.transferControlToOffscreen(), worker = this.worker = new Worker(url); worker.onmessage = ({ data }) => this.hear(data); worker.onerror = () => this.fail(); window.addEventListener('resize', this.resize = () => worker.postMessage({ size: this.size() }));
    this.ship = useFlyStore.getState().aircraftId; worker.postMessage({ canvas: off, size: this.size(), base: location.href, kind: 'jump', craft: heroSlug(this.ship) ?? 'vector', place: { lat: 0, lon: 0 }, ms: Date.now() }, [off]); ready(); return this.making;
  }
  fail() { this.lost = true; this.stop(); this.worker?.terminate(); this.worker = null; this.canvas?.remove(); }
  hear(d) {
    const n = this.now; if (d.error) { console.warn('the Earth stands still', d.error); this.fail(); return; }
    if (n && d.white) { n.white = d.white; arrivalDisplay.earth = false; } if (n && d.over) { n.over = true; this.stop(); } if (d.s != null) window.dispatchEvent(new CustomEvent('sk-fall', { detail: d }));
  }
  stop() { document.documentElement.removeAttribute('data-fall'); }

  begin(way) {
    if (this.now?.key === way.key) return; const f = this.last ?? { lat: way.lat, lon: way.lon }, from = way.from ? { lat: way.from.lat, lon: way.from.lon } : f;
    this.now = { key: way.key, white: 0, over: false, asked: false, p: -1 }; void this.make();
    this.worker?.postMessage({ size: this.size() }); this.worker?.postMessage({ jump: { from: { ...from, heading: f.heading ?? 0 }, to: { lat: way.lat, lon: way.lon, heading: ((way.headingRad ?? 0) * 180) / Math.PI }, ft: f.ft ?? 1500, ms: window.__flySunOverride ?? Date.now() } });
    document.documentElement.setAttribute('data-fall', 'alive');
  }
  /** Nothing of the game is to be seen: its instruments wait. */
  covers(way) { return this.able ? !!way && !this.now?.white : this.old.covers(way); }

  /** Once a picture. Returns true while something of the way is on the screen. */
  frame(dt, way, geo, w, h, sun) {
    if (!this.able) return this.old.frame(dt, way, geo, w, h, sun);
    if (!way) {
      this.old.frame(dt, null, geo, w, h, sun); const { flight } = this.runtime; if (geo && Number.isFinite(geo.y)) { const l = (this.last ??= {}); l.lat = geo.y; l.lon = geo.x; l.ft = geo.z * 3.28084; l.heading = ((flight?.heading ?? 0) * 180) / Math.PI; }
      if (this.now && !this.now.over) { this.stop(); this.worker?.postMessage({ ready: true }); } this.now = null; if (!arrivalDisplay.veil) arrivalDisplay.earth = false; return false;
    }
    this.begin(way); const n = this.now; if (n.over) return false; if (!n.white) arrivalDisplay.earth = true; // it stands in for the veil
    const p = way.leaving ? 1 : this.runtime.worldReadiness?.progress ?? 0; if (p - n.p > 0.01) { n.p = p; this.worker?.postMessage({ p }); }
    if (way.leaving && !n.asked) { n.asked = true; n.end = now() + 6000; this.worker?.postMessage({ ready: true }); } if (n.end && now() > n.end) { this.stop(); return false; }
    return true;
  }
  dispose() { this.old.dispose(); this.worker?.terminate(); this.worker = null; this.canvas?.remove(); window.removeEventListener('resize', this.resize); this.stop(); delete this.runtime.jumpNow; }
}

/** What stands before the world on a long way. */
export const passageView = (renderer, runtime) => { drawnBy(renderer); return FINISH_ARRIVAL_ON && FINISH_ARRIVAL_CFG.jump ? new JumpView(renderer, runtime) : new PassageView(renderer); };
