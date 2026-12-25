import { Vector3 } from 'three';
import { PAINT } from './hud-batch.js';
import { onSphere } from './globe.js';

/** Aircraft that fly now, round the middle of the map once one is near enough: asked for when the view rests, carried on by speed and track. */
const RAD = Math.PI / 180;
const FROM_M = 2.1e6; // seen from here down
const REACH_NM = 250; // what the source answers for at most
const EVERY_MS = 9000;
const MOST = 260;
const p = new Vector3();

export class SkyTraffic {
  constructor() { this.list = []; this.asked = null; this.at = 0; this.still = 0; this.alpha = 0; }

  stop() { this.stopper?.abort(); this.list = []; this.asked = null; this.alpha = 0; }

  async ask(lat, lon, now) {
    this.at = now;
    this.asked = { lat, lon };
    this.stopper?.abort();
    const stop = this.stopper = new AbortController();
    try {
      const r = await fetch(`/api/aircraft?lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}&dist=${REACH_NM}`, { signal: stop.signal });
      const { ac = [] } = r.ok ? await r.json() : {};
      const t = performance.now(), fresh = [];
      for (const c of ac) {
        if (!Number.isFinite(c.lat) || !Number.isFinite(c.lon) || c.alt_baro === 'ground') continue;
        fresh.push({ hex: c.hex, name: c.flight?.trim() || null, lat: c.lat, lon: c.lon, track: (c.track ?? 0) * RAD, dps: ((c.gs ?? 0) * 0.5144) / 111320, t: t - (c.seen_pos ?? 0) * 1000 });
        if (fresh.length >= MOST) break;
      }
      this.list = fresh;
    } catch { /* the map is whole without them */ }
  }

  draw(dt, now, eye, globe, batch, v) {
    const near = Math.exp(eye.l) < FROM_M;
    this.alpha = Math.min(1, Math.max(0, this.alpha + (near ? dt : -dt) / 0.5));
    if (!near) { this.still = 0; if (!this.alpha) this.list = []; return; }
    const moved = this.last && Math.hypot(eye.lat - this.last.lat, eye.lon - this.last.lon) > 0.02;
    this.last = { lat: eye.lat, lon: eye.lon };
    this.still = moved ? 0 : this.still + dt;
    const far = !this.asked || Math.hypot(eye.lat - this.asked.lat, (eye.lon - this.asked.lon) * Math.cos(eye.lat * RAD)) > 1.2;
    if (this.still > 0.5 && now - this.at > (far ? 3000 : EVERY_MS)) this.ask(eye.lat, eye.lon, now);
    if (!this.list.length) return;
    const at = {}, on = {};
    for (const c of this.list) {
      const s = ((now - c.t) / 1000) * c.dps, cos = Math.max(0.1, Math.cos(c.lat * RAD)), lat = c.lat + Math.cos(c.track) * s, lon = c.lon + (Math.sin(c.track) * s) / cos;
      if (!globe.projectPoint(onSphere(lat, lon, p), at) || !globe.projectPoint(onSphere(lat + Math.cos(c.track) * 0.05, lon + (Math.sin(c.track) * 0.05) / cos, p), on)) continue;
      batch.tri(at.x, at.y, 7.5 * v.u, 8.5 * v.u, 0, Math.atan2(on.y - at.y, on.x - at.x), { color: PAINT, alpha: 0.92 * this.alpha, edge: 1.2 });
    }
  }
}
