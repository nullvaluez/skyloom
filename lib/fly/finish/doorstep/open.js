import { boundsOf } from './shade.js';

/**
 * What light a place on the house gets in the shade: how much of the sky it
 * sees, and what everything else round it sends on, lawn, floor, walls, roof:
 * of the sky's light, and of the sun's where the sun falls on it. Rays through
 * the house itself, laid out as columns a fifth of a metre wide, each with the
 * heights between which it is solid. What such a ray ends on has got its light
 * the same way, and so to and fro until nothing changes: under the eaves and
 * behind a column it is dim, and where the sun lies on a floor the ceiling
 * over it glows. Pure. The sun wanders a degree in four minutes: whoever draws
 * a house for longer has it built again.
 *
 *   const open = createOpen(...), a = open.ask(p, n), b = open.about(p, n); open.solve();   a.light, b.light
 */
const CELL = 0.22, FAR = 8, MANY = 40, SHUT = 110, FEW = 16, LEAST = 14, WIDE = 2, TURNS = 6; // how many ways one looks from a wall, from a wall in a porch, from a small part, from what all of them see; WIDE: the sun is asked once for so many cells
// Directions round a surface, spread as light falls on it: the same for all places, so that what differs is the place.
const fanOf = (n) => Float64Array.from(Array.from({ length: n }, (_, i) => { const a = i * 2.39996323, r = Math.sqrt((i + 0.5) / n); return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r)]; }).flat()), WALL = fanOf(MANY), PORCH = fanOf(SHUT), PART = fanOf(FEW), SPOT = fanOf(LEAST);
const SIDES = [[0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]], K = 5;

/**
 * solids: [{ s: planes, top, side, low }], what each is made of above, beside and below, as numbers into colours ([[r, g, b], ...], linear; 0 is the land round the house);
 * hollow: solids taken out again, such as the niche of a door. box: [x0, z0, x1, z1] round all. sun: the way to it in the house's frame, or null.
 */
export function createOpen(solids, colours, hollow, [x0, z0, x1, z1], sun = null) {
  const X = Math.ceil((x1 - x0) / CELL) + 1, Z = Math.ceil((z1 - z0) / CELL) + 1, cols = new Array(X * Z);
  const stretch = (s, x, z) => { let lo = -1, hi = 60; for (const h of s) { const r = h[3] - h[0] * x - h[2] * z; if (h[1] > 1e-6) hi = Math.min(hi, r / h[1]); else if (h[1] < -1e-6) lo = Math.max(lo, r / h[1]); else if (r < 0) return null; if (hi <= lo) return null; } return [lo, hi]; };
  const spot = (v, from, most) => Math.min(most, Math.max(0, Math.floor((v - from) / CELL))); let top = 0;
  for (const { s, top: t, side, low } of solids) { const b = boundsOf(s); if (b) for (let k = spot(b[0][2], z0, Z - 1), k1 = spot(b[1][2], z0, Z - 1); k <= k1; k++) for (let i = spot(b[0][0], x0, X - 1), i1 = spot(b[1][0], x0, X - 1); i <= i1; i++) { const r = stretch(s, x0 + (i + 0.5) * CELL, z0 + (k + 0.5) * CELL); if (r) (cols[k * X + i] ??= []).push([r[0], r[1], t, side, low]); } }
  // The columns one after the other, five numbers a stretch: from, to, what lies on top, at its sides, below it.
  const from = new Int32Array(X * Z + 1), all = [];
  for (let c = 0; c < X * Z; c++) {
    from[c] = all.length; if (!cols[c]) continue; const x = x0 + (c % X + 0.5) * CELL, z = z0 + (Math.floor(c / X) + 0.5) * CELL; let list = [];
    for (const r of cols[c].sort((a, b) => a[0] - b[0])) { const l = list[list.length - 1]; if (!l || r[0] > l[1] + 0.02) list.push(r); else if (r[1] > l[1]) { if (r[3] === l[3]) { l[1] = r[1]; l[2] = r[2]; } else list.push([l[1], ...r.slice(1)]); } } // a white column on a floor of stone stays white
    for (const s of hollow) { const r = stretch(s, x, z); if (r) list = list.flatMap(([a, b, t, side, low]) => (r[1] <= a || r[0] >= b ? [[a, b, t, side, low]] : [[a, r[0], side, side, low], [r[1], b, t, side, side]].filter(([u, v]) => v - u > 0.02))); }
    for (const r of list) { all.push(...r); top = Math.max(top, r[1]); }
  }
  from[X * Z] = all.length; const seg = Float64Array.from(all);

  /**
   * A ray through the columns, cell by cell; ox, oz from the corner of the box. -> what it ends on, a number into colours, or -1: nothing within reach. Then at[] is
   * where, and side which way that surface looks (SIDES). In a cell a ray comes in through its side, from above, or from below.
   */
  const at = new Float64Array(3); let side = 0;
  function cast(ox, oy, oz, dx, dy, dz, far) {
    let i = Math.floor(ox / CELL), j = Math.floor(oz / CELL), t = 0, came = -1; const si = dx < 0 ? -1 : 1, sj = dz < 0 ? -1 : 1, ti = Math.abs(CELL / (dx || 1e-9)), tj = Math.abs(CELL / (dz || 1e-9)); let ni = ((dx < 0 ? i : i + 1) * CELL - ox) / (dx || 1e-9), nj = ((dz < 0 ? j : j + 1) * CELL - oz) / (dz || 1e-9);
    while (t < far) {
      const next = Math.min(ni, nj, far), y = oy + dy * t, z = oy + dy * next; if (dy >= 0 ? y > top : y < 0) return -1; if ((i < 0 && si < 0) || (j < 0 && sj < 0) || (i >= X && si > 0) || (j >= Z && sj > 0)) return -1;
      if (i >= 0 && j >= 0 && i < X && j < Z) {
        let best = Infinity, what = -1, way = 0; for (let c = from[j * X + i], e = from[j * X + i + 1]; c < e; c += K) { const a = seg[c], b = seg[c + 1]; if (y > a && y < b) { if (came >= 0) { best = t; what = seg[c + 3]; way = came; } } else if (y >= b && z < b) { const s = (b - oy) / dy; if (s < best) { best = s; what = seg[c + 2]; way = 0; } } else if (y <= a && z > a) { const s = (a - oy) / dy; if (s < best) { best = s; what = seg[c + 4]; way = 1; } } }
        if (what >= 0) { at[0] = ox + dx * best; at[1] = oy + dy * best; at[2] = oz + dz * best; side = way; return what; }
      }
      t = next; if (ni < nj) { i += si; ni += ti; came = si > 0 ? 3 : 2; } else { j += sj; nj += tj; came = sj > 0 ? 5 : 4; }
    }
    return -1;
  }
  // ---- where the sun falls: asked once for every half metre
  const [lx, ly, lz] = sun ?? [0, -1, 0], M = Math.ceil(FAR / CELL / WIDE) * WIDE, AX = Math.ceil((X + 2 * M) / WIDE), AZ = Math.ceil((Z + 2 * M) / WIDE), AY = Math.ceil(top / (CELL * WIDE)) + 2, asked = new Int8Array(ly > 0.01 ? AX * AZ * AY : 0);
  function lit(px, py, pz) { // px, pz from the corner of the box
    const a = Math.floor((px / CELL + M) / WIDE), b = Math.floor((pz / CELL + M) / WIDE), c = Math.floor(py / (CELL * WIDE)); if (a < 0 || b < 0 || c < 0 || a >= AX || b >= AZ || c >= AY) return 1; const key = (c * AZ + b) * AX + a; if (asked[key]) return asked[key] - 1;
    const free = cast(px, py, pz, lx, ly, lz, 60) < 0 ? 1 : 0; asked[key] = free + 1; return free;
  }

  // ---- looking round
  const inside = (x, y, z) => { const i = Math.floor((x - x0) / CELL), j = Math.floor((z - z0) / CELL); if (i >= 0 && j >= 0 && i < X && j < Z) for (let c = from[j * X + i], e = from[j * X + i + 1]; c < e; c += K) if (y > seg[c] - 0.03 && y < seg[c + 1] + 0.01) return c; return -1; };
  /** Where a place begins to look, [how far before it, at what height]: a door in its recess looks out from before the wall, the top of a beam under the eave from below that. */
  function outOf(p, n) {
    for (const s of [0.05, 0.16, 0.27, 0.38]) if (inside(p[0] + n[0] * s, p[1] + n[1] * s, p[2] + n[2] * s) < 0) return [s, p[1] + (s > 0.06 ? n[1] * s : 0)];
    const c = inside(p[0] + n[0] * 0.05, p[1], p[2] + n[2] * 0.05); if (c < 0) return [0.05, p[1]]; const under = p[1] - seg[c], over = seg[c + 1] - p[1]; return [0.05, under <= over && under < 0.35 && seg[c] > 0.3 ? seg[c] - 0.08 : over < 0.35 ? seg[c + 1] + 0.03 : p[1]];
  }
  const C = Float64Array.from(colours.flat()), L = Float64Array.from(colours.map((c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2])), spots = [], places = [], byPlace = new Map(); let ends = new Int32Array(1 << 16), E = 0; // ends: two numbers for each look that ends on the house, the spot and what it is made of
  /** A spot: two feet of the house's surface, on one side. */
  const known = new Map(), spotOf = (px, py, pz, side) => { const w = CELL * 3, key = ((Math.floor(px / w) + 512) * 1024 + Math.floor(pz / w) + 512) * 512 + Math.floor(py / w) * 6 + side; let i = known.get(key); if (i === undefined) { known.set(key, (i = spots.length)); spots.push({ p: [px + x0, py, pz + z0], n: SIDES[side] }); } return i; };
  /** What a place sees at first hand: sky, its share; back, of the sky's light what the land sends on; r, g, b, of the sun's what comes back from where the sun falls; from, to: its looks in `ends`. */
  function look(p, n, fan) {
    const [nx, ny, nz] = n, [out, y0] = outOf(p, n), flat = Math.abs(ny) < 0.9, l = flat ? Math.hypot(nz, nx) : 1, tx = flat ? nz / l : 1, tz = flat ? -nx / l : 0, bx = ny * tz, by = nz * tx - nx * tz, bz = -ny * tx, ox = p[0] + nx * out - x0, oz = p[2] + nz * out - z0, m = 3 / fan.length, begin = E; let sky = 0, back = 0, r = 0, g = 0, b = 0;
    if (E + fan.length > ends.length) { const more = new Int32Array(ends.length * 2); more.set(ends); ends = more; }
    for (let f = 0; f < fan.length; f += 3) {
      const u = fan[f], v = fan[f + 1], w = fan[f + 2], dx = tx * u + bx * v + nx * w, dy = by * v + ny * w, dz = tz * u + bz * v + nz * w; let what = cast(ox, y0, oz, dx, dy, dz, FAR), hx, hy, hz, facing;
      if (what < 0) { if (dy >= 0) { sky += m; continue; } const s = y0 / -dy; what = 0; facing = ly; hx = ox + dx * s; hy = 0.1; hz = oz + dz * s; back += L[0] * 0.9 * m; } else { const q = SIDES[side]; facing = q[0] * lx + q[1] * ly + q[2] * lz; hx = at[0] + q[0] * 0.09; hy = at[1] + q[1] * 0.09; hz = at[2] + q[2] * 0.09; ends[E++] = spotOf(hx, hy, hz, side); ends[E++] = what; }
      if (facing > 0 && ly > 0.01 && lit(hx, hy, hz)) { r += C[what * 3] * facing * m; g += C[what * 3 + 1] * facing * m; b += C[what * 3 + 2] * facing * m; }
    }
    return { sky, back, r, g, b, from: begin, to: E, m, light: null };
  }
  const ask = (p, n, fan = WALL) => { let v = look(p, n, fan); if (fan === WALL && v.sky < 0.24) { E = v.from; v = look(p, n, PORCH); } places.push(v); return v; }; // where little sky is seen all depends on the little that is lit
  /** The same, asked once every six inches: for the small parts. */
  const about = (p, n) => { const k = (((Math.round(p[0] * 6.5) + 4096) * 8192 + Math.round(p[1] * 6.5) + 4096) * 8192 + Math.round(p[2] * 6.5) + 4096) * 125 + (Math.round(n[0] * 2) + 2) * 25 + (Math.round(n[1] * 2) + 2) * 5 + Math.round(n[2] * 2) + 2; let v = byPlace.get(k); if (!v) byPlace.set(k, (v = ask(p, n, PART))); return v; };
  /** Gives every place its light: [share of all the light round it that is sky; of the sky's light, what the rest sends on; of the sun's, red, green, blue], as shares of what falls on open ground, or straight on a wall. */
  function solve() {
    for (let i = 0; i < spots.length; i++) spots[i].v ??= look(spots[i].p, spots[i].n, SPOT); // a spot that is seen looks round as well, and may find others
    const S = new Float64Array(spots.length * 4), sum = (v) => { let k = v.back, { r, g, b } = v; for (let e = v.from; e < v.to; e += 2) { const q = ends[e] * 4, w = ends[e + 1]; k += L[w] * S[q] * v.m; r += C[w * 3] * S[q + 1] * v.m; g += C[w * 3 + 1] * S[q + 2] * v.m; b += C[w * 3 + 2] * S[q + 3] * v.m; } return [v.sky, k, r, g, b]; };
    for (let t = 0; t < TURNS; t++) for (let i = 0; i < spots.length; i++) { const v = sum(spots[i].v); S[i * 4] = v[0] + v[1]; S[i * 4 + 1] = v[2]; S[i * 4 + 2] = v[3]; S[i * 4 + 3] = v[4]; } // to and fro
    for (const v of places) v.light = sum(v);
  }
  return { ask, about, solve };
}
