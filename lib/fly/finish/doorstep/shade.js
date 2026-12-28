import { SLOT } from './slots.js';
import { dot, faceOf, over } from './solid.js';

/**
 * What of a house throws shade on the house itself: its bodies, eaves, gutters,
 * beams and columns as convex solids, a few planes each. The shader sends a ray
 * to the sun through them (doorstep-glsl.js, dOwnSun): an eave's edge on a wall
 * is as sharp as it is in the sun and as soft as its distance makes it, where
 * the finest sun map has texels of five to nine centimetres. The maps are asked
 * only for what stands beyond the house, so none of its solids may be missing. Pure.
 *
 * A table of WIDE texels a line. First a line for each group of at most GROUP solids that lie together: the ball round them, then [its first line, how many].
 * Then a line for each solid: the ball round it (middle, radius and 64 x what it is made of, for the panes that mirror it: 32 x the slot of its top + that of its sides), then
 * its planes (a zero plane ends them). A ray asks the groups first: most of a house is nowhere near it.
 */
export const PLANES = 12, WIDE = PLANES + 1, GROUP = 6;
export const boxOf = ([x0, y0, z0, x1, y1, z1]) => [[1, 0, 0, x1], [-1, 0, 0, -x0], [0, 1, 0, y1], [0, -1, 0, -y0], [0, 0, 1, z1], [0, 0, -1, -z0]];
/** A solid without a box in it: convex pieces round the hole. */
export function hollowed(solid, hole) {
  const out = []; let rest = solid;
  for (const h of hole) { const n = [-h[0], -h[1], -h[2], -h[3]]; if (cornersOf([...rest, n]).length > 3) out.push([...rest, n]); rest = [...rest, h]; }
  return out;
}
const boxes = new WeakMap();
/** The box round a solid, [from, to]: asked for twice, reckoned once. null: nothing is left of it. */
export function boundsOf(solid) { let b = boxes.get(solid); if (b === undefined) { const c = cornersOf(solid); boxes.set(solid, (b = c.length < 4 ? null : [0, 1].map((e) => [0, 1, 2].map((k) => Math[e ? 'max' : 'min'](...c.map((p) => p[k])))))); } return b; }
export function cornersOf(solid) { const out = []; for (const h of solid) { const f = faceOf(h, solid); if (f) out.push(...f.p); } return out; }
/** Planes that bound nothing are left out. */
const lean = (solid) => solid.filter((h) => faceOf(h, solid));
/** A bar from a to b: half as wide as w and as high as h, its top at the line, standing out along n. */
export function bar(a, b, n, out0, out1, y0, y1) { const l = Math.hypot(b[0] - a[0], b[2] - a[2]), d = [(b[0] - a[0]) / l, 0, (b[2] - a[2]) / l], s = n[0] * a[0] + n[2] * a[2]; return [[...d, dot(d, b)], [-d[0], 0, -d[2], -dot(d, a)], [n[0], 0, n[2], s + out1], [-n[0], 0, -n[2], -s - out0], [0, 1, 0, a[1] + y1], [0, -1, 0, -a[1] - y0]]; }
/** A bush or a hedge (house.js), as a solid: its sides, its top, its shoulders. */
export function bushOf({ bush, hedge, r = 0.45, h = 0.9, foot = 0 }) {
  if (hedge) { const [x0, z0, x1, z1] = [Math.min(hedge[0], hedge[2]), Math.min(hedge[1], hedge[3]), Math.max(hedge[0], hedge[2]), Math.max(hedge[1], hedge[3])], s = Math.SQRT1_2, top = foot + h - 0.1; return [...boxOf([x0, foot, z0, x1, foot + h, z1]), [0, s, s, s * (z1 + top)], [0, s, -s, s * (top - z0)], [s, s, 0, s * (x1 + top)], [-s, s, 0, s * (top - x0)]]; }
  const [x, z] = bush, sides = Array.from({ length: 6 }, (_, i) => { const a = (i * Math.PI) / 3, n = [Math.cos(a), 0, Math.sin(a)]; return [...n, n[0] * x + n[2] * z + r * 0.95]; }), slope = Array.from({ length: 4 }, (_, i) => { const a = (i * Math.PI) / 2 + 0.4, n = [Math.cos(a) * 0.66, 0.75, Math.sin(a) * 0.66]; return [...n, n[0] * x + n[2] * z + 0.66 * r * 0.86 + 0.75 * (foot + h * 0.72)]; });
  return [...sides, ...slope, [0, 1, 0, foot + h * 0.98], [0, -1, 0, -foot]];
}
/** The columns of the kit, as solids. */
export const COLUMNS = {
  taper([x, y, z], W, H = 2.9) { const s = (H - 1.2 - 0.16), t = 0.06 / s, l = Math.hypot(1, t), side = (nx, nz) => [nx / l, t / l, nz / l, (nx * x + nz * z + 0.185 + t * (y + 1.195)) / l]; return [boxOf([x - 0.27, y, z - 0.27, x + 0.27, y + 1.0, z + 0.27]), boxOf([x - 0.315, y + 1.0, z - 0.315, x + 0.315, y + 1.07, z + 0.315]), [side(1, 0), side(-1, 0), side(0, 1), side(0, -1), [0, 1, 0, y + H], [0, -1, 0, -y - 1.07]], boxOf([x - 0.159, y + H - 0.07, z - 0.159, x + 0.159, y + H, z + 0.159])]; },
  post([x, y, z], W, H = 2.4) { return [boxOf([x - 0.13, y, z - 0.13, x + 0.13, y + 0.98, z + 0.13]), boxOf([x - 0.095, y + 0.98, z - 0.095, x + 0.095, y + H - 0.14, z + 0.095]), boxOf([x - 0.14, y + H - 0.14, z - 0.14, x + 0.14, y + H, z + 0.14])]; },
  round([x, y, z], W = 0.36, H = 4) { const r = W * 0.475, ring = Array.from({ length: 8 }, (_, i) => { const a = (i + 0.5) * Math.PI / 4, n = [Math.cos(a), 0, Math.sin(a)]; return [...n, n[0] * x + n[2] * z + r]; }), a = W * 0.62; return [[...ring, [0, 1, 0, y + H], [0, -1, 0, -y]], boxOf([x - W * 0.68, y, z - W * 0.68, x + W * 0.68, y + 0.085, z + W * 0.68]), boxOf([x - a, y + H - 0.07, z - a, x + a, y + H, z + a])]; },
};
/** solids: lists of planes -> { row: the table for the shader, lines, groups, count, box: round them all }. */
export function packShade(solids) {
  const list = [], box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const s of solids) {
    const planes = lean(s), c = cornersOf(planes); if (planes.length < 4 || planes.length > PLANES || c.length < 4) continue; const lo = [0, 1, 2].map((k) => Math.min(...c.map((p) => p[k]))), hi = [0, 1, 2].map((k) => Math.max(...c.map((p) => p[k]))), m = lo.map((v, k) => (v + hi[k]) / 2); for (let k = 0; k < 3; k++) { box[k] = Math.min(box[k], lo[k]); box[k + 3] = Math.max(box[k + 3], hi[k]); }
    list.push({ planes, slot: 32 * (s.top ?? s.slot ?? SLOT.trim) + (s.slot ?? SLOT.trim), lo, hi, m, r: Math.max(...c.map((p) => Math.hypot(p[0] - m[0], p[1] - m[1], p[2] - m[2]))) });
  }
  const groups = [], part = (l) => { // halves along the longest way, until a group is small
    if (l.length <= GROUP) { if (l.length) groups.push(l); return; } const lo = [0, 1, 2].map((k) => Math.min(...l.map((s) => s.m[k]))), hi = [0, 1, 2].map((k) => Math.max(...l.map((s) => s.m[k]))), w = hi.map((v, k) => v - lo[k]), k = w.indexOf(Math.max(...w)); l.sort((a, b) => a.m[k] - b.m[k]); const at = Math.ceil(l.length / 2 / GROUP) * GROUP; part(l.slice(0, at)); part(l.slice(at));
  };
  part(list); const lines = groups.length + list.length, row = new Float32Array(Math.max(1, lines) * WIDE * 4); let i = groups.length;
  groups.forEach((l, g) => {
    const lo = [0, 1, 2].map((k) => Math.min(...l.map((s) => s.lo[k]))), hi = [0, 1, 2].map((k) => Math.max(...l.map((s) => s.hi[k]))), m = lo.map((v, k) => (v + hi[k]) / 2); row.set([...m, Math.max(...l.map((s) => Math.hypot(s.m[0] - m[0], s.m[1] - m[1], s.m[2] - m[2]) + s.r)), i, l.length], g * WIDE * 4);
    for (const s of l) { row.set([...s.m, Math.min(63, s.r + 0.01) + 64 * s.slot], i * WIDE * 4); s.planes.forEach((h, k) => row.set(h, (i * WIDE + 1 + k) * 4)); i++; }
  });
  return { row, lines, groups: groups.length, count: list.length, box };
}
/** The pieces of a thin wall, each as thick as the wall: what is left of a tower's side between its arches. */
export function slabsOf(faces, thick) {
  return faces.map((f) => { const out = [[...f.n, dot(f.n, f.p[0])], [-f.n[0], -f.n[1], -f.n[2], -dot(f.n, f.p[0]) + thick]], n = f.p.length, m = [0, 1, 2].map((k) => f.p.reduce((s, q) => s + q[k], 0) / n); for (let i = 0; i < n; i++) { const a = f.p[i], b = f.p[(i + 1) % n], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], c = [d[1] * f.n[2] - d[2] * f.n[1], d[2] * f.n[0] - d[0] * f.n[2], d[0] * f.n[1] - d[1] * f.n[0]], l = Math.hypot(...c); if (l < 0.004) continue; const h = [c[0] / l, c[1] / l, c[2] / l, dot(c, a) / l]; out.push(over(h, m) > 0 ? h.map((v) => -v) : h); } return out; });
}
