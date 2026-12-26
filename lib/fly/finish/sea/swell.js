/**
 * The swell as it comes in to a coast: it slows where the water gets shallow,
 * so its crests turn toward the land, wrap round headlands and islands, close
 * up, grow, and break where they are taller than some three quarters of the
 * depth. Solved once for a window of the sea (bed.worker.js), after that a
 * crest is only a moment: it stands at every place where the time of arrival
 * plus a whole number of periods is now.
 *
 * Plain arithmetic on typed arrays, without three.js, for a worker and Node.
 */
import { soften } from './bed.js';

const G = 9.81;

/** Speed, group speed (m/s) by depth for one period: out[i] is i / 4 metres. */
export function speeds(periodS, steps = 800) {
  const w = (2 * Math.PI) / periodS, c = new Float32Array(steps), group = new Float32Array(steps); let k = w / Math.sqrt(G * 0.1);
  for (let i = 0; i < steps; i++) {
    const d = Math.max(0.12, i / 4);
    for (let q = 0; q < 12; q++) { const th = Math.tanh(k * d), f = G * k * th - w * w; k -= f / (G * th + G * k * d * (1 - th * th)); }
    c[i] = w / k; const x = 2 * k * d; group[i] = 0.5 * (1 + (x > 40 ? 0 : x / Math.sinh(x))) * c[i];
  }
  return { c, group, deep: G / (2 * w) * 2 };
}

/**
 * How much of a swell from `toward` (unit vector, the way it runs, x east, z south) still sees each cell: 0 behind land, soft at the edges because no swell has one heading.
 * reach, if given, gets the metres of water upwind of each cell, on average; cell: metres a cell. What lies beyond the edge counts as 300 km of sea.
 */
export function exposure(depth, w, h, toward, out = new Float32Array(w * h), reach = null, cell = 0) {
  const FAN = [[-0.75, 0.1], [-0.38, 0.23], [0, 0.34], [0.38, 0.23], [0.75, 0.1]].map(([turn, share]) => { const c = Math.cos(turn), s = Math.sin(turn); return [toward[0] * c - toward[1] * s, toward[0] * s + toward[1] * c, share]; }); out.fill(0); reach?.fill(0);
  for (const across of [true, false]) {
    const rays = FAN.filter(([dx, dz]) => Math.abs(dx) > Math.abs(dz) === across); if (!rays.length) continue;
    const rows = across ? w : h, cols = across ? h : w, floor = across ? turned(depth, w, h) : depth, sum = across ? new Float32Array(w * h) : out, far = across && reach ? new Float32Array(w * h) : reach, line = new Float32Array(w * h), run = reach && new Float32Array(w * h);
    for (const [dx, dz, share] of rays) {
      // One row after the other, away from where it comes from; each looks at the row before it, where its ray came through.
      const main = across ? dx : dz, side = (across ? dz : dx) / Math.abs(main), up = main > 0 ? -cols : cols, on = cell / Math.abs(main), whole = Math.floor(-side), f = -side - whole;
      for (let r = 0; r < rows; r++) {
        const at = (main > 0 ? r : rows - 1 - r) * cols, before = at + up + whole;
        for (let q = 0; q < cols; q++) {
          const i = at + q; if (floor[i] <= 0) { line[i] = 0; if (run) run[i] = 0; continue; }
          const edge = !r || q + whole < 0 || q + whole + 1 >= cols, a = before + q, v = edge ? 1 : line[a] * (1 - f) + line[a + 1] * f; line[i] = v; sum[i] += share * v;
          if (run) { run[i] = edge ? 3e5 : run[a] * (1 - f) + run[a + 1] * f + on; far[i] += share * run[i]; }
        }
      }
    }
    if (across) { for (const [from, to] of [[sum, out], [far, reach]]) if (from) { const back = turned(from, h, w); for (let i = 0; i < back.length; i++) to[i] += back[i]; } }
  }
  for (let i = 0; i < out.length; i++) out[i] = Math.sqrt(out[i]);
  return out;
}
/** Rows for columns, in blocks that stay in the processor's own memory. */
function turned(a, w, h) { const b = new Float32Array(w * h), B = 32; for (let y0 = 0; y0 < h; y0 += B) for (let x0 = 0; x0 < w; x0 += B) for (let y = y0, y1 = Math.min(h, y0 + B); y < y1; y++) for (let x = x0, x1 = Math.min(w, x0 + B); x < x1; x++) b[x * h + y] = a[y * w + x]; return b; }

/**
 * depth: metres of water (0 or less: land), cell: metres a cell, toward: the
 * way the swell runs, height: its height (m) out at sea, open: how much of it comes as far as each cell from beyond this window (0 to 1), or null.
 * late: seconds a crest arrives after one that crossed deep water all the way,
 * tall: how high it would stand if it did not break (m), least: the shallowest
 * water it has crossed on its way (m), froth: how much broken water it carries.
 */
export function solveSwell({ depth, w, h, cell, toward, periodS, height, open = null }) {
  const n = w * h, { c, group } = speeds(periodS), c0 = (G * periodS) / (2 * Math.PI), PILED = 0.75; // m: broken waves pile the water up on a reef and against a beach, so none is ever quite dry
  // A wave is wider than a reef's teeth: what turns it is the bottom under some 30 metres of its crest. cost: seconds a crest needs for a cell.
  const cost = new Float32Array(n); for (let i = 0; i < n; i++) cost[i] = depth[i] > 0 ? Math.sqrt(depth[i]) : 0; soften(cost, w, h, Math.max(1, Math.round(16 / cell)));
  for (let i = 0; i < n; i++) cost[i] = cell / c[Math.min(799, ((cost[i] * cost[i] + PILED) * 4) | 0)];
  const T = new Float32Array(n).fill(1e9), known = new Uint8Array(n), seen = exposure(depth, w, h, toward), late = new Float32Array(n), tall = new Float32Array(n), least = new Float32Array(n).fill(200), froth = new Float32Array(n);
  const ax_ = (toward[0] * cell) / c0, az_ = (toward[1] * cell) / c0, taller = Float32Array.from(group, (v) => 0.72 * height * Math.min(2.2, Math.sqrt(c0 / (2 * v)))), spent = Math.exp(-cell / 260), settles = Math.exp(-cell / 95);
  // Over deep water with nothing before it the swell is a plain sheet of waves: only its rim has to be followed on.
  const DEEP = 0.16 * c0 * periodS, rim = [];
  { // From the edges it comes over, as far as the deep reaches.
    let size_ = 0; const queue = new Int32Array(n), take = (i) => { if (!known[i] && depth[i] > DEEP && seen[i] > 0.985) { known[i] = 2; queue[size_++] = i; } };
    for (let x = 0; x < w; x++) { if (toward[1] > 0.02) take(x); if (toward[1] < -0.02) take(n - w + x); }
    for (let z = 0; z < h; z++) { if (toward[0] > 0.02) take(z * w); if (toward[0] < -0.02) take(z * w + w - 1); }
    for (let q = 0; q < size_; q++) { const i = queue[q], x = i % w; T[i] = x * ax_ + ((i - x) / w) * az_; tall[i] = 0.72 * height * (open ? open[i] : 1); if (x > 0) take(i - 1); if (x < w - 1) take(i + 1); if (i >= w) take(i - w); if (i < n - w) take(i + w); }
    for (let q = 0; q < size_; q++) { const i = queue[q], x = i % w; if ((x > 0 && !known[i - 1] && depth[i - 1] > 0) || (x < w - 1 && !known[i + 1] && depth[i + 1] > 0) || (i >= w && !known[i - w] && depth[i - w] > 0) || (i < n - w && !known[i + w] && depth[i + w] > 0)) rim.push(i); }
  }
  // Cells in the order of time, in a ring of buckets a quarter of a deep cell's crossing wide (Yatziv, Bartesaghi and Sapiro 2006): a heap spent half of all time here. One cell may wait in several, the first to come out counts.
  rim.sort((a, b) => T[a] - T[b]); const t0 = rim.length ? T[rim[0]] : 0, wide = (0.25 * cell) / c0, RING = 2 ** Math.ceil(Math.log2(Math.max(...[PILED].map((d) => cell / c[(d * 4) | 0])) / wide + 4)), first = new Int32Array(RING).fill(-1), last = new Int32Array(RING); let room = 2 * n, used = 0, waiting = 0, next = new Int32Array(room), id = new Int32Array(room);
  const push = (t, i, now) => {
    if (used === room) { room *= 2; const a = new Int32Array(room), b = new Int32Array(room); a.set(next); b.set(id); next = a; id = b; }
    const b = Math.max(now, Math.floor((t - t0) / wide)) & (RING - 1), e = used++; id[e] = i; next[e] = -1; if (first[b] < 0) first[b] = e; else next[last[b]] = e; last[b] = e; waiting++;
  };
  for (let now = 0, r = 0; r < rim.length || waiting; now++) {
    if (!waiting) now = Math.max(now, Math.floor((T[rim[r]] - t0) / wide)); while (r < rim.length && T[rim[r]] - t0 < (now + 1) * wide) push(T[rim[r]], rim[r++], now);
    const b = now & (RING - 1);
    while (first[b] >= 0) {
      const e = first[b], i = id[e]; first[b] = next[e]; waiting--; if (known[i] === 1) continue; const plain = known[i] === 2; known[i] = 1;
      const x = i % w, z = (i - x) / w, d = depth[i], t = T[i], L = x > 0, R = x < w - 1, U = z > 0, D = z < h - 1;
      // What it brings along from the cells it came through.
      if (!plain) {
        let ax = 0, az = 0, ix = -1, iz = -1;
        if (L && known[i - 1] && T[i - 1] < t) { ax = t - T[i - 1]; ix = i - 1; } if (R && known[i + 1] && t - T[i + 1] > ax) { ax = t - T[i + 1]; ix = i + 1; }
        if (U && known[i - w] && T[i - w] < t) { az = t - T[i - w]; iz = i - w; } if (D && known[i + w] && t - T[i + w] > az) { az = t - T[i + w]; iz = i + w; }
        const sum = ax + az; let low = d + PILED, foam = 0; if (sum > 0) { const a = ix >= 0 ? ax / sum : 0, b = iz >= 0 ? az / sum : 0; low = (ix >= 0 ? least[ix] * a : 0) + (iz >= 0 ? least[iz] * b : 0); foam = (ix >= 0 ? froth[ix] * a : 0) + (iz >= 0 ? froth[iz] * b : 0); }
        const high = seen[i] * taller[Math.min(799, (d * 4) | 0)] * (open ? open[i] : 1), deep = d + 0.5 * PILED, was = Math.min(high, 0.78 * low), stands = Math.min(high, 0.78 * deep); tall[i] = high; least[i] = Math.min(low, deep) * (high > 0.78 * low ? spent : 1); // once it has broken it loses the rest on its way
        froth[i] = Math.min(1, foam * settles + (Math.max(0, was - stands) / Math.max(0.3, high)) * 1.6); late[i] = t - (x * ax_ + z * az_);
      }
      for (let k = 0; k < 4; k++) {
        if (k === 0 ? !R : k === 1 ? !L : k === 2 ? !D : !U) continue; const j = k === 0 ? i + 1 : k === 1 ? i - 1 : k === 2 ? i + w : i - w; if (known[j] || depth[j] <= 0) continue;
        const jx = k === 0 ? x + 1 : k === 1 ? x - 1 : x, jz = k === 2 ? z + 1 : k === 3 ? z - 1 : z;
        const a = Math.min(jx > 0 && known[j - 1] ? T[j - 1] : 1e9, jx < w - 1 && known[j + 1] ? T[j + 1] : 1e9), b = Math.min(jz > 0 && known[j - w] ? T[j - w] : 1e9, jz < h - 1 && known[j + w] ? T[j + w] : 1e9), s = cost[j], v = Math.abs(a - b) < s ? (a + b + Math.sqrt(2 * s * s - (a - b) * (a - b))) / 2 : Math.min(a, b) + s;
        if (v < T[j]) { T[j] = v; push(v, j, now); }
      }
    }
  }
  return { late, tall, least, froth, seen, known, c0 };
}

/**
 * Where waves break, for the ear (surf-voice.js): of each of 64 x 64 squares the place where the highest crest goes over: [x, z (cells), how late (s), its height (m)]; height 0: nowhere.
 */
export const HEARD = 64;
export function breakers({ late, tall, least, froth, known }, w, h) {
  const out = new Float32Array(HEARD * HEARD * 4), side = w / HEARD;
  for (let z = 0, i = 0; z < h; z++) for (let x = 0; x < w; x++, i++) {
    if (known[i] !== 1 || froth[i] < 0.12 || froth[i] > 0.75) continue; const H = Math.min(tall[i], 0.78 * least[i]), o = (Math.floor(z / side) * HEARD + Math.floor(x / side)) * 4;
    if (H > 0.45 && H > out[o + 3]) { out[o] = x; out[o + 1] = z; out[o + 2] = late[i]; out[o + 3] = H; }
  }
  return out;
}

/** The waves' four numbers and the bottom's four as half floats, two layers. Cells of land beside water take their neighbour's waves, or a crest would end before the beach. */
export function packBed({ depth, tone, sure, shore }, swell, w, h, cell) {
  const n = w * h, { late, tall, least, froth, known } = swell; let edge = [];
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) { const i = z * w + x; if (!known[i] && ((x > 0 && known[i - 1]) || (x < w - 1 && known[i + 1]) || (z > 0 && known[i - w]) || (z < h - 1 && known[i + w]))) edge.push(i); }
  const has = new Uint8Array(n); for (let i = 0; i < n; i++) has[i] = known[i] ? 1 : 0;
  for (let pass = 0; pass < 3; pass++) {
    const next = new Set(); for (const i of edge) {
      const x = i % w, z = (i - x) / w; let s = 0, a = 0, b = 0, c = 0, d = 0;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Z = z + dz; if (X < 0 || Z < 0 || X >= w || Z >= h) continue; const j = Z * w + X; if (has[j] === 1) { s++; a += late[j]; b += tall[j]; c += least[j]; d += froth[j]; } else if (!has[j]) next.add(j); }
      if (s) { late[i] = a / s; tall[i] = b / s; least[i] = c / s; froth[i] = d / s; has[i] = 2; }
    }
    for (const i of edge) if (has[i] === 2) has[i] = 1; edge = [...next].filter((i) => !has[i]);
  }
  const out = new Uint16Array(n * 8);
  for (let i = 0; i < n; i++) {
    const o = i * 4, q = o + n * 4; out[o] = half(late[i]); out[o + 1] = half(tall[i]); out[o + 2] = half(least[i]); out[o + 3] = half(froth[i]);
    out[q] = half(depth[i]); out[q + 1] = half(tone[i]); out[q + 2] = half(sure[i]); out[q + 3] = half(Math.min(6e4, Math.sqrt(shore[i]) * cell));
  }
  return out;
}
const F = new Float32Array(1), I = new Uint32Array(F.buffer);
/** Rounded to the nearest: cut off, every number would lean toward 0. */
function half(v) { F[0] = v; const b = I[0], s = (b >>> 16) & 0x8000, u = (b & 0x7fffffff) + 0x1000, e = (u >>> 23) - 112; if (e <= 0) return s; if (e >= 31) return s | 0x7bff; return s | (e << 10) | ((u >>> 13) & 0x3ff); }
