import { HOUSE, plotsOf } from './plots.js';

/**
 * Houses where the map has the streets but not the houses, as in most of Cairo,
 * Riyadh or Zhengzhou: every block between the streets is filled the way that
 * city builds, as much and as high as the survey of built heights says. They join
 * the decoded tile as if the map had them, so everything that reads it agrees.
 *
 * grow (atlas/city-look.js): { type, ... }
 *   dense   houses wall to wall, rows back to back. wide, deep: metres of a lot
 *   villas  a house in the middle of a lot behind a wall. wide, deep
 *   slabs   rows of equal blocks that face the noon sun: walk-ups, then tall ones, then towers as the survey rises
 *   tiny    huts and small houses in crooked rows
 *   gross   the survey's height where it has none; times: built height a metre of the survey; floors [least, most]; storey
 *   minor   half the width of its small streets, metres
 *   apart   half the gap between one house and the next, metres; slum: a block larger than so many
 *           square metres that has no street of its own is a quarter nobody planned, and grows as `tiny`
 */
const unit = (a, b, c = 0) => { let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((b | 0) + 0x632be5ab, 0xc2b2ae35) ^ Math.imul((c | 0) + 0x1b873593, 0x27d4eb2f); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
const mix = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const area = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return a / 2; };
const within = (x, y, r) => { let hit = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[j][1] > y !== r[i][1] > y && x < ((r[i][0] - r[j][0]) * (y - r[j][1])) / (r[i][1] - r[j][1]) + r[j][0]) hit = !hit; return hit; };

/** The way a block lies: turned so that u runs along its fronts. `flat`: u is the direction nearer to east and west. */
function layOf(ring, flat) {
  const bins = new Float64Array(45); ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), a = ((Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI + 360) % 90; if (l > 5) { bins[Math.floor(a / 2) % 45] += l; bins[(Math.floor(a / 2) + 1) % 45] += l * 0.6; bins[(Math.floor(a / 2) + 44) % 45] += l * 0.6; } });
  let best = 0; for (let i = 1; i < 45; i++) if (bins[i] > bins[best]) best = i;
  let sum = 0, all = 1e-6; ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); let a = (((Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI + 360) % 90) - best * 2; if (a > 45) a -= 90; if (a < -45) a += 90; if (Math.abs(a) < 7 && l > 5) { sum += a * l; all += l; } });
  let turn = ((best * 2 + sum / all) * Math.PI) / 180; const at = (t) => { const c = Math.cos(t), s = Math.sin(t), uv = ring.map(([x, y]) => [x * c + y * s, y * c - x * s]); let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity; for (const [u, v] of uv) { u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); } return { c, s, uv, u0, u1, v0, v1, back: ([u, v]) => [u * c - v * s, u * s + v * c] }; };
  let lay = at(turn);
  if (flat ? Math.abs(lay.c) < Math.abs(lay.s) : lay.u1 - lay.u0 < lay.v1 - lay.v0) lay = at(turn + Math.PI / 2);
  return lay;
}
/** What of a ring lies between two lines each way. */
function cut(ring, u0, u1, v0, v1) {
  let r = ring;
  for (const [k, at, more] of [[0, u0, true], [0, u1, false], [1, v0, true], [1, v1, false]]) {
    const out = [], ok = (p) => (more ? p[k] >= at : p[k] <= at);
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[j], b = r[i], A = ok(a), B = ok(b); if (A !== B) { const t = (at - a[k]) / (b[k] - a[k]); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } if (B) out.push(b); }
    r = out; if (r.length < 3) return null;
  }
  r = r.filter((p, i) => { const q = r[(i + r.length - 1) % r.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.4; });
  return r.length > 2 ? r : null;
}
/** A row of a block, for the lots in it. */
const FAR = 1e7, rowOf = (ring, v0, v1) => cut(ring, -FAR, FAR, v0, v1);
const oblong = (u0, u1, v0, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];

const TYPES = {
  dense(plot, lay, g, gross, seed, add) {
    const D = lay.v1 - lay.v0, deep = mix(...(g.deep ?? [10.5, 14]), unit(seed, 1)), rows = Math.max(1, Math.round(D / deep)), each = D / rows;
    for (let r = 0; r < rows; r++) {
      const well = rows > 1 && unit(seed, r, 9) < 0.6 ? 0.9 + 0.8 * unit(seed, r, 10) : 0, v0 = lay.v0 + r * each + (r % 2 ? well : 0), v1 = lay.v0 + (r + 1) * each - (r % 2 ? 0 : r === rows - 1 ? 0 : well), side = (g.apart ?? 0) * 0.6, row = rowOf(lay.uv, v0 + side, v1 - side); if (!row) continue;
      for (let u = lay.u0, k = 0; u < lay.u1 - 2; k++) {
        let w = mix(...(g.wide ?? [9, 16]), unit(seed, r * 131 + k, 2)); if (lay.u1 - u - w < 6) w = lay.u1 - u;
        const b = g.apart ?? 0, lot = cut(row, u + b, u + w - b, -FAR, FAR), r1 = unit(seed, r * 131 + k, 3); u += w;
        if (!lot || r1 < (g.gaps ?? 0.05)) continue;
        const a = Math.abs(area(lot)); if (a < 32) continue;
        const [x, y] = lay.back([u - w / 2, (v0 + v1) / 2]), hG = gross(x, y); if (hG < 0.8) continue;
        const f = clamp(Math.round((hG * (g.times ?? 2.6)) / (g.storey ?? 3) + (unit(seed, r * 131 + k, 4) + unit(seed, r * 131 + k, 5) - 1) * (g.uneven ?? 3)), ...(g.floors ?? [2, 12]));
        add([lot], f * (g.storey ?? 3) + 0.6, seed ^ (r * 7919 + k * 104729));
      }
    }
  },
  tiny(plot, lay, g, gross, seed, add) {
    const deep = mix(6.4, 8.6, unit(seed, 1)), alley = 1.1, rows = Math.max(1, Math.floor((lay.v1 - lay.v0) / (deep + alley)));
    for (let r = 0; r < rows; r++) {
      const v0 = lay.v0 + ((lay.v1 - lay.v0) * r) / rows + 0.4, v1 = lay.v0 + ((lay.v1 - lay.v0) * (r + 1)) / rows - 0.5, row = rowOf(lay.uv, v0, v1); if (!row) continue;
      for (let u = lay.u0 + 0.5, k = 0; u < lay.u1 - 3; k++) {
        const w = mix(5.6, 9.4, unit(seed, r * 257 + k, 2)), lot = cut(row, u, u + w - (unit(seed, r * 257 + k, 6) < 0.3 ? 1 : 0.1), v0 + unit(seed, k, r) * 0.9, v1 - unit(seed, k, r + 50) * 0.9); u += w;
        if (!lot || Math.abs(area(lot)) < 12 || unit(seed, r * 257 + k, 3) < (g.gaps ?? 0.07)) continue;
        const [x, y] = lay.back([u - w / 2, (v0 + v1) / 2]); if (gross(x, y) < 0.7) continue;
        add([lot], [3.1, 3.4, 5.8, 6.2, 8.8][Math.floor(unit(seed, r * 257 + k, 4) ** 1.5 * 5)], seed ^ (r * 7919 + k * 104729));
      }
    }
  },
  villas(plot, lay, g, gross, seed, add) {
    const deep = mix(...(g.deep ?? [24, 30]), unit(seed, 1)), rows = Math.max(1, Math.round((lay.v1 - lay.v0) / deep)), each = (lay.v1 - lay.v0) / rows;
    for (let r = 0; r < rows; r++) {
      const n = Math.max(1, Math.round((lay.u1 - lay.u0) / mix(...(g.wide ?? [19, 26]), unit(seed, r, 2)))), w = (lay.u1 - lay.u0) / n;
      for (let k = 0; k < n; k++) {
        const u0 = lay.u0 + k * w, u1 = u0 + w, v0 = lay.v0 + r * each, v1 = v0 + each, d = (q) => unit(seed, r * 131 + k, q), [x, y] = lay.back([(u0 + u1) / 2, (v0 + v1) / 2]), hG = gross(x, y);
        if (hG < 1.2 || !within(x, y, plot.ring) || d(3) < (g.gaps ?? 0.07)) continue;
        const lot = cut(lay.uv, u0 + 0.05, u1 - 0.05, v0 + 0.05, v1 - 0.05); if (!lot || Math.abs(area(lot)) < 0.5 * w * each) continue;
        const inner = cut(lay.uv.length > 60 ? lot : lot, u0 + 0.4, u1 - 0.4, v0 + 0.4, v1 - 0.4); // the wall round the yard
        const a0 = u0 + mix(1.6, 4.4, d(4)), a1 = u1 - mix(1.6, 4, d(5)), b0 = v0 + (r % 2 ? 1.6 : mix(3, 6, d(6))), b1 = v1 - (r % 2 ? mix(3, 6, d(6)) : 1.6); let body = oblong(a0, a1, b0, b1);
        if (d(7) < 0.45) { const nu = (a1 - a0) * mix(0.3, 0.45, d(8)), nv = (b1 - b0) * mix(0.25, 0.4, d(9)); body = d(10) < 0.5 ? [[a0, b0], [a1 - nu, b0], [a1 - nu, b0 + nv], [a1, b0 + nv], [a1, b1], [a0, b1]] : [[a0, b0], [a1, b0], [a1, b1 - nv], [a0 + nu, b1 - nv], [a0 + nu, b1], [a0, b1]]; }
        if (a1 - a0 < 7 || b1 - b0 < 7 || body.some((p) => !within(...lay.back(p), plot.ring))) continue;
        const f = clamp(Math.round((hG * (g.times ?? 1.7)) / 3.7 + (d(11) - 0.5) * 0.9), ...(g.floors ?? [1, 3]));
        add([body], f * 3.7 + 0.9, seed ^ (r * 7919 + k * 104729));
        if (g.wall !== false && inner) add([lot, inner.slice().reverse()], 2.7 + 0.8 * d(12), seed ^ (r * 7919 + k * 104729 + 1), 'wall');
      }
    }
  },
  slabs(plot, lay, g, gross, seed, add) {
    const [cx, cy] = lay.back([(lay.u0 + lay.u1) / 2, (lay.v0 + lay.v1) / 2]), D = lay.v1 - lay.v0, big = plot.area > 6000; let mean = 0, n = 0;
    for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { const [x, y] = lay.back([mix(lay.u0, lay.u1, (i + 0.5) / 5), mix(lay.v0, lay.v1, (j + 0.5) / 5)]); if (within(x, y, plot.ring)) { mean += gross(x, y); n++; } } mean = n ? mean / n : gross(cx, cy);
    if (mean < 0.7) return;
    // One estate is built at one time: one plan, one height.
    const tall = mean > 8.2, half = !tall && mean > 5.8, S = tall ? { l: [30, 38], d: 16, f: [26, 34], gap: 22, pitch: 54, edge: 14 } : half ? { l: [36, 52], d: 14, f: [11, 18], gap: 13, pitch: 44, edge: 11 } : mean > 1.7 && big ? { l: [40, 64], d: 12.6, f: [5, 7], gap: 9, pitch: 31, edge: 8 } : { l: [10, 18], d: 9.5, f: [1, 3], gap: 2.5, pitch: 14, edge: 3 };
    const f = Math.round(mix(...S.f, unit(seed, 5))), rows = Math.max(1, Math.floor((D - 2 * S.edge - S.d) / S.pitch) + 1), pitch = rows > 1 ? (D - 2 * S.edge - S.d) / (rows - 1) : 0, l0 = mix(...S.l, unit(seed, 6));
    for (let r = 0; r < rows; r++) {
      const v = rows > 1 ? lay.v0 + S.edge + r * pitch : (lay.v0 + lay.v1 - S.d) / 2; let u = lay.u0 + S.edge + (tall && r % 2 ? (l0 + S.gap) / 2 : 0) + unit(seed, r, 7) * 3;
      for (let k = 0; u + S.l[0] < lay.u1 - S.edge + 3; k++) {
        const l = tall ? l0 : mix(l0 * 0.8, Math.min(S.l[1], l0 * 1.15), unit(seed, r * 17 + k, 8)), body = tall ? towerPlan(u, v, l, S.d, seed) : oblong(u, u + l, v, v + S.d), [x, y] = lay.back([u + l / 2, v + S.d / 2]); u += l + S.gap * mix(0.9, 1.3, unit(seed, r * 17 + k, 9));
        if (gross(x, y) < (tall ? 3 : 0.6) || body.some((p) => !within(...lay.back(p), plot.ring)) || unit(seed, r * 17 + k, 10) < (g.gaps ?? 0.06)) continue;
        add([body], (f + (tall && unit(seed, r * 17 + k, 11) < 0.15 ? -1 : 0)) * 2.95 + 1.2, seed ^ (r * 7919 + k * 104729), tall ? 'tower' : half ? 'tall' : 'walkup');
      }
    }
    if (big && unit(seed, 12) < 0.75) for (const v of [lay.v0 + 2.5, lay.v1 - 10.5]) if (unit(seed, 13, Math.round(v)) < 0.7) for (let u = lay.u0 + 12, k = 0; u + 26 < lay.u1 - 10; k++) { // shops along the street
      const l = mix(26, 52, unit(seed, k, 14)), body = oblong(u, u + l, v, v + 8); u += l + (unit(seed, k, 15) < 0.4 ? 9 : 0.02); if (body.every((p) => within(...lay.back(p), plot.ring))) add([body], unit(seed, k, 16) < 0.5 ? 4.4 : 7.6, seed ^ (k * 15485863 + Math.round(v)), 'shops');
    }
  },
};
/** A tower of flats: a broad slab with bays pushed out, the lifts behind. */
function towerPlan(u, v, l, d, seed) {
  const w = l / 5, o = 2.2, a = v + (unit(seed, 21) < 0.5 ? 0 : o);
  return [[u, v + o], [u + w, v + o], [u + w, v], [u + 2 * w, v], [u + 2 * w, a], [u + 3 * w, a], [u + 3 * w, v], [u + 4 * w, v], [u + 4 * w, v + o], [u + l, v + o], [u + l, v + d], [u + 3.2 * w, v + d], [u + 3.2 * w, v + d + 1.8], [u + 1.8 * w, v + d + 1.8], [u + 1.8 * w, v + d], [u, v + d]];
}

/**
 * Adds what is missing to the building layer of a decoded tile and answers how many houses it added.
 * lookAt(x, y): atlas facts for a point of the tile in metres; survey(x, y): gross built height there, or null.
 */
export function grow(vt, { m, seed0, lookAt, survey }) {
  const mid = (4096 * m) / 2, rule = [[mid, mid], [mid * 0.3, mid * 0.3], [mid * 1.7, mid * 0.3], [mid * 0.3, mid * 1.7], [mid * 1.7, mid * 1.7]].map(([x, y]) => lookAt(x, y)?.grow).find(Boolean); if (!rule) return 0;
  const base = vt.layers.building, had = base?.length ?? 0, extent = base?.extent ?? 4096, grown = [], { plots, solid } = plotsOf(vt, { m, widths: { minor: rule.minor ?? 3.6 } }), at = (v) => Math.round((v / m) * (extent / 4096));
  for (const plot of plots) {
    const [px, py] = plot.ring[0], g = lookAt(px, py)?.grow; if (!g) continue;
    // Here the map knows its houses. Where they stand wall to wall, a block it knows a few of is filled up round them.
    if (plot.mapped > (g.type === 'dense' ? 0.4 : 0.045)) continue;
    const seed = Math.imul(Math.round(px / 4) + seed0, 73856093) ^ Math.imul(Math.round(py / 4) + seed0 * 7, 19349663), gross = (x, y) => survey(x, y) ?? g.gross ?? 0, type = TYPES[g.slum && plot.area > g.slum ? 'tiny' : g.type]; if (!type) continue;
    if (plot.area > (g.most ?? 260000)) continue;
    const lay = layOf(plot.ring, g.type === 'slabs');
    const taken = plot.mapped > 0 ? (r) => { let sx = 0, sy = 0; const pts = r.map((p) => { const q = lay.back(p); sx += q[0]; sy += q[1]; return q; }); sx /= r.length; sy /= r.length; return solid(sx, sy) === HOUSE || pts.some(([x, y]) => solid(x + (sx - x) * 0.12, y + (sy - y) * 0.12) === HOUSE); } : null;
    type(plot, lay, g, gross, seed, (rings, h, id, part = g.type) => {
      if (taken?.(rings[0])) return; // a mapped house stands there
      const geometry = rings.map((r) => { const line = r.map((p) => { const [x, y] = lay.back(p); return { x: at(x), y: at(y) }; }); return line.concat({ ...line[0] }); }); // back at the corners of the tile's own lattice
      grown.push({ type: 3, id: (id >>> 1) + 1, extent, properties: { render_height: Math.round(h * 10) / 10, render_min_height: 0, grown: `grown-${part}` }, loadGeometry: () => geometry.map((r) => r.map((p) => ({ ...p }))) });
    });
  }
  if (grown.length) vt.layers.building = { version: 2, name: 'building', extent, length: had + grown.length, feature: (i) => (i < had ? base.feature(i) : grown[i - had]) };
  return grown.length;
}
