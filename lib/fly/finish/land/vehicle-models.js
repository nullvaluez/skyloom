import { DataTexture, FloatType, NearestFilter, RGBAFormat } from 'three';

/**
 * The vehicles of the streets, true metres, nose toward -z, wheels at y = 0.
 * Each kind at three levels: one to fly past, one of some thirty triangles for the
 * crowd, and a box for the distance. They live in a small texture, a row a kind: the vertex shader takes
 * the row its instance asks for, so that all kinds share one draw.
 */
export const PART = { paint: 0, glass: 1, trim: 2, head: 3, tail: 4, box: 5, metal: 6, sign: 7, lit: 8, tyre: 9, roof: 10 };
/** In the order of KIND_OF (traffic-lanes.js); 14 and 15 are the signals and lamps, which have no body. */
const NONE = { name: '-', long: 1, wide: 1, high: 1 };
export const VEHICLES = [
  { name: 'car', long: 4.6, wide: 1.84, high: 1.45 }, { name: 'suv', long: 4.9, wide: 1.95, high: 1.74 }, { name: 'van', long: 5.7, wide: 2.02, high: 2.5 },
  { name: 'lorry', long: 8.6, wide: 2.45, high: 3.5 }, { name: 'bus', long: 12.2, wide: 2.55, high: 3.15 }, { name: 'pickup', long: 5.8, wide: 2.02, high: 1.9 },
  { name: 'tractor', long: 6.4, wide: 2.5, high: 3.9 }, { name: 'trailer', long: 14.6, wide: 2.55, high: 4.1 },
  // Moored at the docks, afloat at y = 0 (quays.js). mast: how high they reach, where that is not what casts their shade.
  { name: 'launch', long: 7.4, wide: 2.6, high: 1.7 }, { name: 'sloop', long: 11.2, wide: 3.4, high: 1.5, mast: 14.6 }, { name: 'cruiser', long: 16.5, wide: 4.6, high: 3.6, mast: 6.2 },
  // In a container port: stacks two and four high, a crane that lies across the quay with its boom over the water (-z).
  { name: 'stack', long: 12.2, wide: 2.44, high: 5.2 }, { name: 'high stack', long: 12.2, wide: 2.44, high: 10.4 }, { name: 'crane', long: 112, wide: 29, high: 6, mast: 75 }, NONE, NONE,
  // On rails, y = 0 at the sleepers.
  { name: 'coach', long: 25, wide: 2.95, high: 4.2 }, { name: 'head', long: 25.6, wide: 2.95, high: 4.2 }, { name: 'tail', long: 25.6, wide: 2.95, high: 4.2 }, { name: 'engine', long: 22.3, wide: 3.1, high: 4.7 },
  { name: 'boxcar', long: 17.4, wide: 3, high: 4.9 }, { name: 'well car', long: 19.4, wide: 2.9, high: 6.1 }, { name: 'tank car', long: 17.2, wide: 3, high: 4.6 }, { name: 'hopper', long: 16.4, wide: 3.1, high: 4.7 }, { name: 'mast', long: 0.4, wide: 4.4, high: 0.5, mast: 7.8 },
  { name: 'person', long: 0.42, wide: 0.56, high: 1.76 }, { name: 'parasol', long: 2.3, wide: 2.3, high: 2.2 },
  // Two by six stacks of containers, one to four high; the shader sets the heights and gives every box its colour.
  { name: 'block', long: 25, wide: 15.6, high: 7.8, mast: 10.4 },
];

const { paint, glass, trim, head, tail, box, metal, sign, lit, tyre, roof } = PART;

/** Collects triangles, counter-clockwise from outside. */
class Shape {
  constructor() { this.v = []; }
  tri(a, b, c, part) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n);
    if (l < 1e-6) return;
    const s = Math.abs(n[0]) + Math.abs(n[1]) + Math.abs(n[2]);
    let ox = n[0] / s, oy = n[2] / s;
    if (n[1] < 0) [ox, oy] = [(1 - Math.abs(oy)) * (ox < 0 ? -1 : 1), (1 - Math.abs(ox)) * (oy < 0 ? -1 : 1)];
    const code = part + 16 * (Math.round((ox * 0.5 + 0.5) * 1023) + 1024 * Math.round((oy * 0.5 + 0.5) * 1023));
    for (const p of [a, b, c]) this.v.push(p[0], p[1], p[2], code);
  }
  quad(a, b, c, d, part) { this.tri(a, b, c, part); this.tri(a, c, d, part); }
  /** Cross-sections from the nose back, [z, half width below, y below, half width above, y above]: sides, top, both ends. */
  loft(sections, side, top = side, front = side, back = side) {
    const q = sections.map(([z, w0, y0, w1, y1]) => [[w0, y0, z], [w1, y1, z], [-w1, y1, z], [-w0, y0, z]]);
    for (let i = 1; i < q.length; i++) {
      const a = q[i - 1], b = q[i];
      this.quad(a[0], a[1], b[1], b[0], side); if (top !== null) this.quad(a[1], a[2], b[2], b[1], top); this.quad(a[2], a[3], b[3], b[2], side);
    }
    const f = q[0], r = q.at(-1);
    if (front !== null) this.quad(f[0], f[3], f[2], f[1], front);
    if (back !== null) this.quad(r[0], r[1], r[2], r[3], back);
  }
  box(w, y0, y1, z0, z1, part, x = 0, top = part, ends = part) {
    const at = this.v.length;
    this.loft([[z0, w, y0, w, y1], [z1, w, y0, w, y1]], part, top, ends, ends);
    for (let i = at; i < this.v.length; i += 4) this.v[i] += x;
  }
  /** A pair of lamps on the nose (head) or the tail. */
  lamps(x, y, z, part, half = 0.2, high = 0.14) {
    for (const s of [-1, 1]) {
      const a = s * x - half, b = s * x + half, p = [[a, y, z], [b, y, z], [b, y + high, z], [a, y + high, z]];
      if (part === head) this.quad(p[1], p[0], p[3], p[2], part); else this.quad(p[0], p[1], p[2], p[3], part);
    }
  }
  /** Wheels as eight-sided discs just outside the body, dark arches behind them. */
  wheels(at, half, r) {
    for (const z of at) for (const s of [-1, 1]) {
      const ring = (k, x) => Array.from({ length: 8 }, (_, i) => { const t = ((i + 0.5) * Math.PI) / 4; return [s * x, r + Math.sin(t) * r * k, z + Math.cos(t) * r * k * s]; });
      const outer = ring(1, half + 0.02), hub = ring(0.55, half + 0.03);
      for (let i = 1; i < 7; i++) this.tri(outer[0], outer[i + 1], outer[i], tyre);
      for (let i = 1; i < 7; i++) this.tri(hub[0], hub[i + 1], hub[i], metal);
    }
  }
  /** A band of windows along both sides. */
  windows(w0, y0, w1, y1, z0, z1, part = glass) { for (const s of [-1, 1]) { const p = [[s * w0, y0, z0], [s * w1, y1, z0], [s * w1, y1, z1], [s * w0, y0, z1]]; if (s > 0) this.quad(p[0], p[1], p[2], p[3], part); else this.quad(p[3], p[2], p[1], p[0], part); } }
}

/** Saloon, hatchback on stilts and pickup: a body to the belt line, a cabin on it. */
function car(s, { long: L, wide: W, high: H }, fine, { hood, deck, rake = 0.75, tailRake = 0.5, bed = 0 }) {
  const n = -L / 2, t = L / 2, w = W / 2, belt = H * (H > 1.6 ? 0.6 : 0.63), cab = n + hood, end = t - deck;
  if (!fine) {
    s.loft([[n, w * 0.9, 0.22, w * 0.86, belt * 0.82], [cab, w, 0.2, w * 0.95, belt], [t, w * 0.92, 0.25, w * 0.88, belt * 0.94]], paint);
    s.loft([[cab, w * 0.9, belt - 0.02, w * 0.9, belt], [cab + rake, w * 0.9, belt - 0.02, w * 0.72, H], [end - tailRake, w * 0.9, belt - 0.02, w * 0.72, H], [end, w * 0.9, belt - 0.02, w * 0.86, belt]], glass, glass, null, null);
    s.quad([w * 0.73, H + 0.02, cab + rake], [-w * 0.73, H + 0.02, cab + rake], [-w * 0.73, H + 0.02, end - tailRake], [w * 0.73, H + 0.02, end - tailRake], paint);
    if (bed) s.quad([w * 0.8, belt + 0.02, end + 0.1], [-w * 0.8, belt + 0.02, end + 0.1], [-w * 0.8, belt + 0.02, t - 0.1], [w * 0.8, belt + 0.02, t - 0.1], trim);
    return;
  }
  // Bumper, bonnet, shoulders, boot.
  s.loft([
    [n, w * 0.8, 0.34, w * 0.76, belt * 0.6], [n + 0.16, w * 0.95, 0.24, w * 0.87, belt * 0.82], [cab - 0.05, w, 0.2, w * 0.95, belt],
    [end, w, 0.2, w * 0.95, belt * 1.02], [t - 0.14, w * 0.96, 0.24, w * 0.9, belt * 0.97], [t, w * 0.86, 0.36, w * 0.83, belt * 0.78],
  ], paint);
  // Glass house with its pillars: glass first, painted pillars and roof a hair outside it.
  s.loft([[cab, w * 0.9, belt - 0.02, w * 0.88, belt], [cab + rake, w * 0.91, belt - 0.02, w * 0.71, H - 0.04], [end - tailRake, w * 0.91, belt - 0.02, w * 0.71, H - 0.04], [end, w * 0.9, belt - 0.02, w * 0.86, belt + 0.02]], glass, glass, null, null);
  s.loft([[cab + rake - 0.06, w * 0.73, H - 0.06, w * 0.66, H - 0.01], [(cab + end) / 2, w * 0.74, H - 0.05, w * 0.68, H + 0.03], [end - tailRake + 0.06, w * 0.73, H - 0.06, w * 0.66, H - 0.01]], paint);
  for (const z of [(cab + rake + end - tailRake) / 2 - 0.05]) s.windows(w * 0.925, belt, w * 0.735, H - 0.05, z, z + 0.12, paint);
  if (bed) { s.quad([w * 0.8, belt * 0.72, end + 0.12], [-w * 0.8, belt * 0.72, end + 0.12], [-w * 0.8, belt * 0.72, t - 0.12], [w * 0.8, belt * 0.72, t - 0.12], trim); s.box(w * 0.82, belt * 0.72, belt * 1.03, end + 0.08, end + 0.12, trim); }
  s.box(w * 0.5, belt * 0.42, belt * 0.58, n - 0.015, n + 0.1, trim); // grille
  s.lamps(w * 0.66, belt * 0.58, n + 0.02, head, 0.2, 0.13); s.lamps(w * 0.7, belt * 0.7, t + 0.012, tail, 0.18, 0.15);
  s.box(0.09, belt - 0.02, belt + 0.12, cab + 0.42, cab + 0.56, paint, w + 0.06); s.box(0.09, belt - 0.02, belt + 0.12, cab + 0.42, cab + 0.56, paint, -w - 0.06); // mirrors
  s.wheels([n + 0.86, t - 0.92], w - 0.02, H > 1.6 ? 0.37 : 0.33);
}

function van(s, { long: L, wide: W, high: H }, fine) {
  const n = -L / 2, t = L / 2, w = W / 2;
  s.loft([[n, w * 0.86, 0.3, w * 0.8, 0.98], [n + 0.75, w, 0.24, w * 0.94, 1.22], [n + 1.55, w, 0.24, w * 0.86, H * 0.97], [t, w, 0.3, w * 0.88, H]], box);
  s.quad([w * 0.84, 1.28, n + 0.74], [-w * 0.84, 1.28, n + 0.74], [-w * 0.77, H * 0.91, n + 1.4], [w * 0.77, H * 0.91, n + 1.4], glass);
  if (!fine) return;
  s.windows(w * 0.985, 1.3, w * 0.9, 2.0, n + 1.3, n + 2.2); s.box(w * 0.55, 0.45, 0.7, n - 0.01, n + 0.1, trim);
  s.lamps(w * 0.7, 0.74, n + 0.03, head); s.lamps(w * 0.86, 1.0, t + 0.012, tail, 0.1, 0.34); s.wheels([n + 0.95, t - 1.2], w - 0.02, 0.36);
}

function lorry(s, { long: L, wide: W, high: H }, fine) {
  const n = -L / 2, t = L / 2, w = W / 2;
  s.loft([[n, w * 0.92, 0.5, w * 0.86, 2.25], [n + 2, w * 0.95, 0.5, w * 0.88, 2.5]], paint);
  s.box(w, 1.0, H, n + 2.2, t, box); s.box(w * 0.5, 0.5, 1.0, n + 1.6, t - 0.3, trim);
  s.quad([w * 0.84, 1.42, n - 0.02], [-w * 0.84, 1.42, n - 0.02], [-w * 0.8, 2.12, n + 0.01], [w * 0.8, 2.12, n + 0.01], glass);
  if (!fine) return;
  s.windows(w * 0.945, 1.45, w * 0.9, 2.1, n + 0.35, n + 1.2);
  s.lamps(w * 0.7, 0.75, n - 0.02, head, 0.2, 0.18); s.lamps(w * 0.8, 0.78, t + 0.02, tail, 0.2, 0.16); s.wheels([n + 1.1, t - 1.5, t - 2.55], w - 0.06, 0.47);
}

function bus(s, { long: L, wide: W, high: H }, fine) {
  const n = -L / 2, t = L / 2, w = W / 2;
  s.loft([[n, w * 0.97, 0.34, w * 0.94, H * 0.97], [n + 0.35, w, 0.28, w * 0.97, H], [t, w, 0.28, w * 0.97, H]], box, roof);
  s.windows(w + 0.012, 1.35, w * 0.985, 2.45, n + 0.5, t - 0.5, lit);
  s.quad([w * 0.9, 1.1, n - 0.02], [-w * 0.9, 1.1, n - 0.02], [-w * 0.88, 2.5, n - 0.02], [w * 0.88, 2.5, n - 0.02], glass);
  if (!fine) return;
  s.box(w * 0.55, H, H + 0.26, -1.5, 3, roof); s.box(w * 0.5, H, H + 0.2, -4.4, -3, metal); // cooling, hatch
  s.quad([w * 0.8, 2.56, n - 0.03], [-w * 0.8, 2.56, n - 0.03], [-w * 0.8, 2.92, n - 0.03], [w * 0.8, 2.92, n - 0.03], sign);
  s.box(w + 0.01, 0.5, 0.86, n + 0.4, t - 0.3, paint); // a band in the city's colour
  s.lamps(w * 0.76, 0.7, n - 0.03, head, 0.2, 0.2); s.lamps(w * 0.82, 0.9, t + 0.02, tail, 0.14, 0.34); s.wheels([n + 2.6, t - 3], w - 0.02, 0.5);
}

function tractor(s, { long: L, wide: W, high: H }, fine) {
  const n = -L / 2, t = L / 2, w = W / 2;
  s.loft([[n, w * 0.72, 0.5, w * 0.62, 1.6], [n + 1.5, w * 0.82, 0.5, w * 0.72, 1.85], [n + 1.75, w * 0.95, 0.5, w * 0.9, 2.0], [n + 2.2, w * 0.95, 0.5, w * 0.9, 2.9], [n + 3.9, w * 0.97, 0.5, w * 0.93, H]], paint);
  s.box(w * 0.45, 0.6, 1.0, n + 3.9, t, trim);
  s.quad([w * 0.86, 1.98, n + 1.72], [-w * 0.86, 1.98, n + 1.72], [-w * 0.82, 2.74, n + 2.08], [w * 0.82, 2.74, n + 2.08], glass);
  if (!fine) return;
  s.windows(w * 0.96, 2.0, w * 0.93, 2.7, n + 2.3, n + 3.1); s.box(w * 0.5, 0.75, 1.4, n - 0.02, n + 0.1, metal);
  for (const x of [-1, 1]) s.box(0.09, 1.0, 3.7, n + 3.95, n + 4.13, metal, x * w * 0.93); // stacks
  s.lamps(w * 0.66, 0.95, n - 0.01, head, 0.18, 0.18); s.lamps(w * 0.5, 0.8, t + 0.01, tail, 0.2, 0.14); s.wheels([n + 1.1, t - 0.8, t - 2.05], w - 0.1, 0.5);
}

function trailer(s, { long: L, wide: W, high: H }, fine) {
  const n = -L / 2, t = L / 2, w = W / 2;
  s.box(w, 1.15, H, n, t, box);
  s.box(w * 0.7, 0.55, 1.15, t - 3.6, t - 0.6, trim);
  if (!fine) return;
  s.box(w * 0.92, 0.45, 1.05, -2.2, t - 4.2, metal); // skirts under the box
  s.lamps(w * 0.8, 0.95, t + 0.02, tail, 0.22, 0.14); s.wheels([t - 1.4, t - 2.65], w - 0.08, 0.5);
}

/** A hull from stem to transom with its deck, and a pole seen from all sides. */
function hull(s, L, w, free, level) {
  const n = -L / 2, at = level === 0 ? [[0, 0.03, 1.32], [0.12, 0.42, 1.2], [0.32, 0.86, 1.06], [0.6, 1, 1], [0.86, 0.94, 0.98], [1, 0.84, 0.98]] : level === 1 ? [[0, 0.05, 1.3], [0.3, 0.84, 1.06], [1, 0.86, 1]] : [[0, 0.3, 1.2], [1, 0.95, 1]];
  s.loft(at.map(([q, k, h]) => [n + q * L, w * k * 0.72, -0.25, w * k, free * h]), paint, roof, level === 0 ? paint : null);
  if (level === 0) s.loft(at.map(([q, k, h]) => [n + q * L, w * k + 0.02, free * h * 0.80, w * k + 0.03, free * h * 0.90]), trim, null, null, null);
  return [n, L / 2];
}
function pole(s, x, z, y0, y1, r, part, sides = 2) {
  for (const [a, b] of [[r, 0], [0, r]].slice(0, sides)) { const p = [[x - a, y0, z - b], [x + a, y0, z + b], [x + a, y1, z + b], [x - a, y1, z - b]]; s.quad(p[0], p[1], p[2], p[3], part); s.quad(p[3], p[2], p[1], p[0], part); }
}
function launch(s, { long: L, wide: W }, fine, level) {
  const w = W / 2, [n, t] = hull(s, L, w, 0.85, level);
  s.loft([[n + 2.5, w * 0.62, 0.86, w * 0.5, 0.9], [n + 3.4, w * 0.72, 0.86, w * 0.6, 1.62]], glass, glass, null, level < 2 ? glass : null);
  if (!fine) return;
  s.box(w * 0.74, 0.5, 0.87, t - 2.7, t - 0.5, trim); s.box(w * 0.3, 0.6, 1.2, t - 0.3, t + 0.08, trim); s.box(w * 0.26, 0.87, 1.25, t - 2.2, t - 1.7, box); // cockpit, outboard, seat
}
function sloop(s, { long: L, wide: W }, fine, level) {
  const w = W / 2, [n, t] = hull(s, L, w, 1.05, level), m = n + L * 0.42;
  s.loft([[n + 3.2, w * 0.4, 1.0, w * 0.3, 1.15], [t - 3.4, w * 0.62, 1.0, w * 0.54, 1.55]], roof, roof, null, level < 2 ? glass : null);
  pole(s, 0, m, 1.2, 14.6, fine ? 0.09 : 0.12, metal, level < 2 ? 2 : 1);
  if (!fine) return;
  s.windows(w * 0.6, 1.16, w * 0.55, 1.4, n + 4.6, t - 4.2); s.box(w * 0.5, 0.7, 1.07, t - 3.1, t - 0.6, trim); s.box(0.07, 2.5, 2.75, m, t - 2, metal); s.box(0.2, 2.75, 3.15, m + 0.2, t - 2.4, box); // cockpit, boom, the sail stowed on it
  s.box(0.9, 7.6, 7.66, m - 0.05, m + 0.05, metal); for (const x of [-0.03, 0.03]) s.tri([x, 1.4, n + 0.2], [-x, 1.4, n + 0.25], [0, 14.4, m], box);
}
function cruiser(s, { long: L, wide: W }, fine, level) {
  const w = W / 2, [n, t] = hull(s, L, w, 1.5, level);
  s.loft([[n + 4.2, w * 0.5, 1.5, w * 0.4, 1.6], [n + 6.6, w * 0.8, 1.5, w * 0.68, 2.9], [t - 3.2, w * 0.82, 1.5, w * 0.72, 3.0]].slice(level < 2 ? 0 : 1), roof, roof, null, null);
  if (level < 2) s.windows(w * 0.84, 1.95, w * 0.74, 2.65, n + 6.3, t - 4);
  if (!fine) return;
  s.quad([w * 0.74, 2.0, n + 5.1], [-w * 0.74, 2.0, n + 5.1], [-w * 0.68, 2.8, n + 6.3], [w * 0.68, 2.8, n + 6.3], glass); s.box(w * 0.7, 1.1, 1.52, t - 2.9, t - 0.4, trim);
  s.loft([[n + 7.6, w * 0.5, 2.95, w * 0.4, 3.1], [n + 8.6, w * 0.58, 2.95, w * 0.5, 3.95], [t - 5, w * 0.58, 2.95, w * 0.52, 3.95]], roof, roof, glass);
  s.box(w * 0.5, 4.6, 4.7, n + 9, t - 4.8, roof); for (const x of [-1, 1]) s.box(0.05, 3.9, 4.6, t - 5.1, t - 5, metal, x * w * 0.45); s.box(0.05, 4.7, 6.2, t - 6, t - 5.9, metal);
}

/** Containers, each layer with a colour of its own. */
function stack(s, { long: L, wide: W, high: H }, fine, level) {
  const n = Math.round(H / 2.6), tone = [box, paint, sign, tail];
  if (level === 2) { s.box(W / 2, 0, H, -L / 2, L / 2, box); return; }
  for (let i = 0; i < n; i++) s.loft([[-L / 2, W / 2, i * 2.6 + 0.05, W / 2, i * 2.6 + 2.56], [L / 2, W / 2, i * 2.6 + 0.05, W / 2, i * 2.6 + 2.56]], tone[i % 4], i === n - 1 ? tone[i % 4] : null);
}

/** Stacks side by side, 10.4 m high until the shader cuts them: each alone close by, then two pieces of three rows, then the whole width as one. */
function block(s, v, fine, level) {
  const wide = [1, 3, 6][level]; for (const z of [-12.45, 0.05]) for (let row = 0; row < 6; row += wide) s.box(wide * 1.3 - 0.08, 0, 10.4, z, z + 12.4, box, (row + wide / 2 - 3) * 2.6);
}

/** A ship-to-shore crane: four box legs on two sills, a portal, twin girders out over the water, the frame that holds them up. */
function crane(s, v, fine, level) {
  if (level === 2) return; // it keeps its whole frame for miles (traffic-shaders.js)
  const w = 11.5, a = -8, b = 22, top = 44, leg = (x, z, y0, y1, h) => s.box(h, y0, y1, z - h * 1.15, z + h * 1.15, paint, x, null); // the legs stand 30 m apart along the boom
  for (const x of [-w, w]) for (const z of [a, b]) leg(x, z, 0, top, 1.05);
  for (const x of [-3.1, 3.1]) s.box(0.95, 44.2, 47.6, -56, 50, paint, x, paint, fine ? paint : null);
  const plate = (x0, x1, y0, y1, z) => { const p = [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]]; s.quad(...p, paint); s.quad(p[3], p[2], p[1], p[0], paint); };
  if (!fine) { for (const z of [a, b]) plate(-w - 1, w + 1, 40.6, 44.2, z); plate(-4.2, 4.2, 71.6, 74, a);
    // From afar the mast and its stays are single plates, set askew: seen from the side a straight one has no width, and the boom would hang on nothing.
    const askew = [...[-3.4, 3.4].map((x) => [[x - 0.75, 47.4, a - 0.75], [x + 0.75, 47.4, a + 0.75], [x + 0.75, 74, a + 0.75], [x - 0.75, 74, a - 0.75]]), ...[-52, 40].map((z) => [[-0.7, 46.6, z], [0.7, 48.2, z], [0.7, 74.4, a], [-0.7, 72.8, a]])];
    for (const p of askew) { s.quad(...p, paint); s.quad(p[3], p[2], p[1], p[0], paint); } return; }
  for (const z of [a, b]) s.box(w + 1, 40.6, 44.2, z - 1, z + 1, paint);
  for (const x of [-w, w]) s.box(0.9, 13, 15, a, b, paint, x, paint, null);
  for (const z of [a, b]) s.box(w + 3, 0.4, 2.6, z - 1, z + 1, trim); // sills and wheels
  s.box(4.4, 47.6, 53, 25, 39, box); s.box(1.3, 39.5, 43.2, a - 10, a - 6.6, glass, 3.4); // machine house, driver's cab
  for (const x of [-3.4, 3.4]) s.box(0.55, 47.6, 74, a - 0.8, a + 0.8, paint, x, null); s.box(4.2, 72.8, 74.4, a - 0.9, a + 0.9, paint);
  for (const z of [-52, -28, 40]) for (const x of [-3.1, 3.1]) { const p = [[x - 0.22, 47.4, z], [x + 0.22, 47.4, z], [x + 0.22, 73.6, a], [x - 0.22, 73.6, a]]; s.quad(...p, paint); s.quad(p[3], p[2], p[1], p[0], paint); }
}

/** Rail cars. nose: -1 the front end slopes, 1 the rear end, 0 neither. */
function coach(s, { long: L, wide: W, high: H }, fine, level, nose = 0) {
  const n = -L / 2, t = L / 2, w = W / 2, foot = 0.95, end = (z, k) => [z, w * (k ? 0.72 : 1), foot, w * (k ? 0.6 : 0.9), k ? H * 0.62 : H], cut = level === 2 ? 2.2 : 3.4;
  const at = [...(nose < 0 ? [end(n, true), end(n + cut, false)] : [end(n + 0.25, false)]), ...(nose > 0 ? [end(t - cut, false), end(t, true)] : [end(t - 0.25, false)])];
  s.loft(at, box, roof); s.windows(w + 0.015, 2.15, w * 0.965, 3.1, n + (nose < 0 ? cut + 0.8 : 1), t - (nose > 0 ? cut + 0.8 : 1), lit); if (level === 2) return;
  s.windows(w + 0.012, 1.25, w * 1.0, 1.7, n + (nose < 0 ? cut : 0.3), t - (nose > 0 ? cut : 0.3), paint); // the line's colour
  if (!fine) return;
  s.box(w * 0.8, 0.25, 0.95, n + 1.6, t - 1.6, trim); s.box(w * 0.5, H, H + 0.28, -4.5, 4.5, metal);
  if (nose) { const z = nose < 0 ? n : t, q = nose < 0 ? 1 : -1; const g = [[w * 0.5, H * 0.64, z + q * 0.12], [-w * 0.5, H * 0.64, z + q * 0.12], [-w * 0.72, H * 0.95, z + q * cut * 0.9], [w * 0.72, H * 0.95, z + q * cut * 0.9]]; if (nose < 0) s.quad(...g, glass); else s.quad(g[3], g[2], g[1], g[0], glass); s.lamps(w * 0.52, H * 0.4, z - q * 0.03, nose < 0 ? head : tail, 0.22, 0.2); }
}
function engine(s, { long: L, wide: W, high: H }, fine, level) { // a road switcher: short hood, cab, long hood
  const n = -L / 2, t = L / 2, w = W / 2;
  if (level < 2) s.box(w * 0.98, 1.0, 1.75, n, t, trim); s.box(w * 0.98, level < 2 ? 1.75 : 1, H, n + 2.6, n + 5.4, box); s.box(w * 0.62, level < 2 ? 1.75 : 1, H * 0.93, n + 5.4, t - 1, paint);
  if (level === 2) return;
  s.box(w * 0.62, 1.75, 3.1, n + 0.7, n + 2.6, paint); s.quad([w * 0.8, 3.2, n + 2.58], [-w * 0.8, 3.2, n + 2.58], [-w * 0.8, 4.2, n + 2.58], [w * 0.8, 4.2, n + 2.58], glass);
  if (fine) { s.windows(w, 3.2, w, 4.1, n + 3, n + 5); s.box(w * 0.7, 0.3, 1.0, n + 2, n + 6, trim); s.box(w * 0.7, 0.3, 1.0, t - 6, t - 2, trim); s.box(w * 0.6, 0.5, 1.0, -3, 3, metal); s.lamps(0.3, 3.3, n + 0.66, head, 0.2, 0.2); s.box(w * 0.66, H * 0.93, H, t - 6, t - 2.4, metal); }
}
function wagon(s, { long: L, wide: W, high: H }, fine, level, kind) {
  const n = -L / 2 + 0.4, t = L / 2 - 0.4, w = W / 2;
  if (level < 2) s.box(w * 0.7, 0.45, 1.05, n + 0.4, t - 0.4, trim);
  if (kind === 'tank') { s.loft([[n + 0.8, w * 0.62, 1.3, w * 0.5, H * 0.92], [n + 1.6, w * 0.98, 1.1, w * 0.62, H], [t - 1.6, w * 0.98, 1.1, w * 0.62, H], [t - 0.8, w * 0.62, 1.3, w * 0.5, H * 0.92]].slice(level === 2 ? 1 : 0, level === 2 ? 3 : 4), trim); if (fine) s.box(0.5, H, H + 0.3, -0.6, 0.6, metal); }
  else if (kind === 'well') { s.box(w * 0.84, 0.9, 3.45, n + 3, t - 3, box); s.box(w * 0.84, 3.5, H, n + 3, t - 3, sign); if (level < 2) s.box(w, 0.7, 1.6, n, t, trim); }
  else if (kind === 'hopper') s.loft([[n, w * 0.94, 2.1, w, H], [n + 2.6, w * 0.5, 1.0, w, H], [t - 2.6, w * 0.5, 1.0, w, H], [t, w * 0.94, 2.1, w, H]].slice(level === 2 ? 1 : 0, level === 2 ? 3 : 4), metal, trim);
  else s.box(w, 1.1, H, n, t, box);
}
/** One mast of the overhead line, its arm over the track beside it. */
function wire(s, v, fine, level) { pole(s, -2.1, 0, 0, 7.8, fine ? 0.13 : 0.16, metal, level < 2 ? 2 : 1); if (level < 2) for (const y of [6.1, 7.3]) { const p = [[-2.1, y, 0.02], [0.4, y - 0.4, 0.02], [0.4, y - 0.3, 0.02], [-2.1, y + 0.1, 0.02]]; s.quad(...p, metal); s.quad(p[3], p[2], p[1], p[0], metal); } }

/** Somebody on foot: coat, legs, head. From the air no more is seen. */
function person(s, v, fine, level) {
  if (level === 2) return;
  s.loft([[-0.12, 0.15, 0.04, 0.17, 0.86], [0.12, 0.15, 0.04, 0.17, 0.86]], trim, null); s.loft([[-0.14, 0.22, 0.8, 0.25, 1.46], [0.14, 0.22, 0.8, 0.25, 1.46]], paint); s.loft([[-0.11, 0.09, 1.46, 0.1, 1.76], [0.11, 0.09, 1.46, 0.1, 1.76]], box, trim);
}
function parasol(s, v, fine, level) {
  const n = level === 2 ? 4 : 8, at = (i) => { const t = ((i + 0.5) * 2 * Math.PI) / n; return [Math.cos(t) * 1.15, 1.86, Math.sin(t) * 1.15]; };
  for (let i = 0; i < n; i++) s.tri([0, 2.25, 0], at(i + 1), at(i), i % 2 && level < 2 ? box : paint);
  if (level < 2) pole(s, 0, 0, 0, 1.9, 0.03, metal, 1);
}

const BUILD = [
  (s, v, f) => car(s, v, f, { hood: 1.3, deck: 0.7, rake: 0.85, tailRake: 0.7 }), (s, v, f) => car(s, v, f, { hood: 1.15, deck: 0.1, rake: 0.72, tailRake: 0.42 }), van, lorry, bus,
  (s, v, f) => car(s, v, f, { hood: 1.35, deck: 1.85, rake: 0.7, tailRake: 0.16, bed: 1 }), tractor, trailer, launch, sloop, cruiser, stack, stack, crane, null, null,
  coach, (s, v, f, l) => coach(s, v, f, l, -1), (s, v, f, l) => coach(s, v, f, l, 1), engine, (s, v, f, l) => wagon(s, v, f, l, 'box'), (s, v, f, l) => wagon(s, v, f, l, 'well'), (s, v, f, l) => wagon(s, v, f, l, 'tank'), (s, v, f, l) => wagon(s, v, f, l, 'hopper'), wire, person, parasol, block,
];

/** Far out a car is a body, a dark band and a roof. */
function far(s, v, i) {
  const { long: L, wide: W, high: H } = v;
  const w = W / 2, low = i < 2 || i === 5, belt = low ? H * 0.62 : H;
  s.loft([[-L / 2, w * 0.92, 0.2, w * 0.92, belt], [L / 2, w * 0.92, 0.2, w * 0.92, belt]], low ? paint : box, i === 4 ? roof : low ? paint : box);
  if (low) s.loft([[-L * 0.18, w * 0.82, belt, w * 0.7, H], [i === 5 ? L * 0.12 : L * 0.36, w * 0.82, belt, w * 0.7, H]], glass, paint);
}

/** level 0 to fly past, 1 crowd, 2 far. { texture, count }: a row of `count` vertices a kind, each x y z and part + 16 x its normal; short kinds are filled up with one repeated point. */
export function vehicleTexture(level) {
  const rows = VEHICLES.map((v, i) => { const s = new Shape(); if (level < 2 || i > 7) BUILD[i]?.(s, v, level === 0, level); else far(s, v, i); return s.v; }), count = Math.max(...rows.map((r) => r.length)) / 4;
  const data = new Float32Array(count * rows.length * 4);
  rows.forEach((r, i) => data.set(r, i * count * 4));
  const texture = new DataTexture(data, count, rows.length, RGBAFormat, FloatType);
  texture.minFilter = texture.magFilter = NearestFilter; texture.needsUpdate = true;
  return { texture, count, triangles: rows.map((r) => r.length / 12) };
}

const CARGO = 'vec3 cargoColour(float r) { return r < .20 ? vec3(.175, .050, .034) : r < .36 ? vec3(.040, .078, .150) : r < .52 ? vec3(.330, .325, .305) : r < .64 ? vec3(.250, .118, .036) : r < .76 ? vec3(.052, .115, .080) : r < .90 ? vec3(.105, .060, .042) : vec3(.095, .102, .112); }';
/** Every box of a block of containers in its own colour, dark where two meet and where the sky does not reach. p: place in the block (m), its dice. */
export const LOT_GLSL = /* glsl */ `${CARGO}
float lotRnd(vec3 c, float dice) { return fract(sin(dot(c + floor(dice * 997.), vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
vec3 lotPaint(vec4 p) {
  vec3 q = vec3((p.x + 7.8) / 2.6, p.y / 2.6 - .02, (p.z + 12.45) / 12.45), w = fwidth(q), cell = floor(q), e = .5 - abs(fract(q) - .5);
  float r = lotRnd(cell, p.w), far = smoothstep(.8, 2.4, max(w.x, w.y)); // far out a few boxes together make one spot of colour
  vec3 c = mix(mix(cargoColour(r), vec3(.082, .070, .058), .18 + .30 * fract(r * 91.7)), mix(vec3(.150, .116, .092), cargoColour(lotRnd(vec3(step(0., p.x), 3., cell.z), p.w)), .6), far);
  vec3 seam = (1. - smoothstep(vec3(0.), max(w, vec3(.03, .03, .006)), e)) * step(vec3(1e-4), w) * clamp(vec3(.05, .05, .01) / max(w, 1e-4), 0., 1.);
  return c * (1. - .7 * max(seam.x, max(seam.y, seam.z))) * mix(.45, 1., smoothstep(0., 7., p.y));
}
`;

/** Paint by lot, as car parks show it: white, black, grey and silver first. */
export const PAINT_GLSL = /* glsl */ `
vec3 carColour(float r) {
  if (r < .26) return vec3(.60, .60, .58); if (r < .48) return vec3(.045, .045, .046); if (r < .66) return vec3(.135, .138, .142); if (r < .80) return vec3(.33, .335, .34);
  if (r < .88) return vec3(.026, .055, .135); if (r < .935) return vec3(.21, .020, .016); if (r < .975) return vec3(.16, .138, .10); return vec3(.035, .075, .055);
}
// A car from above as paint on the ground: p along from its nose and across (m), h its half length and width, w a sample's width. rgb and cover, its shade on the road included.
vec4 carTop(vec2 p, vec2 h, float r, float w) {
  vec2 q = abs(vec2(p.x - h.x, p.y)) - h + .42; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .42, t = p.x / (2. * h.x), side = abs(p.y) / h.y;
  vec3 c = carColour(r); float cabin = step(.2, t) * step(t, .74), top = step(.31, t) * step(t, .62) * step(side, .74);
  c = mix(c, vec3(.022, .026, .031), cabin * (1. - top) * step(side, .86)) * mix(1., .82, step(.86, side));
  float shade = (1. - smoothstep(0., .5, d)) * .55, body = 1. - smoothstep(-.5 * w, .5 * w, d), a = body + (1. - body) * shade;
  return vec4(c * body / max(a, .001), a);
}
// Containers and freight cars, and the cranes and engines that move them.
${CARGO}
vec3 wagonColour(float r) { return r < .42 ? vec3(.115, .058, .040) : r < .66 ? vec3(.150, .145, .135) : r < .80 ? vec3(.205, .165, .070) : cargoColour(r); }
// Coats and trousers; skin; the parasols of a beach.
vec3 coatColour(float r) { return r < .34 ? vec3(.030, .032, .038) : r < .52 ? vec3(.055, .070, .105) : r < .66 ? vec3(.21, .20, .18) : r < .76 ? vec3(.40, .39, .37) : r < .84 ? vec3(.22, .035, .030) : r < .92 ? vec3(.115, .080, .050) : vec3(.05, .13, .12); }
vec3 skinColour(float r) { return mix(vec3(.38, .235, .165), vec3(.10, .055, .035), r * r); }
vec3 parasolColour(float r) { return r < .26 ? vec3(.46, .045, .030) : r < .46 ? vec3(.52, .36, .03) : r < .62 ? vec3(.035, .13, .36) : r < .78 ? vec3(.50, .50, .47) : r < .90 ? vec3(.05, .27, .12) : vec3(.50, .19, .03); }
vec3 craneColour(float r) { return r < .3 ? vec3(.070, .125, .235) : r < .55 ? vec3(.38, .38, .37) : r < .8 ? vec3(.27, .070, .050) : vec3(.36, .21, .06); }
vec3 boxColour(float r) { return r < .62 ? vec3(.60, .60, .585) : r < .74 ? vec3(.36, .365, .37) : r < .81 ? vec3(.38, .05, .03) : r < .88 ? vec3(.04, .11, .30) : r < .93 ? vec3(.60, .36, .03) : r < .97 ? vec3(.12, .075, .04) : vec3(.05, .20, .10); }
`;
