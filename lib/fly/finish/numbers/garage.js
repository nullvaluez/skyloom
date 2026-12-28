import { hash } from '../land/streets.js';
import { FORM } from '../homes/row.js';

const HIGH = 2.45, BODY = 0.7; // m to the eaves; the body of the row, which hides inside

/**
 * A garage of its own, at the end of the drive or on the alley, as a row of HOMES: all of it is wing A with its doors. It wears what the house wears it
 * belongs to. x, y, w, d, turn: metres of the site; house: a home as dress() leaves it, or null. Pure.
 */
export function garageHome({ x, y, w, d, turn }, house, site, edge) {
  const c = Math.cos(turn), s = Math.sin(turn), walls = [[c, s, d, w], [-c, -s, d, w], [-s, c, w, d], [s, -c, w, d]]; let to = null, far = 26;
  // Its doors look at the nearest lane, an alley before a street; where none is near they look where the house looks.
  for (const q of site.chains) for (let i = 1; i < q.pts.length; i++) {
    const a = q.pts[i - 1], b = q.pts[i], ex = b[0] - a[0], ey = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * ex + (y - a[1]) * ey) / (ex * ex + ey * ey || 1))), px = a[0] + ex * t, py = a[1] + ey * t, k = Math.hypot(px - x, py - y) - (q.service === 'alley' ? 8 : 0);
    if (k < far) { far = k; to = [px - x, py - y]; }
  }
  to ??= house ? [house.fx, house.fy] : [0, 1];
  const [fx, fy, W, D] = walls.sort((p, q) => (q[0] - p[0]) * to[0] + (q[1] - p[1]) * to[1])[0], seed = Math.floor(hash(x * 4, y * 4, 3) * 65536), back = D > W * 1.1 || (D > W * 0.8 && hash(seed, 5) < 0.6);
  const { pitch = 0.5, form = 0, wall = 0, paint = [201, 191, 168], roof = 0, roofRgb = [92, 88, 84], trim = 0, windows = 1 } = house ?? {}, place = { x: x - edge, y: y - edge, cx: x - edge, cy: y - edge };
  return { ...place, fx, fy, W, D, seed, w: BODY, d: BODY, H: 1.2, pitch: Math.min(0.6, pitch), form: 0, floor: 0.06, storeys: 1, style: 0, wingA: { x: 0, w: Math.max(0, W - BODY), out: (D - BODY) / 2 - 0.35, H: HIGH, d: D - BODY, form: back ? FORM.back : form & FORM.hip },
    wall, paint, wall2: wall, paint2: paint, roof, roofRgb, trim, door: 0, shutter: 0, windows, garage: { doors: W > 5 && hash(seed, 7) >= 0.6 ? 2 : 1, kind: Math.floor(hash(seed, 8) * 3) }, evening: 255, christmas: 0, lights: 0, lamp: hash(seed, 9) < 0.4 ? 1 : 0, glow: 0, reach: 0, peak: HIGH + Math.min(W, D) / 4 };
}
