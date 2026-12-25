import { hyp, inside, onRunway } from './layout.js';

/**
 * What the ground of an airport looks like at a scale of metres, as two small pictures over the same box as the edge
 * map: tone (r lamp light at night, g concrete or asphalt, b wear, a slab direction) and ground (the photo's own colour
 * beside the paving, for the mown strip). Concrete and asphalt, and runways of grass, are told apart by the photo.
 */
/** Light of a mast on the ground d metres from its foot: its lamps look outwards, so the ring round it is brighter than the foot. */
export const poolOf = (d) => (0.5 + 0.5 * Math.min(1, d / 18) ** 2) / (1 + (d / 30) ** 2) ** 1.9;
const clamp = (v) => Math.min(1, Math.max(0, v)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const luma = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

/**
 * Concrete or asphalt, as the photo has it: middle values of 15 m cells, calmed over 75 m, so that aircraft, paint and
 * shadows in it do not count, parted into two heaps where there are two. -> { at(x, z): how light, in stops, NaN off the
 * paving; cut: concrete is lighter than this; usual: [asphalt, concrete] }
 */
function paving(edge, photo) {
  const { x0, z0, step } = edge, C = 15, nx = Math.ceil((edge.nx * step) / C), nz = Math.ceil((edge.nz * step) / C), raw = new Float32Array(nx * nz).fill(NaN), light = new Float32Array(nx * nz).fill(NaN), middle = (v) => v.sort((a, b) => a - b)[v.length >> 1];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const seen = [];
    for (let q = 0; q < 9; q++) { const x = x0 + (i + ((q % 3) + 0.5) / 3) * C, z = z0 + (j + (Math.floor(q / 3) + 0.5) / 3) * C, c = edge.at(x, z) < -2.5 ? photo(x, z) : null; if (c) seen.push(luma(c)); }
    if (seen.length > 3) raw[j * nx + i] = middle(seen);
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    if (Number.isNaN(raw[j * nx + i])) continue;
    const v = [];
    for (let b = Math.max(0, j - 2); b <= Math.min(nz - 1, j + 2); b++) for (let a = Math.max(0, i - 2); a <= Math.min(nx - 1, i + 2); a++) if (!Number.isNaN(raw[b * nx + a])) v.push(raw[b * nx + a]);
    light[j * nx + i] = middle(v);
  }
  // The best parting (Otsu), on a scale of stops.
  const l = [...light].filter((v) => !Number.isNaN(v)).map((v) => Math.log2(Math.max(0.02, v))).sort((a, b) => a - b), sum = l.reduce((s, v) => s + v, 0);
  let best = -1, cut = -1.74, left = 0, gap = 0;
  for (let i = 1; i < l.length; i++) { left += l[i - 1]; const a = left / i, b = (sum - left) / (l.length - i), w = i * (l.length - i) * (b - a) ** 2; if (w > best) { best = w; cut = (l[i] + l[i - 1]) / 2; gap = b - a; } }
  // Concrete old and new lie half a stop apart, asphalt and concrete a whole one. One heap: which it is, by its own brightness.
  const one = gap < 0.85, whole = l[l.length >> 1] ?? -1; cut = one ? (whole > Math.log2(0.33) ? 0 : 9) : Math.min(0.46, Math.max(0.2, 2 ** cut));
  const middleOf = (keep) => { const v = l.filter(keep); return v[v.length >> 1] ?? whole; }, usual = [middleOf((v) => 2 ** v <= cut), middleOf((v) => 2 ** v > cut)];
  return { cut: Math.log2(Math.max(1e-3, cut)), usual, at: (x, z) => { const i = Math.floor((x - x0) / C), j = Math.floor((z - z0) / C); return i >= 0 && j >= 0 && i < nx && j < nz ? Math.log2(Math.max(0.02, light[j * nx + i])) : NaN; } };
}

/** photo(x, z): linear colour of the satellite picture at a local point, or null. masts: [[x, z]]. */
export function toneMaps(f, photo, masts) {
  const { edge, runways, aprons, taxi, stands = [] } = f, w = edge.nx * edge.step, h = edge.nz * edge.step, most = 1024;
  const step = Math.max(2, Math.max(w, h) / most), nx = Math.ceil(w / step), nz = Math.ceil(h / step), tone = new Uint8Array(nx * nz * 4);
  const gstep = Math.max(w, h) / 128, gx = Math.ceil(w / gstep), gz = Math.ceil(h / gstep), ground = new Uint8Array(gx * gz * 4);

  // Runways first: what are they made of?
  for (const r of runways) {
    const rows = [];
    for (let s = r.len * 0.12; s < r.len * 0.88; s += 25) for (const c of [-0.6, 0.6]) { const p = photo(...onRunway(r, s, c * r.half)); if (p) rows.push(p); }
    rows.sort((a, b) => luma(a) - luma(b));
    const p = rows[rows.length >> 1], green = p ? (p[1] * 2 - p[0] - p[2]) / (p[0] + p[1] + p[2]) : 0;
    r.concrete = p ? smooth(0.2, 0.5, luma(p)) : 0.3;
    r.grass = !!p && r.half < 24 && !r.lit && green > 0.09;
  }

  // The colour of the open ground, smoothed over a hundred metres so that no parked aircraft or puddle shows.
  const sum = new Float32Array(gx * gz * 4);
  for (let j = 0; j < gz * 4; j++) for (let i = 0; i < gx * 4; i++) {
    const x = edge.x0 + ((i + 0.5) * gstep) / 4, z = edge.z0 + ((j + 0.5) * gstep) / 4;
    if (edge.at(x, z) < 14) continue;
    const p = photo(x, z);
    const top = p && Math.max(...p);
    if (!p || luma(p) > 0.34 || top - Math.min(...p) < top * 0.24 || (p[2] > p[1] && p[2] > p[0])) continue; // roofs, roads, water
    for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const u = (i >> 2) + a, v = (j >> 2) + b; if (u < 0 || v < 0 || u >= gx || v >= gz) continue; const k = (v * gx + u) * 4, q = 1 / (1 + a * a + b * b); for (let c = 0; c < 3; c++) sum[k + c] += p[c] * q; sum[k + 3] += q; }
  }
  for (let k = 0; k < gx * gz; k++) { const q = sum[k * 4 + 3]; for (let c = 0; c < 3; c++) ground[k * 4 + c] = Math.round(255 * Math.sqrt(q ? sum[k * 4 + c] / q : [0.12, 0.115, 0.055][c])); ground[k * 4 + 3] = 128; }

  const stone = paving(edge, photo), angles = aprons.map((a) => slabAngle(a, f.cut)), light = new Float32Array(nx * nz);
  for (const [mx, mz] of masts) {
    const reach = 170, i0 = Math.max(0, Math.floor((mx - reach - edge.x0) / step)), i1 = Math.min(nx - 1, Math.ceil((mx + reach - edge.x0) / step)), j0 = Math.max(0, Math.floor((mz - reach - edge.z0) / step)), j1 = Math.min(nz - 1, Math.ceil((mz + reach - edge.z0) / step));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = hyp(edge.x0 + (i + 0.5) * step - mx, edge.z0 + (j + 0.5) * step - mz); light[j * nx + i] += poolOf(d) * smooth(reach, reach * 0.6, d); }
  }
  // One piece of paving is one thing, concrete or asphalt, as most of the photo has it: a whole apron, a whole taxiway. So the joint
  // between the two runs where the real one does, along an outline, and not round every shadow in the photo.
  let last = 0; const pieces = new Map(), of = new Array(nx * nz), vary = new Float32Array(gx * gz * 2);
  const apronAt = (x, z) => { const i = aprons.length && inside(aprons[last].rings, x, z) ? last : aprons.findIndex((q) => inside(q.rings, x, z)); if (i >= 0) last = i; return i; };
  const pieceAt = (x, z, i = apronAt(x, z)) => { const w = i < 0 && taxi.index.nearest(x, z, 40), name = i >= 0 ? i : w ? `way ${taxi.all[w[1]].ref}` : ''; let q = pieces.get(name); if (!q) pieces.set(name, (q = { yes: i >= 0 ? 0.5 : 0, all: 1 })); return q; };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = edge.x0 + (i + 0.5) * step, z = edge.z0 + (j + 0.5) * step, k = j * nx + i, d = edge.at(x, z);
    tone[k * 4] = Math.round(255 * Math.sqrt(clamp(light[k] / 1.6)));
    if (d > 12) continue;
    const a = apronAt(x, z), q = (of[k] = pieceAt(x, z, a)), v = stone.at(x, z);
    if (!Number.isNaN(v)) { q.all++; if (v > stone.cut) q.yes++; }
    tone[k * 4 + 3] = a >= 0 ? 1 + Math.round(253 * (angles[a] / (Math.PI / 2))) : 0;
  }
  const kind = (q) => Number(q.yes * 2 >= q.all);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, q = of[k];
    if (!q) continue;
    const x = edge.x0 + (i + 0.5) * step, z = edge.z0 + (j + 0.5) * step, is = kind(q), v = stone.at(x, z);
    let share = is;
    if ([k - 1, k + 1, k - nx, k + nx].some((n) => of[n] && kind(of[n]) !== is)) { share = 0; for (let n = 0; n < 16; n++) share += kind(pieceAt(x + (((n % 4) + 0.5) / 4 - 0.5) * step, z + ((Math.floor(n / 4) + 0.5) / 4 - 0.5) * step)) / 16; } // how much of this cell: the shader draws the line where half is reached
    tone[k * 4 + 1] = 25 + Math.round(205 * share);
    if (!Number.isNaN(v)) { const g = Math.min(gz - 1, Math.floor((z - edge.z0) / gstep)) * gx + Math.min(gx - 1, Math.floor((x - edge.x0) / gstep)); vary[g * 2] += Math.min(0.8, Math.max(-0.8, v - stone.usual[is])); vary[g * 2 + 1]++; }
  }
  for (let k = 0; k < gx * gz; k++) if (vary[k * 2 + 1]) ground[k * 4 + 3] = Math.round(128 + 128 * (vary[k * 2] / vary[k * 2 + 1])); // old and new concrete, a soft change over forty metres
  for (const s of stands) { // where aircraft stand, the concrete is dark with years of drips and feet
    const x = s.x - s.ux * s.length * 0.4, z = s.z - s.uz * s.length * 0.4, r = s.span * 0.46, n = Math.ceil(r / step), ci = Math.floor((x - edge.x0) / step), cj = Math.floor((z - edge.z0) / step);
    for (let b = -n; b <= n; b++) for (let a = -n; a <= n; a++) { const i = ci + a, j = cj + b; if (i < 0 || j < 0 || i >= nx || j >= nz) continue; const k = (j * nx + i) * 4 + 2; tone[k] = Math.min(255, tone[k] + 130 * smooth(1, 0.2, hyp(a, b) / n)); }
  }
  return { tone, nx, nz, step, ground, gx, gz, gstep };
}

/** The direction of an apron's longest side, 0 to a quarter turn. */
function slabAngle(a, cut) {
  let best = 0, angle = 0;
  for (const [i, p] of a.rings[0].entries()) { const q = a.rings[0][(i + 1) % a.rings[0].length], l = hyp(q[0] - p[0], q[1] - p[1]); if (l > best && !cut(...p, ...q)) { best = l; angle = Math.atan2(q[1] - p[1], q[0] - p[0]); } }
  return ((angle % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2);
}
