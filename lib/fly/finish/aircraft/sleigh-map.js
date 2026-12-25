import { Vector3 } from 'three';
import { onSphere } from '../screens/globe.js';
import { sleighLog } from './sleigh-log.js';

const GOLD = [1, 0.8, 0.36];
const STEP_DEG = 2.5;
/** From the Pole through every hour of the world, always at midnight, and home again. [latitude, longitude] */
const WAY = [[89.5, 180], [66.6, 179], [-17.8, 178], [-36.8, 174.8], [-33.9, 151.2], [-9.4, 147.2], [35.7, 139.7], [43.1, 131.9], [31.2, 121.5], [14.6, 121], [-31.9, 115.9], [13.8, 100.5], [47.9, 106.9], [27.7, 85.3], [19.1, 72.9], [55, 73.4], [25.2, 55.3], [55.8, 37.6],
  [-1.3, 36.8], [30, 31.2], [-33.9, 18.4], [60.2, 24.9], [46, 7.7], [48.9, 2.3], [51.5, -0.1], [14.7, -17.4], [64.1, -21.9], [38.7, -27.2], [-22.9, -43.2], [-54.8, -68.3], [-12, -77], [10.5, -66.9], [45.5, -73.6], [40.7, -74], [40.16, -83.08], [25.8, -80.2], [19.4, -99.1], [29.8, -95.4], [41.9, -87.6], [49.9, -97.1], [39.7, -105],
  [36.1, -112.1], [34.1, -118.2], [37.7, -119.6], [49.3, -123.1], [61.2, -149.9], [22.2, -159.6], [21.3, -157.9], [89.5, -170]];

/** Points along great circles through the places of the way. */
function thread(way) {
  const P = way.map(([lat, lon]) => onSphere(lat, lon, new Vector3())), out = [];
  for (let i = 0; i + 1 < P.length; i++) {
    const [a, b] = [P[i], P[i + 1]], angle = a.angleTo(b), n = Math.max(1, Math.ceil((angle * 57.3) / STEP_DEG));
    for (let j = 0; j < n; j++) { const t = j / n, s = Math.sin(angle) || 1; out.push(new Vector3().addScaledVector(a, Math.sin((1 - t) * angle) / s).addScaledVector(b, Math.sin(t * angle) / s)); }
  }
  out.push(P.at(-1));
  return out;
}

/** On the map: his way as a golden thread, a star where he and the player have met, and the sleigh where he is now. */
export class SantaOnMap {
  /** him(): { lat, lon } or null. */
  constructor(him) { this.him = him; this.line = thread(WAY); this.log = sleighLog(); this.logged = 0; this.place = { santa: true, key: 'santa', name: 'Santa', kind: 'ground' }; }

  /** Returns his place if the pointer is on him. */
  draw(now, globe, batch, v, { pointer, held, here }) {
    const { u } = v, a = {}, b = {};
    if (now - this.logged > 2000) { this.logged = now; this.log = sleighLog(); }
    let last = null;
    for (const p of this.line) {
      const on = globe.projectPoint(p, last === a ? b : a);
      if (on && last && Math.hypot(on.x - last.x, on.y - last.y) < v.w) batch.line(last.x, last.y, on.x, on.y, 1.5 * u, { color: GOLD, alpha: 0.62 * Math.min(1, on.face * 3.2), edge: 0.8 });
      last = on;
    }
    for (const r of this.log) {
      const p = globe.project(r.lat, r.lon, a);
      if (p) this.#star(batch, p.x, p.y, 7 * u);
    }
    const at = this.him();
    if (!at) return null;
    Object.assign(this.place, at);
    const p = globe.project(at.lat, at.lon, a);
    if (!p) return null;
    let { x, y } = p;
    const you = here && globe.project(here.lat, here.lon, b);
    if (you) { // from high up both are one point: he stands beside the ring that is you
      const d = Math.hypot(x - you.x, y - you.y), far = 44 * u, way = d > 0.5 ? Math.atan2(y - you.y, x - you.x) : -0.6;
      if (d < far) { x = you.x + Math.cos(way) * far; y = you.y + Math.sin(way) * far; }
    }
    const near = pointer && !held && Math.hypot(x + 8 * u - pointer[0], y - pointer[1]) < 30 * u, s = u * (near ? 1.5 : 1.25), look = { color: GOLD, edge: 1.6 }, L = (x0, y0, x1, y1, w = 2) => batch.line(x + x0 * s, y + y0 * s, x + x1 * s, y + y1 * s, w * s, look);
    L(-13, 7, 5, 7); L(5, 7, 9, 3); L(-13, 7, -15, 5); // runner
    L(-10, 3.5, 4, 3.5, 3.4); L(-10, 3.5, -12.5, -5, 2.6); L(4, 3.5, 7, -2.5, 2.4); L(-9, -1.5, -4, -1.5, 5); // sleigh and sack
    for (const [i, h] of [[0, 0], [1, 0.8], [2, 0]]) { const q = 14 + i * 9; L(q, 1 - h, q + 5, 1 - h, 2.8); L(q + 5, 0 - h, q + 6.5, -4 - h, 1.3); L(q, 1 - h, q - 1.5, 5 - h, 1.2); L(q + 4.5, 1 - h, q + 6.5, 5 - h, 1.2); }
    batch.text('Santa', x + 42 * s, y + 5 * s, 20 * u, { color: GOLD, edge: 2 });
    return near ? this.place : null;
  }
  #star(batch, x, y, r) { const look = { color: GOLD, edge: 1.4 }; batch.line(x, y - r, x, y + r, 0.22 * r, look); batch.line(x - r, y, x + r, y, 0.22 * r, look); batch.line(x - 0.4 * r, y - 0.4 * r, x + 0.4 * r, y + 0.4 * r, 0.16 * r, look); batch.line(x - 0.4 * r, y + 0.4 * r, x + 0.4 * r, y - 0.4 * r, 0.16 * r, look); }
}
