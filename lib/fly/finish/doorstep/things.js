import { greenery, solidOfGreen } from './green.js';
import { ears, sweep } from './mesh.js';
import { COLUMNS, bar, boxOf, bushOf, slabsOf } from './shade.js';
import { roofAt, tagged } from './shell.js';
import { SLOT } from './slots.js';
import { cross, unit } from './solid.js';

/**
 * What stands by itself on, before and beside a house: floors, steps, beams, arches, downpipes, chimneys, bushes, the parts of the kit. Each thing says
 * how it is drawn (thing), which solids are part of the house's skin (solidsOfThing), and which stand in the way of light and sun (inTheWay). Pure.
 *
 *   { box: [x0, y0, z0, x1, y1, z1], slot }                a plain body                { slab: [x0, z0, x1, z1], y, foot }     a step
 *   { pad: [[x, z], ...], y, foot, top, side }             a floor                     { stack: [x0, z0, x1, z1], y, slot }    a chimney, up to y
 *   { beam: [[x, y, z], ...], h }                          a beam                      { arcade: [[x, z], ...], y, top, rise } a beam cut to flat bows between its posts
 *   { spout: [x, y, z], wall, to }                         a downpipe                  { bush: [x, z], r, h } { hedge: [x0, z0, x1, z1], h }
 *   { green: kind, at: [x, z], r, h, foot }                a shrub, a grass, a small tree (green.js)
 *   { part, at: [x, y, z], W, H, turn }                    a part of the kit; with `roof: [x, z]` in place of `at` it stands on the roof there
 */
const UP = [0, 1, 0];
const padLine = (t) => { const p = t.pad ?? [[t.slab[0], t.slab[1]], [t.slab[0], t.slab[3]], [t.slab[2], t.slab[3]], [t.slab[2], t.slab[1]]], turn = p.reduce((a, q, i) => { const r = p[(i + 1) % p.length]; return a + q[0] * r[1] - r[0] * q[1]; }, 0); return turn > 0 ? p.slice().reverse() : p; }; // counter-clockwise from above
const flat = (p) => p.map(([x, z]) => [x, -z]); // as one sees it on a map, counter-clockwise from above
/** A floor as large as a room and no step. */
export const isFloor = (t) => !!t.pad || (!!t.slab && (t.slab[2] - t.slab[0]) * (t.slab[3] - t.slab[1]) > 4);
/** Floors and chimneys belong to the house's own skin: where they touch it neither shows. */
export function solidsOfThing(t) {
  if (t.stack) { const [x0, z0, x1, z1] = t.stack, s = { slot: SLOT[t.slot ?? 'stack'] }, b = boxOf([x0, t.foot ?? 0, z0, x1, t.y, z1]); return [tagged(b.map((h) => [h, h[1] < -0.5 ? null : s]))]; }
  if (!isFloor(t) || t.y < 0.1) return [];
  const p = padLine(t), side = { slot: SLOT[t.side ?? 'base'] }, top = { slot: SLOT[t.top ?? 'floor'], along: [0, 0, 1] };
  return ears(flat(p)).map((e) => tagged([...e.map((i, k) => { const a = p[i], b = p[e[(k + 1) % e.length]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / l, 0, (b[0] - a[0]) / l]; return [[...n, n[0] * a[0] + n[2] * a[1]], side]; }), [[0, 1, 0, t.y], top], [[0, -1, 0, -(t.foot ?? 0)]]]));
}
/** What it keeps from the light round it, as [planes, slot of its top, of its sides, what it is to the eye in a pane]. */
export function inTheWay(t) {
  const out = [], put = (s, top, side = top) => out.push([s, top, side]);
  if (t.stack) put(solidsOfThing(t)[0], t.slot ?? 'stack');
  if (t.slab && !isFloor(t) && t.y > 0.1) put(boxOf([t.slab[0], t.foot ?? 0, t.slab[1], t.slab[2], t.y, t.slab[3]]), t.top ?? 'floor', t.side ?? 'base');
  if (isFloor(t) && t.y > 0.1) for (const s of solidsOfThing(t)) put(s, t.top ?? 'floor', t.side ?? 'base');
  if (t.box && !t.thin) put(boxOf(t.box), t.slot ?? 'trim');
  if (t.arcade) for (const s of arcadeOf(t)) put(s, t.slot ?? 'trim');
  if (t.beam) for (const s of beamOf(t)) put(s, t.slot ?? 'trim');
  if (t.part && COLUMNS[t.part]) for (const s of COLUMNS[t.part](t.at, t.W, t.H)) put(s, 'trim');
  if (t.bush || t.hedge) put(bushOf(t), t.slot ?? 'leaf'); if (t.green) { const s = solidOfGreen(t); if (s) put(s, t.slot ?? 'leaf'); }
  return out;
}
const beamOf = (t) => t.beam.slice(1).map((b, i) => { const a = t.beam[i], l = Math.hypot(b[0] - a[0], b[2] - a[2]); return bar(a, b, [-(b[2] - a[2]) / l, 0, (b[0] - a[0]) / l], -0.1, 0.1, 0, t.h ?? 0.3); });
const arcadeOf = (t) => { const T = t.t ?? 0.24; return bows(t.arcade, t.y, t.rise ?? 0.32, t.w ?? 0.26, 5).flatMap(({ a, d, n, l, arc, ends }) => { const N = [n[0], 0, n[1]], at = ([u, v]) => [a[0] + d[0] * u + n[0] * T / 2, v, a[1] + d[1] * u + n[1] * T / 2], line = [[ends[0] * T / 2, t.y], ...arc, [l + ends[1] * T / 2, t.y]]; return slabsOf(line.slice(0, -1).map((q, i) => [q, line[i + 1]]).filter(([q, r]) => r[0] - q[0] > 0.02).map(([q, r]) => ({ n: N, p: [at(q), at(r), at([r[0], t.top]), at([q[0], t.top])] })), T); }); };

/** A beam on posts, cut to a flat bow between each two of them. arcade: the middles of the posts, counter-clockwise from above; y: where the bows spring, top; rise; w: width of a post; t: thickness of the beam. */
function arcade(M, t) {
  const { arcade: P, y, top, rise = 0.32, w = 0.26, t: T = 0.24 } = t, s = SLOT[t.slot ?? 'trim'];
  for (const { a, d, n, l, arc, ends } of bows(P, y, rise, w)) {
    const at = (u, v, z) => [a[0] + d[0] * u + n[0] * z, v, a[1] + d[1] * u + n[1] * z], N3 = [n[0], 0, n[1]], lines = [1, -1].map((z) => [[ends[0] * z * T / 2, y], ...arc, [l + ends[1] * z * T / 2, y]]);
    for (const z of [1, -1]) for (let i = 0, line = lines[z > 0 ? 0 : 1]; i < line.length - 1; i++) { const [u0, v0] = line[i], [u1, v1] = line[i + 1]; if (u1 - u0 < 1e-4) continue; const q = [at(u0, v0, z * T / 2), at(u1, v1, z * T / 2), at(u1, top, z * T / 2), at(u0, top, z * T / 2)], m = N3.map((v) => v * z), k = q.map((p) => M.corner(p, m, s)); if (z > 0) { M.tri(k[0], k[1], k[2]); M.tri(k[0], k[2], k[3]); } else { M.tri(k[0], k[2], k[1]); M.tri(k[0], k[3], k[2]); } }
    const a0 = arc[0][0], a1 = arc[arc.length - 1][0], e0 = (ends[0] * T) / 2, e1 = (ends[1] * T) / 2; M.quad(at(-e0, y, -T / 2), at(a0, y, -T / 2), at(a0, y, T / 2), at(e0, y, T / 2), s); M.quad(at(a1, y, -T / 2), at(l - e1, y, -T / 2), at(l + e1, y, T / 2), at(a1, y, T / 2), s); // over a post
    const R = arc.R, under = arc.map(([u, v]) => { const m = [(l / 2 - u) / R, (arc.cy - v) / R]; return [-T / 2, T / 2].map((z) => M.corner(at(u, v, z), [d[0] * m[0], m[1], d[1] * m[0]], s)); }); for (let i = 0; i < under.length - 1; i++) { M.tri(under[i][0], under[i + 1][0], under[i + 1][1]); M.tri(under[i][0], under[i + 1][1], under[i][1]); }
    for (const z of [1, -1]) sweep(M, (z > 0 ? arc.slice().reverse() : arc).map(([u, v]) => at(u, v, z * T / 2)), N3.map((v) => v * z), [[0, 0.055], [0.012, 0.055], [0.012, 0], [0, 0]], s, { caps: [false, false] }); // a flat band along the bow
  }
}
/** Each bay of an arcade: its start, its way, outwards, its length, its bow; ends: how much longer it is at each end, a metre outwards, where it goes round a corner. */
export function bows(P, y, rise, w, n = 14) {
  const way = (i) => { const a = P[i], b = P[i + 1]; if (!a || !b) return null; const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }, more = (d, o) => { if (!o) return 0; const n = [-d[1], d[0]], m = [-o[1], o[0]]; return (m[0] * d[0] + m[1] * d[1]) / (1 + n[0] * m[0] + n[1] * m[1]); };
  return P.slice(0, -1).map((a, i) => { const b = P[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], half = l / 2 - w / 2, r = Math.min(rise, half * 0.8), R = (half * half + r * r) / (2 * r), cy = y + r - R, e = Math.asin(half / R), arc = Array.from({ length: n + 1 }, (_, k) => { const q = -e + (2 * e * k) / n; return [l / 2 + R * Math.sin(q), cy + R * Math.cos(q)]; }); return { a, d, n: [-d[1], d[0]], l, arc: Object.assign(arc, { R, cy }), ends: [more(d, way(i - 1)), more(d, way(i + 1))] }; });
}
/**
 * A clipped bush or a hedge: a body that stands on its bed and is never quite even, and over it skins of which the shader leaves only the
 * leaves that reach so far out (stuff `leaf`, byte b), so its edge is leaves and not a line. bush: [x, z], r, h; hedge: [x0, z0, x1, z1], h;
 * wild: how uneven it grows; foot: the height of its bed; gold: 0..1, how far its leaves have turned.
 */
const ROUND = [[0.24, 0], [0.05, 0.17], [0, 0.4], [0.09, 0.66], [0.3, 0.87], [0.62, 0.975], [1, 1]], SQUARE = [[0.07, 0], [0, 0.2], [0.01, 0.55], [0.07, 0.86], [0.24, 0.97], [0.62, 1], [1, 1.005]], SKINS = [[0, 0], [0.4, 0.40], [1, 0.68]];
function bush(M, t) {
  const s = SLOT[t.slot ?? 'leaf'], box = t.hedge, mid = box ? [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2] : t.bush, high = t.h ?? 0.9, a = box ? Math.abs(box[2] - box[0]) / 2 : t.r ?? 0.45, b = box ? Math.abs(box[3] - box[1]) / 2 : t.r ?? 0.45, least = Math.min(a, b), rc = box ? least * 0.5 : least, side = [box ? SQUARE : ROUND].map((p) => (M.level ? p.filter((_, i) => i !== 1 && (M.level === 1 || i !== 3)) : p))[0], wild = t.wild ?? 0.05, foot = t.foot ?? 0, seed = mid[0] * 3.7 + mid[1] * 5.1, id = Math.abs(Math.round(seed * 97)) % 1023;
  // Its outline, a rectangle with round corners, in even steps; every ring is the same outline drawn in.
  const quarter = [(a - rc) * 2, (Math.PI / 2) * rc, (b - rc) * 2, (Math.PI / 2) * rc], round = 2 * quarter.reduce((p, q) => p + q, 0), U = Math.max([14, 10, 7][M.level], Math.round(round / [0.3, 0.5, 0.9][M.level])), line = Array.from({ length: U }, (_, i) => {
    let d = (i / U) * round; const half = d >= round / 2 ? -1 : 1; if (half < 0) d -= round / 2; let p;
    if (d < quarter[0]) p = [d - (a - rc), b]; else if ((d -= quarter[0]) < quarter[1]) p = [a - rc + rc * Math.sin(d / rc), b - rc + rc * Math.cos(d / rc)]; else if ((d -= quarter[1]) < quarter[2]) p = [a, b - rc - d]; else { d -= quarter[2]; p = [a - rc + rc * Math.cos(d / rc), -(b - rc) - rc * Math.sin(d / rc)]; }
    return [p[0] * half, p[1] * half];
  });
  const lump = (x, y, z) => Math.sin(x * 8.3 + seed) * Math.sin(z * 7.4 + seed * 2 + y * 3) + 0.6 * Math.sin(x * 17 + y * 11 + seed) * Math.sin(z * 15 - y * 13 + 1), at = (i, k) => { const [p, q] = line[((i % U) + U) % U], [inset, y] = side[k], d = inset * least, x = p * (a - d) / a, z = q * (b - d) / b, w = wild * lump(mid[0] + x, y * high, mid[1] + z); return [mid[0] + x * (1 + w * least / a), y ? foot + high * y * (1 + 0.6 * w) : foot, mid[1] + z * (1 + w * least / b)]; };
  const V = side.length - 1, P = side.map((_, k) => line.map((_, i) => at(i, k))), way = [0]; for (let k = 1; k <= V; k++) way.push(way[k - 1] + Math.hypot((side[k][0] - side[k - 1][0]) * least, (side[k][1] - side[k - 1][1]) * high));
  const tile = (Math.max(1, Math.round(round / 0.8)) * 0.8) / U, N = P.map((r, k) => r.map((p, i) => { const q = r[(i + 1) % U], o = r[(i + U - 1) % U], up = P[Math.min(V, k + 1)][i], dn = P[Math.max(0, k - 1)][i], n = unit(cross(q.map((v, c) => v - o[c]), up.map((v, c) => v - dn[c]))), [h, l] = side[k], m = unit([line[i][0] / a, 1.1 * (l - 0.35) + h, line[i][1] / b]); return k === V ? UP : unit(n.map((v, c) => 0.45 * v + 0.55 * m[c])); })); // light goes round it as round a cloud, not round each lump
  (M.level ? [[0.35, 0]] : SKINS).forEach(([out, from], layer) => {
    const far = out * (0.022 + wild * 0.2), grid = P.map((r, k) => Array.from({ length: U + 1 }, (_, j) => { const i = j % U, p = r[i], n = N[k][i], low = Math.min(1, 0.3 + (p[1] - foot) * 1.9); return M.corner([p[0] + n[0] * far, Math.max(foot, p[1] + n[1] * far), p[2] + n[2] * far], n, s, j * tile + layer * 0.37, way[k] + layer * 0.23, id, low, low, Math.round(from * 255), Math.round((t.gold ?? 0) * 255)); }));
    for (let k = 0; k < V; k++) for (let i = 0; i < U; i++) { const p = grid[k][i], q = grid[k][i + 1], r = grid[k + 1][i + 1], o = grid[k + 1][i]; M.tri(p, q, r); if (k < V - 1 || a > b * 1.01) M.tri(p, r, o); }
  });
}

/** Draws a thing. roofs: the bodies of the house, for what stands on them; rest: what a floor's edge ends at. */
export function thing(M, t, kit, roofs = [], paths = null) {
  if (t.stack) { // a chimney's head: courses that stand out, a slab of concrete, a pot
    const [x0, z0, x1, z1] = t.stack, y = t.y, s = SLOT[t.slot ?? 'stack'], line = [[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    sweep(M, line, UP, [[-0.36, 0], [-0.36, 0.03], [-0.23, 0.03], [-0.23, 0.055], [-0.08, 0.055], [-0.08, 0.028], [0.001, 0.028], [0.001, 0]], s, { closed: true });
    M.box([cx, y + 0.035, cz], [(x1 - x0) / 2 + 0.045, 0.035, (z1 - z0) / 2 + 0.045], SLOT.sill, { edge: 0.012 });
    for (const u of (t.pots ?? 1) > 1 ? [-0.24, 0.24] : [0]) { const p = x1 - x0 > z1 - z0 ? [cx + u * (x1 - x0), cz] : [cx, cz + u * (z1 - z0)]; M.box([p[0], y + 0.19, p[1]], [0.12, 0.12, 0.12], SLOT.sill, { edge: 0.01, hide: 'y' }); M.box([p[0], y + 0.311, p[1]], [0.085, 0.003, 0.085], SLOT.dark, { edge: 0, hide: 'xXyzZ' }); }
    return;
  }
  if (t.box) { const [x0, y0, z0, x1, y1, z1] = t.box; M.box([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2], SLOT[t.slot ?? 'trim'], { edge: t.edge ?? 0.006, hide: t.hide ?? '' }); return; }
  if (isFloor(t)) { // its skin is the house's: here its nose, or, lying on the land, all of it
    const p = padLine(t), at = (q) => [q[0], t.y, q[1]], f = SLOT[t.top ?? 'floor'];
    if (t.y < 0.1) { for (const e of ears(flat(p))) M.tri(...e.map((i) => M.corner(at(p[i]), UP, f, p[i][0], p[i][1]))); return; }
    for (const l of paths ? paths(p.map(at)) : [Object.assign(p.map(at), { closed: true })]) sweep(M, l, UP, [[-0.09, 0], [-0.09, 0.03], [-0.012, 0.03], [0, 0.018], [0, 0]], f, { closed: !!l.closed, caps: [true, true] });
    return;
  }
  if (t.slab) { // a step: a tread with a nose, and what it stands on
    const [x0, z0, x1, z1] = t.slab, y = t.y, o = t.nose ?? 0.04, b = t.foot ?? 0, n = 0.09; M.box([(x0 + x1) / 2, y - n / 2, (z0 + z1) / 2], [(x1 - x0) / 2 + o, n / 2, (z1 - z0) / 2 + o], SLOT[t.top ?? 'floor'], { edge: 0.012 });
    if (y - n - b > 0.02) M.box([(x0 + x1) / 2, (y - n + b) / 2, (z0 + z1) / 2], [(x1 - x0) / 2, (y - n - b) / 2, (z1 - z0) / 2], SLOT[t.side ?? 'base'], { edge: 0, hide: 'yY' }); return;
  }
  if (t.spout) { // out of the gutter, back to the wall, down it, and a foot that throws the water off. spout: [x, y, z] of its mouth under the gutter; wall: how far back the wall is; n: out of the wall
    const [x, y, z] = t.spout, n = t.n ?? [0, 1], b = t.wall ?? 0.34, low = t.to ?? 0.12, bend = y - 0.1 - (b - 0.034) * (t.fall ?? 0.75), at = (o, v) => [x - n[0] * o, v, z - n[1] * o], X = [n[1], 0, -n[0]], p = [[-0.034, -0.026], [-0.034, 0.026], [0.034, 0.026], [0.034, -0.026], [-0.034, -0.026]], s = SLOT[t.slot ?? 'gutter'];
    sweep(M, [at(0, y), at(0, y - 0.1), at(b - 0.034, bend), at(b - 0.034, low + 0.06), ...(t.to > 1 ? [at(b - 0.034, low)] : [at(b - 0.12, low), at(b - 0.32, low - 0.05)])].reverse(), X, p, s, { caps: [true, false] }); if (!M.level) for (const v of [bend - 0.3, (bend + low) / 2, low + 0.6]) if (v > low + 0.2 && v < bend - 0.1) M.box(at(b - 0.012, v), [0.045, 0.012, 0.012], s, { X, Y: UP, Z: [n[0], 0, n[1]], edge: 0, hide: 'z' }); return;
  }
  if (t.arcade) { arcade(M, t); return; }
  if (t.bush || t.hedge) { bush(M, t); return; } if (t.green) { greenery(M, t); return; }
  if (t.beam) { sweep(M, t.beam, UP, t.profile ?? [[0, 0.1], [t.h ?? 0.3, 0.1], [t.h ?? 0.3, -0.1], [0, -0.1], [0, 0.1]], SLOT[t.slot ?? 'trim'], { caps: [true, true], closed: !!t.closed }); return; }
  if (!t.part) return;
  let { at } = t, X = t.X ?? [Math.cos(t.turn ?? 0), 0, -Math.sin(t.turn ?? 0)], Z = t.Z ?? [Math.sin(t.turn ?? 0), 0, Math.cos(t.turn ?? 0)], Y = UP;
  if (t.roof) { const [x, z] = t.roof, e = 0.15, y = roofAt(roofs, x, z); at = [x, y, z]; if (t.part === 'boxvent') { Y = unit([roofAt(roofs, x - e, z) - roofAt(roofs, x + e, z), 2 * e, roofAt(roofs, x, z - e) - roofAt(roofs, x, z + e)]); Z = unit(Math.abs(Y[1]) > 0.999 ? [0, 0, 1] : [Y[0] * Y[1], Y[1] * Y[1] - 1, Y[2] * Y[1]]); X = cross(Y, Z); } } // a box of sheet lies on the slope, a pipe stands upright in it
  kit.put(M, t.part, { at, X, Y, Z, W: t.W, H: t.H, id: t.id ?? 0, slots: t.slots });
}
