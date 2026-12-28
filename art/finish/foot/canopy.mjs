/**
 * The square parachute of the pilot, flown once in small steps and written down as films of its nodes: a ram-air wing of nine cells with its ribs, lines,
 * slider, bridle, bag and pilot chute. The same kind of cloth as art/finish/landing/chute.mjs: links that only pull, air that pushes from within and sucks from
 * without. The pattern it is cut to stands where the game finds it too, lib/fly/finish/foot/kit/pattern.js.
 *
 *   node art/finish/foot/films.mjs            flies it, says how it flew, packs public/finish/foot/canopy.bin (pack.py)
 *   node art/finish/foot/films.mjs look DIR   and draws sheets of all films into DIR
 */
import { ARC, CELLS, CHORD, COLS, DOWN, FLAT, HALVES, LINES_AT, LINKS, LIP, LOW, NODES, PARTS, RADIUS, ROWS, STANDS, TAIL, TOP, at, riserEnd, section } from '../../../lib/fly/finish/foot/kit/pattern.js';

const { SKIN, STAB, CASC, SLACK, BRAKE, SLIDER, BRIDLE, BAG, PILOT } = PARTS;
const TIP = [[1, 0.34], [3, 0.27], [5, 0.19], [6, 0.14]]; // stabilizers: row of LOW, how far they hang down
const LOADED = Array.from({ length: CELLS + 1 }, (_, i) => i * 4); // columns with lines
const REACH = 0.62; // m a hand pulls its brake from the top to the hip
const TOW = 2.35; // m of bridle from the wing to the pilot chute
const H = 1 / 1440, RHO = 1.225;

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** A point of the wing as it is drawn on the table: s -1..1 across, and a row. */
function pattern(s, r) {
  const low = r >= LIP, x = low ? LOW[r - LIP] : TOP[r], c = CHORD * (1 - 0.10 * Math.abs(s) ** 3);
  const h = low ? 0.012 * Math.exp(-(((x - 0.02) / 0.05) ** 2)) * c : r === TAIL ? 0 : section(x) * c * (1 - 0.18 * Math.abs(s) ** 4);
  const back = (x - 0.27) * c, R = RADIUS + back * Math.sin(DOWN) + h * Math.cos(DOWN), a = s * ARC;
  return [R * Math.sin(a), R * Math.cos(a), back * Math.cos(DOWN) + h * Math.sin(DOWN) * 0.3];
}

let seed = 11;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const waves = Array.from({ length: 24 }, (_, i) => { const len = 0.55 * 1.24 ** (i % 12), a = rnd() * 6.283; return { k: 6.283 / len, x: (Math.cos(a) / len) * 2.6, y: (Math.sin(a) / len) * 2.6, p: rnd() * 6.283, a: 0.35 + 0.65 * Math.min(1, len / 3) }; });
// Pressure on the outside, in shares of the ram pressure: suction over the nose, a little push below; a tail that is pulled down asks for more of both.
const above = (x, brake) => -(1.35 * Math.exp(-(((x - 0.12) / 0.14) ** 2)) + 0.50 * (1 - x) ** 0.7) * (1 + 0.45 * brake);
const below = (x, brake) => 0.40 * Math.exp(-x / 0.15) + 0.16 + 0.30 * brake * smooth(0.45, 1, x);

export class Canopy {
  // How it is flown; the films set these. weight: how much of the mass, air and all, has weight.
  wind = [0, 4.3, 11.8]; brake = [0, 0]; dive = 0; gust = 0.06; calm = 0.9; weight = 0.30; flies = 1; sail = 0.045; ground = null;
  steady = true; // the slider is down
  risers = LINKS; // where the lines meet them
  hold = 1; aim = [0, -0.10]; // how firmly the wing is held over the head, and where
  t = 0; blown = 0; count = 0;
  fill = new Float64Array(HALVES).fill(1); airs = new Float64Array(NODES); free = new Uint8Array(NODES).fill(1);
  p = new Float64Array(NODES * 3); v = new Float64Array(NODES * 3); was = new Float64Array(NODES * 3); f = new Float64Array(NODES * 3);
  w = new Float64Array(NODES); // one over the mass, cloth with the air it carries along

  constructor() {
    const { p, w } = this, half = FLAT / HALVES / 2, links = [], panels = [];
    const put = (i, q) => { p[i * 3] = q[0]; p[i * 3 + 1] = q[1]; p[i * 3 + 2] = q[2]; }, get = (i) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]];
    const link = (a, b, rest) => links.push([a, b, rest]), span = (c) => (2 * c) / (COLS - 1) - 1;
    for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) { // middles start a little outward, or the skins would not know which way to bulge
      const q = pattern(span(c), r), k = c % 2 && r !== TAIL ? (r < LIP ? 0.04 : -0.03) : 0, a = span(c) * ARC;
      put(at(c, r), [q[0] + Math.sin(a) * k, q[1] + Math.cos(a) * k, q[2]]);
    }
    w.fill(1 / (0.55 * ((FLAT * CHORD) / ((COLS - 1) * 8))), 0, SKIN); w.fill(1 / 0.02, STAB, CASC); w.fill(1 / 0.012, CASC, SLIDER); w.fill(1 / 0.06, SLIDER, BRIDLE);
    w[BRIDLE] = 1 / 0.05; w[BAG] = 1 / 0.25; w[PILOT] = 1 / 0.3;

    const chain = [...LOW.keys()].map((i) => LIP + i).concat(TAIL), X = (r) => (r >= LIP ? LOW[r - LIP] : TOP[r]); // chain: the lower skin from its lip to the tail
    for (let c = 0; c < COLS; c++) {
      const P = (r) => pattern(span(c), r), runs = [[...TOP.keys()], chain];
      for (const run of runs) for (let i = 0; i + 1 < run.length; i++) link(at(c, run[i]), at(c, run[i + 1]), dist(P(run[i]), P(run[i + 1])) * 1.004);
      if (c % 2 === 0) for (let i = 0; i < LOW.length; i++) for (let r = 0; r < TAIL; r++) if (Math.abs(TOP[r] - LOW[i]) < 0.17) link(at(c, r), at(c, LIP + i), dist(P(r), P(LIP + i))); // ribs hold the skins together: posts and slants
      if (c === COLS - 1) break;
      const Q = (r) => pattern(span(c + 1), r);
      for (let r = 0; r < ROWS; r++) link(at(c, r), at(c + 1, r), Math.max(half, dist(P(r), Q(r))) * (r === TAIL ? 0.95 : r === 0 || r === LIP ? 0.97 : 1)); // hems are a little short
      runs.forEach((run, low) => {
        for (let i = 0; i + 1 < run.length; i++) {
          const [a, b] = [run[i], run[i + 1]], q = Math.hypot(half, dist(P(a), P(b))) * 1.012, x = (X(a) + X(b)) / 2;
          link(at(c, a), at(c + 1, b), q); link(at(c + 1, a), at(c, b), q);
          panels.push(low ? [at(c, a), at(c + 1, a), at(c + 1, b), at(c, b), c >> 1, x, 0] : [at(c, a), at(c, b), at(c + 1, b), at(c + 1, a), c >> 1, x, 1]);
        }
      });
    }

    // Stabilizers and lines. A line is as long as the drawing asks, so all of them pull in full flight.
    const hang = new Map();
    for (const [e, c, s] of [[0, 0, -1], [1, COLS - 1, 1]]) TIP.forEach(([i, far], j) => {
      const n = STAB + e * 4 + j, q = pattern(s, LIP + i);
      put(n, [q[0] - Math.sin(s * ARC) * far, q[1] - Math.cos(ARC) * far, q[2]]); link(at(c, LIP + i), n, far); hang.set(at(c, LINES_AT[j]), n);
      if (j) { link(n - 1, n, dist(get(n - 1), get(n)) * 1.01); link(n - 1, at(c, LIP + i), dist(get(n - 1), q) * 1.02); link(n, at(c, LIP + TIP[j - 1][0]), dist(get(n), pattern(s, LIP + TIP[j - 1][0])) * 1.02); }
    });
    const ends = (c, back) => [0, 1].map((k) => hang.get(at(c, LINES_AT[back * 2 + k])) ?? at(c, LINES_AT[back * 2 + k]));
    const ring = { fl: SLIDER, fr: SLIDER + 1, br: SLIDER + 2, bl: SLIDER + 3 }; // corners of the slider
    const toward = (q, L, k) => q.map((v, j) => v + (L[j] - v) * k);
    /** Every line from its riser: the node where it branches, the two on its way, the riser, the ring it runs through, its length. */
    this.lines = [];
    LOADED.forEach((c, i) => [0, 1].forEach((back) => {
      const E = ends(c, back), name = (back ? 'b' : 'f') + (c < COLS / 2 ? 'l' : 'r'), L = LINKS[name], mid = toward(get(E[0]), get(E[1]), 0.5), k = CASC + i * 2 + back, s1 = SLACK + (i * 2 + back) * 2;
      const q = toward(mid, L, 0.62 / dist(mid, L)), rest = dist(q, L);
      put(k, q); for (const e of E) link(k, e, dist(q, get(e)));
      put(s1, toward(q, L, 0.36)); put(s1 + 1, toward(q, L, 0.70)); link(k, s1, rest * 0.36); link(s1, s1 + 1, rest * 0.34);
      this.lines.push({ k, way: [s1, s1 + 1], share: [0.36, 0.70], name, ring: ring[name], rest, side: -1 });
    }));
    // The brakes: four lines from the tail on each side to one, down to the ring on the rear riser, and on to the toggle.
    for (const e of [0, 1]) {
      const cols = [0, 4, 8, 12].map((c) => (e ? COLS - 1 - c : c)), k = BRAKE + e * 3, name = e ? 'br' : 'bl', L = LINKS[name], tails = cols.map((c) => get(at(c, TAIL)));
      const mid = [0, 1, 2].map((j) => tails.reduce((s, q) => s + q[j], 0) / 4), q = toward(mid, L, 0.95 / dist(mid, L)), rest = dist(q, L);
      put(k, q); cols.forEach((c, i) => link(k, at(c, TAIL), dist(q, tails[i]) * 1.035)); // a hand's breadth of bow in full flight, as it should be
      for (const j of [1, 2]) put(k + j, toward(q, L, j / 3));
      link(k, k + 1, rest / 3); link(k + 1, k + 2, rest / 3);
      this.lines.push({ k, way: [k + 1, k + 2], share: [1 / 3, 2 / 3], name, ring: ring[name], rest, side: e });
    }
    // The slider: a cloth with four rings, through which the lines of each riser run.
    const sw = 0.37, sd = 0.29, sl = Math.hypot(sw, sd); this.slider = { area: 4 * sw * sd, drag: 0.1 };
    for (const n in ring) put(ring[n], [LINKS[n][0], LINKS[n][1] + 0.05, LINKS[n][2]]);
    put(SLIDER + 4, [0, 0.60, 0.01]);
    for (const [a, b, l] of [[0, 1, 2 * sw], [3, 2, 2 * sw], [0, 3, 2 * sd], [1, 2, 2 * sd], [0, 2, 2 * sl], [1, 3, 2 * sl], [0, 4, sl * 1.04], [1, 4, sl * 1.04], [2, 4, sl * 1.04], [3, 4, sl * 1.04]]) link(SLIDER + a, SLIDER + b, l);
    // Bridle from the middle of the upper skin to the bag and the pilot chute, which trail behind it.
    const crown = at((COLS - 1) / 2, 4), top = get(crown);
    put(BRIDLE, [0.05, top[1] + 0.18, top[2] + 0.8]); put(BAG, [0.05, top[1] + 0.22, top[2] + 1.55]); put(PILOT, [0.05, top[1] + 0.3, top[2] + 2.2]);
    link(crown, BRIDLE, 0.82); link(BRIDLE, BAG, 0.78); link(BAG, PILOT, TOW - 1.6);

    this.links = links; this.panels = panels;
    this.la = Int32Array.from(links, (l) => l[0] * 3); this.lb = Int32Array.from(links, (l) => l[1] * 3); this.lr = Float64Array.from(links, (l) => l[2]);
    this.pi = Int32Array.from(panels.flatMap((q) => [q[0] * 3, q[1] * 3, q[2] * 3, q[3] * 3, q[4], q[6]])); this.px = Float64Array.from(panels, (q) => q[5]);
    this.area = this.upper();
  }

  /** m^2 of upper skin that stands spread. */
  upper() {
    const { p, panels } = this;
    let s = 0;
    for (const [a, b, c, d, , , top] of panels) if (top) {
      const A = a * 3, B = b * 3, C = c * 3, D = d * 3, x = p[C] - p[A], y = p[C + 1] - p[A + 1], z = p[C + 2] - p[A + 2], u = p[D] - p[B], v = p[D + 1] - p[B + 1], t = p[D + 2] - p[B + 2];
      s += Math.sqrt((y * t - z * v) ** 2 + (z * u - x * t) ** 2 + (x * v - y * u) ** 2) / 2;
    }
    return s;
  }

  /** Eddies carried along by the wind, looked up once in a dozen steps. */
  look(V) {
    const { p, airs, wind, gust } = this, a = wind[0] / V, b = wind[1] / V, c = wind[2] / V;
    for (let i = 0; i < CASC; i++) {
      const o = i * 3, s = p[o] * a + p[o + 1] * b + p[o + 2] * c - this.blown;
      let e = 0;
      for (const q of waves) e += q.a * Math.sin(q.k * s + q.x * p[o] + q.y * (p[o + 1] * c - p[o + 2] * b) + q.p);
      airs[i] = e * gust;
    }
  }

  step() {
    const { p, v, f, w, was, free, airs, wind, brake, dive, fill, flies, pi, px, la, lb, lr } = this, [wx, wy, wz] = wind, V = Math.sqrt(wx * wx + wy * wy + wz * wz) || 1e-3, q = 0.5 * RHO * V * V;
    this.blown += V * H; if (this.count++ % 12 === 0) this.look(V);
    f.fill(0);
    for (let i = 0, j = 0; i < px.length; i++, j += 6) {
      const a = pi[j], b = pi[j + 1], c = pi[j + 2], d = pi[j + 3], h = pi[j + 4], top = pi[j + 5], x = px[i];
      const ax = p[c] - p[a], ay = p[c + 1] - p[a + 1], az = p[c + 2] - p[a + 2], bx = p[d] - p[b], by = p[d + 1] - p[b + 1], bz = p[d + 2] - p[b + 2];
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
      const n = Math.sqrt(nx * nx + ny * ny + nz * nz) + 1e-12, area = n / 2; nx /= n; ny /= n; nz /= n; // out of the wing
      const e = airs[a / 3], ux = wx - (v[a] + v[c]) / 2, uy = wy - (v[a + 1] + v[c + 1]) / 2, uz = wz - (v[a + 2] + v[c + 2]) / 2, un = ux * nx + uy * ny + uz * nz, full = fill[h], side = h < HALVES / 2 ? brake[0] : brake[1];
      const press = q * ((0.95 - (top ? above(x, side) : below(x, side)) * flies) * full + e * (0.45 + 1.9 * x * x * x)) - (top ? dive * q * 0.35 * Math.exp(-x / 0.12) : 0) + 0.5 * RHO * un * Math.abs(un) * (1 - full) * 0.9 + 0.35 * un;
      const g = (press * area) / 4, drag = ((0.018 + 0.05 * (1 - full)) * q * area) / 4 / V, X = nx * g + ux * drag, Y = ny * g + uy * drag, Z = nz * g + uz * drag;
      f[a] += X; f[a + 1] += Y; f[a + 2] += Z; f[b] += X; f[b + 1] += Y; f[b + 2] += Z; f[c] += X; f[c + 1] += Y; f[c + 2] += Z; f[d] += X; f[d + 1] += Y; f[d + 2] += Z;
    }
    // Slider, pilot chute, lines in the wind.
    const up = 0.5 * RHO * wy * Math.abs(wy) * this.slider.drag * this.slider.area;
    for (let i = 0; i < 5; i++) { const o = (SLIDER + i) * 3; f[o + 1] += (up / 5) * (1 + 0.5 * Math.sin(this.blown * 2.1 + i)); if (i === 4) f[o + 2] += q * 0.012; }
    {
      const o = PILOT * 3, ux = wx - v[o], uy = wy - v[o + 1], uz = wz - v[o + 2], u = Math.sqrt(ux * ux + uy * uy + uz * uz), k = 0.5 * RHO * u * this.sail;
      f[o] += ux * k + u * k * 0.14 * Math.sin(this.blown * 1.1); f[o + 1] += uy * k + u * k * 0.14 * Math.cos(this.blown * 0.9); f[o + 2] += uz * k;
    }
    for (let i = CASC; i < SLIDER; i++) { const o = i * 3; f[o] += q * 0.0006 * Math.sin(this.blown * 3 + i * 1.7); f[o + 2] += (q * 0.0012 * wz) / V; f[o + 1] += (q * 0.0012 * wy) / V; }
    // The wing is held over the head: where the pilot swings to is the game's business, a film shows the cloth alone.
    let gx = 0, gz = 0;
    if (this.hold) {
      let x = 0, z = 0, vx = 0, vz = 0;
      for (let c = 0; c < COLS; c += 2) for (const r of [3, 5, 12, 14]) { const o = at(c, r) * 3; x += p[o]; z += p[o + 2]; vx += v[o]; vz += v[o + 2]; }
      const n = ((COLS + 1) / 2) * 4; gx = -this.hold * (60 * (x / n - this.aim[0]) + 11 * (vx / n)); gz = -this.hold * (60 * (z / n - this.aim[1]) + 11 * (vz / n));
    }
    const slow = 1 - this.calm * H, fall = 9.81 * this.weight * H;
    for (let i = 0, o = 0; i < NODES; i++, o += 3) {
      if (!free[i]) continue;
      const k = w[i] * H, held = i < CASC ? H : 0;
      v[o] = (v[o] + f[o] * k) * slow + gx * held; v[o + 1] = (v[o + 1] + f[o + 1] * k) * slow - fall; v[o + 2] = (v[o + 2] + f[o + 2] * k) * slow + gz * held;
      was[o] = p[o]; was[o + 1] = p[o + 1]; was[o + 2] = p[o + 2]; p[o] += v[o] * H; p[o + 1] += v[o + 1] * H; p[o + 2] += v[o + 2] * H;
    }
    for (let i = 0; i < lr.length; i++) { // cloth and lines only pull
      const o = la[i], m = lb[i], rest = lr[i], dx = p[m] - p[o], dy = p[m + 1] - p[o + 1], dz = p[m + 2] - p[o + 2], l2 = dx * dx + dy * dy + dz * dz;
      if (l2 <= rest * rest) continue;
      const wa = free[o / 3] ? w[o / 3] : 0, wb = free[m / 3] ? w[m / 3] : 0; if (wa + wb === 0) continue;
      const len = Math.sqrt(l2), g = (len - rest) / len / (wa + wb);
      p[o] += dx * g * wa; p[o + 1] += dy * g * wa; p[o + 2] += dz * g * wa; p[m] -= dx * g * wb; p[m + 1] -= dy * g * wb; p[m + 2] -= dz * g * wb;
    }
    for (const l of this.lines) {
      const R = this.risers[l.name], pulled = l.side < 0 ? 0 : brake[l.side] * REACH;
      if (!this.steady) { this.run(l, R, l.rest - pulled); continue; }
      const n = l.way[1], o = n * 3; if (!free[n]) continue;
      const dx = R[0] - p[o], dy = R[1] - (l.name[0] === 'f' ? 0.16 * dive : 0) - p[o + 1], dz = R[2] - p[o + 2], len = Math.sqrt(dx * dx + dy * dy + dz * dz), rest = Math.max(0.02, l.rest * (1 - l.share[1]) - pulled); // a dive: the front risers come down
      if (len > rest) { const g = (len - rest) / len; p[o] += dx * g; p[o + 1] += dy * g; p[o + 2] += dz * g; }
    }
    if (this.steady) ['fl', 'fr', 'br', 'bl'].forEach((n, i) => { const o = (SLIDER + i) * 3, L = this.risers[n]; p[o] += (L[0] * 0.98 - p[o]) * 0.02; p[o + 1] += (L[1] + 0.05 - p[o + 1]) * 0.02; p[o + 2] += (L[2] - p[o + 2]) * 0.02; });
    if (this.ground) for (let i = 0; i < NODES; i++) {
      const o = i * 3, y = this.ground(i), grip = Math.min(1, 40 * H);
      if (free[i] && p[o + 1] < y) { p[o + 1] = y; was[o] += (p[o] - was[o]) * grip; was[o + 2] += (p[o + 2] - was[o + 2]) * grip; }
    }
    for (let i = 0, o = 0; i < NODES; i++, o += 3) if (free[i]) { v[o] = (p[o] - was[o]) / H; v[o + 1] = (p[o + 1] - was[o + 1]) / H; v[o + 2] = (p[o + 2] - was[o + 2]) / H; }
    this.t += H;
  }

  /** While the slider is up every line runs through its ring: riser, ring, line, together never longer than the line is. What hangs on the way lies on that way. */
  run({ k, way, share, ring }, L, whole) {
    const { p, w, free, was } = this; if (!free[k]) return;
    const a = ring * 3, b = k * 3, x1 = p[a] - L[0], y1 = p[a + 1] - L[1], z1 = p[a + 2] - L[2], l1 = Math.sqrt(x1 * x1 + y1 * y1 + z1 * z1) + 1e-9;
    const x2 = p[b] - p[a], y2 = p[b + 1] - p[a + 1], z2 = p[b + 2] - p[a + 2], l2 = Math.sqrt(x2 * x2 + y2 * y2 + z2 * z2) + 1e-9, C = l1 + l2 - whole;
    if (C > 0) {
      const gx = x1 / l1 - x2 / l2, gy = y1 / l1 - y2 / l2, gz = z1 / l1 - z2 / l2, wg = free[ring] ? w[ring] : 0, wk = w[k], s = C / (wk + wg * (gx * gx + gy * gy + gz * gz) + 1e-9);
      p[b] -= (x2 / l2) * wk * s; p[b + 1] -= (y2 / l2) * wk * s; p[b + 2] -= (z2 / l2) * wk * s;
      if (wg) { p[a] -= gx * wg * s; p[a + 1] -= gy * wg * s; p[a + 2] -= gz * wg * s; }
    }
    way.forEach((n, i) => { // laid, not thrown: no speed comes of it
      const o = n * 3, s = (1 - share[i]) * (l1 + l2);
      for (let j = 0; j < 3; j++) p[o + j] = was[o + j] = s < l1 ? L[j] + ((p[a + j] - L[j]) * s) / l1 : p[a + j] + ((p[b + j] - p[a + j]) * (s - l1)) / l2;
    });
  }

  /** N the air pulls on the whole wing: for the scales. */
  pull() { let x = 0, y = 0, z = 0; for (let i = 0; i < CASC; i++) { x += this.f[i * 3]; y += this.f[i * 3 + 1]; z += this.f[i * 3 + 2]; } return [x, y, z]; }
}

// ---------------------------------------------------------------- the films
export const films = {};
const keep = (name, c) => films[name].frames.push(Float32Array.from(c.p)), film = (name, hz, loop) => { films[name] = { hz, loop, frames: [] }; };
/** The end of a loop runs into its beginning: the first `mix` pictures come out of what follows the last. */
const closed = (raw, count, mix) => raw.slice(0, count).map((f, i) => (i < mix ? f.map((x, j) => raw[i + count][j] + (x - raw[i + count][j]) * smooth(0, 1, i / mix)) : f));

/** Flown until it stands, then a loop. set(c, k): k how far it has come from plain flight to what is asked. */
function cruise(name, set, { settle = 6, sec = 3.4, blend = 0.8, hz = 30 } = {}) {
  const c = new Canopy(); c.calm = 4;
  while (c.t < settle * 0.7) { set(c, smooth(1, settle * 0.55, c.t)); c.step(); }
  c.calm = 0.9; while (c.t < settle) c.step();
  film(name, hz, true);
  const raw = [], every = Math.round(1 / hz / H), count = Math.round(sec * hz), mix = Math.round(blend * hz), pull = [0, 0, 0];
  for (let n = 0; raw.length < count + mix; n++) { if (n % every === 0) { raw.push(Float32Array.from(c.p)); c.pull().forEach((x, i) => { pull[i] += x; }); } c.step(); }
  films[name].frames = closed(raw, count, mix);
  return { c, pull: pull.map((x) => x / raw.length) };
}

/** How far every node is from the nearest line, along the cloth: so high it stands over the slider while the canopy is a rope of cloth, and no thread of it is pulled. */
function rope(c) {
  const far = new Float64Array(NODES).fill(1e9), next = Array.from({ length: NODES }, () => []); for (const [a, b, rest] of c.links) { next[a].push([b, rest]); next[b].push([a, rest]); }
  const open = new Set(LOADED.flatMap((col) => LINES_AT.map((r) => at(col, r)))); for (const i of open) far[i] = 0;
  while (open.size) { let best = -1; for (const i of open) if (best < 0 || far[i] < far[best]) best = i; open.delete(best); for (const [b, rest] of next[best]) if (b < STAB && far[best] + rest < far[b]) { far[b] = far[best] + rest; open.add(b); } }
  return far;
}

/**
 * s: the bag leaves, the lines are out, the middle cells fill, the last ones have. fast(t): what is left of the falling speed, 1 to 0. The film is flown on this
 * curve and the body falls on the same one (OPENS in lib/fly/finish/foot/canopy.js, verify-kit.mjs compares them), so the jerk one feels is the one one sees.
 */
export const OPENS = { start: 0.30, taut: 0.86, catches: 1.12, full: 3.1, long: 4.4, fast: (t) => 1 - smooth(1.15, 2.7, t) };
/** From the throw to the full wing. The body falls first and glides at the end, so the wind turns from below to the front. */
function opening() {
  const c = new Canopy(), far = rope(c), L0 = 3.62, tall = Math.max(...far.subarray(0, SKIN)), reach = new Float64Array(NODES), home = Float64Array.from(c.p), area = [], slid = [], fell = [], every = Math.round(1 / 60 / H);
  film('open', 60, false);
  // Where everything lies along the packed length, from the shoulders to the pilot chute.
  for (let i = 0; i < SKIN; i++) reach[i] = L0 + far[i];
  reach.fill(L0 - 0.02, STAB, CASC); reach.fill(L0 - 0.60, CASC, SLACK); reach.fill(L0 - 0.12, SLIDER, BRIDLE);
  for (let i = 0; i < 40; i++) reach[SLACK + i] = 0.5 + 2.52 * (i % 2 ? 0.30 : 0.64);
  for (let i = 0; i < 6; i++) reach[BRAKE + i] = L0 - 0.95 - (i % 3) * 0.7;
  reach[BRIDLE] = L0 + tall + 0.9; reach[BAG] = L0 + tall + 0.25; reach[PILOT] = L0 + tall + 1.7;
  Object.assign(c, { flies: 0, steady: false, gust: 0.22, weight: 0.1, calm: 2.4, sail: 0.16, hold: 0 }); c.free.fill(0); c.fill.fill(0);
  const { start, taut } = OPENS, whole = reach[BAG];
  for (let n = 0; c.t < OPENS.long; n++) {
    const { t } = c, turn = smooth(1.25, 3.2, t) * (70 * Math.PI / 180), speed = 13 + 37 * OPENS.fast(t);
    c.wind = [0, speed * Math.cos(turn), speed * Math.sin(turn)];
    if (!c.free[PILOT]) {
      const k = Math.min(1, Math.max(0, (t - start) / (taut - start))), out = whole * k * k * (1.35 - 0.35 * k); // the bag, slow at first; the pilot chute is thrown, goes to the end of its bridle and draws the bag after it
      const pilot = Math.min(reach[PILOT], Math.max(out + 0.3, Math.min(out + TOW, 13 * t * t + 2.2 * t)));
      for (let i = 0; i < NODES; i++) {
        const o = i * 3, l = reach[i], y = i === PILOT ? pilot : i === BRIDLE ? Math.min(l, (out + pilot) / 2) : Math.min(l, out), h = Math.hypot(home[o], home[o + 2]) || 1;
        const thick = (i < SKIN ? 0.035 + 0.05 * Math.min(1, far[i]) : i < SLIDER ? 0.05 : 0.12) * (l <= out ? 0.9 : 0.5), root = smooth(0, 1.2, y);
        c.p[o] = (home[o] / h) * thick + 0.07 * Math.sin(8 * t + y * 0.9) * Math.min(1, y / 2.5);
        c.p[o + 1] = y * root + (1 - root) * (-0.25 + 0.3 * y);
        c.p[o + 2] = (home[o + 2] / h) * thick + 0.05 * Math.sin(6.3 * t + y) * Math.min(1, y / 2.5) + (1 - root) * 0.2;
      }
      if (k === 1) c.free.fill(1); // released exactly where it hangs taut: whatever is pulled back in one step flies off
    }
    if (n % every === 0) { keep('open', c); area.push(c.upper() / c.area); slid.push(c.p[SLIDER * 3 + 1]); fell.push([speed, Math.cos(turn) + (37 * (OPENS.fast(t) - OPENS.fast(t + 0.02))) / 0.02 / 9.81]); } // after it is packed: the first picture is no open wing
    // Middle cells catch the air first, the ends last; the noses open before the slider comes down.
    for (let h = 0; h < HALVES; h++) { const s = Math.abs((h + 0.5) / (HALVES / 2) - 1), t0 = OPENS.catches + 1.10 * s; c.fill[h] = 0.10 * smooth(0.95, 1.3, t) + 0.90 * smooth(t0, t0 + 0.85, t) ** 1.3; }
    const half = 0.45 * smooth(2.4, 3.2, t);
    Object.assign(c, { flies: smooth(1.9, 3.1, t), gust: 0.22 - 0.15 * smooth(2.2, 3.4, t), calm: 2.4 - 1.2 * smooth(2.6, 3.6, t), sail: 0.16 - 0.115 * smooth(1.2, 2.2, t), hold: smooth(2.3, 3.6, t), brake: [half, half] });
    c.slider.drag = 1.1 * (1 - smooth(1.7, 2.7, t)) + 0.1;
    if (!c.steady && t > 3.1 && c.p[SLIDER * 3 + 1] < 0.75) c.steady = true;
    c.step();
  }
  return { c, area, slid, fell };
}

/** The pilot stands; the wing loses its air, comes down behind him and lies there, and the risers fall once he has let them go. A light breeze from ahead. */
function collapse(c) {
  film('fall', 30, false); film('rest', 15, true);
  const floor = -STANDS, t0 = c.t, every = Math.round(1 / 30 / H), lies = Float64Array.from({ length: NODES }, (_, i) => floor + (i < SKIN ? (i % ROWS < LIP ? 0.055 : 0.015) + 0.05 * (((i * 7919) % 101) / 101) ** 2 : 0.006)); // cloth on cloth, with folds under it
  c.ground = (i) => lies[i];
  const breathe = (t) => {
    const gone = smooth(0, 1.1, t), pulls = 1 - 0.95 * smooth(0.4, 1.2, t); c.wind = [0.35 * Math.sin(0.7 * t), 3.1 * (1 - smooth(0.2, 1.2, t)), 8.0 * (1 - gone) + (2.4 + 0.6 * Math.sin(1.3 * t)) * gone];
    for (let h = 0; h < HALVES; h++) c.fill[h] = 0.95 * Math.exp(-((t / 0.8) ** 1.5)) + 0.16 * smooth(2.5, 4, t) * (0.5 + 0.5 * Math.sin(1.7 * t + h * 0.6));
    Object.assign(c, { flies: 1 - smooth(0.1, 0.9, t), hold: 1 - smooth(0.05, 0.6, t), brake: [pulls, pulls], gust: 0.08 + 0.30 * smooth(0.3, 1, t), weight: 0.30 + 0.35 * smooth(0, 0.8, t), calm: 1.2 + 2.2 * smooth(3, 5, t), risers: Object.fromEntries(Object.keys(LINKS).map((n) => [n, riserEnd(n, t)])) });
  };
  for (let n = 0; films.fall.frames.length < 165; n++) { breathe(c.t - t0); if (n % every === 0) keep('fall', c); c.step(); }
  const count = 60, mix = 18, raw = [], skip = Math.round(1 / 15 / H);
  for (let n = 0; raw.length < count + mix; n++) { breathe(c.t - t0); if (n % skip === 0) raw.push(Float32Array.from(c.p)); c.step(); }
  films.rest.frames = closed(raw, count, mix);
}

export function flyAll(log = console.log) {
  const t0 = performance.now(), tell = (n) => log(`${n}: ${films[n].frames.length} at ${films[n].hz}/s, ${((performance.now() - t0) / 1000).toFixed(1)} s so far`);
  const a = cruise('fly', () => {}); tell('fly');
  const b = cruise('brake', (c, k) => { c.wind = [0, 4.3 - 1.2 * k, 11.8 - 3.8 * k]; c.brake = [k, k]; c.gust = 0.06 + 0.02 * k; c.aim = [0, -0.10 + 0.12 * k]; }); tell('brake');
  const d = cruise('dive', (c, k) => { c.wind = [0, 4.3 + 3.9 * k, 11.8 + 2.7 * k]; c.dive = k; c.gust = 0.06 + 0.01 * k; c.aim = [0, -0.10 - 0.05 * k]; }, { sec: 2, blend: 0.6 }); tell('dive');
  const o = opening(); tell('open'); collapse(b.c); tell('fall');
  return { a, b, d, o };
}
