import { features, fillRings } from '../land/streets.js';
import { OPEN } from './yard.js';
import { SIDE } from './roofs.js';

/**
 * Golf courses as the photograph shows them: bunkers, greens and fairways, which
 * the map mostly leaves out. Worker side, pure.
 */
const AT_LEAST_M2 = 60000, SEEN = 254;

/** Patches of what `from` marks inside a box [x0, y0, x1, y1], each { area (pixels), x, y, x0, y0, x1, y1, rim, cells }. `but`: where it is set nothing counts. */
function patches(from, n, box, wanted, but = null) {
  const out = [], stack = [], mask = new Uint8Array(n * n), all = []; for (let y = box[1]; y <= box[3]; y++) for (let i = y * n + box[0], end = y * n + box[2]; i <= end; i++) if (from[i] && wanted.includes(from[i]) && !(but && but[i])) { mask[i] = 1; all.push(i); }
  for (const s of all) {
    if (mask[s] !== 1) continue;
    const p = { area: 0, x: 0, y: 0, x0: n, y0: n, x1: 0, y1: 0, rim: [], cells: [] }; stack.push(s); mask[s] = SEEN;
    while (stack.length) { const i = stack.pop(), x = i % n, y = (i - x) / n; p.area++; p.x += x; p.y += y; p.x0 = Math.min(p.x0, x); p.x1 = Math.max(p.x1, x); p.y0 = Math.min(p.y0, y); p.y1 = Math.max(p.y1, y); p.cells.push(i); let out_ = 0; for (const j of [i - 1, i + 1, i - n, i + n]) if (j >= 0 && j < mask.length && mask[j] === 1) { mask[j] = SEEN; stack.push(j); } else if (mask[j] !== SEEN) out_ = 1; if (out_) p.rim.push(i); }
    p.x /= p.area; p.y /= p.area; out.push(p);
  }
  return out;
}

/** { map: OPEN x OPEN x 2 (sand; mown: half a fairway, whole a green), greens: [[x, y]] metres in the site } or null where nobody plays. */
export function readGolf(vt, site, { rgb, stride, luma, rough, made }) {
  const { n, cell, m, solid } = site, pad = (n - SIDE) / 2, course = new Uint8Array(n * n), M2 = cell * cell;
  for (const f of features(vt, 'landcover', m)) if (f.type === 3 && f.props.subclass === 'golf_course') fillRings(course, n, cell, f.rings, 1);
  let all = 0; const box = [n, n, 0, 0]; for (let y = 0; y < n; y++) for (let x = 0, i = y * n; x < n; x++, i++) if (course[i]) { all++; if (x < box[0]) box[0] = x; if (x > box[2]) box[2] = x; if (y < box[1]) box[1] = y; box[3] = y; } if (all * M2 < AT_LEAST_M2) return null;
  const kind = new Uint8Array(n * n), what = new Uint8Array(n * n); // what: 1 sand, 2 short and light, 3 short, 4 olive and striped
  for (let y = box[1]; y <= box[3]; y++) for (let i = y * n + box[0], end = y * n + box[2]; i <= end; i++) {
    if (!course[i] || solid[i] === 1 || solid[i] === 2 || solid[i] === 3) continue; const o = i * stride, r = rgb[o], g = rgb[o + 1], b = rgb[o + 2], l = luma[i];
    what[i] = l > 163 && r - b > 3 && r - b < 64 && r > g - 3 ? 1 : made[i] > -20 && l < 100 ? 0 : rough[i] < 10 && l > 107 && l < 172 && g - b > 15 && r - g < 14 && g - r < 16 ? 2 : rough[i] < 10 && l > 76 && l < 150 ? 3 : rough[i] < 24 && l > 86 && l < 150 && g - r < 6 && r - g < 8 && g - b > 12 ? 4 : 0;
  }
  const greens = [], keep = (p, v) => { for (const i of p.cells) kind[i] = v; }, round = (p) => (4 * Math.PI * p.area) / Math.max(1, p.rim.length ** 2);
  /** How much of what lies three pixels outside a patch is grass. */
  const inGrass = (p) => { let grass = 0, k = 0; for (const i of p.rim) { const x = i % n, y = (i - x) / n, l = Math.hypot(x - p.x, y - p.y) || 1, X = Math.round(x + ((x - p.x) / l) * 3.5), Y = Math.round(y + ((y - p.y) / l) * 3.5); if (X < 0 || Y < 0 || X >= n || Y >= n) continue; const q = Y * n + X; k++; if (made[q] < 0 && solid[q] !== 1) grass++; } return grass / Math.max(1, k); };
  for (const p of patches(what, n, box, [2])) { const a = p.area * M2, w = p.x1 - p.x0 + 1, h = p.y1 - p.y0 + 1; if (a > 110 && a < 1500 && Math.max(w, h) < 2.6 * Math.min(w, h) && round(p) > 0.5) { keep(p, 255); greens.push([p.x * cell, p.y * cell]); } }
  for (const p of patches(what, n, box, [2, 3, 4], kind)) if (p.area * M2 > 1500) keep(p, 128);
  const sand = new Uint8Array(n * n); for (const p of patches(what, n, box, [1])) { const a = p.area * M2; if (a > 22 && a < 1500 && round(p) > 0.13 && inGrass(p) > 0.62) for (const i of p.cells) sand[i] = 255; }
  for (const f of features(vt, 'landcover', m)) if (f.type === 3 && f.props.class === 'sand') { for (const r of f.rings) if (course[Math.min(n - 1, Math.max(0, Math.floor(r[0][1] / cell))) * n + Math.min(n - 1, Math.max(0, Math.floor(r[0][0] / cell)))]) fillRings(sand, n, cell, [r], 255); }
  const map = new Uint8Array(OPEN * OPEN * 2), up = SIDE / OPEN;
  for (let j = 0; j < OPEN; j++) for (let i = 0; i < OPEN; i++) { let a = 0, b = 0, k = 0; for (let y = j * up - 1; y <= j * up + up; y++) for (let x = i * up - 1; x <= i * up + up; x++) { const X = x + pad, Y = y + pad; if (X < 0 || Y < 0 || X >= n || Y >= n) continue; const q = Y * n + X; a += sand[q]; b += kind[q]; k++; } map[(j * OPEN + i) * 2] = a / k; map[(j * OPEN + i) * 2 + 1] = b / k; }
  return { map, greens };
}
