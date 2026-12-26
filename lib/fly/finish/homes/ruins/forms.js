import { SURF, STUFF } from '../towers/kinds.js';
import { ridges } from '../../city/blocks/ridges.js';
import { hex, ngon } from '../towers/mason.js';
import { areaOf, brokenWall, clamp, clean, inset, inside, mix, noise, roof, solid, within } from './shape.js';

/**
 * What is left of old builders, in the manner of each part of the world (atlas/ruins.js). A form gets the mason, who
 * stands in the middle of the plan with x to the east and z to the south, and what is known of the outline:
 *   { coarse (1 where ruins are few, more where they are many: longer steps), ring, holes, W, D, turn (its rectangle), area, thin (its mean width), high, low (metres the map gives, or 0),
 *     r(n), seed, facts, tone (its mean colour in the photograph), look(x, z) (that at a place, or null), small (outlines
 *     under eight square metres within it), gate (the way to the nearest path, [x, z]) }
 * Tops show the photograph, so that from above a ruin is what it is; walls are the stone of the land in its colour.
 */
const DARK = [30, 27, 23], lum = (c) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11, scale = (c, k) => c.map((v) => clamp(v * k, 0, 255));
/** The stone of this ruin: the photograph's hue, no darker and no paler than stone. */
function stoneOf(q, k = 1) { const own = hex(q.facts.stone), c = q.tone ? mix(own, q.tone, 0.5) : own, l = lum(c); return scale(c, (clamp(l, 92, 186) / Math.max(1, l)) * k); }
const wallPen = (q, stuff = STUFF.stone, k = 1, more = {}) => { const rgb = stoneOf(q, k); return { surf: SURF.wall, a: stuff, b: 0, rgb, rgb2: scale(rgb, 1.12), flood: [q.facts.lit ?? 0, (q.facts.lit ?? 0) * 0.25], lies: true, ...more }; };
/** What one sees from above: the photograph itself, lifted a little where it lies in shade. */
const topPen = (q, k = 1, more = {}) => { const rgb = stoneOf(q, k); return { surf: SURF.plain, a: 0, b: 0, rgb, rgb2: rgb, lies: true, paint: (x, z) => { const c = q.look?.(x, z); if (!c) return rgb; const l = lum(c); return scale(mix(c, rgb, 0.18), k * (l < 60 ? 60 / Math.max(12, l) : 1)); }, ...more }; };
const net = (area) => Math.max(2.6, Math.sqrt(area / 46));
/** A crest between nothing and `h` metres: long swells, then single stones that fell. */
const crest = (q, h, low = 0.22, wave = 7) => (x, z) => h * clamp(low + 1.25 * (noise(x / wave, z / wave, q.seed & 1023) - 0.12) * (0.72 + 0.56 * noise(x / 1.7, z / 1.7, (q.seed >> 3) & 1023)), low * 0.6, 1.15);
const ringOf = (w, d, x = 0, z = 0) => [[x - w / 2, z + d / 2], [x + w / 2, z + d / 2], [x + w / 2, z - d / 2], [x - w / 2, z - d / 2]];
/** Fallen stones, seen from close by only. */
function rubble(m, q, pen, n, size = 0.7) {
  for (let i = 0; i < Math.min(26, n); i++) { const [a, b] = [q.ring[Math.floor(q.r(900 + i) * q.ring.length)], q.ring[Math.floor(q.r(930 + i) * q.ring.length)]], t = q.r(960 + i), x = a[0] + (b[0] - a[0]) * t + (q.r(990 + i) - 0.5) * 5, z = a[1] + (b[1] - a[1]) * t + (q.r(1020 + i) - 0.5) * 5, s = size * (0.5 + q.r(1050 + i)); m.at([x, 0, z], q.r(1080 + i) * 6.3, () => m.box(0, 0, s * 1.5, s, -0.3, s * 0.62, { ...pen, near: true })); }
}
/** Round or eight-sided, standing, broken or fallen. full: metres of the whole column. */
function column(m, x, z, r, h, pen, { full = h, sides = 8, capital = 'doric' } = {}) {
  const whole = h > full * 0.94, rows = whole ? [[r * 1.1, -0.5], [r, 0.12], [r * 0.86, h - r * 1.1], ...(capital === 'lotus' ? [[r * 1.5, h - r * 0.4], [r * 1.42, h]] : [[r * 1.32, h - r * 0.5], [r * 1.32, h]])] : [[r * 1.05, -0.5], [r * (1 - 0.14 * (h / full)), h]];
  m.lathe(x, z, rows, sides, pen); const rt = rows.at(-1)[0]; m.soup(ngon(x, z, rt, sides).map(([a, b], i) => [a, h + (whole ? 0 : Math.sin(i * 1.7) * r * 0.25), b]), Array.from({ length: sides - 2 }, (_, i) => [0, i + 1, i + 2]).flat(), { ...pen, surf: SURF.plain });
}
/** Dark openings along a wall from a to b that stands from y on: doorways, windows, the mouths of tombs. */
function holes(m, a, b, { every = 3.4, wide = 0.9, y = 0, high = 1.9, off = 0.04, near = false, lies = true, skip = () => false }) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, n = Math.floor((l - 0.8) / every); for (let i = 0; i < n; i++) { if (skip(i)) continue; const s = ((i + 0.5) / n) * l, p = (t, h) => [a[0] + ux * (s + t) - uz * off, y + h, a[1] + uz * (s + t) + ux * off]; m.face([p(-wide / 2, 0), p(wide / 2, 0), p(wide / 2, high), p(-wide / 2, high)], { surf: SURF.plain, rgb: DARK, rgb2: DARK, near, lies }, [[0, 0], [wide, 0], [wide, high], [0, high]], wide, high); }
}
/** A flight of steps up to a platform's edge: from its foot, dx, dz outward, to `h` metres, w wide. */
function stair(m, [x, z], [dx, dz], w, h, run, pen) {
  m.at([x, 0, z], Math.atan2(dz, dx) - Math.PI / 2, () => { // now z looks outward
    const side = Math.max(0.45, w * 0.09), n = Math.max(2, Math.round(h / 0.62)), step = { ...pen, a: STUFF.plaster, rgb: scale(pen.rgb, 1.1), lies: 'foot' };
    m.grid(Array.from({ length: n * 2 + 1 }, (_, i) => { const up = Math.ceil(i / 2) / n, out = 1 - Math.floor(i / 2) / n; return [[-w / 2, up * h - (i ? 0 : 0.4), out * run], [w / 2, up * h - (i ? 0 : 0.4), out * run]]; }), step, { uv: (r, c) => [c * w, r * 0.31], L: w, H: h });
    for (const k of [-1, 1]) { const a = k * (w / 2 + side), b = k * (w / 2), [p, s] = k < 0 ? [a, b] : [b, a]; m.face([[p, -0.6, run + 0.3], [s, -0.6, run + 0.3], [s, 0.7, run + 0.3], [p, 0.7, run + 0.3]], { ...pen, lies: 'foot' }, [[0, 0], [side, 0], [side, 1.3], [0, 1.3]], side, 1.3); m.face([[p, 0.7, run + 0.3], [s, 0.7, run + 0.3], [s, h + 0.4, 0], [p, h + 0.4, 0]], { ...pen, lies: false }, [[0, 0], [side, 0], [side, run], [0, run]], side, run); for (const [e, o] of [[a, k], [b, -k]]) { const f = [[e, -0.6, 0], [e, -0.6, run + 0.3], [e, 0.7, run + 0.3], [e, h + 0.4, 0]]; m.face(o < 0 ? f : f.reverse(), { ...pen, lies: 'foot' }, o < 0 ? [[0, 0], [run, 0], [run, 1.3], [0, h]] : [[0, h], [run, 1.3], [run, 0], [0, 0]], run, h); } }
  });
}
/** The side of a plan that looks along `gate`, where a stair belongs: { at, out, long }. */
function front(ring, gate) { let best = null; ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], v = (n[0] * gate[0] + n[1] * gate[1] + 0.35) * Math.sqrt(l); if (!best || v > best.v) best = { v, at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], out: n, long: l }; }); return best; }

/** Walls along the outline and, inside, those of its rooms; the photograph lies between them. */
function walls(m, q, { thick = 0.8, high = 1.5, stuff = STUFF.stone, rooms = 6.5, low = 0.22, wave = 7, pillars = 0, tall = 0 } = {}) {
  const pen = wallPen(q, stuff), top = topPen(q, 1.04), h = high * (q.facts.high ?? 1) * (0.75 + 0.5 * q.r(1)), up = crest(q, h, low, wave), over = tall ? (x, z) => { const k = noise(x / 11 + 3, z / 11, 77 + (q.seed & 255)); return up(x, z) + (k > 0.62 ? (k - 0.62) * 2.6 * tall : 0); } : up;
  if (q.area < 13) { solid(m, q.ring, () => 0.5 + 0.9 * q.r(2), pen, top); return; }
  if (q.thin < 2.4) { solid(m, q.ring, over, pen, top, { holes: q.holes, step: 2.6 * q.coarse }); return; }
  const wall = (r) => r.forEach((a, i) => { const b = r[(i + 1) % r.length]; if (!q.cut?.(a, b)) brokenWall(m, a, b, thick, over, pen, { crest: top, step: 2.4 * q.coarse }); });
  wall(inset(q.ring, thick / 2) ?? q.ring); for (const hole of q.holes) wall(hole);
  if (rooms && q.W > rooms * 1.3 && q.area > 45 && q.small < 6) { // cross walls every few steps, a long one where it is deep, doors between
    const c = Math.cos(q.turn), s = Math.sin(q.turn), P = (u, v) => [u * c - v * s, u * s + v * c], inner = (x, z) => up(x, z) * 0.8, run = (a, b, n) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (const [t0, t1] of within(q.ring, a, b)) { const door = t0 + (t1 - t0) * (0.25 + 0.5 * q.r(40 + n)), at = (t) => [a[0] + ((b[0] - a[0]) * t) / l, a[1] + ((b[1] - a[1]) * t) / l]; for (const [f, e] of [[t0 + thick * 0.6, door - 0.7], [door + 0.7, t1 - thick * 0.6]]) if (e - f > 0.8) brokenWall(m, at(f), at(e), thick * 0.72, inner, pen, { crest: top, step: 2.4 * q.coarse }); } };
    const n = Math.min(9, Math.round(q.W / (rooms * (0.8 + 0.5 * q.r(3))))), deep = q.D > rooms * 1.8 ? (q.D > rooms * 3.4 ? [-0.22, 0.24] : [0.08 - 0.2 * q.r(4)]) : [];
    for (let i = 1; i < n; i++) { const u = (i / n - 0.5) * q.W + (q.r(10 + i) - 0.5) * 1.4; run(P(u, -q.D), P(u, q.D), i); } deep.forEach((v, i) => run(P(-q.W, v * q.D), P(q.W, v * q.D), 20 + i));
  }
  if (pillars && q.area > 260 && q.small < 6) rowsOf(m, q, pillars);
  rubble(m, q, pen, q.area / 30);
}
/** Two rows of what is left of columns along a hall. */
function rowsOf(m, q, r, { full = 7 * r + 2, stand = 0.18, every = 3.4, capital = 'doric' } = {}) {
  const pen = wallPen(q, STUFF.plaster, 1.1), c = Math.cos(q.turn), s = Math.sin(q.turn), n = Math.min(14, Math.floor((q.W - 3) / every)), lines = q.D > 16 ? [-0.32, -0.12, 0.12, 0.32] : [-0.24, 0.24];
  for (const v of lines) for (let i = 0; i < n; i++) { const u = ((i + 0.5) / n - 0.5) * (q.W - 2), x = u * c - v * q.D * s, z = u * s + v * q.D * c, d = q.r(200 + i * 7 + Math.round(v * 50)); if (d < 0.28 || !inside(q.ring, x, z)) continue; column(m, x, z, r, d > 1 - stand ? full : 0.4 + (d - 0.28) * 2.2, pen, { full, sides: 7, capital }); }
}
/** A solid the map gives a height: a wall, a terrace or a tower of a building drawn in parts. A long gallery follows the land. */
function massing(m, q, stuff = STUFF.ashlar) { const h = q.high - q.low, y = q.low, lies = y > 0.4 ? false : q.thin < 16 && q.area > 900 ? true : 'foot', pen = wallPen(q, stuff, 1, { lies }); if (h < 0.15) return; if (lies === true) solid(m, q.ring, () => q.high, pen, null, { holes: q.holes }); else { m.walls(q.ring, y > 0.4 ? y : -0.7, q.high, pen); for (const r of q.holes) m.walls(r, y > 0.4 ? y : -0.7, q.high, pen); } roof(m, q.ring, q.holes, () => q.high, topPen(q, 1, { lies: lies === true }), { cell: q.holes.length ? 0 : net(q.area) }); }

/** Terraces of masonry one on the other; mould(m, ring, y, h, i) lays one and returns the ring of its top. */
function terraces(m, q, n, h, tread, mould) {
  let ring = q.ring, y = 0; const top = topPen(q, 1, { lies: false }); for (let i = 0; i < n; i++) { const up = mould(ring, y, h / n, i), next = i + 1 < n ? inset(up, tread) : null; y += h / n; roof(m, up, [], () => y, top, { cell: net(areaOf(up)) }); if (!next || areaOf(next) < 9) { ring = up; break; } ring = next; } return { ring, y };
}

/** A straight gallery of the Khmer in the frame of its place: walls with a doorway between every two pillars, a vault of stone over them, from y up. */
function gallery(m, w, d, y, h, rise, pen, top, foot = y) {
  const n = 5, at = (i) => { const t = (i / (2 * n)) * Math.PI; return [Math.cos(t) * (d / 2 + 0.3), y + h + Math.sin(t) ** 0.7 * rise]; }, arc = Array.from({ length: 2 * n + 1 }, (_, i) => at(i));
  m.walls(ringOf(w, d), foot, y + h, pen); for (const k of [-1, 1]) holes(m, [(-k * w) / 2, (k * d) / 2], [(k * w) / 2, (k * d) / 2], { every: 2.5, wide: 1.2, y: y + h * 0.22, high: h * 0.52, lies: false });
  m.grid(arc.map(([z, v]) => [[-w / 2, v, z], [w / 2, v, z]]), { ...top, surf: SURF.rock }, { uv: (r, c) => [c * w, r], L: w, H: 5 });
  for (const k of [-1, 1]) { const end = arc.map(([z, v]) => [(k * w) / 2, v, z]); m.face(k < 0 ? end.reverse() : end, pen, end.map(([, v, z]) => [z, v]), d, rise); }
}
/** The same round a court or round corners: a vault in two slopes over any plan. False where the plan is beyond it. */
function cloister(m, q, y, h, rise, pen, top) {
  const half = q.thin / 2; let all, made = null; for (const tol of [0.4, 1.5, 3, 4.5]) { all = [clean(q.ring, tol), ...q.holes.map((r) => clean(r, tol, true))]; if (all.reduce((s, r) => s + r.length, 0) < 96 && (made = ridges(all, { breaks: [half * 0.42] })) && !made.tops.length) break; made = null; } if (!made) return false; // the pilasters of a wall 900 metres long are too many for its roof
  const lies = y < 0.4, up = (t) => y + h + rise * Math.sin(Math.min(1, t / Math.max(half, made.far * 0.8)) * Math.PI * 0.5) ** 0.7, cap = { ...top, lies, surf: SURF.rock };
  for (const r of all) { solid(m, r, () => y + h, { ...pen, lies }, null, { foot: lies ? -0.7 : y, step: 5 }); r.forEach((a, i) => { const b = r[(i + 1) % r.length]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 4) holes(m, a, b, { every: 2.7, wide: 1.45, y: y + h * 0.22, high: h * 0.5, lies }); }); }
  for (const { pts } of made.faces) { const flat = pts.map(([x, z, t]) => [x, up(t), z]); m.soup(flat, Array.from({ length: flat.length - 2 }, (_, i) => [0, i + 1, i + 2]).flat(), cap); }
  return true;
}
/** One storey of a Khmer tower: drawn in as it rises, a cornice at every step, a small spire on every corner of it. */
function storey(m, ring, y, h, pen, lid) {
  const steps = Math.max(1, Math.round(h / 3.4)), size = (k) => ring.map(([x, z]) => [x * k, z * k]);
  for (let i = 0; i < steps; i++) {
    const a = 1 - 0.2 * (i / steps), y0 = y + (h * i) / steps, y1 = y + (h * (i + 1)) / steps, e = Math.min(0.55, (y1 - y0) * 0.22), band = size(a * 1.03), tone = { ...pen, rgb: scale(pen.rgb, i & 1 ? 1.06 : 0.95) };
    m.taper(size(a), y0, size(a * 0.94), y1 - e, tone); m.walls(band, y1 - e, y1, tone); roof(m, band, [], () => y1, lid);
    const few = band.length > 12 ? 3 : 1, w = 0.09 * Math.hypot(...band[0]); band.forEach(([x, z], j) => { if (j % few) return; const c = [[x - w, z + w], [x + w, z + w], [x + w, z - w], [x - w, z - w]].map(([u, v]) => [u * 0.93, v * 0.93]); m.taper(c, y1, c.map(() => [x * 0.9, z * 0.9]), y1 + w * 3.6, pen); });
  }
}
/** What the survey gives of a Khmer temple, part on part: terraces, galleries under their vaults, towers like buds. */
function khmerPart(m, q) {
  const h = q.high - q.low, y = q.low, hung = y > 0.4; if (h < 0.15) return;
  const pen = wallPen(q, STUFF.ashlar, 0.92, { lies: hung ? false : 'foot' }), top = topPen(q, 0.95, { lies: false }), full = q.area / (q.W * q.D);
  if (y > 4 && q.area < 340 && q.W / q.D < 1.35 && full > 0.55 && q.ring.length > 5) { // a tower: its storeys, then its bud
    if (q.area > 16) { storey(m, q.ring, y, h, pen, { ...top, paint: undefined }); return; } const r = Math.sqrt(q.area / Math.PI); m.lathe(0, 0, [[r, y], [r * 1.08, y + h * 0.35], [r * 0.8, y + h * 0.8], [r * 0.42, y + h * 1.15], [0.05, y + h * 1.7]], 8, pen); return;
  }
  const vault = Math.min(h * 0.42, q.thin * 0.34); if ((hung ? h > 2.4 : h > 4.6) && h < 9 && q.thin < 13) {
    if (q.ring.length < 6 && !q.holes.length && full > 0.85 && q.W / q.D > 1.8) { m.at([0, 0, 0], q.turn, () => gallery(m, q.W, q.D, hung ? y : 0, h - vault, vault, pen, top, hung ? y : -0.7)); return; }
    if ((q.holes.length || q.W / q.thin > 3) && cloister(m, q, hung ? y : 0, h - vault, vault, pen, top)) return;
  }
  massing(m, q);
}

export const MANNERS = {
  walls: (m, q) => walls(m, q, { pillars: q.W / q.D > 1.5 ? 0.3 : 0 }),
  /** Mexico: slope and panel, slope and panel, a stair with its balustrades toward the street of the dead. */
  talud(m, q) {
    const fill = q.area / (q.W * q.D); if (q.area < 20) { solid(m, q.ring, () => 0.9, wallPen(q), topPen(q)); return; }
    if (fill < 0.66 || q.thin < 4 || q.ring.length > 14) { walls(m, q, { thick: 1.15, high: 2, rooms: 7.5, low: 0.4, wave: 12 }); return; }
    const h = q.high > 0 ? q.high : clamp(0.15 * Math.sqrt(q.area) * (0.8 + 0.4 * q.r(1)), 1.5, 8.5), n = clamp(Math.round(h / 2.1), 1, 5), one = h / n, slope = wallPen(q, STUFF.stone, 0.86, { lies: 'foot' }), panel = wallPen(q, STUFF.plaster, 1.08, { lies: false }), trim = wallPen(q, STUFF.plaster, 1.24, { lies: false });
    const { ring, y } = terraces(m, q, n, h, clamp(one * 0.75, 0.9, 2.2), (r, y0) => { const a = inset(r, one * 0.3) ?? r, b = inset(r, one * 0.2) ?? a, y1 = y0 + one * 0.42; m.taper(r, y0 || -0.7, a, y1, slope); m.walls(b, y1, y1 + one * 0.13, trim); m.walls(a, y1 + one * 0.13, y0 + one * 0.86, panel); m.walls(b, y0 + one * 0.86, y0 + one, trim); m.lid(b, y1 + 0.001, { ...trim, near: true }, -1); return b; });
    const f = front(q.ring, q.gate), w = clamp(f.long * 0.3, 2.6, 15), back = n * one * 0.2 + (n - 1) * clamp(one * 0.75, 0.9, 2.2); stair(m, [f.at[0] - f.out[0] * back, f.at[1] - f.out[1] * back], f.out, w, y, back + h * 0.95, slope);
    const room = areaOf(ring) > 70 && inset(ring, 1.6); if (room) { const up = crest(q, 1.3, 0.35, 5), pen = { ...panel, lies: false }; room.forEach((a, i) => { const b = room[(i + 1) % room.length]; brokenWall(m, a, b, 0.8, (x, z) => y + up(x, z), pen, { foot: y - 0.1 }); }); }
    rubble(m, q, slope, q.area / 60);
  },
  /** The Maya: pale and steep, a temple on top or a long house full of doors. */
  maya(m, q) {
    if (q.high > 0) { massing(m, q); return; } const fill = q.area / (q.W * q.D); if (q.area < 24) { solid(m, q.ring, () => 1.1, wallPen(q), topPen(q)); return; }
    if (fill < 0.62 || q.thin < 3 || q.ring.length > 16) { walls(m, q, { thick: 1.3, high: 2.4, rooms: 7, low: 0.35, stuff: STUFF.ashlar }); return; }
    const long = q.W / q.D > 1.9, h = long ? clamp(0.1 * q.D + 1.4, 1.6, 7) : clamp(0.36 * Math.sqrt(q.area) * (0.75 + 0.5 * q.r(1)), 2.4, 26), n = clamp(Math.round(h / (long ? 1.8 : 2.7)), 1, 8), one = h / n, pen = wallPen(q, STUFF.ashlar, 0.96, { lies: 'foot' }), tread = clamp((Math.min(q.D, q.W) * (long ? 0.1 : 0.3)) / n, 0.5, 2.4);
    const { ring, y } = terraces(m, q, n, h, tread, (r, y0) => { const a = inset(r, one * 0.26) ?? r; m.taper(r, y0 || -0.7, a, y0 + one, pen); return a; }), f = front(q.ring, q.gate), back = n * one * 0.26 + (n - 1) * tread; stair(m, [f.at[0] - f.out[0] * back, f.at[1] - f.out[1] * back], f.out, clamp(f.long * (long ? 0.35 : 0.3), 2.6, 22), y, back + h * 0.55, pen);
    const base = inset(ring, long ? 1.2 : 0.8); if (!base || areaOf(base) < 10) return; const hh = long ? 4.6 : 4.2, wall = { ...pen, lies: false }, belt = wallPen(q, STUFF.plaster, 1.1, { lies: false }), broken = q.r(5) < (long ? 0.45 : 0.3);
    if (broken) { base.forEach((a, i) => brokenWall(m, a, base[(i + 1) % base.length], 1, (x, z) => y + crest(q, 3.4, 0.3, 6)(x, z), wall, { foot: y - 0.1 })); return; }
    m.walls(base, y, y + hh * 0.52, wall); const eave = inset(base, -0.22) ?? base; m.walls(eave, y + hh * 0.52, y + hh * 0.6, belt); m.lid(eave, y + hh * 0.52, belt, -1); const up = inset(base, 0.3) ?? base; m.taper(base, y + hh * 0.6, up, y + hh, wall); roof(m, up, [], () => y + hh, topPen(q, 0.9, { lies: false }), { cell: net(areaOf(up)) }); base.forEach((a, i) => { const b = base[(i + 1) % base.length]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 5) holes(m, a, b, { every: long ? 3.6 : 3.2, wide: 1.2, y, high: hh * 0.42, lies: false }); });
    if (!long) m.at([0, y + hh, 0], q.turn, () => m.box(0, 0, Math.sqrt(areaOf(up)) * 0.7, 0.9, 0, 3.6, wall)); // the comb
  },
  /** The Nile: tombs like benches, gate towers that lean in, halls of columns, walls of the great house. */
  egypt(m, q) {
    const fill = q.area / (q.W * q.D); if (q.high > 0) { massing(m, q); return; }
    if (q.area < 16 && q.W / q.D < 1.7) { const h = q.crowd > 24 ? 9 + 3 * q.r(1) : q.r(1) < 0.4 ? 5 + 2 * q.r(2) : 0.7 + 1.6 * q.r(2); column(m, 0, 0, clamp(Math.sqrt(q.area / Math.PI) * 0.92, 0.4, 1.8), h, wallPen(q, STUFF.plaster, 1.02, { lies: 'foot' }), { full: q.crowd > 24 ? 9 : 5, capital: 'lotus', sides: 9 }); return; }
    const stone = wallPen(q, STUFF.ashlar, 1, { lies: 'foot' }), temple = q.crowd > 6 || q.great;
    if (temple && fill > 0.72 && q.D >= 5 && q.W / q.D > 2 && q.W / q.D < 7.5 && q.area > 170 && q.thin > 4.4) { // a gate of two towers
      const h = clamp(q.W * 0.4, 9, 26), top = (x, z) => h * (0.62 + 0.5 * noise(x / 14, z / 14, q.seed & 511)); m.at([0, 0, 0], q.turn, () => { for (const k of [-1, 1]) solid(m, ringOf(q.W * 0.43, q.D, k * q.W * 0.285, 0), top, stone, topPen(q, 1, { lies: false, paint: undefined }), { lean: h * 0.09, step: 4 }); solid(m, ringOf(q.W * 0.15, q.D * 0.8), () => h * 0.62, stone, topPen(q, 1, { lies: false, paint: undefined })); for (const k of [-1, 1]) m.face([[-k * q.W * 0.035, 0, k * (q.D * 0.4 + 0.05)], [k * q.W * 0.035, 0, k * (q.D * 0.4 + 0.05)], [k * q.W * 0.035, h * 0.42, k * (q.D * 0.4 + 0.05)], [-k * q.W * 0.035, h * 0.42, k * (q.D * 0.4 + 0.05)]], { surf: SURF.plain, rgb: DARK, rgb2: DARK, lies: false }, [[0, 0], [1, 0], [1, 1], [0, 1]]); }); return; }
    if (temple || fill < 0.62) { if (q.thin < 5.5) solid(m, q.ring, crest(q, temple ? 7.5 : 2.6, 0.42, 16), wallPen(q, STUFF.ashlar), topPen(q), { holes: q.holes, step: 3.4 }); else walls(m, q, { thick: temple ? 1.6 : 0.9, high: temple ? 5.5 : 1.7, rooms: 9, low: 0.36, wave: 13, stuff: STUFF.ashlar, pillars: temple ? 0.7 : 0 }); return; }
    const h = clamp(0.13 * Math.sqrt(q.area) + 1.1 + q.r(1), 1.5, 5.5), lean = h * 0.2, up = inset(q.ring, lean) ?? q.ring, tired = q.r(3) < 0.35, top = tired ? (x, z) => h * (0.6 + 0.5 * noise(x / 6, z / 6, q.seed & 511)) : () => h; // a bench over a grave: straight courses, sand on top, the mouths of its shafts
    solid(m, q.ring, top, wallPen(q, STUFF.ashlar, 1.04, { lies: 'foot' }), null, { lean, step: tired ? 3.4 : 99 }); roof(m, up, [], (x, z) => top(x, z) - 0.02, topPen(q, 1.02, { lies: false }), { cell: Math.max(4, net(q.area) * 1.3) });
    if (q.area > 90) m.at([0, 0, 0], q.turn, () => { for (let i = 0; i < 1 + Math.floor(q.r(4) * 2.6); i++) { const x = (q.r(20 + i) - 0.5) * q.W * 0.6, z = (q.r(30 + i) - 0.5) * q.D * 0.4; m.lid(ringOf(1.8, 1.8, x, z), h + 0.06, { surf: SURF.plain, rgb: DARK, rgb2: DARK, near: true, lies: false }); } });
    const f = front(q.ring, [1, 0]); m.at([f.at[0], 0, f.at[1]], Math.atan2(f.out[1], f.out[0]) - Math.PI / 2, () => m.face([[-0.6, 0, 0.03], [0.6, 0, 0.03], [0.6, 1.5, 0.03 - lean * 0.3], [-0.6, 1.5, 0.03 - lean * 0.3]], { surf: SURF.plain, rgb: DARK, rgb2: DARK, near: true }, [[0, 0], [1, 0], [1, 1], [0, 1]]));
  },
  /** The upper Nile: small pyramids, steep, their tips gone, a chapel before each. */
  nubia(m, q) {
    if (q.area < 14 || q.W / q.D > 1.5 || q.area > 700) { walls(m, q, { stuff: STUFF.mud, thick: 1.2, high: 1.6 }); return; } const pen = wallPen(q, STUFF.ashlar, 0.96, { lies: 'foot' }), h = Math.sqrt(q.area) * 1.32, cut = 0.4 + 0.52 * q.r(1), n = 6;
    m.at([0, 0, 0], q.turn, () => { for (let i = 0; i < n && i / n < cut; i++) { const a = 1 - i / n, b = 1 - Math.min(cut, (i + 1) / n), s = Math.sqrt(q.area) * 0.94; m.taper(ringOf(s * a, s * a), i ? h * (1 - a) : -0.6, ringOf(s * b, s * b), h * (1 - b), { ...pen, rgb: scale(pen.rgb, 0.92 + 0.2 * q.r(9 + i)) }); } const s = Math.sqrt(q.area) * 0.94 * (1 - cut); m.at([0, h * cut - 0.35, 0], 0.3, () => m.box(0, 0, s * 0.8, s * 0.74, 0, 0.8, pen)); });
    const e = Math.sqrt(q.area) / 2; m.at([e + 1.2, 0, 0], 0, () => { m.box(0, 0, 3.4, 2.6, -0.5, 2.5, pen); for (const k of [-1, 1]) m.box(1.9, k * 1.25, 0.9, 1.5, -0.5, 3.4, pen); });
  },
  /** Greece, Rome and their shores: a floor of three steps, columns and drums, low walls of houses; a theatre is a shell of seats. */
  classical(m, q) {
    const marble = wallPen(q, STUFF.plaster, 1.12), fill = q.area / (q.W * q.D);
    if (q.theatre) { const a = q.turn, s = Math.sign(Math.cos(a) * q.gate[1] - Math.sin(a) * q.gate[0]) || 1, R = Math.max(q.W * 0.5, q.D * 0.9), n = clamp(Math.round(R / 2.6), 5, 16), pen = wallPen(q, STUFF.ashlar, 1.06, { lies: 'foot' }), seg = 14; m.at([0, 0, 0], a, () => { const z0 = (s * q.D) / 2; const row = (r, y) => Array.from({ length: seg + 1 }, (_, i) => { const t = Math.PI * (i / seg); return [Math.cos(t) * r * -s, y, z0 - s * Math.sin(t) * r]; }), rows = []; for (let i = 0; i <= n; i++) { const r = R * (0.32 + (0.68 * i) / n), y = i * 0.62; rows.push(row(r, i ? y - 0.62 : -0.4), row(r, y)); } m.grid(rows.map((l) => l.slice().reverse()), { ...pen, lies: false, paint: q.look && ((x, z) => mix(q.look(x, z) ?? pen.rgb, pen.rgb, 0.4)) }, { uv: (r, c) => [(c / seg) * R * 3, r * 0.6], L: R * 3, H: n }); }); return; }
    if (q.area < 9 && q.W / q.D < 2.2) { const r = clamp(Math.sqrt(q.area / Math.PI), 0.28, 1.25), full = q.high > 1.5 ? q.high : r * 11, d = q.r(1), h = q.high > 1.5 ? q.high : d < 0.66 ? 0.35 + d * 1.5 : d < 0.9 ? full * (0.25 + (d - 0.66) * 1.6) : full; column(m, 0, 0, r, h, { ...marble, lies: 'foot' }, { full, sides: q.coarse > 1.3 ? 6 : 8 }); return; }
    if (q.high > 0) { massing(m, q, STUFF.ashlar); return; }
    if (fill > 0.86 && q.ring.length < 9 && q.W / q.D > 1.45 && q.W / q.D < 3.2 && q.D > 8.5 && q.area < 3400 && (q.r(2) < 0.55 || /templ|naos|ναός|temple|tap[ıi]na/i.test(q.name))) { // the floor of a temple
      const step = 0.34, pen = { ...marble, lies: 'foot' }; let y = 0; const { ring } = terraces(m, q, 3, 3 * step, 0.42, (r, y0) => { m.walls(r, y0 || -0.8, y0 + step, pen); return r; }); y = 3 * step; const w = q.W - 3.6, d = q.D - 3.6, long = Math.max(5, Math.round(w / 3)), wide = Math.max(4, Math.round(d / 3)), r = clamp(q.D * 0.036, 0.35, 0.95), full = r * 10.5, a = q.r(3), keep = 0.24 + 0.4 * q.r(4), spots = [];
      if (q.small < 4) m.at([0, y, 0], q.turn, () => { for (let i = 0; i < long; i++) for (const k of [-1, 1]) spots.push([(i / (long - 1) - 0.5) * w, (k * d) / 2, (k < 0 ? i : 2 * long + wide - i) / (2 * long + 2 * wide)]); for (let i = 1; i + 1 < wide; i++) for (const k of [-1, 1]) spots.push([(k * w) / 2, (i / (wide - 1) - 0.5) * d, (k > 0 ? long + i : 2 * long + 2 * wide - i) / (2 * long + 2 * wide)]);
        const stands = []; for (const [x, z, t] of spots) { const away = Math.abs(((t - a + 1.5) % 1) - 0.5) * 2, up = away < keep, dice = q.r(300 + Math.round(t * 997)); if (!up && dice < 0.45) continue; column(m, x, z, r, up ? full : 0.3 + dice * 1.3, { ...marble, lies: false }, { full }); if (up) stands.push([x, z]); }
        for (const [x, z] of stands) for (const [u, v] of stands) if ((u > x + 0.1 && Math.abs(v - z) < 0.1 && u - x < 4) || (v > z + 0.1 && Math.abs(u - x) < 0.1 && v - z < 4)) m.box((x + u) / 2, (z + v) / 2, Math.max(r * 2.1, Math.abs(u - x) + r * 2), Math.max(r * 2.1, Math.abs(v - z) + r * 2), full, full + r * 2.2, { ...marble, lies: false }); });
      const cella = inset(ring, q.D * 0.24); if (cella && areaOf(cella) > 20) cella.forEach((p, i) => brokenWall(m, p, cella[(i + 1) % cella.length], 0.8, (x, z) => y + crest(q, 1.8, 0.2, 5)(x, z), { ...wallPen(q, STUFF.ashlar, 1.04), lies: false }, { foot: y - 0.1 })); rubble(m, q, marble, q.area / 24, 0.9); return; }
    walls(m, q, { thick: 0.7, high: 1.5, rooms: 5.6, stuff: STUFF.stone, pillars: q.W / q.D > 1.7 ? 0.34 : 0, tall: q.r(5) < 0.22 ? 5 : 0 });
  },
  /** The Khmer: galleries under vaults of stone, towers like buds, all of it dark with lichen. */
  khmer(m, q) {
    const pen = wallPen(q, STUFF.ashlar, 0.92, { lies: 'foot' }), top = topPen(q, 0.95, { lies: false }); if (q.area < 9) { column(m, 0, 0, clamp(Math.sqrt(q.area) / 2, 0.3, 0.9), 1 + 2.4 * q.r(1), pen, { sides: 4 }); return; }
    if (q.high > 0) { khmerPart(m, q); return; } if (q.W / q.D < 1.55 && q.area < 420 && q.area / (q.W * q.D) > 0.5) { MANNERS.prasat(m, q); return; }
    if (q.thin < 9 && q.D < 11 && q.W / q.D > 2.2) { m.at([0, 0, 0], q.turn, () => gallery(m, q.W, q.D, 0, 3.6, q.D * 0.42, pen, top, -0.7)); return; }
    if (q.area > 260 && q.area < 900 && q.D > 9 && q.W / q.D < 3 && q.area / (q.W * q.D) > 0.45) { // a library: a hall on a high plinth, a porch and a stair to each of the four winds
      const up = { ...pen, lies: false }, p = 2.3, { W, D } = q; m.at([0, 0, 0], q.turn, () => {
        for (const [w, d] of [[W * 0.84, D * 0.6], [W * 0.36, D * 0.86]]) m.block(ringOf(w, d), -0.8, p, pen, { ...top, paint: undefined }); gallery(m, W * 0.62, D * 0.36, p, 3.3, D * 0.15, up, top); gallery(m, W * 0.8, D * 0.24, p, 2.5, D * 0.1, up, top); m.at([0, 0, 0], Math.PI / 2, () => gallery(m, D * 0.72, W * 0.13, p, 2.7, W * 0.055, up, top));
        for (const k of [-1, 1]) { stair(m, [k * W * 0.42, 0], [k, 0], D * 0.2, p, 2.4, pen); stair(m, [0, k * D * 0.43], [0, k], W * 0.1, p, 2.4, pen); }
      }); return;
    }
    if (q.area > 240 && q.thin < 13 && q.W / q.thin > 4 && cloister(m, q, 0, 3.6, Math.min(2.4, q.thin * 0.34), pen, top)) return;
    walls(m, q, { thick: 1.3, high: 2.6, rooms: 9, low: 0.45, wave: 12, stuff: STUFF.ashlar });
  },
  /** One bud-shaped tower on its steps, doors to the four winds. */
  prasat(m, q) {
    const s = Math.sqrt(q.area) * 0.9, pen = wallPen(q, STUFF.ashlar, 0.92, { lies: 'foot' }), up = { ...pen, lies: false }, body = s * 0.62, h = body * 1.15, tiers = 5, gone = q.r(7) < 0.3 ? 2 + Math.floor(q.r(8) * 3) : tiers;
    m.at([0, 0, 0], q.turn, () => { m.block(ringOf(s, s), -0.8, 0.9, pen); m.block(ringOf(s * 0.84, s * 0.84), 0.9, 1.7, up); m.walls(ringOf(body, body), 1.7, 1.7 + h, up); m.four(0, 0, () => { m.box(body * 0.56, 0, body * 0.3, body * 0.5, 1.7, 1.7 + h * 0.72, up); m.face([[body * 0.72, 1.7, body * 0.13], [body * 0.72, 1.7, -body * 0.13], [body * 0.72, 1.7 + h * 0.5, -body * 0.13], [body * 0.72, 1.7 + h * 0.5, body * 0.13]], { surf: SURF.plain, rgb: DARK, rgb2: DARK, lies: false }, [[0, 0], [1, 0], [1, 1], [0, 1]]); });
      let y = 1.7 + h, w = body * 1.1; for (let i = 0; i < gone; i++) { const e = h * (0.42 - i * 0.045), n = w * (0.9 - i * 0.045); m.taper(ngon(0, 0, w * 0.66, 8), y, ngon(0, 0, w * 0.6, 8), y + e, { ...up, rgb: scale(up.rgb, i & 1 ? 1.05 : 0.93) }); m.lid(ngon(0, 0, w * 0.6, 8), y + e, topPen(q, 0.85, { lies: false, paint: undefined })); y += e; w = n; } if (gone === tiers) m.lathe(0, 0, [[w * 0.5, y], [w * 0.52, y + w * 0.25], [w * 0.3, y + w * 0.6], [0.05, y + w * 1.05]], 8, up); });
  },
  /** Siam: brick, once white; a hall's stumps in rows, bells with broken spires. */
  siam(m, q) {
    const brick = wallPen(q, STUFF.brick, 0.96, { lies: 'foot' }), pale = { ...brick, a: STUFF.plaster, rgb: mix(brick.rgb, [196, 186, 168], 0.45), lies: false }; if (q.high > 0) { massing(m, q, STUFF.brick); return; }
    if (q.area < 9) { column(m, 0, 0, clamp(Math.sqrt(q.area) / 2, 0.3, 0.8), 0.6 + 2.6 * q.r(1), brick, { sides: 8 }); return; }
    if (q.W / q.D < 1.35 && q.area < 900 && q.area / (q.W * q.D) > 0.55) { const s = Math.sqrt(q.area) * 0.94, whole = q.r(3) < 0.42, big = s > 13; m.at([0, 0, 0], q.turn, () => { let y = 0, w = s; for (let i = 0; i < 3; i++) { const e = s * 0.12; m.block(ringOf(w, w), y || -0.7, y + e, y ? { ...brick, lies: false } : brick, topPen(q, 1, { lies: false, paint: undefined })); y += e; w *= 0.86; } if (big && q.r(4) < 0.4) { const h = s * 1.35; m.lathe(0, 0, [[w * 0.52, y], [w * 0.5, y + h * 0.35], [w * 0.4, y + h * 0.7], [w * 0.2, y + h * 0.92], [0.1, y + h]], 12, pale, { round: false }); return; } const r = w * 0.5; m.lathe(0, 0, whole ? [[r, y], [r * 0.98, y + r * 0.35], [r * 0.72, y + r], [r * 0.4, y + r * 1.35], [r * 0.34, y + r * 1.6], [r * 0.3, y + r * 1.6], [r * 0.05, y + r * 3.4]] : [[r, y], [r * 0.96, y + r * 0.3], [r * (0.6 + 0.3 * q.r(5)), y + r * (0.6 + 0.5 * q.r(6))]], 10, q.r(9) < 0.5 ? pale : { ...brick, lies: false }); if (!whole) m.lid(ngon(0, 0, r * 0.8, 9), y + r * 0.62, topPen(q, 0.8, { lies: false, paint: undefined })); }); rubble(m, q, brick, 4); return; }
    if (q.area / (q.W * q.D) > 0.8 && q.W / q.D > 1.35 && q.D > 6) { const h = 0.9 + 0.7 * q.r(1); solid(m, q.ring, () => h, brick, null, { step: 99 }); roof(m, q.ring, [], () => h, topPen(q, 1, { lies: false }), { cell: net(q.area) }); m.at([0, h, 0], 0, () => rowsOf(m, { ...q, facts: q.facts }, 0.34, { full: 5, stand: 0.3, every: 3.1 })); return; }
    walls(m, q, { thick: 0.9, high: 1.4, stuff: STUFF.brick, rooms: 8 });
  },
  /** Java: dark temples of a hundred bells, most of the small ones a heap on their floor. */
  candi(m, q) {
    if (q.high > 0) { massing(m, q); return; } const pen = wallPen(q, STUFF.ashlar, 0.9, { lies: 'foot' }), up = { ...pen, lies: false }; if (q.W / q.D > 1.5 || q.area < 8 || q.area / (q.W * q.D) < 0.5) { walls(m, q, { thick: 1.1, high: 1.6, rooms: 0, stuff: STUFF.ashlar }); return; }
    const s = Math.sqrt(q.area) * 0.95, great = q.area > 260; if (!great && q.r(2) < 0.55) { solid(m, q.ring, crest(q, 2.2, 0.4, 3), pen, topPen(q)); rubble(m, q, pen, 6); return; }
    m.at([0, 0, 0], q.turn, () => { let y = 0, w = s; const body = s * 0.62, rise = great ? 1.5 : 2.1; m.block(ringOf(w, w), -0.8, s * 0.14, pen, topPen(q, 1, { lies: false, paint: undefined })); y = s * 0.14; m.block(ringOf(w * 0.86, w * 0.86), y, y + s * 0.1, up); y += s * 0.1; m.block(ringOf(body, body), y, y + s * 0.5 * rise * 0.62, up); m.four(0, 0, (i) => m.face([[body / 2 + 0.04, y, s * 0.09], [body / 2 + 0.04, y, -s * 0.09], [body / 2 + 0.04, y + s * 0.34, -s * 0.09], [body / 2 + 0.04, y + s * 0.34, s * 0.09]], { surf: SURF.plain, rgb: i ? scale(pen.rgb, 0.6) : DARK, rgb2: DARK, lies: false }, [[0, 0], [1, 0], [1, 1], [0, 1]])); y += s * 0.5 * rise * 0.62;
      w = body * 1.08; for (let i = 0; i < 3; i++) { const e = s * 0.17 * rise * 0.8; m.block(ringOf(w, w), y, y + e, { ...up, rgb: scale(up.rgb, i & 1 ? 1.06 : 0.95) }); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1], [1, 0], [-1, 0]]) m.lathe(a * w * 0.44, b * w * 0.44, [[w * 0.075, y + e], [w * 0.08, y + e * 1.25], [0.03, y + e * 1.75]], 6, up); y += e; w *= 0.72; } m.lathe(0, 0, [[w * 0.42, y], [w * 0.5, y + w * 0.3], [w * 0.3, y + w * 0.8], [0.06, y + w * 1.5]], 8, up); });
  },
  /** The Cham: towers of red brick, blind doors, steps toward the sky. */
  cham(m, q) {
    if (q.W / q.D > 1.8 || q.area < 14 || q.area > 420) { walls(m, q, { thick: 0.9, high: 1.7, stuff: STUFF.brick }); return; } const s = Math.sqrt(q.area) * 0.88, pen = wallPen(q, STUFF.brick, 0.98, { lies: 'foot' }), up = { ...pen, lies: false };
    m.at([0, 0, 0], q.turn, () => { m.block(ringOf(s * 1.12, s * 1.12), -0.8, 0.8, pen); m.taper(ringOf(s, s), 0.8, ringOf(s * 0.92, s * 0.92), s * 1.1, up); m.four(0, 0, () => m.box(s * 0.5, 0, s * 0.16, s * 0.34, 0.8, s * 0.72, up)); let y = s * 1.1, w = s * 1.02; const n = q.r(3) < 0.35 ? 1 : 3; for (let i = 0; i < n; i++) { const e = s * (0.36 - i * 0.06); m.block(ringOf(w, w), y, y + e * 0.2, up); m.taper(ringOf(w * 0.86, w * 0.86), y + e * 0.2, ringOf(w * 0.76, w * 0.76), y + e, up); y += e; w *= 0.72; } if (n === 3) m.taper(ringOf(w, w), y, ringOf(0.3, 0.3), y + w, up); else m.lid(ringOf(w, w), y, topPen(q, 0.7, { lies: false, paint: undefined })); });
  },
  /** The south of India: halls of pillars under slabs of granite, open on all sides. */
  mandapa(m, q) {
    if (q.high > 0) { massing(m, q); return; } const pen = wallPen(q, STUFF.ashlar, 1, { lies: 'foot' }), up = { ...pen, lies: false }; if (q.area < 7) { m.at([0, 0, 0], q.turn, () => m.box(0, 0, 0.6, 0.6, -0.5, 2.8, pen)); return; }
    if (q.area > 1100 || q.thin < 2.6 || q.area / (q.W * q.D) < 0.6) { walls(m, q, { thick: 1, high: 3, rooms: 0, low: 0.55, wave: 18, stuff: STUFF.ashlar }); return; }
    const floor = 0.9, h = 3.1 + 0.6 * q.r(1), gone = q.r(2) < 0.22; solid(m, q.ring, () => floor, pen, null, { step: 99 }); roof(m, q.ring, [], () => floor, topPen(q, 1, { lies: false }), { cell: net(q.area) * 1.4 }); m.at([0, floor, 0], q.turn, () => { const nx = clamp(Math.round(q.W / 2.8), 2, 11), nz = clamp(Math.round(q.D / 2.8), 2, 8); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const edge = i === 0 || j === 0 || i === nx - 1 || j === nz - 1; if (!edge && nx * nz > 40) continue; m.box((i / (nx - 1) - 0.5) * (q.W - 1.5), (j / (nz - 1) - 0.5) * (q.D - 1.5), 0.46, 0.46, 0, gone && q.r(50 + i * 9 + j) < 0.5 ? 1.2 : h, up, null); } });
    if (gone) return; const deck = inset(q.ring, -0.55) ?? q.ring; m.at([0, 0, 0], 0, () => { m.walls(deck, floor + h, floor + h + 0.42, { ...up, rgb: scale(up.rgb, 1.08) }); m.lid(deck, floor + h, { surf: SURF.plain, rgb: scale(DARK, 1.6), rgb2: DARK, lies: false }, -1); roof(m, deck, [], () => floor + h + 0.42, topPen(q, 1, { lies: false }), { cell: net(q.area) * 1.2 }); }); if (q.r(3) < 0.45) m.at([0, floor + h + 0.42, 0], q.turn, () => { let w = Math.min(q.W, q.D) * 0.34, y = 0; for (let i = 0; i < 3; i++) { m.box(-q.W * 0.24, 0, w, w, y, y + w * 0.42, { ...up, a: STUFF.brick }); y += w * 0.42; w *= 0.74; } });
  },
  /** Ceylon: groves of stone posts on low floors, where wooden halls stood. */
  lanka(m, q) {
    const pen = wallPen(q, STUFF.ashlar, 1, { lies: 'foot' }); if (q.area < 9) { m.box(0, 0, 0.4, 0.4, -0.5, 2.2, pen); return; } if (q.area / (q.W * q.D) < 0.6 || q.thin < 3) { walls(m, q, { thick: 0.8, high: 1.2, stuff: STUFF.brick }); return; }
    const h = 0.8, brick = { ...pen, a: STUFF.brick, rgb: mix(pen.rgb, [146, 88, 62], 0.5) }; solid(m, q.ring, () => h, brick, null, { step: 99 }); roof(m, q.ring, [], () => h, topPen(q, 1, { lies: false }), { cell: net(q.area) }); m.at([0, h, 0], q.turn, () => { const nx = clamp(Math.round(q.W / 2.6), 2, 10), nz = clamp(Math.round(q.D / 2.6), 2, 8); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const d = q.r(60 + i * 11 + j); if (d < 0.25) continue; m.at([(i / (nx - 1) - 0.5) * (q.W - 2), 0, (j / (nz - 1) - 0.5) * (q.D - 2)], d, () => m.box(0, 0, 0.32, 0.26, 0, d > 0.62 ? 2.6 : 0.6 + d, { ...pen, lies: false })); } });
  },
  /** The Andes: houses without roofs, two gables each, doors that narrow upward, stones that fit. */
  inca(m, q) {
    if (q.high > 0) { massing(m, q); return; } if (q.area < 12 || q.D > 13 || q.area / (q.W * q.D) < 0.78 || q.W > 48) { walls(m, q, { thick: 0.9, high: 1.9, rooms: 8, low: 0.5, wave: 14, stuff: STUFF.ashlar }); return; }
    const pen = wallPen(q, q.r(1) < 0.4 ? STUFF.ashlar : STUFF.stone, 1), top = topPen(q, 1.05), e = 2.3 + 0.4 * q.r(2), t = 0.75, w = q.W - t, d = q.D - t, s = (n) => 0.86 + 0.2 * q.r(n);
    m.at([0, 0, 0], q.turn, () => { const flat = (k, n) => (x, z) => e * s(n) * (0.86 + 0.2 * noise(x / 3, z / 3 + k, q.seed & 255)), doors = Math.max(1, Math.round(w / 6.5)); brokenWall(m, [w / 2, -d / 2], [-w / 2, -d / 2], t, flat(0, 5), pen, { crest: top }); for (let i = 0; i < doors; i++) { const a = (i / doors - 0.5) * w, b = ((i + 1) / doors - 0.5) * w, c = (a + b) / 2; brokenWall(m, [a, d / 2], [c - 0.55, d / 2], t, flat(9, 6), pen, { crest: top }); brokenWall(m, [c + 0.55, d / 2], [b, d / 2], t, flat(9, 6), pen, { crest: top }); }
      for (const k of [-1, 1]) { const x = (k * w) / 2, peak = q.r(12 + k) < 0.68 ? d * 0.62 : 0.3, g = (z) => e + peak * (1 - Math.abs(z) / (d / 2)); brokenWall(m, [x, (-k * -d) / 2], [x, (k * -d) / 2], t, (_, z) => g(z), pen, { step: d / 6, crest: top }); } holes(m, [-w / 2, -d / 2 + t / 2], [w / 2, -d / 2 + t / 2], { every: 1.7, wide: 0.45, y: 1.1, high: 0.6, near: true, off: 0.03 }); });
  },
  /** Clay that the rain has softened: thick, round-shouldered, the colour of the ground. */
  adobe(m, q) { walls(m, q, { thick: 1.7, high: 2.6, rooms: 9, low: 0.3, wave: 10, stuff: STUFF.mud, tall: q.r(5) < 0.2 ? 5 : 0 }); },
  /** Pueblos of thin sandstone: room beside room, round ones sunk among them. */
  pueblo(m, q) { if (q.W / q.D < 1.2 && q.ring.length > 9 && q.area < 420) { const r = Math.sqrt(q.area / Math.PI), pen = wallPen(q, STUFF.ashlar); ngon(0, 0, r - 0.4, 14).forEach((a, i, l) => brokenWall(m, l[(i + 1) % 14], a, 0.7, crest(q, 1.3, 0.6, 4), pen, { ends: false, crest: topPen(q) })); return; } walls(m, q, { thick: 0.7, high: 2.6, rooms: 4.4, low: 0.3, wave: 9, stuff: STUFF.ashlar }); },
  /** The north: a keep without its floors, windows full of sky, walls the ivy holds together. */
  castle(m, q) {
    if (q.high > 0 && q.high < 40) { const pen = wallPen(q, STUFF.stone), up = crest(q, 1.4, 0.2, 3); if (q.area > 40 && q.thin > 3) { const r = inset(q.ring, 0.7) ?? q.ring; r.forEach((a, i) => brokenWall(m, a, r[(i + 1) % r.length], 1.4, (x, z) => q.high - 1.2 + up(x, z), pen, { crest: topPen(q) })); return; } solid(m, q.ring, (x, z) => q.high - 1 + up(x, z), pen, topPen(q)); return; }
    if (q.W / q.D < 1.5 && q.area > 25 && q.area < 190) { const pen = wallPen(q, STUFF.stone), h = 7 + 8 * q.r(1), r = inset(q.ring, 0.8) ?? q.ring, up = (x, z) => h * (0.45 + 0.62 * noise(x / 5, z / 5, q.seed & 511)); r.forEach((a, i) => brokenWall(m, a, r[(i + 1) % r.length], 1.6, up, pen, { crest: topPen(q) })); q.ring.forEach((a, i) => { const b = q.ring[(i + 1) % q.ring.length]; for (const y of [2.6]) holes(m, a, b, { every: 4, wide: 0.7, y, high: 1.4 }); }); rubble(m, q, pen, 8); return; }
    walls(m, q, { thick: 1.3, high: 2.6, rooms: 9, low: 0.3, wave: 9, tall: 5 });
  },
};
/** Who builds what: the manner of the land, or plain walls. */
export const formOf = (q) => MANNERS[q.facts.manner] ?? MANNERS.walls;
