/** What has to be true of every house of lib/fly/finish/doorstep/, whoever lives in it, proven and not thrown for: used by verify-doorstep.mjs and verify-doorstep-tile.mjs. All in whole millimetres, as the card gets them. */
import fs from 'node:fs';
import path from 'node:path';

export const ROOT = path.resolve(import.meta.dirname, '../..');
/** The library, or a copy of it with a fault in it (DOORSTEP_LIB). */
export const LIB = process.env.DOORSTEP_LIB ?? path.join(ROOT, 'lib/fly/finish/doorstep'), PUB = path.join(ROOT, 'public/finish/doorstep'), lib = (n) => import(`file:///${path.join(LIB, n).replaceAll('\\', '/')}`);
export const bytesOf = (f) => { const b = fs.readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };

/**
 * Is the skin closed? Every edge of a piece is run through once more, the other way, by a neighbour: then no look from outside gets in, from anywhere. Only where
 * a wall goes into the land it ends. -> the edges without a partner, [x, y, z, x, y, z] in m.
 */
export function open(faces, land = 0) {
  const at = new Map(), num = (q) => ((q[0] + 131072) * 262144 + q[2] + 131072) * 32768 + q[1] + 8192, edges = new Map();
  for (const f of faces) for (let i = 0; i < f.p.length; i++) { const a = f.p[i], b = f.p[(i + 1) % f.p.length], p = num(a), q = num(b); at.set(p, a); at.set(q, b); const back = edges.get(`${q},${p}`); if (back) { if (back === 1) edges.delete(`${q},${p}`); else edges.set(`${q},${p}`, back - 1); } else edges.set(`${p},${q}`, (edges.get(`${p},${q}`) ?? 0) + 1); }
  return [...edges.keys()].map((k) => k.split(',').map((v) => at.get(+v))).filter(([a, b]) => a[1] > land * 1000 + 1 || b[1] > land * 1000 + 1).map(([a, b]) => [...a, ...b].map((v) => v / 1000));
}

/** Pairs of triangles that lie in one plane, look one way and overlap: there the picture flickers. packed: what buildHouse returns; least: cm2 that count; skip: slots left out. -> [cm2, slot, slot, x, y, z, the way they look, their numbers], the largest first. */
export function twice(packed, least = 0.6, skip = []) {
  const { v, idx } = packed, u16 = new Uint16Array(v.buffer), bins = new Map(), out = [], LEAST = least * 100;
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 10, b = idx[i + 1] * 10, c = idx[i + 2] * 10, ux = v[b] - v[a], uy = v[b + 1] - v[a + 1], uz = v[b + 2] - v[a + 2], wx = v[c] - v[a], wy = v[c + 1] - v[a + 1], wz = v[c + 2] - v[a + 2], x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx, l = Math.hypot(x, y, z); if (l < 2 * LEAST) continue; const slot = u16[a + 3] & 31; if (skip.includes(slot)) continue;
    const n = [x / l, y / l, z / l], t = { p: [[v[a], v[a + 1], v[a + 2]], [v[b], v[b + 1], v[b + 2]], [v[c], v[c + 1], v[c + 2]]], n, d: n[0] * v[a] + n[1] * v[a + 1] + n[2] * v[a + 2], slot, i: i / 3 }, key = (Math.round(n[0] * 60) + 64) * 16384 + (Math.round(n[1] * 60) + 64) * 128 + Math.round(n[2] * 60) + 64, list = bins.get(key); if (list) list.push(t); else bins.set(key, [t]);
  }
  for (const list of bins.values()) { list.sort((p, q) => p.d - q.d); for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length && list[j].d - list[i].d < 1.5; j++) {
    const A = list[i], B = list[j]; if (A.n[0] * B.n[0] + A.n[1] * B.n[1] + A.n[2] * B.n[2] < 0.9999 || B.p.some((q) => Math.abs(A.n[0] * q[0] + A.n[1] * q[1] + A.n[2] * q[2] - A.d) > 0.45)) continue;
    let q = A.p; for (let k = 0; k < 3 && q.length > 2; k++) { const s = B.p[k], r = B.p[(k + 1) % 3], e = [r[0] - s[0], r[1] - s[1], r[2] - s[2]], m = [e[1] * B.n[2] - e[2] * B.n[1], e[2] * B.n[0] - e[0] * B.n[2], e[0] * B.n[1] - e[1] * B.n[0]], f = (w) => (w[0] - s[0]) * m[0] + (w[1] - s[1]) * m[1] + (w[2] - s[2]) * m[2], o = []; for (let t = 0; t < q.length; t++) { const g = q[t], h = q[(t + 1) % q.length], fg = f(g), fh = f(h); if (fg <= 0) o.push(g); if (fg * fh < 0) o.push(g.map((w, c) => w + ((h[c] - w) * fg) / (fg - fh))); } q = o; }
    if (q.length < 3) continue; let S = [0, 0, 0]; for (let k = 1; k < q.length - 1; k++) { const a = q[k].map((w, c) => w - q[0][c]), c = q[k + 1].map((w, t) => w - q[0][t]); S = [S[0] + a[1] * c[2] - a[2] * c[1], S[1] + a[2] * c[0] - a[0] * c[2], S[2] + a[0] * c[1] - a[1] * c[0]]; }
    const s = Math.hypot(...S) / 2, long = Math.max(...q.flatMap((a) => q.map((b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])))); if (s < LEAST || s < long * (A.slot === B.slot ? 5 : 1.05)) continue; // a seam of some millimetres in one stuff, where one board begins in the other or corners were put on a line; between two stuffs one of a millimetre, which is their rounding
    out.push([s / 100, A.slot, B.slot, ...q.reduce((a, w) => a.map((g, c) => g + w[c] / q.length / 1000), [0, 0, 0]), ...A.n, A.i, B.i]);
  } }
  return out.sort((a, b) => b[0] - a[0]);
}

/** Looks at a packed house: first(o, d, far, from) -> [distance, does it see the front, slot, triangle], millimetres. skip: slots one looks through (leaves). */
export function eyes(packed, skip = []) {
  const { v, idx } = packed, u16 = new Uint16Array(v.buffer), keep = []; for (let i = 0; i < idx.length; i += 3) if (!skip.includes(u16[idx[i] * 10 + 3] & 31)) keep.push(i);
  const n = keep.length, T = new Float64Array(n * 9), mid = new Float64Array(n * 3), ids = Int32Array.from(keep); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) for (let c = 0; c < 3; c++) { T[i * 9 + k * 3 + c] = v[idx[keep[i] + k] * 10 + c]; mid[i * 3 + c] += T[i * 9 + k * 3 + c] / 3; }
  const order = Int32Array.from({ length: n }, (_, i) => i), nodes = []; // lo, hi, from, to or children
  const build = (a, b) => { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = a; i < b; i++) for (let k = 0; k < 9; k++) { const w = T[order[i] * 9 + k], c = k % 3; if (w < lo[c]) lo[c] = w; if (w > hi[c]) hi[c] = w; } const me = nodes.length, node = { lo, hi, a, b, l: -1, r: -1 }; nodes.push(node); if (b - a > 6) { const s = hi.map((w, c) => w - lo[c]), c = s.indexOf(Math.max(...s)); order.subarray(a, b).sort((p, q) => mid[p * 3 + c] - mid[q * 3 + c]); const m = (a + b) >> 1; node.l = build(a, m); node.r = build(m, b); } return me; };
  if (n) build(0, n); const stack = new Int32Array(64);
  return (o, d, far = Infinity, from = 1e-3) => {
    let best = far, hit = -1, front = false, top = 0; const inv = d.map((w) => 1 / (w || 1e-12)); if (n) stack[top++] = 0;
    while (top) {
      const q = nodes[stack[--top]]; let a = 0, b = best; for (let c = 0; c < 3; c++) { const t0 = (q.lo[c] - o[c]) * inv[c], t1 = (q.hi[c] - o[c]) * inv[c]; a = Math.max(a, Math.min(t0, t1)); b = Math.min(b, Math.max(t0, t1)); } if (a > b) continue; if (q.l >= 0) { stack[top++] = q.l; stack[top++] = q.r; continue; }
      for (let i = q.a; i < q.b; i++) {
        const j = order[i] * 9, ax = T[j + 3] - T[j], ay = T[j + 4] - T[j + 1], az = T[j + 5] - T[j + 2], bx = T[j + 6] - T[j], by = T[j + 7] - T[j + 1], bz = T[j + 8] - T[j + 2], px = d[1] * bz - d[2] * by, py = d[2] * bx - d[0] * bz, pz = d[0] * by - d[1] * bx, det = ax * px + ay * py + az * pz; if (Math.abs(det) < 1e-9) continue;
        const sx = o[0] - T[j], sy = o[1] - T[j + 1], sz = o[2] - T[j + 2], u = (sx * px + sy * py + sz * pz) / det; if (u < 0 || u > 1) continue; const qx = sy * az - sz * ay, qy = sz * ax - sx * az, qz = sx * ay - sy * ax, w = (d[0] * qx + d[1] * qy + d[2] * qz) / det; if (w < 0 || u + w > 1) continue;
        const t = (bx * qx + by * qy + bz * qz) / det; if (t > from && t < best) { best = t; hit = order[i]; front = det > 0; }
      }
    }
    return hit < 0 ? null : [best, front, u16[idx[ids[hit]] * 10 + 3] & 31, ids[hit] / 3];
  };
}

const { buildHouse, frameOf } = await lib('house.js'), { readKit } = await lib('kit.js'), { SLOT } = await lib('slots.js'), { roofAt, wallOf } = await lib('shell.js');
export const kit = readKit(bytesOf(path.join(PUB, 'kit.bin'))), names = Object.keys(SLOT), SUN = [0.42, 0.42, 0.8].map((v) => v / Math.hypot(0.42, 0.42, 0.8));
/** What one must be able to say of no house whatever its sheet says: builds it at the levels asked for. like(x, z): how high its roofs lie over its floor as somebody else has it, or null. -> { faults: [[what, more]], triangles, ms, holes, house } */
export function trial(sheet, { levels = [0, 1, 2], like = null, at = [] } = {}) {
  const faults = [], fail = (what, more = '') => faults.push([what, more]), t0 = performance.now(), say = (p) => p.map((v) => v.toFixed(2)).join(' '); let frame, H;
  try { frame = frameOf(sheet); H = levels.map((level) => buildHouse(sheet, kit, { level, frame, sun: SUN })); } catch (e) { return { faults: [['it cannot be built', e.message.slice(0, 120)]], triangles: levels.map(() => 0), ms: 0, holes: [], house: null }; }
  const ms = (performance.now() - t0) / levels.length, things = sheet.things ?? [], inside = (s, p, grow = 0) => s.every((h) => h[0] * p[0] + h[1] * p[1] + h[2] * p[2] - h[3] < grow);
  H.forEach((h, i) => {
    const g = open(h.faces); if (g.length) fail('it is not closed', `level ${levels[i]}: ${g.length} at ${say(g[0].slice(0, 3))}`);
    const d = twice(h, 0.6, [SLOT.leaf, SLOT.leaf2]); if (d.length && d[0][0] >= 12) fail('two faces lie in one place', `level ${levels[i]}: ${d[0][0].toFixed(0)} cm2 ${names[d[0][1]]} on ${names[d[0][2]]} at ${say(d[0].slice(3, 6))}`);
  });
  for (const q of frame.holes) {
    const wall = wallOf(q.B, q.e), xs = wall.p.map((p) => p[0] * q.X[0] + p[2] * q.X[2]), x = q.O[0] * q.X[0] + q.O[2] * q.X[2], y = Math.max(...wall.p.map((p) => p[1])), name = `${q.B.id} ${q.e.name} ${q.x} ${q.y}`;
    if (x - q.w / 2 < Math.min(...xs) + 0.1 || x + q.w / 2 > Math.max(...xs) - 0.1 || q.y + q.h > y + 0.002) fail('a window over a corner', name);
    if (!q.inside && frame.bodies.some((b) => b !== q.B && b.solids.some((s) => [-0.4, 0, 0.4].some((u) => [0.06, 0.94].some((v) => inside(s, [q.O[0] + q.N[0] * 0.05 + q.X[0] * u * q.w, q.y + q.h * v, q.O[2] + q.N[2] * 0.05 + q.X[2] * u * q.w], -0.01)))))) fail('a window behind another body', name);
    if (frame.holes.some((o) => o !== q && o.B === q.B && o.e === q.e && !o.inside && !q.inside && Math.abs(o.x - q.x) < (o.w + q.w) / 2 + 0.1 && o.y < q.y + q.h + 0.05 && q.y < o.y + o.h + 0.05)) fail('two windows in one place', name);
  }
  // Its door, and the way to it: nothing as wide as a man stands in the last three metres.
  const door = frame.holes.find((q) => q.door && !q.door.startsWith('garage')); if (!door) fail('it has no door'); else {
    const stop = [...frame.solids.filter((s) => s.body < 90), ...H[0].bodies.filter((b) => !b.open).map((b) => b.block)];
    for (let z = door.O[2] + 0.4; z < door.O[2] + 3; z += 0.25) { const p = [door.O[0], sheet.floor + 1.1, z], out = !frame.holes.some((q) => q.niche && inside(q.solid, p)), post = things.find((t) => ['post', 'taper', 'round'].includes(t.part) && Math.hypot(t.at[0] - p[0], t.at[2] - p[2]) < 0.45), bush = things.find((t) => t.bush && Math.hypot(t.bush[0] - p[0], t.bush[1] - p[2]) < 0.4 + t.r); if (post || bush || (out && stop.some((s) => inside(s, p, 0.25)) && !frame.holes.some((q) => q.niche && inside(q.solid, [p[0], p[1], p[2] - 0.3])))) { fail('something stands before its door', `${post ? 'a post' : bush ? 'a bush' : 'a wall'} at ${say(p)}`); break; } }
  }
  // As high as somebody else has it: an edge may lie a foot beside his.
  if (like) { let off = 0, n = 0; const small = frame.bodies.filter((b) => /dormer|bay|porch/.test(b.id)), rest = frame.bodies.filter((b) => !small.includes(b)); for (const [x, z] of at) { const y = like(x, z); if (y === null || roofAt(small, x, z) > 0) continue; n++; if ([0, -0.3, 0.3].every((u) => [0, -0.3, 0.3].every((v) => Math.abs(roofAt(rest, x + u, z + v) - sheet.floor - y) > 0.25))) off++; } if (off > 0.1 * n) fail('another mass than its row', `${off} of ${n}`); }
  return { faults, triangles: H.map((h) => h.triangles), ms, holes: frame.holes, house: H[0] };
}
