/**
 * The house designs of the twelve airliners: one worked out for the lines of each type, drawn with signed distances in metres so
 * that every edge stays sharp (hero-material.js draws it sharp again where a texel is larger than a pixel).
 *
 * A design gets the measures of its aircraft and answers with one function a part. Each says in out[0] how far a point lies
 * from the second colour of the paint, in out[1] how far from the third: below zero inside. What is neither has the first one.
 * S: metres aft of the nose, Y: metres above the axis of the body; the fin counts in the same frame, so a line runs on over it.
 */
const FAR = 9, TAU = 2 * Math.PI, clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), ease = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a, b, k) => a + (b - a) * k;
const and = Math.max, or = Math.min;
/** A band along y = f(S): how far off, with the slope of the line counted in. */
const slope = (f, s) => { const d = (f(s + 0.05) - f(s - 0.05)) * 10; return Math.sqrt(1 + d * d); };
const ring = (d, o, w) => Math.abs(d - o) - w / 2;

/** A long light with round ends: how far off, near enough for an edge. */
const lens = (x, y, a, b) => { const k = Math.hypot(x / a, y / b); return k < 1e-4 ? -b : (k * (k - 1)) / Math.hypot(x / (a * a), y / (b * b)); };
/** The 787's fin: place in height, half length, offset (shares of the half chord), half height in m. */
const GLITTER = [[0.070, 0.82, -0.04, 0.24], [0.170, 0.60, 0.20, 0.21], [0.180, 0.13, -0.66, 0.10], [0.262, 0.68, -0.12, 0.20], [0.352, 0.44, 0.17, 0.18], [0.360, 0.10, -0.52, 0.085], [0.438, 0.54, -0.08, 0.165], [0.520, 0.32, 0.15, 0.145], [0.594, 0.40, -0.06, 0.13], [0.664, 0.22, 0.12, 0.11], [0.728, 0.27, -0.03, 0.095], [0.788, 0.14, 0.07, 0.075], [0.842, 0.09, 0.00, 0.055]];

/** What all have in common unless a design says otherwise: wings and what hangs on them stay plain. */
const plain = (s, y, out) => { out[0] = out[1] = FAR; };

/** A cowl in the second colour, with a ring of the third before the nozzle. */
const full = (u, co, out) => { out[0] = u < 0.86 ? -FAR : FAR; out[1] = Math.abs(u - 0.835) * 5 - 0.045; };

export const DESIGNS = {
  /** Threads: the second colour rises out of the belly behind the wing and takes the tail; four threads run beside it and fan out over the fin. */
  a320({ L, hh, fin }) {
    const line = (s) => mix(-1.25, 1.42, ease(0.40, 0.80, s / L) ** 1.25) * hh, wide = (s) => 0.35 + 1.15 * ease(0.45, 0.86, s / L), threads = [[0.34, 0.15], [0.68, 0.105], [0.98, 0.07], [1.24, 0.045]];
    return {
      body(s, y, out) { const d = (y - line(s)) / slope(line, s), w = wide(s); let a = FAR, b = d; threads.forEach(([o, t], i) => { const e = ring(d, o * w, t * Math.min(1.25, w)); if (i & 1) b = or(b, e); else a = or(a, e); }); out[0] = s > 0.42 * L ? b : d; out[1] = s > 0.42 * L ? a : FAR; },
      tail(s, y, out) { const r = Math.hypot(s - (fin.s - 0.6), y - (fin.y - 5.2)); let a = FAR, b = FAR; [6.35, 7.35, 8.2, 8.92, 9.52].forEach((q, i) => { const e = ring(r, q, 0.34 - 0.06 * i); if (i & 1) b = or(b, e); else a = or(a, e); }); out[0] = -b; out[1] = a; }, // by turns in the third colour and in that of the hull
      engine: full, tip: (u, v, out) => { out[0] = -FAR; out[1] = (0.80 - v) * 2.4; }, title: { at: 0.145, y: 0.60, cap: 0.29 }, reg: { at: 0.80, y: -0.12, role: 1 },
    };
  },

  /** Wedge: two facets, one driven forward under the windows, one standing in the fin, with a bright edge between them. */
  a220({ L, hh, fin }) {
    const at = 0.27 * L, rise = (1.55 * hh) / (0.36 * L), low = -0.34 * hh, k = Math.hypot(1, rise), lean = 0.72;
    return {
      body(s, y, out) { const up = (y - low - (s - at) * rise) / k, down = (low - y - (s - at) * rise * 0.9) / k, cut = (s - (0.80 * L + (hh - y) * lean)) / Math.hypot(1, lean); out[0] = or(and(up, down, cut), -cut + 0.42); out[1] = and(ring(up, 0.24, 0.17), at + 1.1 - s, s - 0.79 * L - (hh - y) * lean); },
      tail(s, y, out) { const u = s - fin.s, v = y - fin.y, d = (u * 0.62 - v * 0.80 + 0.13 * fin.high) , e = (u * 0.80 + v * 0.62 - 0.98 * fin.high); out[0] = -and(and(d, -d - 0.55), -FAR); out[1] = and(-e, d); if (Math.abs(e) < 0.16) out[1] = FAR; },
      engine: (u, co, out) => { out[0] = (0.30 + co * 0.10 - u) * 4; out[1] = ring(out[0], 0.16, 0.11); }, tip: (u, v, out) => { out[0] = -FAR; out[1] = (0.62 + 0.3 * u - v) * 2; }, title: { at: 0.135, y: 0.60, cap: 0.28 }, reg: { at: 0.72, y: 0.62 },
    };
  },

  /** Plumage: feathers lie over one another from the foot of the fin aft, each with its edge, its bar and its shaft; a round field of colour holds the tail. */
  a330({ L, hh, fin }) {
    const cx = fin.s + 0.60 * fin.high * fin.sweep + 0.36 * fin.root, cy = fin.y + 0.50 * fin.high, R = 0.245 * L, r = 0.108 * fin.high, row = 0.60 * r, c = Math.cos(0.34), q = Math.sin(0.34);
    const plume = (s, y) => {
      const dx = s - cx, dy = y - cy, p = dx * c + dy * q, w = dy * c - dx * q;
      for (let k = Math.ceil((p - r) / row); k <= p / row + 2; k++) { // the first row that reaches here lies on top
        const off = k & 1 ? r : 0, x = p - k * row, z = w - (Math.round((w - off) / (2 * r)) * 2 * r + off), d = r - Math.hypot(x, z);
        if (d >= 0) return or(d - 0.115 * r, ring(d, 0.40 * r, 0.075 * r), and(Math.abs(z) - 0.030 * r, 0.40 * r - d));
      }
      return FAR;
    };
    return {
      body(s, y, out) { const d = Math.hypot(s - cx, (y - cy) * 1.05) - R; out[0] = d; out[1] = or(and(plume(s, y), d + 0.9), ring(d, 0.42, 0.26)); },
      tail(s, y, out) { out[0] = -FAR; out[1] = plume(s, y); },
      engine: full, tip: (u, v, out) => { out[0] = -FAR; out[1] = Math.abs(v - 0.62) * 3 - 0.18; }, title: { at: 0.11, y: 0.58, cap: 0.27 }, reg: { at: 0.665, y: 0.62 },
    };
  },

  /** Night side: a dark back from the brow of the cockpit to the tail, a pearl belly, and between them one line of light. */
  a350({ L, hh, fin, nose }) {
    const line = (s) => (mix(-0.02, 0.56, ease(0.25 * nose, 1.35 * nose, s)) - 1.9 * ease(0.60, 0.95, s / L) ** 1.6) * hh;
    return {
      body(s, y, out) { const d = (line(s) - y) / slope(line, s), t = 0.09 + 0.10 * ease(0.5, 0.86, s / L); out[0] = s < 0.055 * nose ? FAR : d; out[1] = s > 0.35 * nose ? ring(d, 0.15 + t, t) : FAR; },
      tail(s, y, out) { const v = (y - fin.y) / fin.high, c = fin.s + fin.sweep * (y - fin.y), curl = s - (c + mix(0.10, 0.62, ease(0.05, 1, v) ** 1.5) * fin.root * (1 - 0.45 * v)); out[0] = -FAR; out[1] = Math.abs(curl) - mix(0.07, 0.42, ease(0, 0.9, v)); },
      engine: (u, co, out) => { out[0] = (0.10 - co) * 1.5; out[1] = ring(out[0], 0.17, 0.10); }, tip: (u, v, out) => { out[0] = -FAR; out[1] = (0.70 - 0.35 * u - v) * 3; }, title: { at: 0.125, y: -0.26, cap: 0.25 }, reg: { at: 0.60, y: -0.26 },
    };
  },

  /** Ridge: mountains grow out of the belly toward the tail, the light on their crest, snow on the fin. */
  b737({ L, hh, fin }) {
    const P = [[0.20, -1.3], [0.33, -0.62], [0.375, -0.80], [0.475, -0.02], [0.52, -0.34], [0.63, 0.52], [0.665, 0.26], [0.755, 1.25], [1, 3]], Q = [[-0.3, 0.30], [0.16, 0.64], [0.30, 0.50], [0.55, 0.86], [0.70, 0.66], [1.0, 0.92], [1.6, 0.6]];
    const over = (pts, x, y, kx, ky) => { let best = FAR; for (let i = 1; i < pts.length; i++) { const [ax, ay] = pts[i - 1], bx = (pts[i][0] - ax) * kx, by = (pts[i][1] - ay) * ky, px = x - ax * kx, py = y - ay * ky, t = clamp((px * bx + py * by) / (bx * bx + by * by)); best = or(best, Math.hypot(px - t * bx, py - t * by)); } let h = -99; for (let i = 1; i < pts.length; i++) if (x >= pts[i - 1][0] * kx && x <= pts[i][0] * kx) h = mix(pts[i - 1][1], pts[i][1], (x - pts[i - 1][0] * kx) / ((pts[i][0] - pts[i - 1][0]) * kx)) * ky; return y > h ? best : -best; };
    return {
      body(s, y, out) { const d = over(P, s, y, L, hh); out[0] = d; out[1] = ring(d, 0.19, 0.12); },
      tail(s, y, out) { const v = y - fin.y, d = over(Q, s - fin.s - fin.sweep * v, v, fin.root, fin.high), cap = fin.high - 0.55 - v; out[0] = or(d, cap); out[1] = or(ring(d, 0.20, 0.13), ring(cap, 0.20, 0.10)); }, // a dark cap: white on white cloud, the fin seemed broken off at its peak
      engine: (u, co, out) => { out[0] = (Math.abs(((u * 3.2 + 0.2) % 1) - 0.5) * 0.7 - 0.28 + co * 0.55) * 1.4; out[1] = ring(out[0], 0.15, 0.09); }, tip: (u, v, out) => { out[0] = (v - 0.62 + Math.abs(u - 0.45) * 0.6) * 2.4; out[1] = ring(out[0], 0.16, 0.11); }, title: { at: 0.13, y: 0.62, cap: 0.28 }, reg: { at: 0.80, y: -0.10, role: 1 },
    };
  },

  /** Climb: bars lean the way it goes up, each broader than the one before, and three arrowheads stand in the fin. */
  b757({ L, hh, fin }) {
    const lean = 1.05, k = Math.hypot(1, lean);
    return {
      body(s, y, out) { const d = (s - 0.685 * L - (y + hh) * -lean - 2 * hh * lean) / k; let a = FAR; for (const [o, w] of [[-1.05, 0.95], [-2.42, 0.62], [-3.45, 0.38], [-4.20, 0.22]]) a = or(a, Math.abs(d - o) - w / 2); out[0] = -d; out[1] = a; },
      tail(s, y, out) { const v = y - fin.y, c = fin.s + fin.sweep * v + 0.50 * mix(fin.root, fin.tip, v / fin.high); let a = FAR; for (const [h, w] of [[0.36, 0.17], [0.585, 0.135], [0.77, 0.10]]) { const d = (v - h * fin.high) * 0.80 + Math.abs(s - c) * 0.60; a = or(a, and(Math.abs(d) - (w * fin.high) / 2, Math.abs(s - c) - w * 2.5 * fin.high * 0.8)); } out[0] = -FAR; out[1] = a; },
      engine: (u, co, out) => { out[0] = -FAR; let a = FAR; for (const o of [0.52, 0.62, 0.70]) a = or(a, Math.abs(u - o + co * 0.10) * 5 - 0.13); out[1] = a; }, tip: (u, v, out) => { out[0] = -FAR; out[1] = Math.abs(((v * 3) % 1) - 0.5 - Math.abs(u - 0.5) * 0.5) * 0.9 - 0.13; }, title: { at: 0.115, y: 0.60, cap: 0.31 }, reg: { at: 0.83, y: -0.05, role: 1 },
    };
  },

  /** Horizon: the sea lies level along the whole hull, and over it, in the fin, a sun goes down in bars. */
  b767({ L, hh, fin }) {
    const line = (s) => (-0.30 + 1.75 * ease(0.76, 0.96, s / L) ** 1.8) * hh, cx = fin.s + fin.sweep * 0.50 * fin.high + 0.40 * fin.root, cy = fin.y + 0.50 * fin.high, r = 0.315 * fin.high;
    return {
      body(s, y, out) { const d = (y - line(s)) / slope(line, s); out[0] = d; out[1] = or(ring(d, 0.21, 0.13), ring(d, 0.43, 0.055)); },
      tail(s, y, out) { const h = (y - cy) / r; let d = Math.hypot(s - cx, y - cy) - r; for (const [o, w] of [[0.06, 0.05], [-0.18, 0.08], [-0.44, 0.115], [-0.74, 0.15]]) d = and(d, (w / 2 - Math.abs(h - o)) * r); out[0] = -FAR; out[1] = d; },
      engine: (u, co, out) => { out[0] = (co + 0.15) * 1.6; out[1] = ring(out[0], 0.20, 0.12); }, tip: (u, v, out) => { out[0] = -FAR; out[1] = Math.abs(v - 0.8) * 3 - 0.22; }, title: { at: 0.12, y: 0.60, cap: 0.28 }, reg: { at: 0.74, y: 0.60 },
    };
  },

  /** Ripples: a drop has fallen at the foot of the fin, and its rings run out over the largest field of colour, closer the further they are. */
  b777({ L, hh, fin }) {
    const cx = fin.s + 0.55 * fin.root + 0.2 * fin.sweep * fin.high, cy = fin.y + 0.30 * fin.high, R = 0.262 * L, at = [0.13, 0.25, 0.36, 0.46, 0.55, 0.63, 0.70, 0.765, 0.82, 0.87];
    const net = (s, y) => { const dx = s - cx, dy = y - cy, r = Math.hypot(dx, dy) / R; let a = FAR; at.forEach((q, i) => { a = or(a, Math.abs(r - q) * R - (0.21 - 0.016 * i)); }); return and(a, (r - 0.878) * R); };
    return {
      body(s, y, out) { out[0] = Math.hypot(s - cx, y - cy) - R; out[1] = or(net(s, y), ring(out[0], 0.50, 0.30)); },
      tail(s, y, out) { out[0] = -FAR; out[1] = net(s, y); },
      engine: (u, co, out) => { out[0] = u < 0.86 ? -FAR : FAR; out[1] = or(Math.abs(u - 0.80) * 7 - 0.16, Math.abs(u - 0.745) * 7 - 0.05); }, tip: (u, v, out) => { out[0] = -FAR; out[1] = FAR; }, title: { at: 0.10, y: 0.58, cap: 0.27 }, reg: { at: 0.655, y: 0.62 },
    };
  },

  /** Wave: water runs along the hull and swells behind the wing, a crest of light on top; in the fin the light lies broken on it. */
  b787({ L, hh, fin }) {
    const line = (s) => { const x = s / L; return (mix(-0.72, 1.5, ease(0.42, 0.88, x) ** 1.35) + 0.20 * Math.sin(x * 15.5 - 1.2) * (1 - ease(0.62, 0.84, x)) * ease(0.02, 0.2, x)) * hh; }, crest = (s) => { const x = s / L; return 0.05 + 0.62 * (0.5 - 0.5 * Math.cos(clamp((x - 0.13) / 0.70) * TAU * 1.5)) * ease(0.1, 0.5, x); };
    return {
      body(s, y, out) { const d = (y - line(s)) / slope(line, s), w = crest(s); out[0] = d; out[1] = and(0.12 - d, d - 0.12 - w); },
      // The light lies on it as on water at dusk: long at the foot, ever shorter toward the top. v, half length and place as shares of the half chord, half height in m.
      tail(s, y, out) { const v = (y - fin.y) / fin.high, half = (fin.root + (fin.tip - fin.root) * v) / 2, mid = fin.s + fin.sweep * v * fin.high + half; let a = FAR; for (const [at, long, off, high] of GLITTER) a = or(a, lens(s - mid - off * half, (v - at) * fin.high, long * half, high)); out[0] = -FAR; out[1] = a; },
      engine: (u, co, out) => { out[0] = (co - 0.35 * Math.sin(u * 5.2 - 0.6)) * 1.5; out[1] = ring(out[0], 0.24, 0.16); }, tip: (u, v, out) => { out[0] = -FAR; out[1] = Math.abs(v - 0.55 - 0.12 * Math.sin(u * 5)) * 3 - 0.2; }, title: { at: 0.12, y: 0.60, cap: 0.28 }, reg: { at: 0.72, y: 0.62 },
    };
  },

  /** Blade: a dark keel that sweeps up to the engines, and over it one long blade, drawn from nose to tail in a single stroke. */
  business({ L, hh }) {
    const line = (s) => (-0.42 + 0.62 * (s / L) ** 1.7 + 1.1 * ease(0.70, 0.98, s / L)) * hh;
    return {
      body(s, y, out) { const k = slope(line, s), d = (y - line(s)) / k, x = s / L; out[0] = d; out[1] = or(Math.abs(d - 0.115) - 0.062 * Math.sin(Math.PI * clamp((x - 0.03) / 0.93)) ** 0.7, Math.abs(d - 0.235) - 0.012); },
      tail(s, y, out) { out[0] = -FAR; out[1] = Math.abs(y - 0.45 * s + 5.35) * 0.9 - 0.10; },
      engine: (u, co, out) => { out[0] = (co - 0.15) * 0.9; out[1] = ring(out[0], 0.07, 0.05); }, tip: (u, v, out) => { out[0] = -FAR; out[1] = (0.72 - v) * 1.3; }, reg: { at: 0.655, y: 0.40 },
    };
  },

  /** Swallow: a dark back that forks over the tail, a bright throat under the nose, a white belly. */
  crj({ L, hh, fin, nose }) {
    const line = (s) => (0.10 + 0.34 * ease(0.1, 0.32, s / L) - 0.62 * ease(0.62, 0.93, s / L)) * hh, throat = (s) => (-0.10 - 0.95 * ease(0.3 * nose, 1.5 * nose, s) ** 1.2) * hh;
    return {
      body(s, y, out) { const d = (line(s) - y) / slope(line, s), t = (y - throat(s)) / slope(throat, s); out[0] = s < 0.10 * nose ? FAR : d; out[1] = or(and(t, 0.10 * nose - s), and(ring(d, 0.16, 0.10), 0.25 * L - s)); },
      tail(s, y, out) { const v = y - fin.y, x = s - fin.s - fin.sweep * v, d = Math.abs(v - 0.52 * fin.high) - (x - 0.30 * fin.root) * 0.42; out[0] = -d * 0.9; out[1] = ring(d * 0.9, 0.15, 0.13); },
      engine: (u, co, out) => { out[0] = (0.12 - co) * 0.8; out[1] = (u - 0.10) * 3; }, tip: (u, v, out) => { out[0] = -FAR; out[1] = FAR; }, title: { at: 0.15, y: -0.30, cap: 0.27 }, reg: { at: 0.66, y: -0.34 },
    };
  },

  /** Weave: ribbons run round the body in both directions, over and under, thin out forward and close into the tail. */
  ejet({ L, hh, fin }) {
    const p = 1.42, w = 0.93, c = 0.745, q = 0.667, hash = (i) => { const h = Math.sin(i * 12.9898) * 43758.5453; return h - Math.floor(h); };
    const weave = (s, y, from, out) => {
      const a = s * c + y * q, b = s * c - y * q, i = Math.floor(a / p), j = Math.floor(b / p), da = Math.abs(a - (i + 0.5) * p) - w / 2, db = Math.abs(b - (j + 0.5) * p) - w / 2, over = (i + j) % 2 === 0;
      const A = and(da, from + hash(i) * 6.5 - s), B = and(db, from + hash(j + 50) * 6.5 - s); let d = or(A, B);
      if (A < 0 && B < 0.12 && !over) d = and(d, 0.10 - Math.abs(db)); if (B < 0 && A < 0.12 && over) d = and(d, 0.10 - Math.abs(da)); // the one below passes with a gap on either side
      out[0] = d; out[1] = (((i % 5) + 5) % 5 === 2 && (over || B > 0)) ? and(A + 0.24, -FAR) : FAR;
    };
    return {
      body(s, y, out) { weave(s, y, 0.60 * L, out); if (s > 0.90 * L) out[0] = or(out[0], 0.90 * L - s); },
      tail(s, y, out) { weave(s, y, 0, out); const v = (y - fin.y) / fin.high; if (v > 0.80) { out[0] = or(out[0], (0.80 - v) * fin.high); } },
      engine: full, tip: (u, v, out) => { out[0] = -FAR; out[1] = Math.abs(v - 0.7) * 2.4 - 0.16; }, title: { at: 0.14, y: 0.60, cap: 0.29 }, reg: { at: 0.545, y: 0.62 },
    };
  },
};

/** The parts of a design for this aircraft. */
export function designOf(name, size) { const d = DESIGNS[name](size); return { wing: plain, stab: plain, pylon: plain, ...d }; }
