/**
 * How far every point is from the edge of the paving: metres, negative on it. The ground sheet reads this map, so
 * fillets, shoulders, edge lines and the mown strip follow from one number and stay exact when magnified.
 */
export const FAR = 60; // m: nothing further out is of interest

export class EdgeField {
  /** box: { x0, z0, x1, z1 } m. most: cells along the longer side. */
  constructor(box, most = 2048, finest = 1) {
    this.step = Math.max(finest, Math.ceil((Math.max(box.x1 - box.x0, box.z1 - box.z0) / most) * 20) / 20);
    this.nx = Math.ceil((box.x1 - box.x0) / this.step) + 1;
    this.nz = Math.ceil((box.z1 - box.z0) / this.step) + 1;
    this.x0 = box.x0;
    this.z0 = box.z0;
    this.d = new Float32Array(this.nx * this.nz).fill(FAR);
    this.exact = Math.max(6, 4 * this.step); // m round an edge that are measured; spread() fills in the rest
  }

  _span(lo, hi, from, n) {
    const a = Math.max(0, Math.ceil((lo - from) / this.step)), b = Math.min(n - 1, Math.floor((hi - from) / this.step));
    return [a, b];
  }

  /** A line as wide as 2 * half. Only cells within `reach` of its edge learn of it. */
  strip(line, half, reach = this.exact) {
    const { d, nx, step, x0, z0 } = this, far = half + reach, points = thinned(line);
    for (let i = 1; i < points.length; i++) {
      const [px, pz] = points[i - 1], [qx, qz] = points[i], dx = qx - px, dz = qz - pz, l = dx * dx + dz * dz || 1e-9;
      const [i0, i1] = this._span(Math.min(px, qx) - far, Math.max(px, qx) + far, x0, nx), [j0, j1] = this._span(Math.min(pz, qz) - far, Math.max(pz, qz) + far, z0, this.nz);
      for (let j = j0; j <= j1; j++) {
        const z = z0 + j * step - pz;
        for (let k = i0; k <= i1; k++) {
          const x = x0 + k * step - px, t = Math.min(1, Math.max(0, (x * dx + z * dz) / l)), ex = x - dx * t, ez = z - dz * t, e2 = ex * ex + ez * ez, n = j * nx + k;
          if (e2 >= far * far) continue;
          const e = Math.sqrt(e2) - half;
          if (e < d[n]) d[n] = e;
        }
      }
    }
  }

  /** A box along a -> b, square at its ends, `half` wide each side. */
  box(a, b, half, reach = this.exact) {
    const { d, nx, step, x0, z0 } = this, len = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len;
    const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, ex = (Math.abs(ux) * len) / 2 + Math.abs(uz) * half + reach, ez = (Math.abs(uz) * len) / 2 + Math.abs(ux) * half + reach;
    const [i0, i1] = this._span(mx - ex, mx + ex, x0, nx), [j0, j1] = this._span(mz - ez, mz + ez, z0, this.nz);
    for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) {
      const x = x0 + k * step - mx, z = z0 + j * step - mz, s = Math.abs(x * ux + z * uz) - len / 2, c = Math.abs(-x * uz + z * ux) - half;
      const e = s > 0 && c > 0 ? Math.hypot(s, c) : Math.max(s, c), n = j * nx + k;
      if (e < d[n]) d[n] = e;
    }
  }

  /** A polygon of rings (even-odd). cut(ax, az, bx, bz): true where an edge is only the border of a map tile. */
  area(rings, cut = () => false, reach = this.exact) {
    const { d, nx, step, x0, z0 } = this;
    let lx = Infinity, hx = -Infinity, lz = Infinity, hz = -Infinity;
    for (const r of rings) for (const [x, z] of r) { lx = Math.min(lx, x); hx = Math.max(hx, x); lz = Math.min(lz, z); hz = Math.max(hz, z); }
    const [i0, i1] = this._span(lx - reach, hx + reach, x0, nx), [j0, j1] = this._span(lz - reach, hz + reach, z0, this.nz);
    if (i1 < i0 || j1 < j0) return;
    const w = i1 - i0 + 1, near = new Float32Array(w * (j1 - j0 + 1)).fill(reach), inside = new Uint8Array(near.length);
    for (const r of rings) for (let i = 0; i < r.length; i++) {
      const [px, pz] = r[i], [qx, qz] = r[(i + 1) % r.length];
      if (pz !== qz) { // even-odd: flip everything to the right of the edge
        const [a, b] = this._span(Math.min(pz, qz), Math.max(pz, qz), z0, this.nz);
        for (let j = Math.max(a, j0); j <= Math.min(b, j1); j++) {
          const z = z0 + j * step;
          if (z < Math.min(pz, qz) || z >= Math.max(pz, qz)) continue;
          const k = Math.max(i0, Math.ceil((px + ((z - pz) / (qz - pz)) * (qx - px) - x0) / step));
          if (k <= i1) inside[(j - j0) * w + k - i0] ^= 1;
        }
      }
      if (cut(px, pz, qx, qz)) continue;
      const dx = qx - px, dz = qz - pz, l = dx * dx + dz * dz;
      if (l < 1e-6) continue;
      const [a, b] = this._span(Math.min(px, qx) - reach, Math.max(px, qx) + reach, x0, nx), [u, v] = this._span(Math.min(pz, qz) - reach, Math.max(pz, qz) + reach, z0, this.nz);
      for (let j = Math.max(u, j0); j <= Math.min(v, j1); j++) for (let k = Math.max(a, i0); k <= Math.min(b, i1); k++) {
        const x = x0 + k * step - px, z = z0 + j * step - pz, t = Math.min(1, Math.max(0, (x * dx + z * dz) / l)), e = Math.hypot(x - dx * t, z - dz * t), n = (j - j0) * w + k - i0;
        if (e < near[n]) near[n] = e;
      }
    }
    for (let j = 0; j <= j1 - j0; j++) {
      let odd = 0;
      for (let k = 0; k < w; k++) {
        const n = j * w + k, m = (j + j0) * nx + k + i0;
        odd ^= inside[n];
        if (!odd && near[n] >= reach) continue; // further off than was measured: no news, or close() would pave it
        const e = odd ? -near[n] : near[n];
        if (e < d[m]) d[m] = e;
      }
    }
  }

  /** Distances out to FAR, once every shape is in. */
  spread() {
    const { d, nx, nz, step, exact } = this, f = new Float32Array(nx * nz), big = 1e9;
    for (let i = 0; i < f.length; i++) f[i] = d[i] <= 0 ? 0 : d[i] < exact ? (d[i] / step) ** 2 : big;
    distances(f, nx, nz);
    for (let i = 0; i < f.length; i++) if (d[i] >= exact * 0.98) d[i] = Math.min(FAR, Math.max(exact * 0.98, Math.sqrt(f[i]) * step));
  }

  /** Fills gaps narrower than 2 r and rounds inner corners to r, as paving machines do. Straight edges stay where they are. */
  close(r) {
    const { d, nx, nz, step } = this, out = r / step, big = 1e9, f = new Float32Array(nx * nz);
    for (let i = 0; i < f.length; i++) { const over = (d[i] - r) / step; f[i] = over >= 0 ? 0 : over > -1 ? over * over : big; }
    distances(f, nx, nz);
    for (let i = 0; i < f.length; i++) if (d[i] > -step && d[i] < r) { const e = (out - Math.sqrt(f[i])) * step; if (e < d[i] - 0.6 * step) d[i] = e; }
  }

  /** Takes away what is narrower than 2 r: bridges to the aircraft, stairs, canopies. */
  open(r) {
    const { d, nx, nz, step } = this, f = new Float32Array(nx * nz), big = 1e9;
    for (let i = 0; i < f.length; i++) { const over = (d[i] + r) / step; f[i] = over <= 0 ? 0 : over < 1 ? over * over : big; }
    distances(f, nx, nz);
    for (let i = 0; i < f.length; i++) { const e = Math.min(FAR, Math.sqrt(f[i]) * step - r); d[i] = d[i] < FAR ? Math.max(d[i], e) : e; } // where nothing was measured the new distance is the only one
  }

  at(x, z) {
    const { d, nx, nz, step } = this, u = (x - this.x0) / step, v = (z - this.z0) / step;
    if (!(u >= 0 && v >= 0 && u < nx - 1 && v < nz - 1)) return FAR;
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, n = j * nx + i;
    return (d[n] * (1 - a) + d[n + 1] * a) * (1 - b) + (d[n + nx] * (1 - a) + d[n + nx + 1] * a) * b;
  }
}

/** Curves are drawn in 3 degree steps; for their paving a point every few metres is enough. */
function thinned(p) {
  const out = [p[0]];
  for (let i = 1; i < p.length - 1; i++) if (Math.hypot(p[i][0] - out.at(-1)[0], p[i][1] - out.at(-1)[1]) > 5) out.push(p[i]);
  out.push(p.at(-1));
  return out;
}

/** Squared distance to the nearest zero, in cells, rows then columns (Felzenszwalb and Huttenlocher 2012). */
export function distances(f, nx, nz) {
  const n = Math.max(nx, nz), g = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  const line = (from, by, m) => {
    let k = 0;
    for (let i = 0; i < m; i++) g[i] = f[from + i * by];
    v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
    for (let q = 1; q < m; q++) {
      let s = (g[q] + q * q - (g[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) { k--; s = (g[q] + q * q - (g[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
      v[++k] = q; z[k] = s; z[k + 1] = Infinity;
    }
    for (let q = 0, i = 0; q < m; q++) { while (z[i + 1] < q) i++; const e = q - v[i]; f[from + q * by] = e * e + g[v[i]]; }
  };
  for (let j = 0; j < nz; j++) line(j * nx, 1, nx);
  for (let i = 0; i < nx; i++) line(i, nx, nz);
}
