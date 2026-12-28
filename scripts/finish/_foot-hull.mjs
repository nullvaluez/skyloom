/** The player's aircraft as triangles, for the ways out of them and round them: the middle level of each model, body metres (x right, y up, z aft of flight.pos), wheels up. */
import { existsSync, readFileSync } from 'node:fs';
import { imp } from './_physics-world.mjs';

const { unpackHero } = await imp('finish/aircraft/unpack.js'), { heroSlug } = await imp('finish/aircraft/models.js');
const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
await MeshoptDecoder.ready;
const AWAY = /gear|wheel|door-|oleo|fan|whirl|neck|head|cabin|hook/;

/** only: a mesh of it (skin, hard, glass), or all. */
export function hullOf(id, level = 1, only = null) {
  const slug = heroSlug(id), at = new URL(`../../public/finish/aircraft/${slug}/${slug}`, import.meta.url).href;
  if (!existsSync(new URL(`${at}.glb`))) return null;
  const info = JSON.parse(readFileSync(new URL(`${at}.json`), 'utf8')), raw = readFileSync(new URL(`${at}.glb`));
  const read = unpackHero(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)), tris = [];
  for (const [name, m] of Object.entries(read)) {
    if (only && name !== only) continue;
    const { position: p, _rig: r } = m.attributes, l = m.levels[level] ?? m.levels[0];
    if (!l || !p) continue;
    const s = p.normalized ? info.unit / 32767 : info.unit;
    for (let i = l[0]; i < l[0] + l[1]; i += 3) {
      const part = r ? info.parts[r.array[m.index[i] * r.stride]] : null;
      if (part && (AWAY.test(part.name) || part.name === 'canopy')) continue;
      for (let q = 0; q < 3; q++) for (let j = 0; j < 3; j++) tris.push(p.array[m.index[i + q] * p.stride + j] * s);
    }
  }
  return new Float32Array(tris);
}
/** Half the width of the body at a station and height, 0 where there is none. */
export function halfWidth(a, z, y, dz = 0.25, dy = 0.25) { let w = 0; for (let i = 0; i < a.length; i += 3) if (Math.abs(a[i + 2] - z) < dz && Math.abs(a[i + 1] - y) < dy) w = Math.max(w, Math.abs(a[i])); return w; }

/** m from a point to the nearest triangle, `most` if that is farther. */
export function distance(a, x, y, z, most = 1e9) {
  let best = most * most;
  for (let i = 0; i < a.length; i += 9) {
    let far = 0;
    for (let j = 0, p = [x, y, z]; j < 3; j++) { const lo = Math.min(a[i + j], a[i + 3 + j], a[i + 6 + j]), hi = Math.max(a[i + j], a[i + 3 + j], a[i + 6 + j]), d = Math.max(lo - p[j], 0, p[j] - hi); far += d * d; if (far >= best) break; }
    if (far >= best) continue;
    const abx = a[i + 3] - a[i], aby = a[i + 4] - a[i + 1], abz = a[i + 5] - a[i + 2], acx = a[i + 6] - a[i], acy = a[i + 7] - a[i + 1], acz = a[i + 8] - a[i + 2], px = x - a[i], py = y - a[i + 1], pz = z - a[i + 2];
    const d1 = abx * px + aby * py + abz * pz, d2 = acx * px + acy * py + acz * pz;
    const bx = x - a[i + 3], by = y - a[i + 4], bz = z - a[i + 5], d3 = abx * bx + aby * by + abz * bz, d4 = acx * bx + acy * by + acz * bz;
    const cx = x - a[i + 6], cy = y - a[i + 7], cz = z - a[i + 8], d5 = abx * cx + aby * cy + abz * cz, d6 = acx * cx + acy * cy + acz * cz;
    const vc = d1 * d4 - d3 * d2, vb = d5 * d2 - d1 * d6, va = d3 * d6 - d5 * d4;
    let u, v;
    if (d1 <= 0 && d2 <= 0) { u = 0; v = 0; } else if (d3 >= 0 && d4 <= d3) { u = 1; v = 0; } else if (vc <= 0 && d1 >= 0 && d3 <= 0) { u = d1 / (d1 - d3); v = 0; } else if (d6 >= 0 && d5 <= d6) { u = 0; v = 1; } else if (vb <= 0 && d2 >= 0 && d6 <= 0) { u = 0; v = d2 / (d2 - d6); } else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { v = (d4 - d3) / (d4 - d3 + d5 - d6); u = 1 - v; } else { const n = 1 / (va + vb + vc); u = vb * n; v = vc * n; }
    const qx = px - abx * u - acx * v, qy = py - aby * u - acy * v, qz = pz - abz * u - acz * v, d = qx * qx + qy * qy + qz * qz;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

/** What of it stands between two heights, as few boxes [x0, z0, x1, z1] of whole cells, the right half only: the aircraft are mirrored. */
export function boxesOf(a, low, high, cell = 0.3) {
  const half = 120, solid = new Set(), key = (i, j) => j * 4096 + i;
  const p = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let t = 0; t < a.length; t += 9) {
    for (let q = 0; q < 3; q++) for (let j = 0; j < 3; j++) p[q][j] = a[t + q * 3 + j];
    if (Math.max(p[0][1], p[1][1], p[2][1]) < low || Math.min(p[0][1], p[1][1], p[2][1]) > high) continue;
    const long = Math.max(...[0, 1, 2].map((q) => Math.hypot(p[q][0] - p[(q + 1) % 3][0], p[q][1] - p[(q + 1) % 3][1], p[q][2] - p[(q + 1) % 3][2]))), n = Math.max(1, Math.ceil(long / (cell / 2)));
    for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) {
      const s = u / n, w = v / n, r = 1 - s - w, y = p[0][1] * r + p[1][1] * s + p[2][1] * w;
      if (y < low || y > high) continue;
      solid.add(key(Math.floor(Math.abs(p[0][0] * r + p[1][0] * s + p[2][0] * w) / cell), Math.floor((p[0][2] * r + p[1][2] * s + p[2][2] * w + half) / cell)));
    }
  }
  // The skin alone is hollow: whatever lies between the middle and the skin of the body is full.
  const rows = new Map();
  for (const k of solid) { const j = Math.floor(k / 4096), i = k % 4096; if (!rows.has(j)) rows.set(j, new Set()); rows.get(j).add(i); }
  for (const row of rows.values()) if (row.has(0) || row.has(1)) for (let i = 0; i < 12; i++) if (row.has(i)) for (let q = 0; q < i; q++) row.add(q);
  const boxes = [];
  for (;;) { // the largest box first, until what is left is crumbs
    let best = null;
    const js = [...rows.keys()].sort((x, y) => x - y);
    for (const j of js) for (const i of rows.get(j)) {
      let wide = 0;
      while (rows.get(j).has(i + wide)) wide++;
      for (let d = 0, w = wide; w > 0; d++) {
        const row = rows.get(j + d);
        if (!row) break;
        let n = 0; while (n < w && row.has(i + n)) n++;
        w = n;
        if (w && (!best || w * (d + 1) > best.size)) best = { size: w * (d + 1), i, j, w, d: d + 1 };
      }
    }
    if (!best || best.size < 3 || boxes.length >= 14) break;
    for (let d = 0; d < best.d; d++) for (let q = 0; q < best.w; q++) rows.get(best.j + d).delete(best.i + q);
    boxes.push([best.i * cell, best.j * cell - half, (best.i + best.w) * cell, (best.j + best.d) * cell - half].map((v) => +v.toFixed(1)));
  }
  return boxes;
}
