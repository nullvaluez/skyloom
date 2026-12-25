import { distances } from './edge.js';
import { runwayAt } from './layout.js';

/**
 * The height of everything inside the fence. On a runway and beside it: the plane PHYSICS lands on. On other paving:
 * the elevation model without its roofs, trees and noise. Round about it runs out into the real terrain. The terrain
 * mesh, the wheels and all that stands here use this one surface: raw + (height - raw) * share.
 */
const PLANE = 220; // m from a runway over which its plane gives way
const FLAT = 45, OUT = 190; // m from the paving: graded in full, not at all
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Three box blurs of radius r cells, rows and columns. */
function blur(a, nx, nz, r) {
  const b = new Float32Array(a.length);
  for (let pass = 0; pass < 3; pass++) for (const [from, to, m, n, by, next] of [[a, b, nz, nx, 1, nx], [b, a, nx, nz, nx, 1]]) {
    for (let j = 0; j < m; j++) {
      let sum = 0;
      const at = (i) => from[j * next + Math.min(n - 1, Math.max(0, i)) * by];
      for (let i = -r; i <= r; i++) sum += at(i);
      for (let i = 0; i < n; i++) { to[j * next + i * by] = sum / (2 * r + 1); sum += at(i + r + 1) - at(i - r); }
    }
  }
  return a;
}

/** Height a runway's plane gives at a point beside or beyond it. */
export const planeAt = (r, s) => r.ya + ((r.yb - r.ya) * s) / r.len;

/**
 * relief(x, z): the raw elevation at a local point, or NaN. wet(x, z): true over water. roofs: [[x, z, half]...] none needed.
 * -> { x0, z0, nx, nz, step, height: Float32Array, share: Uint8Array }
 */
export function gradeField({ edge, runways, rank }, relief, wet = () => false) {
  const step = rank === 'major' ? 14 : 10, pad = OUT + 40, x0 = edge.x0 - pad, z0 = edge.z0 - pad;
  const nx = Math.ceil((edge.nx * edge.step + 2 * pad) / step) + 1, nz = Math.ceil((edge.nz * edge.step + 2 * pad) / step) + 1, n = nx * nz;
  const raw = new Float32Array(n), weight = new Float32Array(n), away = new Float32Array(n), shore = new Float32Array(n);
  let mean = 0, known = 0;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * step, z = z0 + j * step, k = j * nx + i, d = edge.at(x, z), h = relief(x, z);
    raw[k] = h;
    if (Number.isFinite(h)) { mean += h; known++; }
    weight[k] = d < -3 ? 1 : 0.02;
    away[k] = d <= 0 ? 0 : d < 50 ? (d / step) ** 2 : 1e9;
    shore[k] = wet(x, z) ? 0 : 1e9;
  }
  mean = known ? mean / known : runways[0].ya;
  for (let k = 0; k < n; k++) if (!Number.isFinite(raw[k])) { raw[k] = mean; weight[k] *= 0.01; }
  distances(away, nx, nz);
  distances(shore, nx, nz);

  // What sticks out of its surroundings on paving is a roof, a parked aircraft or noise: it counts for little.
  const r = Math.max(2, Math.round(40 / step)), num = new Float32Array(n), den = new Float32Array(n);
  let soft = null;
  for (let pass = 0; pass < 3; pass++) {
    for (let k = 0; k < n; k++) { const over = soft ? Math.abs(raw[k] - soft[k]) : 0, w = weight[k] / (1 + (over / 1.2) ** 4); num[k] = w * raw[k]; den[k] = w; }
    blur(num, nx, nz, r);
    blur(den, nx, nz, r);
    soft ??= new Float32Array(n);
    for (let k = 0; k < n; k++) soft[k] = num[k] / Math.max(1e-9, den[k]);
  }

  const height = new Float32Array(n), share = new Uint8Array(n);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * step, z = z0 + j * step, k = j * nx + i;
    let sum = 0, by = 0, most = 0;
    for (const q of runways) {
      const [s, c] = runwayAt(q, x, z), ds = Math.max(-q.pads[0] - s, s - q.len - q.pads[1], 0), dc = Math.max(Math.abs(c) - q.half - 20, 0), w = 1 - smooth(0, PLANE, Math.hypot(ds, dc));
      if (w <= 0) continue;
      const v = w * w;
      sum += v * planeAt(q, Math.min(q.len + q.pads[1], Math.max(-q.pads[0], s)));
      by += v;
      most = Math.max(most, w);
    }
    height[k] = by ? soft[k] + (sum / by - soft[k]) * most : soft[k];
    share[k] = Math.round(255 * (1 - smooth(FLAT, OUT, Math.sqrt(away[k]) * step)) * smooth(0, 2.2, Math.sqrt(shore[k]) - (away[k] < 1 ? -9 : 0)));
  }
  return { x0, z0, nx, nz, step, height, share };
}

/** Reads a graded field at a local point: out.h, out.w (share, 0 to 1). False outside. */
export function gradeAt(g, x, z, out) {
  const u = (x - g.x0) / g.step, v = (z - g.z0) / g.step;
  if (!(u >= 0 && v >= 0 && u < g.nx - 1 && v < g.nz - 1)) return false;
  const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * g.nx + i, { height: h, share: s, nx } = g;
  out.h = (h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + nx] * (1 - a) + h[k + nx + 1] * a) * b;
  out.w = ((s[k] * (1 - a) + s[k + 1] * a) * (1 - b) + (s[k + nx] * (1 - a) + s[k + nx + 1] * a) * b) / 255;
  return true;
}
