import { MeshoptSimplifier } from 'meshoptimizer';

/**
 * Sculpture: a field f(x, y, z), negative inside and about metres near the surface, becomes a mesh (surface nets:
 * one vertex in every cell the surface crosses, pulled onto it), then as many triangles as asked for.
 * The parts to build fields from are below it.
 */
await MeshoptSimplifier.ready;

export function sculpt(f, [x0, y0, z0], [x1, y1, z1], cell) {
  const nx = Math.ceil((x1 - x0) / cell) + 1, ny = Math.ceil((y1 - y0) / cell) + 1, nz = Math.ceil((z1 - z0) / cell) + 1, id = (i, j, k) => i + nx * (j + ny * k);
  const v = new Float32Array(nx * ny * nz).fill(1e3), B = 6, far = B * cell * 1.9;
  // Only blocks near the surface are looked at closely.
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const m = f(x0 + (i + B / 2) * cell, y0 + (j + B / 2) * cell, z0 + (k + B / 2) * cell), near = Math.abs(m) < far;
    for (let c = k; c < Math.min(nz, k + B); c++) for (let b = j; b < Math.min(ny, j + B); b++) for (let a = i; a < Math.min(nx, i + B); a++) v[id(a, b, c)] = near ? f(x0 + a * cell, y0 + b * cell, z0 + c * cell) : m;
  }
  const at = new Int32Array(nx * ny * nz).fill(-1), P = [], N = [], I = [], e = cell * 0.35;
  const grad = (x, y, z) => { const g = [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)], l = Math.hypot(...g) || 1; return [g[0] / l, g[1] / l, g[2] / l, l / (2 * e)]; };
  for (let k = 0; k + 1 < nz; k++) for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) {
    let n = 0, sx = 0, sy = 0, sz = 0;
    const c = [0, 1, 2, 3, 4, 5, 6, 7].map((q) => v[id(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]);
    if (c.every((q) => q < 0) || c.every((q) => q >= 0)) continue;
    for (const [a, b] of [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]) if (c[a] < 0 !== c[b] < 0) {
      const t = c[a] / (c[a] - c[b]), l = (s) => ((a >> s) & 1) + (((b >> s) & 1) - ((a >> s) & 1)) * t; sx += l(0); sy += l(1); sz += l(2); n++;
    }
    let p = [x0 + (i + sx / n) * cell, y0 + (j + sy / n) * cell, z0 + (k + sz / n) * cell], g = grad(...p);
    for (let r = 0; r < 2; r++) { const d = Math.max(-0.6 * cell, Math.min(0.6 * cell, f(...p) / Math.max(g[3], 0.3))); p = [p[0] - g[0] * d, p[1] - g[1] * d, p[2] - g[2] * d]; g = grad(...p); }
    at[id(i, j, k)] = P.length / 3; P.push(...p); N.push(g[0], g[1], g[2]);
  }
  const quad = (a, b, c, d, turned) => { if (Math.min(a, b, c, d) < 0) return; if (turned) I.push(a, c, b, a, d, c); else I.push(a, b, c, a, c, d); };
  for (let k = 1; k + 1 < nz; k++) for (let j = 1; j + 1 < ny; j++) for (let i = 1; i + 1 < nx; i++) {
    const s = v[id(i, j, k)] < 0;
    if (s !== v[id(i + 1, j, k)] < 0) quad(at[id(i, j - 1, k - 1)], at[id(i, j, k - 1)], at[id(i, j, k)], at[id(i, j - 1, k)], !s);
    if (s !== v[id(i, j + 1, k)] < 0) quad(at[id(i - 1, j, k - 1)], at[id(i - 1, j, k)], at[id(i, j, k)], at[id(i, j, k - 1)], !s);
    if (s !== v[id(i, j, k + 1)] < 0) quad(at[id(i - 1, j - 1, k)], at[id(i, j - 1, k)], at[id(i, j, k)], at[id(i - 1, j, k)], !s);
  }
  return { P: new Float32Array(P), N: new Float32Array(N), I: new Uint32Array(I) };
}
/** The same shape in at most `triangles`, folds and edges kept by their normals. */
export function simplify(m, triangles) {
  if (m.I.length / 3 <= triangles) return m;
  const [I] = MeshoptSimplifier.simplifyWithAttributes(m.I, m.P, 3, m.N, 3, [0.35, 0.35, 0.35], null, triangles * 3, 0.05, []);
  return { ...m, I };
}
/** Puts a sculpted mesh into a Kit; the surface's sheet is laid on from the side each triangle faces most. */
export function place(k, m) {
  const seen = new Map(), size = k.surface.size ?? 6;
  for (let i = 0; i < m.I.length; i += 3) {
    const t = [m.I[i], m.I[i + 1], m.I[i + 2]], n = [0, 1, 2].map((c) => Math.abs(m.N[t[0] * 3 + c] + m.N[t[1] * 3 + c] + m.N[t[2] * 3 + c])), axis = n[1] > 1.3 * Math.max(n[0], n[2]) ? 1 : n[0] > n[2] ? 0 : 2;
    k.tri(...t.map((v) => {
      const key = v * 3 + axis; let id = seen.get(key);
      if (id === undefined) { const p = [m.P[v * 3], m.P[v * 3 + 1], m.P[v * 3 + 2]]; seen.set(key, id = k.vertex(p, [m.N[v * 3], m.N[v * 3 + 1], m.N[v * 3 + 2]], axis === 1 ? [p[0] / size, p[2] / size] : [(axis ? p[0] : p[2]) / size, p[1] / size])); }
      return id;
    }));
  }
  return k;
}

// --- parts of a field ------------------------------------------------------------------------------------------
/** Two shapes flow into each other over r metres. */
export const melt = (a, b, r) => { const h = Math.max(r - Math.abs(a - b), 0) / r; return Math.min(a, b) - h * h * r * 0.25; };
/** The second shape carved out of the first, softly. */
export const carve = (a, b, r) => -melt(-a, b, r);
export const ball = (x, y, z, rx, ry = rx, rz = rx) => { const a = Math.hypot(x / rx, y / ry, z / rz), b = Math.hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz)); return b < 1e-9 ? -Math.min(rx, ry, rz) : (a * (a - 1)) / b; };
/** A limb from a to b, thick ra at one end and rb at the other; flat: how much thinner it is along z. */
export const limb = (x, y, z, a, b, ra, rb, flat = 1) => {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], t = Math.min(1, Math.max(0, ((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2)));
  return Math.hypot(x - a[0] - d[0] * t, y - a[1] - d[1] * t, (z - a[2] - d[2] * t) / flat) - (ra + (rb - ra) * t);
};
/** A face of the classical canon looking at +z, about 5 m from chin to crown, its middle at 0: a level brow, a straight nose, a full closed mouth. */
export function face(hx, hy, hz) {
  const ax = Math.abs(hx);
  // skull and jaw
  let h = melt(ball(hx, hy - 0.55, hz - 0.0, 1.40, 1.92, 1.72), ball(hx, hy + 0.86, hz - 0.42, 1.18, 1.50, 1.22), 0.7);
  h = melt(h, ball(hx, hy + 1.98, hz - 1.22, 0.58, 0.40, 0.46), 0.5); // chin
  h = melt(h, ball(ax - 0.74, hy + 0.42, hz - 1.06, 0.50, 0.60, 0.44), 0.5); // cheeks
  // the eyes lie deep under a level brow
  h = carve(h, ball(ax - 0.60, hy - 0.10, hz - 1.86, 0.48, 0.30, 0.50), 0.24);
  h = melt(h, limb(ax, hy, hz, [0.10, 0.57, 1.68], [1.04, 0.60, 1.18], 0.20, 0.16), 0.16);
  h = melt(h, ball(ax - 0.60, hy - 0.10, hz - 1.30, 0.34, 0.20, 0.26), 0.04);
  h = melt(h, limb(ax, hy, hz, [0.30, 0.20, 1.52], [0.90, 0.18, 1.32], 0.075, 0.06), 0.05); // upper lid
  h = melt(h, limb(ax, hy, hz, [0.32, -0.08, 1.50], [0.86, -0.04, 1.33], 0.05, 0.04), 0.05); // lower lid
  // the nose
  h = melt(h, limb(hx, hy, hz, [0, 0.66, 1.62], [0, -0.66, 2.02], 0.17, 0.20), 0.14);
  h = melt(h, ball(ax - 0.17, hy + 0.70, hz - 1.80, 0.17, 0.15, 0.22), 0.09);
  // the mouth, closed and full, its corners a little down
  h = carve(h, limb(ax, hy, hz, [0, -1.24, 1.80], [0.46, -1.29, 1.58], 0.045, 0.03), 0.07);
  h = melt(h, limb(ax, hy, hz, [0, -1.13, 1.71], [0.45, -1.23, 1.52], 0.12, 0.055), 0.06);
  h = melt(h, limb(ax, hy, hz, [0, -1.41, 1.68], [0.32, -1.36, 1.54], 0.135, 0.06), 0.08);
  return h;
}
/** Values at heights, eased between: rows of [height, ...values], rising. */
export const along = (rows) => (y) => { let i = 0; while (i < rows.length - 2 && y > rows[i + 1][0]) i++; const [a, b] = [rows[i], rows[i + 1]], u = Math.min(1, Math.max(0, (y - a[0]) / (b[0] - a[0]))), t = u * u * (3 - 2 * u); return a.slice(1).map((v, c) => v + (b[c + 1] - v) * t); };
/** Cloth: rounded ridges with sharp valleys, period 1, 0 to 1. */
export const pleat = (t) => Math.abs(Math.sin(t * Math.PI)) ** 0.65;
/** Steps from 0 to 1 between a and b. */
export const ease = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Smooth noise, -1 to 1, about one hill a unit; fbm: four sizes of it. */
export function noise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = ease(0, 1, x - i), v = ease(0, 1, y - j), w = ease(0, 1, z - k), h = (a, b, c) => { let n = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 1274126177); n = Math.imul(n ^ (n >>> 13), 1103515245); return ((n ^ (n >>> 16)) >>> 0) / 2147483648 - 1; };
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(h(i, j, k), h(i + 1, j, k), u), l(h(i, j + 1, k), h(i + 1, j + 1, k), u), v), l(l(h(i, j, k + 1), h(i + 1, j, k + 1), u), l(h(i, j + 1, k + 1), h(i + 1, j + 1, k + 1), u), v), w);
}
export const fbm = (x, y, z) => noise(x, y, z) * 0.55 + noise(x * 2.1 + 5, y * 2.1, z * 2.1) * 0.27 + noise(x * 4.3, y * 4.3 + 9, z * 4.3) * 0.13 + noise(x * 8.7, y * 8.7, z * 8.7 + 3) * 0.06;
/** Makes a shape once and hands out its levels: shape(name, field, lo, hi, cell, triangles). */
const made = {};
export const shape = (name, f, lo, hi, cell, triangles) => (made[`${name}|${triangles}`] ??= simplify((made[name] ??= sculpt(f, lo, hi, cell)), triangles));
/**
 * A carved group: draped people of a height, each { at: [x, y, z] of the feet, h, turn, arms: [[side, up, out]...], wings }.
 * Enough for a relief one passes at fifty metres; faces are left to the shade under the brows.
 */
export const carving = (people, folds = 0.05) => (x, y, z) => {
  let d = 1e3;
  for (const { at, h, turn = 0, lean = 0, arms = [], wings = 0 } of people) {
    const c = Math.cos(turn), s = Math.sin(turn), qx = x - at[0] - lean * (y - at[1]), qz = z - at[2], u = (qx * c - qz * s) / h, v = (y - at[1]) / h, w = (qx * s + qz * c) / h;
    if (Math.abs(u) > 1 || v < -0.2 || v > 1.7 || Math.abs(w) > 1) { d = Math.min(d, Math.hypot(u, v - 0.5, w) * h * 0.5); continue; }
    const cloth = folds * pleat(Math.atan2(u, w + 0.04) * 1.9 + v * 1.3) * (1 - 0.5 * ease(0.6, 0.85, v));
    let b = melt(limb(u, v, w, [0, 0.03, 0], [0, 0.52, 0], 0.17, 0.125, 0.85) + cloth - 0.02, limb(u, v, w, [0, 0.52, 0], [0, 0.78, 0.01], 0.125, 0.15, 0.7) + cloth * 0.5 - 0.01, 0.1);
    b = melt(b, ball(u, v - 0.93, w - 0.02, 0.062, 0.082, 0.072), 0.035);
    for (const [side, up, out] of arms) { const e = [side * 0.24, 0.72 + up * 0.10, out * 0.10]; b = melt(b, limb(u, v, w, [side * 0.14, 0.78, 0], e, 0.055, 0.045), 0.04); b = melt(b, limb(u, v, w, e, [side * (0.24 + 0.10 * (1 - Math.abs(up))), 0.72 + up * 0.32, out * 0.22], 0.045, 0.035), 0.03); }
    if (wings) for (const side of [-1, 1]) b = melt(b, Math.max(ball(u - side * 0.32, v - 1.0, w + 0.12, 0.30, 0.42, 0.05) + 0.012 * pleat((u * side + v * 0.4) / 0.07), 0.62 - v), 0.03);
    d = Math.min(d, b * h * 0.8);
  }
  return d;
};
