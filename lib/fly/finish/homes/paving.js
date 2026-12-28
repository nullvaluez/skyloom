import { fillRings } from '../land/streets.js';
import { AIRPORT, HOUSE, PARK, WATER } from './site.js';
import { EDGE_M, EDGE_STEPS, PAVE, TAR } from './paving-kinds.js';
import { SIDE, distances } from './roofs.js';

/**
 * Where people park and deliver: the paved ground of a tile that is no street,
 * as the photograph shows it. The map knows the buildings and some of the
 * aisles, never the asphalt round them, and the bare photograph there is cars,
 * their shade and the shade of the buildings on some other day.
 *
 * What is grey and even grows together, what is thin or stands in a garden goes,
 * and the outline of the rest is drawn with straight edges. The canvas gets it as
 * a field of distances, so that an edge stays an edge at any size (plot-shader.js,
 * YARD). Worker side, pure. Metres from the site's corner, x east, y south.
 */
const LEAST_M2 = 170, CORE_M = 2.5, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

const pool = new Map();
/** Working arrays are used again for the next tile. */
const array = (name, Type, size) => { let a = pool.get(name); if (!a || a.length !== size) pool.set(name, a = new Type(size)); return a; };

/** Sums over (2r + 1)^2 cells of an Int16 field into dst (Int32), edges clamped. */
function sums(src, dst, n, r) {
  const col = new Int32Array(n);
  for (let y = -r; y <= r; y++) { const o = clamp(y, 0, n - 1) * n; for (let x = 0; x < n; x++) col[x] += src[o + x]; }
  for (let y = 0; y < n; y++) {
    let s = 0; for (let x = -r; x <= r; x++) s += col[clamp(x, 0, n - 1)];
    const o = y * n;
    for (let x = 0; x < n; x++) { dst[o + x] = s; s += col[x + r + 1 < n ? x + r + 1 : n - 1] - col[x - r > 0 ? x - r : 0]; }
    const a = Math.min(n - 1, y + r + 1) * n, b = Math.max(0, y - r) * n;
    for (let x = 0; x < n; x++) col[x] += src[a + x] - src[b + x];
  }
  return dst;
}

/** A band of `half` metres either side of a line. */
function band(mask, n, cell, a, b, half, value) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (-(b[1] - a[1]) / l) * half, ny = ((b[0] - a[0]) / l) * half, ex = ((b[0] - a[0]) / l) * half * 0.6, ey = ((b[1] - a[1]) / l) * half * 0.6;
  fillRings(mask, n, cell, [[[a[0] - ex + nx, a[1] - ey + ny], [b[0] + ex + nx, b[1] + ey + ny], [b[0] + ex - nx, b[1] + ey - ny], [a[0] - ex - nx, a[1] - ey - ny]]], value);
}

const ROAD = 1, HOME = 2, BUILT = 3, NEVER = 4;
/** What the map and the homes say of each cell: a street of its own, somebody's garden, a building, or ground of another kind. */
function claims(site, homes, rails, W, cell) {
  const over = array('claims', Uint8Array, W * W).fill(0), { chains, solid, n, heads } = site;
  for (const h of homes) { // a home with what is paved close round it
    const c = h.fy, s = -h.fx, a = h.W / 2 + 3.5, b = h.D / 2 + 3.5, at = (u, v) => [h.x + c * u + h.fx * v, h.y + s * u + h.fy * v], drive = Math.min(30, h.reach ?? 0);
    fillRings(over, W, cell, [[at(-a, -b), at(a, -b), at(a, b), at(-a, b)]], HOME);
    if (h.drive) { const u = h.drive.u, w = h.drive.wide / 2 + 1; fillRings(over, W, cell, [[at(u - w, 0), at(u + w, 0), at(u + w, h.D / 2 + drive), at(u - w, h.D / 2 + drive)]], HOME); }
  }
  for (const c of chains) if (c.cls !== 'service') for (let i = 1; i < c.pts.length; i++) band(over, W, cell, c.pts[i - 1], c.pts[i], (c.street?.wide ?? c.widthM) / 2 + 0.4, ROAD);
  for (const h of heads) if (h.r) { const r = h.r + 0.5; fillRings(over, W, cell, [Array.from({ length: 16 }, (_, i) => [h.p[0] + r * Math.cos(i * 0.3927), h.p[1] + r * Math.sin(i * 0.3927)])], ROAD); }
  for (const r of rails) for (let i = 1; i < r.length; i++) band(over, W, cell, r[i - 1], r[i], 5.5, NEVER);
  for (let j = 0; j < W; j++) for (let i = 0, q = 2 * j * n; i < W; i++, q += 2) { const s = solid[q]; if (s === WATER || s === PARK || s === AIRPORT) over[j * W + i] = NEVER; else if (s === HOUSE && over[j * W + i] !== HOME) over[j * W + i] = BUILT; }
  return over;
}

/** Closed outlines of f > 0, [x, y] in cells with the places between them kept: marching squares, inside on the right hand. */
function outlines(f, W) {
  const next = new Map(), key = (x, y, side) => (y * W + x) * 2 + side; // a crossing on the edge from cell (x, y) to its right (0) or lower (1) neighbour
  const point = (k) => { const side = k & 1, c = k >> 1, y = Math.floor(c / W), x = c - y * W, a = f[c], b = f[side ? c + W : c + 1], t = a / (a - b); return side ? [x + 0.5, y + 0.5 + t] : [x + 0.5 + t, y + 0.5]; };
  for (let y = 0; y < W - 1; y++) for (let x = 0, c = y * W; x < W - 1; x++, c++) {
    const k = (f[c] > 0 ? 1 : 0) | (f[c + 1] > 0 ? 2 : 0) | (f[c + W + 1] > 0 ? 4 : 0) | (f[c + W] > 0 ? 8 : 0); if (k === 0 || k === 15) continue;
    const T = key(x, y, 0), R = key(x + 1, y, 1), B = key(x, y + 1, 0), L = key(x, y, 1), go = (a, b) => next.set(a, b);
    if (k === 1) go(T, L); else if (k === 2) go(R, T); else if (k === 3) go(R, L); else if (k === 4) go(B, R); else if (k === 6) go(B, T); else if (k === 7) go(B, L); else if (k === 8) go(L, B); else if (k === 9) go(T, B); else if (k === 11) go(R, B); else if (k === 12) go(L, R); else if (k === 13) go(T, R); else if (k === 14) go(L, T);
    else if (k === 5) { go(T, R); go(B, L); } else { go(R, B); go(L, T); }
  }
  const out = [];
  while (next.size) { const first = next.keys().next().value, ring = []; for (let k = first; next.has(k);) { const n = next.get(k); next.delete(k); ring.push(point(k)); k = n; } if (ring.length > 7) out.push(ring); }
  return out;
}

const turnOf = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]), lengthOf = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
/** A closed line with as few corners as stay within `tol` of it. */
function simple(ring, tol) {
  let far = 0, most = 0; for (let i = 1; i < ring.length; i++) { const d = lengthOf(ring[0], ring[i]); if (d > most) { most = d; far = i; } }
  const part = (from, to) => { // corners after `from` up to and with `to`
    const a = ring[from], b = ring[to % ring.length], l = lengthOf(a, b) || 1; let at = -1, d = tol;
    for (let i = from + 1; i < to; i++) { const p = ring[i], e = Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l; if (e > d) { d = e; at = i; } }
    return at < 0 ? [b] : part(from, at).concat(part(at, to));
  };
  return part(0, far).concat(part(far, ring.length));
}
const areaOf = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return a / 2; };

/** The direction most of a ring's length runs in, four-fold. */
function mainTurn(ring) { let re = 0, im = 0; for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length], l = lengthOf(a, b), t = 4 * turnOf(a, b); if (l > 5) { re += l * Math.cos(t); im += l * Math.sin(t); } } return Math.atan2(im, re) / 4; }

/** Builders set out a yard with a line and a square: long edges that nearly run along or across the main direction do so, and meet in true corners. */
function squared(ring, turn) {
  const n = ring.length, edges = ring.map((a, i) => { const b = ring[(i + 1) % n], l = lengthOf(a, b); let t = turnOf(a, b); const off = t - turn, near = off - Math.round(off / (Math.PI / 2)) * (Math.PI / 2); if (l > 4 && Math.abs(near) < 0.2) t -= near; return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, c: Math.cos(t), s: Math.sin(t), firm: l > 4 }; });
  return ring.map((p, i) => {
    const a = edges[(i + n - 1) % n], b = edges[i], den = a.c * b.s - a.s * b.c;
    if (Math.abs(den) < 0.3) { if (!a.firm && !b.firm) return p; const e = a.firm ? a : b, u = (p[0] - e.x) * e.c + (p[1] - e.y) * e.s; return [e.x + u * e.c, e.y + u * e.s]; }
    const u = ((b.x - a.x) * b.s - (b.y - a.y) * b.c) / den, q = [a.x + u * a.c, a.y + u * a.s];
    return lengthOf(p, q) < 4.5 ? q : p;
  });
}

/** site: site.js after the streets are measured, ground: readGround, homes: { x y W D fx fy reach drive } in the site, rails: lines (m). woods: squares of 8 x 8 cells where the map has a wood, or null: bare branches over their own shade are as grey as asphalt. Returns its outlines, the lots between them and how light each is, or null where hardly anything is paved. */
export function findPaving(site, ground, homes, rails = [], woods = null) {
  const { n } = site, { rgb, stride, luma, made, seen } = ground, W = n >> 1, cell = site.cell * 2, pad = (n - SIDE) / 4, C = W * W;
  const over = claims(site, homes, rails, W, cell), e = array('evidence', Int16Array, C), w = array('weight', Int16Array, C), tone = array('tone', Uint8Array, C);
  for (let j = 0, o = 0; j < W; j++) for (let i = 0; i < W; i++, o++) {
    const q = 2 * j * n + 2 * i, k = over[o]; e[o] = w[o] = 0;
    if (k === NEVER || k === HOME || (woods && woods[(j >> 2) * (n >> 3) + (i >> 2)])) { e[o] = -100; w[o] = 100; continue; }
    if (k === ROAD || k === BUILT || !seen(q)) continue;
    const a = q * stride, b = (q + n + 1) * stride, r = rgb[a] + rgb[b], g = rgb[a + 1] + rgb[b + 1], v = rgb[a + 2] + rgb[b + 2], s = r + g + v + 1, light = (luma[q] + luma[q + n + 1]) >> 1, m = (made[q] + made[q + n + 1]) >> 1;
    tone[o] = light;
    // Soil, dead grass and bare trees are brown, asphalt and concrete are not. What lies in deep shade is known by its surroundings.
    const brown = clamp((r - v) / s / 0.03 - 1.25, 0, 1.7); w[o] = light < 44 ? 18 : 100; e[o] = Math.round((clamp(m * 1.6, -100, 100) - 100 * brown) * w[o] * 0.01);
  }
  // Mean evidence over five metres; where little is known there, over seventeen.
  const E1 = sums(e, array('E1', Int32Array, C), W, 1), W1 = sums(w, array('W1', Int32Array, C), W, 1), E4 = sums(e, array('E4', Int32Array, C), W, 4), W4 = sums(w, array('W4', Int32Array, C), W, 4), field = array('field', Float32Array, C);
  for (let o = 0; o < C; o++) { const near = Math.min(1, W1[o] / 500), v = (W1[o] ? E1[o] / W1[o] : 0) * near + (W4[o] ? E4[o] / W4[o] : 0) * (1 - near); field[o] = over[o] === NEVER || over[o] === HOME || over[o] === ROAD ? -0.5 : over[o] === BUILT ? 0.5 : v - 0.06; }
  // Paths and the fringes of streets are thinner than a car park.
  const inner = distances((o) => field[o] <= 0, W, 'inner'), core = (CORE_M / cell) * 3, wide = distances((o) => inner[o] >= core && inner[o] < 255, W, 'wide');
  const mark = array('mark', Int32Array, C).fill(0), lots = [], stack = [];
  for (let o = 0; o < C; o++) {
    if (mark[o] || field[o] <= 0 || wide[o] > core + 1 || over[o] === BUILT) continue;
    const id = lots.length + 1, lot = { id, cells: 0, hall: 0, light: 0, lit: 0, x0: W, y0: W, x1: 0, y1: 0 }; stack.push(o); mark[o] = id;
    while (stack.length) {
      const q = stack.pop(), x = q % W, y = (q - x) / W; if (x < 1 || y < 1 || x > W - 2 || y > W - 2) continue;
      if (over[q] === BUILT) { lot.hall++; } else { lot.cells++; if (tone[q] > 43) { lot.light += tone[q]; lot.lit++; } lot.x0 = Math.min(lot.x0, x); lot.x1 = Math.max(lot.x1, x); lot.y0 = Math.min(lot.y0, y); lot.y1 = Math.max(lot.y1, y); }
      for (const p of [q - 1, q + 1, q - W, q + W]) if (!mark[p] && field[p] > 0 && wide[p] <= core + 1 && !(over[q] === BUILT && over[p] !== BUILT)) { mark[p] = id; stack.push(p); } // into a building, never through it
    }
    lot.keep = lot.cells * cell * cell > (lot.hall > 3 ? LEAST_M2 : 4 * LEAST_M2) && lot.lit > 0.25 * lot.cells; lot.light /= Math.max(1, lot.lit); lots.push(lot);
  }
  if (!lots.some((l) => l.keep)) return null;
  for (let o = 0; o < C; o++) if (field[o] > 0 && !(mark[o] && lots[mark[o] - 1].keep)) field[o] = -0.2;
  for (let i = 0; i < W; i++) for (const o of [i, C - 1 - i, i * W, i * W + W - 1]) if (field[o] > 0) field[o] = -0.2;
  const rings = outlines(field, W).map((r) => simple(r.map((p) => [p[0] * cell, p[1] * cell]), 1.6)).filter((r) => r.length > 2 && Math.abs(areaOf(r)) > 14), outer = rings.filter((r) => areaOf(r) > 0).map((r) => ({ r, turn: mainTurn(r) }));
  const drawn = rings.map((r) => { const own = Math.abs(areaOf(r)) > 150 ? mainTurn(r) : (outer.find((q) => within(q.r, r[0])) ?? { turn: mainTurn(r) }).turn; return squared(r, own); });
  return { drawn, lots, mark, W, cell, pad };
}

function within(ring, [x, y]) { let inside = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i], b = ring[j]; if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside; } return inside; }

/** What the canvas gets of findPaving(): edge, PAVE x PAVE over the tile, how far inside the paving a place lies (EDGE_STEPS a metre, 128 on the edge), and tar, TAR x TAR, how light the lot is. T: the tile's side, metres. */
export function packPaving({ drawn, lots, mark, W, cell, pad }, T) {
  const n = PAVE, step = T / n, off = pad * cell, rings = drawn.map((r) => r.map(([x, y]) => [x - off, y - off])), inside = array('inside', Uint8Array, n * n).fill(0), far = array('far', Float32Array, n * n).fill(EDGE_M);
  fillRings(inside, n, step, rings, 1);
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [ax, ay] = r[j], [bx, by] = r[i], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1, at = (v) => clamp(Math.floor(v / step), 0, n - 1);
    for (let y = at(Math.min(ay, by) - EDGE_M), y1 = at(Math.max(ay, by) + EDGE_M); y <= y1; y++) for (let x = at(Math.min(ax, bx) - EDGE_M), x1 = at(Math.max(ax, bx) + EDGE_M); x <= x1; x++) {
      const px = (x + 0.5) * step - ax, py = (y + 0.5) * step - ay, t = clamp((px * dx + py * dy) / l2, 0, 1), d = Math.hypot(px - t * dx, py - t * dy); if (d < far[y * n + x]) far[y * n + x] = d;
    }
  }
  const edge = new Uint8Array(n * n), tar = new Uint8Array(TAR * TAR), up = n / TAR; for (let i = 0; i < edge.length; i++) edge[i] = clamp(Math.round(128 + (inside[i] ? 1 : -1) * far[i] * EDGE_STEPS), 0, 255);
  for (let j = 0; j < TAR; j++) for (let i = 0; i < TAR; i++) { const lot = lots[mark[(Math.floor((j + 0.5) * up) + pad) * W + Math.floor((i + 0.5) * up) + pad] - 1]; tar[j * TAR + i] = lot?.keep ? Math.round(lot.light) : 0; }
  for (const [first, by] of [[0, 1], [tar.length - 1, -1]]) for (let q = 0, i = first; q < tar.length; q++, i += by) tar[i] ||= tar[i - by] || tar[i - by * TAR] || 0; // a lot's tone reaches past its edge
  return { edge, tar };
}
