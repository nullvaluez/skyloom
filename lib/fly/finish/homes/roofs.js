/**
 * Roofs of homes in the aerial photograph of one z14 tile. The game streams
 * that picture anyway; the vector map knows the streets but not the houses.
 *
 * A yard is greener than anything a person builds, so what is not green, not a
 * street and not a footprint the map knows is a roof, a drive or bare ground.
 * Peaks of that evidence at the size of a house grow into rectangles turned the
 * way the picture's own edges run. Pure: arrays in, arrays out. Plain
 * coordinates are true metres from the tile's north-west corner, x east, y south.
 */
export const SIDE = 2048; // pixels across a tile at z17
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);

/** Working arrays, one set a worker: a tile needs eight of four megabytes, and they are used again for the next. */
const pool = new Map();
const array = (name, Type, size) => { let a = pool.get(name); if (!a || a.length !== size) pool.set(name, a = new Type(size)); return a; };

/** Mean over (2r + 1)^2 pixels, edges clamped. dst is another array than src. */
function box(src, dst, n, r) {
  const w = (2 * r + 1) ** 2, wide = 2 * r + 1, col = new Int32Array(n + 2 * r + 1), low = src instanceof Int8Array ? -128 * w : 0, mean = Int16Array.from({ length: 256 * w }, (_, i) => Math.round((i + low) / w)); // col: a column's sum, with r of them beyond either edge
  for (let x = 0; x < n; x++) { let sum = src[x] * (r + 1); for (let i = 1; i <= r; i++) sum += src[i * n + x]; col[r + x] = sum; }
  for (let y = 0; y < n; y++) {
    const o = y * n, a = Math.min(n - 1, y + r + 1) * n, b = Math.max(0, y - r) * n;
    for (let i = 0; i < r; i++) col[i] = col[r]; for (let i = r + n; i < col.length; i++) col[i] = col[r + n - 1];
    let sum = 0; for (let i = 0; i < wide; i++) sum += col[i];
    for (let x = 0; x < n; x++) { dst[o + x] = mean[sum - low]; sum += col[x + wide] - col[x]; }
    for (let x = 0; x < n; x++) col[r + x] += src[a + x] - src[b + x];
  }
  return dst;
}

/** The value below which a share p of the picked pixels lies. */
function quantile(a, pick, p) {
  const h = new Uint32Array(256); let n = 0;
  for (let i = 0; i < a.length; i += 3) if (pick(i)) { h[a[i] + 128 & 255]++; n++; }
  if (!n) return NaN;
  let left = p * n; for (let b = 0; b < 256; b++) { left -= h[b]; if (left <= 0) return b - 128; }
  return 127;
}

/** Thirds of a pixel from every pixel to the nearest one with open(i), 255 = far: two chamfer sweeps. */
export function distances(open, n, name) {
  const D = array(name, Uint8Array, n * n);
  for (let i = 0; i < D.length; i++) D[i] = open(i) ? 0 : 255;
  // The outermost pixels keep what they start with: the square reaches past the tile.
  for (let y = 1; y < n; y++) for (let i = y * n + 1, end = y * n + n - 1; i < end; i++) {
    let d = D[i], q; if (!d) continue;
    if ((q = D[i - 1] + 3) < d) d = q; if ((q = D[i - n] + 3) < d) d = q; if ((q = D[i - n - 1] + 4) < d) d = q; if ((q = D[i - n + 1] + 4) < d) d = q;
    D[i] = d;
  }
  for (let y = n - 2; y >= 0; y--) for (let i = y * n + n - 2, end = y * n; i > end; i--) {
    let d = D[i], q; if (!d) continue;
    if ((q = D[i + 1] + 3) < d) d = q; if ((q = D[i + n] + 3) < d) d = q; if ((q = D[i + n + 1] + 4) < d) d = q; if ((q = D[i + n - 1] + 4) < d) d = q;
    D[i] = d;
  }
  return D;
}

const LEAST = { half: 2.9, area: 60, side: 5.8 }, MOST = { half: 10.5, area: 470, side: 30 };
/** Condominiums the map does not have: larger than a home, and in groups. */
const BLOCK = { least: { half: 4.6, area: 330, side: 9.5 }, most: { half: 13, area: 900, side: 40 } };

/** Greenness is kept in 250ths, evidence in 100ths. */
const G = 250, E = 100;
/**
 * What the picture says about the ground of a tile. site: see site.js; rgb, stride: the picture, SIDE x SIDE; no alpha: it has not come there, and the ground counts as lawn.
 * made: -E a lawn .. E something built, for every pixel, streets included. rough: how restless, in half grey levels. seen(i): is there a picture?
 */
export function readGround(site, rgb, stride) {
  const { n, solid, reach } = site, N = n * n, raw = array('raw', Int8Array, N), green = array('green', Int8Array, N), luma = array('luma', Uint8Array, N), mean = array('mean', Uint8Array, N), rough = array('rough', Uint8Array, N), made = array('made', Int8Array, N);
  for (let i = 0, o = 0; i < N; i++, o += stride) {
    const r = rgb[o], g = rgb[o + 1], b = rgb[o + 2], s = r + g + b;
    luma[i] = (77 * r + 150 * g + 29 * b) >> 8;
    raw[i] = s < 24 ? 0 : clamp(Math.round((G * (2 * g - r - b)) / s), -127, 127);
  }
  box(raw, green, n, 1);
  box(luma, mean, n, 2);
  // A thin line darker than what lies round it is the gap between two roofs.
  const gap = array('gap', Uint8Array, N);
  for (let i = 0; i < N; i++) { gap[i] = luma[i] < mean[i] - 15 ? 1 : 0; mean[i] = Math.min(255, 2 * Math.abs(luma[i] - mean[i])); }
  box(mean, rough, n, 3);
  // What a street and what a lawn look like here, today.
  const seen = stride === 4 ? (i) => rgb[i * 4 + 3] > 0 : () => true, grey = quantile(green, (i) => solid[i] === 1 && seen(i), 0.5) || 0, lawn = quantile(green, (i) => reach[i] < 60 && !solid[i] && seen(i), 0.72) || 25;
  const span = Math.max(0.03 * G, lawn - grey), cut = grey + 0.42 * span;
  for (let i = 0; i < N; i++) {
    const e = clamp((E * (cut - green[i])) / (0.3 * span), -E, E);
    made[i] = !seen(i) ? -E : luma[i] < 46 ? Math.min(e, 0) * 0.5 : e; // shade says nothing
  }
  return { rgb, stride, luma, rough, made, gap, seen, grey: grey / G, lawn: lawn / G };
}

/**
 * The roofs of homes. Returns [{ x, y, w, d, turn, sure, rough, warm, rgb: [r, g, b] }], surest first:
 * w metres along `turn`, d across it.
 */
export function findRoofs(site, ground) {
  const { n, cell, solid, reach, street } = site, { rgb, stride, luma, rough, made, gap } = ground;
  const built = array('built', Int8Array, n * n);
  for (let i = 0; i < n * n; i++) built[i] = solid[i] ? -E : gap[i] ? Math.min(made[i], -0.3 * E) : made[i];
  const smooth = box(built, array('smooth', Int8Array, n * n), n, 1), deep = distances((i) => smooth[i] < 0.15 * E, n, 'deep');
  // Seeds: the middles of what is wide enough for a house, widest first.
  const seeds = [], r = Math.max(2, Math.round(2.6 / cell)), least = (3 * LEAST.half) / cell, most = Math.min(254, (3 * MOST.half) / cell); // wider than that is a car park or a field
  for (let y = 12; y < n - 12; y++) for (let x = 12; x < n - 12; x++) {
    const i = y * n + x, v = deep[i];
    if (v < least || v > most || reach[i] > 66 || site.closed?.(x * cell, y * cell)) continue; // closed: an old quarter, filled lot by lot
    let top = true;
    for (let j = -r; top && j <= r; j++) for (let k = -r; k <= r; k++) { const q = deep[i + j * n + k]; if (q > v || (q === v && (j < 0 || (!j && k < 0)))) { top = false; break; } }
    if (top) seeds.push({ x, y, v });
  }
  seeds.sort((a, b) => b.v - a.v);
  const taken = array('taken', Uint8Array, n * n).fill(0), homes = [];
  for (const s of seeds) {
    if (taken[s.y * n + s.x]) continue;
    const h = grow(s, { n, cell, luma, smooth, built, street });
    if (!h) { each({ x: s.x * cell, y: s.y * cell, w: 5, d: 5, turn: 0 }, n, cell, 0, (i) => { taken[i] |= 2; }); continue; } // its neighbours would fail as well
    let hit = 0, all = 0; // not on ground another roof has
    each(h, n, cell, 0, (i) => { all++; hit += taken[i] & 1; });
    if (hit > 0.18 * all) continue;
    each(h, n, cell, 1, (i) => { taken[i] = 1; });
    let R = 0, G = 0, B = 0, N = 0, W = 0;
    each(h, n, cell, -1.2, (i) => { W += rough[i]; if (luma[i] > 40) { const o = i * stride; R += rgb[o]; G += rgb[o + 1]; B += rgb[o + 2]; } N++; });
    h.rough = W / Math.max(1, N);
    const S = R + G + B || 1; h.warm = (R - B) / S;
    h.rgb = [R / Math.max(1, N), G / Math.max(1, N), B / Math.max(1, N)];
    homes.push(h);
  }
  return joined(homes);
}

/**
 * Condominiums of four or six under one roof, beside private streets: findRoofs passes them over or finds a garage of them.
 * homes: what layOut() made of the roofs. Returns the blocks, rectangles like findRoofs'. Reads its arrays, so call it before the next tile's.
 */
export function findBlocks(site, ground, homes) {
  const { n, cell, reach, street, condos } = site, { luma, rough, gap, rgb, stride } = ground, built = array('built', Int8Array, n * n), smooth = array('smooth', Int8Array, n * n), deep = array('deep', Uint8Array, n * n), taken = array('taken', Uint8Array, n * n).fill(0);
  for (const h of homes) if (h.area > 170) each({ x: h.x, y: h.y, w: h.W, d: h.D, turn: Math.atan2(-h.fx, h.fy) }, n, cell, 1, (i) => { taken[i] = 1; });
  const seeds = [], step = 8, least = (3 * BLOCK.least.half) / cell, out = [], open = []; // the middle of what is widest, one in seven metres
  for (let y = 16; y < n - 16; y += step) for (let x = 16; x < n - 16; x += step) {
    let v = least, at = -1; for (let j = 0; j < step; j++) for (let k = 0; k < step; k++) { const i = (y + j) * n + x + k; if (deep[i] > v && deep[i] < 255 && !taken[i]) { v = deep[i]; at = i; } }
    if (at >= 0 && reach[at] < 60 && !site.closed?.(x * cell, y * cell) && condos(x * cell, y * cell)) seeds.push({ x: at % n, y: Math.floor(at / n), v });
  }
  seeds.sort((p, q) => q.v - p.v);
  /** Takes the ground of a rectangle if it is free and looks like a roof. Bare trees over leaves are brown and have no edges, a pond is dark, a concrete yard bright. */
  const stands = (h) => {
    let hit = 0, all = 0; each(h, n, cell, 0, (i) => { all++; hit += taken[i] & 1; }); if (hit > 0.1 * all) return false;
    let R = 0, G = 0, B = 0, N = 0, restless = 0, valley = 0, dark = 0, made = 0; each(h, n, cell, -1.2, (i) => { const o = i * stride; R += rgb[o]; G += rgb[o + 1]; B += rgb[o + 2]; N++; restless += rough[i]; valley += gap[i]; made += smooth[i]; dark += luma[i] < 60 ? 1 : 0; });
    const S = R + G + B || 1, light = S / N / 3, warm = (R - B) / S; if (dark > 0.15 * N || light < 80 || light > 156 || made < 0.3 * E * N) return false;
    if (warm > 0.045 && !(h.firm > 0.13 && h.sure > 0.6 && valley < 0.125 * N)) return false;
    Object.assign(h, { rough: restless / N, warm, rgb: [R / N, G / N, B / N], block: true }); return true;
  }, keep = (h) => { each(h, n, cell, 1, (i) => { taken[i] = 1; }); out.push(h); };
  for (const s of seeds) {
    if (taken[s.y * n + s.x]) continue;
    const h = grow(s, { n, cell, luma, smooth, built, street }, BLOCK);
    if (h && h.firm > 0.1 && stands(h)) keep(h); else { open.push(s); each({ x: s.x * cell, y: s.y * cell, w: 7, d: 7, turn: 0 }, n, cell, 0, (i) => { taken[i] |= 2; }); }
  }
  // They never stand alone. A place beside two of them that looks like a roof, but whose edges one cannot follow, carries the like of the nearest.
  const near = (h, m) => sure.filter((o) => o !== h && Math.hypot(o.x - h.x, o.y - h.y) < m), alike = (o, h) => Math.abs(o.rgb[0] - h.rgb[0]) < 30 && Math.abs(o.rgb[2] - h.rgb[2]) < 30, sure = out.slice().filter((h) => out.filter((o) => o !== h && Math.hypot(o.x - h.x, o.y - h.y) < 115 && alike(o, h)).length > 1);
  for (const s of open) {
    const p = { x: (s.x + 0.5) * cell, y: (s.y + 0.5) * cell }, kin = near(p, 85); if (kin.length < 2) continue;
    const o = kin.reduce((q, w) => (Math.hypot(w.x - p.x, w.y - p.y) < Math.hypot(q.x - p.x, q.y - p.y) ? w : q)), h = { ...p, w: o.w, d: o.d, turn: o.turn, sure: 0.5, firm: o.firm };
    if (stands(h) && alike(o, h)) { keep(h); sure.push(h); }
  }
  return sure;
}

/** A shaded valley may cut one roof in two: a small piece goes back to the roof it touches when both fill one rectangle. */
function joined(list) {
  const out = list.slice().sort((a, b) => b.w * b.d - a.w * a.d);
  for (let i = out.length - 1; i > 0; i--) {
    const s = out[i], own = s.w * s.d;
    if (own > 125) break;
    for (const b of out) {
      if (b === s || Math.abs(b.x - s.x) > 24 || Math.abs(b.y - s.y) > 24 || Math.abs(Math.sin(2 * (b.turn - s.turn))) > 0.3) continue;
      if (Math.abs(b.rgb[0] + b.rgb[1] + b.rgb[2] - s.rgb[0] - s.rgb[1] - s.rgb[2]) > 200) continue; // one slope in the sun, one in the shade
      const c = Math.cos(b.turn), t = Math.sin(b.turn), dx = s.x - b.x, dy = s.y - b.y, u = dx * c + dy * t, v = -dx * t + dy * c, flat = Math.abs(Math.cos(b.turn - s.turn)) > 0.7, hw = (flat ? s.w : s.d) / 2, hd = (flat ? s.d : s.w) / 2;
      const u0 = Math.min(-b.w / 2, u - hw), u1 = Math.max(b.w / 2, u + hw), v0 = Math.min(-b.d / 2, v - hd), v1 = Math.max(b.d / 2, v + hd), area = (u1 - u0) * (v1 - v0);
      if (area > 340 || area > (own + b.w * b.d) * 1.22) continue;
      const mu = (u0 + u1) / 2, mv = (v0 + v1) / 2;
      Object.assign(b, { x: b.x + mu * c - mv * t, y: b.y + mu * t + mv * c, w: u1 - u0, d: v1 - v0 });
      out.splice(i, 1);
      break;
    }
  }
  return out;
}

/** Calls f with every pixel of a rectangle grown by `pad` metres. */
export function each(h, n, cell, pad, f) {
  const c = Math.cos(h.turn), s = Math.sin(h.turn), a = h.w / 2 + pad, b = h.d / 2 + pad;
  for (let v = -b + cell / 2; v < b; v += cell) for (let u = -a + cell / 2, x = (h.x + u * c - v * s) / cell, y = (h.y + u * s + v * c) / cell; u < a; u += cell, x += c, y += s) if (x >= 0 && y >= 0 && x < n && y < n) f((y | 0) * n + (x | 0));
}

/** The direction the edges round a point run, four-fold (a gable has them along and across), and how firmly. */
function edges(X, Y, { n, cell, luma, smooth }) {
  let re = 0, im = 0, all = 0; const R = Math.round(8 / cell);
  for (let j = -R; j <= R; j++) for (let k = -R; k <= R; k++) {
    const x = X + k, y = Y + j, i = y * n + x;
    if (j * j + k * k > R * R || x < 1 || y < 1 || x >= n - 1 || y >= n - 1 || smooth[i] < 0) continue;
    const gx = luma[i + 1] - luma[i - 1], gy = luma[i + n] - luma[i - n], g = Math.sqrt(gx * gx + gy * gy);
    if (g < 6) continue;
    // cos and sin of four times the gradient's angle, without the angle
    const c = gx / g, s = gy / g, c2 = c * c - s * s, s2 = 2 * c * s;
    re += g * (c2 * c2 - s2 * s2); im += g * 2 * c2 * s2; all += g;
  }
  return { turn: Math.atan2(im, re) / 4, firm: all ? Math.hypot(re, im) / all : 0 };
}

function grow(seed, ctx, { least = LEAST, most = MOST } = {}) {
  const { n, cell, luma, built, smooth, street } = ctx, X = seed.x, Y = seed.y, { turn: own, firm } = edges(X, Y, ctx), face = street((X + 0.5) * cell, (Y + 0.5) * cell);
  if (!face) return null;
  // The street's direction where the roof does not clearly say otherwise.
  let off = own - face.turn; off -= Math.round(off / (Math.PI / 2)) * (Math.PI / 2);
  const turn = Math.abs(off) < 0.16 || firm < 0.12 ? face.turn : face.turn + off, c = Math.cos(turn), s = Math.sin(turn);
  // The roof's own brightness: a drive or a patio is brighter.
  const core = [];
  for (let j = -3; j <= 3; j++) for (let k = -3; k <= 3; k++) core.push(luma[(Y + j) * n + X + k]);
  core.sort((a, b) => a - b);
  const bright = core[Math.floor(core.length * 0.85)] + 38;
  let field = smooth;
  /** Mean evidence on a line: from (u, v), metres along and across from the seed, a pixel at a time in (du, dv), `long` metres. */
  const line = (u, v, dx, dy, long) => {
    let sum = 0, m = 0, x = X + 0.5 + (u * c - v * s) / cell, y = Y + 0.5 + (u * s + v * c) / cell;
    for (let at = cell / 2; at < long; at += cell, x += dx, y += dy, m++) {
      if (x < 0 || y < 0 || x >= n || y >= n) { sum -= E; continue; }
      const i = (y | 0) * n + (x | 0), e = field[i]; sum += e > 0 && luma[i] > bright ? e * 0.25 : e;
    }
    return sum / (m * E);
  };
  let a0 = -2.5, a1 = 2.5, b0 = -2.5, b1 = 2.5;
  const along = (u) => line(u, b0 + cell / 2, -s, c, b1 - b0), across = (v) => line(a0 + cell / 2, v, c, s, a1 - a0);
  // One line further out, unless it is yard, or the thin dark valley before the next roof.
  const goes = (f, at, way) => {
    if (f(at + way * cell / 2) < 0.34) return false;
    field = built;
    const v = f(at + way * cell / 2), valley = v < 0.45 && f(at + way * cell * 1.5) > v + 0.2 && f(at - way * cell * 1.5) > v + 0.2;
    field = smooth;
    return !valley;
  };
  for (let pass = 0, moved = true; moved && pass < 2 * most.side; pass++) {
    moved = false;
    if ((a1 - a0) * (b1 - b0) > 1.25 * most.area) return null;
    if (a1 - a0 < most.side && goes(along, a0, -1)) { a0 -= cell; moved = true; }
    if (a1 - a0 < most.side && goes(along, a1, 1)) { a1 += cell; moved = true; }
    if (b1 - b0 < most.side && goes(across, b0, -1)) { b0 -= cell; moved = true; }
    if (b1 - b0 < most.side && goes(across, b1, 1)) { b1 += cell; moved = true; }
    // Give back what turned out to be yard.
    if (a1 - a0 > 5 && along(a0 + cell / 2) < 0.05) a0 += cell;
    if (a1 - a0 > 5 && along(a1 - cell / 2) < 0.05) a1 -= cell;
    if (b1 - b0 > 5 && across(b0 + cell / 2) < 0.05) b0 += cell;
    if (b1 - b0 > 5 && across(b1 - cell / 2) < 0.05) b1 -= cell;
  }
  const w = a1 - a0, d = b1 - b0;
  if (w * d < least.area || w * d > most.area || Math.min(w, d) < least.side || Math.max(w, d) >= most.side) return null;
  let inside = 0, m = 0; for (let v = b0 + cell / 2; v < b1; v += cell) { inside += across(v); m++; }
  inside /= m;
  field = built;
  // Open on its sides: the emptiest line within three metres, for a neighbour may stand close.
  const gap = (f, at, way) => clamp((inside - Math.min(f(at + way * 0.5), f(at + way * 1.4), f(at + way * 2.3))) / 0.9);
  const open = [gap(along, a0, -1), gap(along, a1, 1), gap(across, b0, -1), gap(across, b1, 1)].sort((p, q) => q - p), sure = clamp(inside) * (open[0] + open[1] + open[2]) / 3;
  if (inside < 0.35 || sure < 0.3) return null;
  const u = (a0 + a1) / 2, v = (b0 + b1) / 2;
  return { x: (X + 0.5) * cell + u * c - v * s, y: (Y + 0.5) * cell + u * s + v * c, w, d, turn, sure, firm };
}
