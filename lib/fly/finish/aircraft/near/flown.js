import { EDGE, TILES, WIDE, HIGH, chance } from './brush.js';
import { coatSheet, frameOf, letters } from './coat.js';
import { designOf } from './designs.js';

/**
 * The coat of an airliner one flies, in the channels of the heroes (hero-material.js): what panels, dirt and wear do to a
 * paint (1 is stored as half), how open it stands, gloss, bare metal and slopes; the paint itself is chosen in the shader,
 * and the two alpha channels say where its second and third colour lie. Runs in coat.worker.js and in node.
 */
const TAU = 2 * Math.PI, HALF = TILES['wing-up'][1], SOFT = 3; // texels from one colour to the other: the shader draws the edge sharp again

/** How open every texel stands: what the net's points know, drawn into the sheet. */
function openness({ uv, rig, index }, half) {
  const open = new Uint8Array(WIDE * HIGH).fill(236), X = (i) => (uv[i * 2] / 65535) * WIDE - 0.5, Y = (i) => (uv[i * 2 + 1] / 65535) * HIGH - 0.5;
  for (let f = 0; f < index.length; f += 3) {
    if (half != null && (uv[index[f] * 2 + 1] / 65535) * HIGH >= HALF !== (half === 1)) continue;
    const a = index[f], b = index[f + 1], c = index[f + 2], ax = X(a), ay = Y(a), bx = X(b), by = Y(b), cx = X(c), cy = Y(c), area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(area) < 1e-6) continue;
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(WIDE - 1, Math.ceil(Math.max(ax, bx, cx))), y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), y1 = Math.min(HIGH - 1, Math.ceil(Math.max(ay, by, cy)));
    if (x1 - x0 > 600 || y1 - y0 > 600) continue; // a triangle across a seam of the sheet
    const oa = rig[a * 4 + 2], ob = rig[b * 4 + 2], oc = rig[c * 4 + 2], e = -0.7 / Math.max(1, Math.sqrt(Math.abs(area)));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const v = ((bx - x) * (cy - y) - (cx - x) * (by - y)) / area, w = ((cx - x) * (ay - y) - (ax - x) * (cy - y)) / area, u = 1 - v - w;
      if (v < e || w < e || u < e) continue;
      open[y * WIDE + x] = Math.max(0, Math.min(255, oa * v + ob * w + oc * u));
    }
  }
  return open;
}

/**
 * What a function of distances says, for every texel of a tile: asked at every second one and drawn straight between, for a distance
 * bends only at corners. fn(x, v, i, j, out); each(texel, first, second, i).
 */
function field(T, fn, each) {
  const Q = 2, w = Math.ceil(T.w / Q) + 1, out = [0, 0]; let a = new Float32Array(w * 2), b = new Float32Array(w * 2);
  const ask = (row, j) => { for (let q = 0; q < w; q++) { const i = Math.min(q * Q, T.w - 1); fn(T.x(i), T.v(j), i, j, out); row[q * 2] = out[0]; row[q * 2 + 1] = out[1]; } };
  ask(b, 0);
  for (let j = 0; j < T.h; j += Q) {
    [a, b] = [b, a]; ask(b, Math.min(j + Q, T.h - 1));
    for (let r = 0; r < Q && j + r < T.h; r++) for (let q = 0, o = T.at(0, j + r), k = r / Q; q < w - 1; q++, o += Q) {
      const c = q * 2, p0 = a[c] + (b[c] - a[c]) * k, p1 = a[c + 1] + (b[c + 1] - a[c + 1]) * k; each(o, p0, p1, q * Q);
      if (q * Q + 1 < T.w) each(o + 1, (p0 + a[c + 2] + (b[c + 2] - a[c + 2]) * k) / 2, (p1 + a[c + 3] + (b[c + 3] - a[c + 3]) * k) / 2, q * Q + 1);
    }
  }
}

/** Where the second and the third colour of a paint lie. */
function masks(job, tiles) {
  const n = WIDE * HIGH, trim = new Uint8Array(n), accent = new Uint8Array(n), F = frameOf(job), hh = job.high / 2, { fin, zc } = job, tile = Object.fromEntries(tiles.map((t) => [t.name, t]));
  const D = designOf(job.design, { L: job.length, hh, nose: job.nose, tail: job.tail, wing: job.wing, zc, fin: { s: fin.z + zc, y: fin.y, high: fin.high, root: fin.root, tip: fin.tip, sweep: fin.sweep } });
  const draw = (name, fn, px) => { const T = tile[name]; if (T) field(T, fn, (t, p, q, i) => { const k = (typeof px === 'number' ? px : px[i]) / SOFT, a = 0.5 - p * k, b = 0.5 - q * k; trim[t] = a <= 0 ? 0 : a >= 1 ? 255 : a * 255; accent[t] = b <= 0 ? 0 : b >= 1 ? 255 : b * 255; }); };
  if (tile.hull) {
    const at = Array.from({ length: tile.hull.w }, (_, i) => { const s = tile.hull.x(i), b = F.back(s), m = F.mid(b); return { s, m, up: F.top(b) - m, down: m - F.bot(b) }; });
    draw('hull', (s, v, i, j, out) => { const q = at[i], co = -Math.cos(v * TAU); D.body(s, q.m + (co > 0 ? q.up : q.down) * co, out, v < 0.5 ? 1 : -1); }, Float32Array.from(at, (q) => Math.min(tile.hull.kx, tile.hull.ky(q.s))));
  }
  draw('belly', (s, v, i, j, out) => D.body(s, -0.66 * hh - 0.42 * hh * Math.cos(v * TAU), out, v < 0.5 ? 1 : -1), 50);
  for (const name of ['fin-left', 'fin-right']) draw(name, (u, v, i, j, out) => D.tail(fin.z + zc + fin.sweep * v * fin.high + u * (fin.root + (fin.tip - fin.root) * v), fin.y + v * fin.high, out), (tile[name]?.w ?? 0) / fin.root);
  for (const name of ['wing-up', 'wing-low']) draw(name, (x, v, i, j, out) => D.wing(x / job.semi, v, out, name === 'wing-up'), 60);
  for (const name of ['stab-up', 'stab-low']) draw(name, (x, v, i, j, out) => D.stab(x / job.stab.semi, v, out), 60);
  draw('nacelle', (s, v, i, j, out) => D.engine(s / job.engine.len, -Math.cos(v * TAU), out), 60);
  draw('pylon', (x, v, i, j, out) => D.pylon(x, v, out), 60);
  for (const name of ['tip-out', 'tip-in']) draw(name, (u, v, i, j, out) => D.tip(u, v, out, name === 'tip-in'), 60);
  // Its name and its number, in the lettering of the house.
  if (tile.hull) {
    const write = (text, s, y, cap, bold, role) => { for (const side of [1, -1]) letters(tile.hull, text, s, F.vOf(s, y, side), cap, bold, side, side, (t, k) => { const to = role ? accent : trim; to[t] = Math.max(to[t], k * 255); if (!role) accent[t] *= 1 - k; }); };
    if (D.title) { const { at: from, y, cap, role = 0 } = D.title, high = cap * hh; write('SKYLOOM', from * job.length + 2.9 * high, y * hh, high, high * 0.20, role); }
    if (D.reg && job.reg) { const { at: s, y, role = 0 } = D.reg; write(job.reg, s * job.length, y * hh, 0.30 * Math.min(1, hh / 1.9), 0.055, role); }
  }
  return { trim, accent };
}

/** The margin of a tile repeats its edge, or on a closed one the other side: brush.js does it for the paint, this for the rest. */
function close(T, lists) {
  for (const a of lists) for (let e = 1; e <= EDGE; e++) for (let i = 0; i < T.w; i++) { a[T.left + i + (T.top - e) * WIDE] = a[T.at(i, T.wrap ? T.h - e : 0)]; a[T.left + i + (T.top + T.h - 1 + e) * WIDE] = a[T.at(i, T.wrap ? e - 1 : T.h - 1)]; }
  if (T.left % WIDE) for (const a of lists) for (let j = -EDGE; j < T.h + EDGE; j++) { const row = (T.top + j) * WIDE + T.left; a.fill(a[row], row - EDGE, row); a.fill(a[row + T.w - 1], row + T.w, row + T.w + EDGE); }
}

/** job: near/job.js, with `design`, `reg` and `zc` of the flown one; mesh: { uv, rig, index } of its skin. half: 0 the upper half of the sheet, 1 the lower one, none: all of it. */
export function paintFlown(job, mesh, half) {
  const { sheet, tiles } = coatSheet(job, half), { trim, accent } = masks(job, tiles), open = openness(mesh, half), { col, gloss, metal, high } = sheet, rand = chance(5 + (half ?? 0));
  const from = half === 1 ? WIDE * HALF : 0, to = half === 0 ? WIDE * HALF : WIDE * HIGH, orm = new Uint8Array((to - from) * 4), nrm = new Uint8Array((to - from) * 2).fill(128);
  for (const T of tiles) close(T, [trim, accent, open]);
  for (let t = from, k = 0; t < to; t++, k += 4) { orm[k] = open[t]; orm[k + 1] = gloss[t]; orm[k + 2] = metal[t]; orm[k + 3] = accent[t]; col[t * 4 + 3] = trim[t]; }
  // A smooth hull has slopes far finer than a byte: what is lost is thrown in as noise, and the picture's own filters bring it back.
  for (const tile of tiles) {
    const kx = tile.kx / 2000, ky = Float32Array.from({ length: tile.w }, (_, i) => tile.ky(tile.x(i)) / 2000);
    for (let j = 0; j < tile.h; j++) for (let i = 0, t = tile.at(0, j), k = (t - from) * 2; i < tile.w; i++, t++, k += 2) {
      const x = -(high[t + 1] - high[t - 1]) * kx, y = -(high[t + WIDE] - high[t - WIDE]) * ky[i], l = 1 / Math.sqrt(1 + x * x + y * y);
      nrm[k] = Math.max(0, Math.min(255, 127.5 + 127.5 * x * l + rand())); nrm[k + 1] = Math.max(0, Math.min(255, 127.5 + 127.5 * y * l + rand()));
    }
  }
  const all = new Uint8Array(col.buffer); return { col: half == null ? all : all.slice(from * 4, to * 4), orm, nrm };
}
