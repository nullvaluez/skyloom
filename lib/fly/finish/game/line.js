/**
 * A course as a curve. Everything here is in COURSE METRES: x east, y up (height above the sea), z south, from the
 * course's origin. The origin is a scene position and `k` its scene units per metre, so scene = origin + metres x k,
 * exactly, whatever the latitude does along the way. No three, no window: node and the game run the same file.
 *
 * points: Float32Array x,y,z, one every `step` metres. Between them a cubic, so a bend has no corners.
 */
const EARTH = 6378137;
const RAD = Math.PI / 180;

/** Scene position (Web Mercator, z south) of a place on Earth. */
export const toScene = (lat, lon) => ({ x: EARTH * lon * RAD, z: -EARTH * Math.log(Math.tan(Math.PI / 4 + (lat * RAD) / 2)) });
export const toGeo = (x, z) => ({ lat: (2 * Math.atan(Math.exp(-z / EARTH)) - Math.PI / 2) / RAD, lon: x / EARTH / RAD });
/** The frame a course at this place is written in. */
export const frameAt = (lat, lon) => ({ ...toScene(lat, lon), k: 1 / Math.cos(lat * RAD) });

/** A ring's rim is |x / rx|^power + |y / ry|^power = 1: 2 a circle, 5 a slot with straight sides under a bridge (line-marks.js draws the same). */
const squareness = (rx, ry) => { const t = Math.max(0, Math.min(1, (rx / ry - 1.15) / 1.35)); return 2 + 3 * t * t * (3 - 2 * t); };

export class Line {
  constructor(points, step) {
    this.points = points;
    this.step = step;
    this.count = points.length / 3;
    this.length = (this.count - 1) * step;
  }

  /** Position at a distance along the course; past either end it goes on straight. */
  at(s, out = {}) {
    const P = this.points;
    const last = this.count - 1;
    const u = Math.max(0, Math.min(last - 1e-6, s / this.step));
    const i = Math.floor(u);
    const t = u - i;
    const a = 3 * Math.max(0, i - 1);
    const b = 3 * i;
    const c = b + 3;
    const d = 3 * Math.min(last, i + 2);
    const t2 = t * t;
    const t3 = t2 * t;
    const wa = 0.5 * (-t3 + 2 * t2 - t);
    const wb = 0.5 * (3 * t3 - 5 * t2 + 2);
    const wc = 0.5 * (-3 * t3 + 4 * t2 + t);
    const wd = 0.5 * (t3 - t2);
    out.x = P[a] * wa + P[b] * wb + P[c] * wc + P[d] * wd;
    out.y = P[a + 1] * wa + P[b + 1] * wb + P[c + 1] * wc + P[d + 1] * wd;
    out.z = P[a + 2] * wa + P[b + 2] * wb + P[c + 2] * wc + P[d + 2] * wd;
    const over = s < 0 ? s : s > this.length ? s - this.length : 0;
    if (over) {
      this.dir(s < 0 ? 0 : this.length, scratch);
      out.x += scratch.x * over;
      out.y += scratch.y * over;
      out.z += scratch.z * over;
    }
    return out;
  }

  /** Unit direction of flight. */
  dir(s, out = {}) {
    const h = this.step * 0.5;
    const a = this.at(Math.max(0, Math.min(this.length - 2 * h, s - h)), pa);
    const { x, y, z } = a;
    const b = this.at(Math.max(2 * h, Math.min(this.length, s + h)), pb);
    const l = Math.hypot(b.x - x, b.y - y, b.z - z) || 1;
    out.x = (b.x - x) / l;
    out.y = (b.y - y) / l;
    out.z = (b.z - z) / l;
    return out;
  }

  /** How the direction turns: a vector towards the inside of the bend, 1 / radius long. */
  bend(s, out = {}) {
    const h = 1.5 * this.step;
    const at = Math.max(h, Math.min(this.length - h, s));
    const a = this.dir(at - h, da);
    const { x, y, z } = a;
    const b = this.dir(at + h, db);
    out.x = (b.x - x) / (2 * h);
    out.y = (b.y - y) / (2 * h);
    out.z = (b.z - z) / (2 * h);
    return out;
  }

  /**
   * Distance along the course of the point nearest to p, from `back` metres before s to `ahead` after it. From one frame
   * to the next the answer hardly moves: it is walked to from the last one, and searched for only when that fails.
   */
  nearest(p, s = 0, back = 60, ahead = 400) {
    const from = Math.max(0, s - back);
    const to = Math.min(this.length, s + ahead);
    const walked = this.walk(p, s);
    if (walked != null && walked >= from && walked <= to) return walked;
    let best = s;
    let least = Infinity;
    for (let q = from; q <= to; q += this.step) {
      const c = this.at(q, pc);
      const d = (c.x - p.x) ** 2 + (c.y - p.y) ** 2 + (c.z - p.z) ** 2;
      if (d < least) { least = d; best = q; }
    }
    return this.walk(p, best, true);
  }
  /** Along the tangent to where p stands beside the line. Null when three steps do not settle, or p is far off to the side. */
  walk(p, s, anyway = false) {
    let step = 0;
    for (let i = 0; i < 3; i++) {
      const c = this.at(s, pc);
      const t = this.dir(s, da);
      step = (p.x - c.x) * t.x + (p.y - c.y) * t.y + (p.z - c.z) * t.z;
      s = Math.max(0, Math.min(this.length, s + step));
      if (i === 0 && !anyway && Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z) > 150) return null;
    }
    return anyway || Math.abs(step) < 0.5 ? s : null;
  }

  /** The plane of a ring at s: centre c, normal n (the way through), u to the right (level), v up. */
  gate(s, rx, ry = rx) {
    const c = this.at(s, {});
    const n = this.dir(s, {});
    const flat = Math.hypot(n.x, n.z) || 1;
    const u = { x: -n.z / flat, y: 0, z: n.x / flat };
    const v = { x: -(n.x * n.y) / flat, y: flat, z: -(n.z * n.y) / flat };
    return { s, c, n, u, v, rx, ry, power: squareness(rx, ry) };
  }
}
const scratch = {};
const pa = {};
const pb = {};
const pc = {};
const da = {};
const db = {};
