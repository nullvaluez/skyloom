import { hash, place } from '../land/streets.js';
import { offsetRings } from '../../toy-world/worker/sat-buildings/district-roofs.mjs';
import { pitchedRoofs } from '../city/worker/pitched.js';
import { buildFields, schoolBus, teamOf } from './fields.js';
import { Bricks, SURF } from './hall-kit.js';
import { roofLook } from './roof-look.js';
import { bannerOf, wordFor } from './signs.js';
import { USE } from './uses.js';

/**
 * The shops, schools, churches, offices, sheds and flats of a tile as geometry:
 * the map's plan, the roof the photograph shows, a front where the cars stand,
 * the names the map knows. Worker side, pure. Metres round each hall's middle,
 * x east, z south; a site adds its pad.
 */
const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)), paints = (...l) => l.map(hex), clamp = (v, a, b) => (v < a ? a : v > b ? b : v), pick = (l, r) => l[Math.min(l.length - 1, Math.floor(r * l.length))];
const BRICK = paints('#8d5a47', '#9c6a52', '#7c4f41', '#a57a60', '#86624f', '#6d4638', '#94705a'), RENDER = paints('#cdbd9b', '#bda988', '#ded3b7', '#c6bba6', '#a99a82', '#d9d3c4', '#b59a78', '#cbb08a'), STONE = paints('#a59a87', '#8f887a', '#b3a78f'), PANEL = paints('#d8d4c9', '#c4beb0', '#aeb0ae', '#e2dfd6', '#b9b09c', '#9fa5a8'), SIDING = paints('#d3ccba', '#b7b09f', '#a8aea9', '#8f979a', '#c8b999', '#e0dccf', '#7f878a', '#b19b7c');
const CLOTH = paints('#7a2420', '#1f4a34', '#22355e', '#5a4a33', '#8a6a2a', '#30343a', '#a8452a', '#2f5f73'), WHITE = [222, 220, 212], TRIM = [205, 198, 182], DARK = [58, 60, 63], ZINC = [150, 153, 152], WALK = [172, 168, 160];
/** Metres to the eaves where the map gives no height, storeys apart. */
const HIGH = { shops: 5.5, market: 8.2, pad: 4.7, bank: 4.6, office: 3.9, school: 4.7, care: 3.9, church: 6.4, shed: 7.4, storage: 2.9, flats: 2.95, rows: 2.95, barn: 4.4, shelter: 2.8, small: 3.1, hotel: 3.2, garage: 2.7, canopy: 5.6, pavilion: 3.5 };
/** How often each stands under slopes where the photograph does not say. */
const SLOPED = { church: 0.95, flats: 0.9, rows: 0.96, care: 0.65, bank: 0.5, office: 0.4, small: 0.75, pad: 0.25, storage: 1, barn: 1, garage: 0.85, shelter: 1, hotel: 0.3, shops: 0.06, shed: 0.12, market: 0, school: 0, pavilion: 1 };

const inside = (r, x, y) => { let a = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) a = !a; return a; };
const twice = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return a; };
/** Without repeated points and, with tol, without jogs smaller than that. */
function clean(ring, tol = 0.05) {
  const r = ring.filter((p, i) => { const q = ring[(i + 1) % ring.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.05; });
  for (let i = 0; i < r.length && r.length > 4;) { const a = r[(i + r.length - 1) % r.length], b = r[i], c = r[(i + 1) % r.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; if (Math.abs((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / l < tol) { r.splice(i, 1); i = Math.max(0, i - 1); } else i++; }
  return r;
}
/** Colour of a roof on the photograph, taken in sun through haze, as what it reflects. */
const roofPaint = (look, pitched) => { if (!look) return pitched ? [104, 96, 90] : [150, 147, 140]; const m = Math.max(1, look.light), want = pitched ? clamp(m * 0.62 + 22, 78, 122) : clamp(m * 0.86 + 2, 66, 208), keep = pitched ? 0.6 : 0.85; return look.rgb.map((v) => clamp((v * keep + m * (1 - keep)) * (want / m), 40, 214)); };

/** What a hall is made of before anything is drawn. ctx: { m, shift, site, ground, T }. */
function facts(h, ctx) {
  const { m, shift, site, ground, T } = ctx, ax = h.R.x * m, ay = h.R.y * m, turn = h.R.w >= h.R.d ? h.R.turn : h.R.turn + Math.PI / 2, dir = [Math.cos(turn), Math.sin(turn)], way = (r, s) => (twice(r) * s > 0 ? r : r.slice().reverse());
  const ring = way(clean(h.outer.map((p) => [p.x * m - ax, p.y * m - ay])), 1), holes = h.holes.map((q) => way(clean(q.map((p) => [p.x * m - ax, p.y * m - ay])), -1)).filter((q) => q.length > 2 && Math.abs(twice(q)) > 30), r = (n) => hash(h.seed, n * 7919 + 5);
  const at = (x, z) => { const i = Math.floor((x + ax + shift) / site.cell), j = Math.floor((z + ay + shift) / site.cell); return i < 0 || j < 0 || i >= site.n || j >= site.n ? -1 : j * site.n + i; }, rim = (p) => p[0] + ax < 0.3 || p[1] + ay < 0.3 || p[0] + ax > T - 0.3 || p[1] + ay > T - 0.3;
  const edges = ring.map((a, i) => {
    const b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; let lot = 0, all = 0, green = 0, made = 0;
    if (l > 3) for (const t of [0.2, 0.5, 0.8]) for (const d of [4, 9, 15, 22, 30]) { const x = a[0] + (b[0] - a[0]) * t + n[0] * d, z = a[1] + (b[1] - a[1]) * t + n[1] * d; if (d > 4 && inside(ring, x, z)) break; const q = at(x, z), s = q < 0 ? 0 : site.solid[q]; all++; if (s === 3) break; lot += s === 6 ? 1 : s === 1 ? 0.6 : 0; if (q >= 0 && s !== 6 && s !== 1) { if (ground.made[q] > 6) { lot += 0.35; made++; } else if (ground.made[q] < -20) green++; } else if (s) made++; }
    return { a, b, l, n, cut: rim(a) && rim(b), lot: all ? lot / 15 : 0, paved: made / Math.max(1, all), green: green / Math.max(1, all) };
  });
  for (const p of h.names) { const x = p.x * m - ax, z = p.y * m - ay; let best = null, d = 14; for (const e of edges) { const t = clamp(((x - e.a[0]) * (e.b[0] - e.a[0]) + (z - e.a[1]) * (e.b[1] - e.a[1])) / (e.l * e.l), 0, 1), q = Math.hypot(e.a[0] + (e.b[0] - e.a[0]) * t - x, e.a[1] + (e.b[1] - e.a[1]) * t - z); if (q < d) { d = q; best = e; } } if (best) best.lot += 0.12; }
  const open = edges.filter((e) => !e.cut && e.l > 3), front = open.slice().sort((a, b) => b.lot * Math.min(b.l, 45) - a.lot * Math.min(a.l, 45))[0] ?? edges[0], look = roofLook(site, ground, inside, h.outer.map((p) => [p.x * m + shift, p.y * m + shift]), { x: ax + shift, y: ay + shift, w: h.R.w * m, d: h.R.d * m, turn: h.R.turn });
  for (const e of edges) { const facing = e.n[0] * front.n[0] + e.n[1] * front.n[1]; e.front = !e.cut && e.l > 5 && facing > -0.25 && e.lot > 0.42 * front.lot && e.lot > 0.08; e.rear = !e.cut && facing < -0.35; }
  front.front = true;
  let sloped = SLOPED[h.use] ?? 0; const lived = h.use === USE.flats || h.use === USE.rows; if (look && !(lived && look.light < 170 && h.D < 32)) sloped = look.light > 178 && h.use !== USE.storage && h.use !== USE.barn ? 0 : sloped + clamp((look.facets - 11) / 9, -0.5, 0.75) * (h.D < 38 || h.use === USE.school ? 1 : 0.3) - (look.light < 90 && look.facets < 9 ? 0.4 : 0);
  if (h.use === USE.small && (look?.light ?? 0) < 178) sloped = Math.max(sloped, 0.94); // among homes a deck is rare, and shingles in haze look even
  return { ring, holes, edges, front, look, r, at, ax, ay, dir, pitched: r(1) < sloped && h.use !== USE.market && !holes.length && (h.D < 46 || h.use === USE.school) };
}

/** Slopes over the plan: from CITY's roof builder where the plan is made of rectangles, else a hip all round with a level top. Returns the height of the walls. */
function slopes(b, h, f, ctx, eave, { shape, steep = 1, surf, wall, cap = 9 }) {
  const { m } = ctx, unit = (r) => r.map((p) => ({ x: p[0] / m, y: p[1] / m })), rgb = f.roof, half = h.D / 2; let ring = f.ring, roofs = null;
  for (const tol of [0.05, 0.9, 1.7]) { ring = clean(f.ring, tol); roofs = ring.length < 27 && pitchedRoofs([unit(ring)], { m, H: eave + Math.min(half * (shape === 'low' ? 0.13 : 0.55), shape === 'low' ? 2.2 : 4.5), shape, seed: h.seed & 63, party: () => false }); if (roofs) break; }
  if (roofs) {
    const up = (y) => eave + (y - roofs.eave) * steep, P = (p) => [p.x * m, up(p.h), p.y * m];
    for (const face of roofs.faces) {
      const q = face.map(P), [a, c, d] = q, e1 = [a[0] - d[0], a[1] - d[1], a[2] - d[2]], e2 = [c[0] - d[0], c[1] - d[1], c[2] - d[2]]; let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; const l = Math.hypot(...n) || 1; n = n.map((v) => (v / l) * (n[1] < 0 ? -1 : 1));
      const lo = q.at(-1), le = q.at(-2), long = Math.hypot(le[0] - lo[0], le[2] - lo[2]) || 1, dx = (le[0] - lo[0]) / long, dz = (le[2] - lo[2]) / long, uv = (p) => { const u = (p[0] - lo[0]) * dx + (p[2] - lo[2]) * dz, w = Math.hypot(p[0] - lo[0] - dx * u, p[1] - lo[1], p[2] - lo[2] - dz * u); return [u, w]; };
      const four = q.length === 3 ? [q[1], q[2], q[0], q[0]] : [q[3], q[2], q[1], q[0]], t = four.map(uv); // eave to the ridge
      b.quad(...four, n, [0, 0, 1, 1], long, t[2][1], { surf, rgb, near: 0 }); const o = b.out.aSpan; t.forEach(([u, v], i) => { const k = o.length - 16 + i * 4; o[k] = Math.round(u * 50); o[k + 1] = Math.round(v * 50); });
      b.quad([lo[0], lo[1] - 0.22, lo[2]], [le[0], le[1] - 0.22, le[2]], le, lo, [dz, 0, -dx], [0, 0, long, 0.22], long, 0.22, { surf: SURF.paint, rgb: WHITE, near: 1 }); // the gutter
    }
    for (const [p, q, t] of roofs.gables) { const A = P(p), B = P(q), Q = P(t), l = Math.hypot(A[0] - B[0], A[2] - B[2]) || 1; const n = [(B[2] - A[2]) / l, 0, -(B[0] - A[0]) / l], s = n[0] * (A[0] - Q[0] * 0) + n[2] * A[2] < 0 ? -1 : 1; b.quad(s > 0 ? B : A, s > 0 ? A : B, Q, Q, [n[0] * s, 0, n[2] * s], [0, eave, l, Q[1]], l, eave, { ...wall, surf: SURF.wall, b: 1 }); }
    b.deck([f.ring], eave - 0.04, { surf: SURF.gravel, rgb }, f.dir); // corners no slope reaches
    return;
  }
  const run = Math.min(half * 0.62, 5.5), rings = [clean(f.ring, 0.9)], over = offsetRings([unit(rings[0])], -0.4 / m)?.[0], inn = offsetRings([unit(rings[0])], run / m)?.[0] ?? offsetRings([unit(rings[0])], (run * 0.4) / m)?.[0], rise = Math.min(run * 0.5, cap);
  if (!inn) { b.deck([f.ring], eave + 0.05, { surf: SURF.gravel, rgb }, f.dir); return; }
  const lo = over ?? unit(rings[0]), n = lo.length;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, A = lo[i], B = lo[j], C = inn[j], D = inn[i], l = Math.hypot(B.x - A.x, B.y - A.y) * m || 1, nx = ((B.y - A.y) * m) / l, nz = (-(B.x - A.x) * m) / l, w = Math.hypot(run, rise); b.quad([B.x * m, eave - 0.12, B.y * m], [A.x * m, eave - 0.12, A.y * m], [D.x * m, eave + rise, D.y * m], [C.x * m, eave + rise, C.y * m], [(nx * rise) / w, run / w, (nz * rise) / w], [0, 0, l, w], l, w, { surf, rgb }); }
  b.deck([inn.map((p) => [p.x * m, p.y * m])], eave + rise, { surf, rgb }, f.dir);
}

/** A deck sunk behind its parapet: the inner side and the coping. lip(edge): metres it stands over the roof. */
function flat(b, h, f, ctx, H, lip, rgbWall) {
  const { m } = ctx, rings = [f.ring, ...f.holes], unit = rings.map((r) => r.map((p) => ({ x: p[0] / m, y: p[1] / m }))), inn = offsetRings(unit, 0.36 / m), white = (f.look?.light ?? 150) > 150;
  b.deck(rings, H, { surf: white || h.area > 900 ? SURF.deck : SURF.gravel, rgb: f.roof, a: h.use === USE.market && h.area > 2600 ? 1 : 0 }, f.dir);
  if (!inn) return;
  rings.forEach((r, k) => r.forEach((p, i) => {
    const j = (i + 1) % r.length, e = k ? null : f.edges[i]; if (e?.cut) return;
    const q = r[j], P = [inn[k][i].x * m, inn[k][i].y * m], Q = [inn[k][j].x * m, inn[k][j].y * m], y = H + lip(e), l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, n = [(q[1] - p[1]) / l, 0, -(q[0] - p[0]) / l], pen = { surf: SURF.paint, rgb: TRIM, b: 0 };
    b.quad([P[0], H, P[1]], [Q[0], H, Q[1]], [Q[0], y, Q[1]], [P[0], y, P[1]], [-n[0], 0, -n[2]], [0, 0, l, y - H], l, y - H, { surf: SURF.paint, rgb: rgbWall.map((v) => v * 0.86) });
    b.quad([q[0], y, q[1]], [p[0], y, p[1]], [P[0], y, P[1]], [Q[0], y, Q[1]], [0, 1, 0], [0, 0, l, 0.36], l, 0.36, pen);
  }));
}
/** Machines on a deck, clear of its edge, in rows along the building. */
function units(b, h, f, H, each_, most) {
  const n = Math.min(most, Math.round(h.area / each_)), [c, s] = f.dir; if (!n) return;
  const rows = Math.max(1, Math.round(Math.sqrt((n * h.D) / h.W))), cols = Math.ceil(n / rows);
  for (let i = 0; i < cols * rows; i++) {
    const u = ((i % cols) + 0.5 + 0.6 * (f.r(100 + i) - 0.5)) / cols - 0.5, v = (Math.floor(i / cols) + 0.5 + 0.7 * (f.r(200 + i) - 0.5)) / rows - 0.5, big = f.r(300 + i), w = 1.7 + 2.4 * big * big, d = 1.5 + 0.9 * f.r(400 + i), x = u * h.W * c - v * h.D * s, z = u * h.W * s + v * h.D * c;
    if (![[1, 1], [1, -1], [-1, 1], [-1, -1]].every(([p, q]) => inside(f.ring, x + p * (w / 2 + 2) * c - q * (d / 2 + 2) * s, z + p * (w / 2 + 2) * s + q * (d / 2 + 2) * c))) continue;
    const tone = 128 + 60 * f.r(500 + i); b.box(x, z, [c, s], w, d, H, H + 0.35 + 0.8 + 0.7 * big, { surf: SURF.unit, a: 1, rgb: [tone, tone, tone * 0.98] }, { surf: SURF.unit, a: 0, rgb: [tone, tone, tone * 0.98] });
  }
}
/** Point of an edge s metres from its left end as one sees it, out metres before it. */
const along = (e, s, out = 0) => { const t = 1 - s / e.l; return [e.a[0] + (e.b[0] - e.a[0]) * t + e.n[0] * out, e.a[1] + (e.b[1] - e.a[1]) * t + e.n[1] * out]; };
const across = (e) => [(e.a[0] - e.b[0]) / e.l, (e.a[1] - e.b[1]) / e.l];
/** Shaft of a truck's trailer, tail to the wall. */
function trailer(b, x, z, [nx, nz], tone, near = 0) { const c = [nx, nz], X = x + nx * 7.6, Z = z + nz * 7.6; b.box(X, Z, c, 14.4, 2.55, 1.05, 4.05, { surf: SURF.paint, rgb: tone }, { surf: SURF.paint, rgb: tone.map((v) => v * 0.94) }, false); b.box(X - nx * 4.6, Z - nz * 4.6, c, 2.6, 2.4, 0, 1.05, { surf: SURF.paint, rgb: DARK, near }, null); b.box(X + nx * 4.6, Z + nz * 4.6, c, 0.5, 1.8, 0, 1.05, { surf: SURF.paint, rgb: DARK, near: 1 }, null); }
/** A flat roof on posts over a rectangle, lit from below. */
function shade(b, x, z, dir, w, d, y0, y1, band, soffit, posts, thick = 0.32) {
  b.box(x, z, dir, w, d, y0, y1, band, { surf: SURF.paint, rgb: [206, 204, 197] }, soffit);
  const nu = Math.max(2, Math.round(w / 7.5)), nv = d > 6.5 ? 2 : 1; if (posts) for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const u = ((i + 0.5) / nu - 0.5) * w, v = nv > 1 ? (j - 0.5) * d * 0.56 : 0; b.box(x + u * dir[0] - v * dir[1], z + u * dir[1] + v * dir[0], dir, thick, thick, -0.3, y0, posts, null); }
}

/** Shop fronts along an edge: bays with glass, a band for names, raised parts, awnings or a covered walk. */
function shopFront(b, h, f, e, H, names, { style, wall, second, unit = 7.8, big = null }) {
  const n = Math.max(1, Math.round(e.l / unit)), w = e.l / n, slots = new Array(n).fill(null), [ux, uz] = across(e), r = (k) => hash(h.seed, Math.round(e.a[0] * 7 + e.a[1] * 13), k);
  b.wall(e.a, e.b, -4, H + 0.95, { surf: SURF.shop, a: style, b: n, rgb: wall, rgb2: second, glow: names.length ? 255 : 150 });
  for (const p of names.sort((a, c) => c.text.length - a.text.length)) { let k = clamp(Math.floor(p.s / w), 0, n - 1); for (let d = 0; d < n; d++) { const t = [k + d, k - d].find((q) => q >= 0 && q < n && !slots[q]); if (t !== undefined) { k = t; break; } } slots[k] ??= p; }
  const walk = style !== 2 && r(1) < 0.42 && e.l > 14; if (walk) { const [x, z] = along(e, e.l / 2, 1.35); b.box(x, z, [ux, uz], e.l - 0.6, 2.7, 3.25, 3.62, { surf: SURF.paint, rgb: TRIM }, { surf: SURF.seam, rgb: f.roof.map((v) => v * 0.8) }, { surf: SURF.lit, a: 1, rgb: WHITE, glow: 70 }); for (let i = 0; i <= n; i++) { const [px, pz] = along(e, clamp(i * w, 0.5, e.l - 0.5), 2.5); b.box(px, pz, [ux, uz], 0.42, 0.42, -0.4, 3.25, { surf: SURF.wall, a: style & 1 ? 2 : 1, rgb: second, near: 1 }, null); } }
  const raised = new Map(), count = e.l > 26 ? 1 + Math.floor(e.l / 46) : 0; for (let i = 0; i < count; i++) raised.set(clamp(Math.round(((i + 0.5 + 0.5 * (r(5 + i) - 0.5)) / count) * n - 0.5), 0, n - 1), 1); if (e.l > 40 && r(9) < 0.6) { raised.set(0, 1); raised.set(n - 1, 1); }
  for (let i = 0; i < n; i++) {
    const s = (i + 0.5) * w, [x, z] = along(e, s), up = raised.has(i) && e.l > 20, k = r(20 + i); let top = H + 0.95;
    if (up) { const high = 1.5 + 1.3 * r(40 + i), wide = Math.min(w * 1.02, 10); top = H + 0.95 + high; const [X, Z] = along(e, s, -0.5); b.box(X, Z, [ux, uz], wide, 2, -1, top, { surf: SURF.shop, a: (style + 1) & 3, b: 1, rgb: r(60 + i) < 0.5 ? second : wall, rgb2: wall, glow: 220 }, { surf: SURF.paint, rgb: TRIM }); if (r(70) < 0.4) b.cone(X, Z, 4, wide * 0.74, 0.1, top, top + 2.2, { surf: SURF.shingle, rgb: f.roof.map((v) => Math.min(130, v)) }, Math.atan2(uz, ux) + Math.PI / 4); else b.box(X, Z, [ux, uz], wide + 0.5, 2.5, top, top + 0.35, { surf: SURF.paint, rgb: TRIM }, { surf: SURF.paint, rgb: TRIM }); }
    const p = slots[i] ?? (h.use === USE.market || r(80 + i) > 0.55 ? null : { text: wordFor(r(90 + i)), cls: 'shop' }), out = up ? 0.7 : 0.4;
    if (p) { const q = bannerOf(p.text, p.cls, k), size = up ? 1.35 : 0.95; b.text(p.text, [x + e.n[0] * out, (up ? H + 0.35 : Math.min(H - 0.9, 4.25)) + (walk ? 0.1 : 0), z + e.n[1] * out], e.n, size, q.ink, w * 0.88, { glow: 200 }); }
    if (!walk && !up && k < 0.62) { const c = p ? bannerOf(p.text, p.cls, k).cloth : pick(CLOTH, r(110)), half_ = w * 0.42, A = along(e, s - half_, 0.05), B = along(e, s + half_, 0.05), C = along(e, s + half_, 1.25), D = along(e, s - half_, 1.25); b.quad([D[0], 2.62, D[1]], [C[0], 2.62, C[1]], [B[0], 3.42, B[1]], [A[0], 3.42, A[1]], [e.n[0] * 0.55, 0.83, e.n[1] * 0.55], [0, 0, w * 0.84, 1.45], w * 0.84, 1.45, { surf: SURF.awning, a: r(120) < 0.3 ? 1 : 0, rgb: c, rgb2: WHITE }); }
  }
  // Light from the windows on the walk.
  for (let s = 5; s < e.l; s += 9) { const [x, z] = along(e, s, 3.2); f.lamps.push([x, z, 9, 1.3]); }
}
/** The big store's front: a wide portal of glass with its name over it. */
function portal(b, h, f, e, H, name, { wall, second }) {
  const w = clamp(e.l * 0.34, 9, 24), [ux, uz] = across(e), [x, z] = along(e, e.l * (0.36 + 0.28 * f.r(31)), 0.4), top = H + 2.6 + 1.2 * f.r(32), q = bannerOf(name?.text ?? wordFor(f.r(33), true), name?.cls, f.r(34));
  b.box(x, z, [ux, uz], w, 3.4, -1, top, { surf: SURF.shop, a: 3, b: Math.max(1, Math.round(w / 6)), rgb: f.r(35) < 0.55 ? second : wall, rgb2: TRIM, glow: 255 }, { surf: SURF.paint, rgb: TRIM }); b.box(x, z, [ux, uz], w + 0.7, 4.0, top, top + 0.4, { surf: SURF.paint, rgb: TRIM }, { surf: SURF.paint, rgb: TRIM });
  b.text(q.text, [x + e.n[0] * 1.8, H - 0.2, z + e.n[1] * 1.8], e.n, clamp(w * 0.17, 1.6, 2.8), q.ink, w * 0.9, { glow: 255 });
  shade(b, x + e.n[0] * 3.2, z + e.n[1] * 3.2, [ux, uz], w * 0.86, 3, 3.5, 3.95, { surf: SURF.paint, rgb: q.cloth }, { surf: SURF.lit, a: 1, rgb: WHITE, glow: 90 }, { surf: SURF.paint, rgb: TRIM }, 0.45);
  f.lamps.push([x + e.n[0] * 7, z + e.n[1] * 7, 20, 2.2]);
}
/** Doors for lorries, and lorries at some. */
function docks(b, h, f, e, H, wall, from, to, share) {
  const A = along(e, to), B = along(e, from), n = Math.max(1, Math.floor((to - from) / 4.1)), w = (to - from) / n; b.wall([A[0] + e.n[0] * 0.05, A[1] + e.n[1] * 0.05], [B[0] + e.n[0] * 0.05, B[1] + e.n[1] * 0.05], 0, H * 0.99, { surf: SURF.dock, b: n, rgb: wall, glow: 120 });
  for (let i = 0; i < n; i++) { if (f.r(600 + i) > share) continue; const [x, z] = along(e, from + (i + 0.5) * w, 0.35), t = f.r(630 + i); let free = true; for (const d of [6, 11, 15]) { const q = f.at(x + e.n[0] * d, z + e.n[1] * d); if (q < 0 || f.site.solid[q] === 3 || f.site.solid[q] === 1 || inside(f.ring, x + e.n[0] * d, z + e.n[1] * d)) free = false; } if (free) trailer(b, x, z, e.n, t < 0.6 ? [214, 214, 208] : t < 0.75 ? [120, 124, 128] : pick(CLOTH, f.r(640 + i)), 1); }
}
/** Letters on a post by the road, prices below. */
function pylon(b, x, z, dir, words, high, prices) { const n = [-dir[1], dir[0]], q = bannerOf(words, 'fuel', 0.4); b.box(x, z, dir, 0.4, 0.4, -0.3, high - 2.6, { surf: SURF.paint, rgb: ZINC }, null); b.box(x, z, dir, 2.9, 0.5, high - 2.6, high, { surf: SURF.lit, a: 0, rgb: q.cloth, glow: 60 }, { surf: SURF.paint, rgb: ZINC }); for (const k of [1, -1]) { const N = [n[0] * k, n[1] * k], y = high - (prices ? 0.95 : 1.55); b.text(words, [x + N[0] * 0.28, y, z + N[1] * 0.28], N, 0.62, [250, 248, 240], 2.6, { glow: 230 }); if (prices) { b.text(prices, [x + N[0] * 0.28, high - 2.2, z + N[1] * 0.28], N, 0.78, [255, 196, 90], 2.4, { glow: 255 }); } } }

/** The walls of a plan, each edge with its pen; those on the tile's edge are left out. */
const walls = (b, f, H, pen, lip = () => 0) => { f.rim = (e) => H + lip(e); for (const e of f.edges) if (!e.done && !e.cut) b.wall(e.a, e.b, -4, H + lip(e), typeof pen === 'function' ? pen(e) : pen); for (const r of f.holes) r.forEach((p, i) => b.wall(p, r[(i + 1) % r.length], -4, H + lip(null), typeof pen === 'function' ? pen(f.front) : pen)); };

const BUILD = {
  shops(b, h, f, ctx) {
    const H = h.high ? clamp(h.high, 4.6, 9) : HIGH.shops, style = Math.floor(f.r(2) * 4), wall = pick(style & 1 ? BRICK : RENDER, f.r(3)), second = pick(style & 1 ? RENDER : f.r(4) < 0.6 ? BRICK : STONE, f.r(5)), fronts = f.edges.filter((e) => e.front);
    for (const p of h.names) { const x = p.x * ctx.m - f.ax, z = p.y * ctx.m - f.ay; let best = null, d = 1e9; for (const e of fronts) { const t = clamp(((x - e.b[0]) * (e.a[0] - e.b[0]) + (z - e.b[1]) * (e.a[1] - e.b[1])) / (e.l * e.l), 0, 1), [X, Z] = along(e, t * e.l), q = Math.hypot(X - x, Z - z) - e.l * 0.05; if (q < d) { d = q; best = e; p.s = t * e.l; } } (best.names ??= []).push(p); }
    const deep = (e) => { const [x, z] = along(e, e.l / 2); let d = 4; while (d < 70 && inside(f.ring, x - e.n[0] * d, z - e.n[1] * d)) d += 4; return d; }, large = h.names.find((p) => p.cls === 'grocery'), anchor = h.use === USE.market ? (large && fronts.find((e) => e.l > 12 && e.names?.includes(large))) || fronts.filter((e) => e.l > 12).sort((p, q) => deep(q) * Math.min(q.l, 60) - deep(p) * Math.min(p.l, 60))[0] : null;
    for (const e of fronts) { e.done = true; if (e === anchor) { const first = large ?? e.names?.[0]; b.wall(e.a, e.b, -4, H + 0.95, { surf: SURF.wall, a: 7, b: 4, rgb: wall, rgb2: second }); portal(b, h, f, e, H, first, { wall, second }); } else shopFront(b, h, f, e, h.use === USE.market && deep(e) < 34 ? Math.min(H, 5.8) : H, e.names ?? [], { style, wall, second }); }
    walls(b, f, H, { surf: SURF.wall, a: h.use === USE.market ? 7 : 1, b: 2, rgb: wall, rgb2: second }, () => 0.5);
    const rear = f.edges.filter((e) => e.rear && e.l > 15).sort((p, q) => q.l - p.l)[0]; if (rear && h.area > 2200) docks(b, h, f, rear, H, wall.map((v) => v * 0.94), rear.l * 0.3, Math.min(rear.l * 0.9, rear.l * 0.3 + (h.area > 5000 ? 25 : 9)), 0.5);
    flat(b, h, f, ctx, H, (e) => (e?.front ? 0.95 : 0.5), wall); units(b, h, f, H, h.use === USE.market ? 210 : 115, 46);
  },
  market: (...q) => BUILD.shops(...q),
  pad(b, h, f, ctx) {
    const name = h.names[0], q = bannerOf(name?.text ?? wordFor(f.r(8), true), name?.cls, f.r(6)), H = h.high ? clamp(h.high, 4, 8) : HIGH.pad, brick = f.r(3) < 0.45, wall = pick(brick ? BRICK : RENDER, f.r(4)), second = brick ? pick(RENDER, f.r(5)) : pick(STONE, f.r(5)), e = f.front, [ux, uz] = across(e);
    walls(b, f, H, (w) => (w.rear ? { surf: SURF.wall, a: brick ? 1 : 3, b: 2, rgb: wall, rgb2: second } : { surf: SURF.shop, a: brick ? 1 : 2, b: Math.max(1, Math.round(w.l / 5.5)), rgb: wall, rgb2: second, glow: 235 }), () => (f.pitched ? 0 : 0.8));
    if (f.pitched) slopes(b, h, f, ctx, H, { shape: f.r(7) < 0.5 ? 'hip' : 'gable', surf: SURF.shingle, wall: { a: 3, rgb: wall, rgb2: second } });
    else {
      flat(b, h, f, ctx, H, () => 0.8, wall); units(b, h, f, H, 75, 6);
      for (const w of f.edges) if (!w.cut && w.l > 5) { const [x, z] = along(w, w.l / 2, 0.12); b.box(x, z, across(w), w.l - 0.1, 0.24, H + 0.25, H + 0.72, { surf: SURF.lit, a: 0, rgb: q.cloth, glow: 90 }, { surf: SURF.paint, rgb: TRIM }); }
      const w = clamp(e.l * 0.4, 4, 7), [x, z] = along(e, e.l * (f.r(9) < 0.5 ? 0.28 : 0.72), -1.4), top = H + 2 + 1.2 * f.r(10); b.box(x, z, [ux, uz], w, 3.6, -1, top, { surf: SURF.shop, a: 3, b: 1, rgb: second, rgb2: wall, glow: 235 }, { surf: SURF.paint, rgb: TRIM }); e.at = [x + e.n[0] * 1.9, z + e.n[1] * 1.9, w, top - 1.5];
    }
    const [x, z, w, y] = e.at ?? [...along(e, e.l / 2, 0.2), e.l * 0.7, H - 1.05]; if (f.pitched) b.box(x - e.n[0] * 0.1, z - e.n[1] * 0.1, [ux, uz], Math.min(w, 7), 0.16, y - 0.3, y + 1.05, { surf: SURF.paint, rgb: q.cloth }, null);
    b.text(q.text, [x + e.n[0] * 0.04, y, z + e.n[1] * 0.04], e.n, 0.85, f.pitched ? WHITE : q.ink, Math.min(w, 9) * 0.92, { glow: 235 });
    // The window one drives up to, under a small roof.
    const side = f.edges.find((w_) => !w_.cut && !w_.front && !w_.rear && w_.l > 7); if (side && f.r(11) < 0.6) { const [X, Z] = along(side, side.l * 0.4, 2); shade(b, X, Z, across(side), 4.6, 3.6, 3, 3.4, { surf: SURF.paint, rgb: q.cloth }, { surf: SURF.lit, a: 1, rgb: WHITE, glow: 90 }, { surf: SURF.paint, rgb: TRIM }); }
    for (const w_ of f.edges) if (w_.front) { const [X, Z] = along(w_, w_.l / 2, 4); f.lamps.push([X, Z, 13, 1.7]); }
    f.sign = { text: q.text, high: 6.5 };
  },
  bank(b, h, f, ctx) {
    const name = h.names[0], q = bannerOf(name?.text ?? 'Bank', 'bank', f.r(6)), H = h.high ? clamp(h.high, 4, 8) : HIGH.bank, wall = pick(f.r(3) < 0.75 ? BRICK : RENDER, f.r(4)), e = f.front;
    walls(b, f, H, (w) => ({ surf: SURF.office, a: 0, b: 1, rgb: wall, rgb2: WHITE, glow: 90 }), () => (f.pitched ? 0 : 0.9));
    if (f.pitched) slopes(b, h, f, ctx, H, { shape: 'hip', surf: SURF.shingle, wall: { a: 1, rgb: wall } }); else { flat(b, h, f, ctx, H, () => 0.9, wall); units(b, h, f, H, 120, 4); }
    const [x, z] = along(e, e.l / 2, 0.1), [ux, uz] = across(e), w = Math.min(e.l * 0.5, 7); b.box(x + e.n[0] * 0.6, z + e.n[1] * 0.6, [ux, uz], w, 1.4, H - 1.3, H + 0.5, { surf: SURF.paint, rgb: q.cloth }, { surf: SURF.paint, rgb: TRIM }); b.text(q.text, [x + e.n[0] * 1.36, H - 0.85, z + e.n[1] * 1.36], e.n, 0.75, WHITE, w * 0.9, { glow: 235 });
    const side = f.edges.filter((w_) => !w_.cut && w_ !== e && w_.l > 5).sort((p, q_) => q_.paved - p.paved)[0]; if (side) { const [X, Z] = along(side, side.l / 2, 5); shade(b, X, Z, across(side), Math.min(side.l, 9), 9.6, 3.4, 4.2, { surf: SURF.paint, rgb: WHITE }, { surf: SURF.lit, a: 1, rgb: WHITE, glow: 110 }, { surf: SURF.wall, a: 1, rgb: wall }, 0.8); f.lamps.push([X, Z, 12, 1.6]); }
    f.sign = { text: q.text, high: 5.2 };
  },
  office(b, h, f, ctx) {
    const storeys = h.high ? clamp(Math.round(h.high / 3.7), 1, 4) : h.area > 1100 && f.r(2) < 0.5 ? 2 : 1, H = h.high ? clamp(h.high, 3.3, 15) : storeys * HIGH.office, band = f.r(6) < 0.45 && !f.pitched, brick = f.r(3) < 0.68, wall = pick(brick ? BRICK : f.r(12) < 0.6 ? RENDER : PANEL, f.r(4)), e = f.front, [ux, uz] = across(e), pen = { surf: SURF.office, a: band ? 1 : 0, b: storeys, rgb: wall, rgb2: brick ? TRIM : pick(STONE, f.r(5)), glow: 80 };
    walls(b, f, H, pen, () => (f.pitched ? 0 : 0.8));
    if (f.pitched) slopes(b, h, f, ctx, H, { shape: f.r(7) < 0.65 ? 'hip' : 'gable', surf: SURF.shingle, wall: { a: brick ? 1 : 0, rgb: wall } }); else { flat(b, h, f, ctx, H, () => 0.8, wall); units(b, h, f, H, 170, 14); }
    const [x, z] = along(e, e.l / 2, 1.2), w = clamp(e.l * 0.2, 3.4, 8); if (f.pitched) { b.gable(x, z, [e.n[0], e.n[1]], 2.6, w, 3, w * 0.3, { surf: SURF.shingle, rgb: f.roof }, { surf: SURF.paint, rgb: WHITE }); for (const k of [-1, 1]) b.box(x + ux * k * (w / 2 - 0.3) + e.n[0], z + uz * k * (w / 2 - 0.3) + e.n[1], [ux, uz], 0.34, 0.34, -0.3, 3, { surf: SURF.paint, rgb: WHITE, near: 1 }, null); } else shade(b, x, z, [ux, uz], w, 2.6, 3, 3.4, { surf: SURF.paint, rgb: TRIM }, { surf: SURF.lit, a: 1, rgb: WHITE, glow: 80 }, { surf: SURF.paint, rgb: TRIM });
    if (h.names[0]) b.text(h.names[0].text, [x + e.n[0] * (f.pitched ? -1.05 : 1.36), f.pitched ? H - 0.75 : 3.45, z + e.n[1] * (f.pitched ? -1.05 : 1.36)], e.n, 0.5, f.pitched ? WHITE : DARK, w * 1.6, { glow: 120 });
    f.lamps.push([x + e.n[0] * 2, z + e.n[1] * 2, 9, 0.9]);
  },
  care(b, h, f, ctx) { f.pitched ||= h.D < 30 && f.r(13) < 0.5; BUILD.office(b, h, f, ctx); },
  school(b, h, f, ctx) {
    const H = h.high ? clamp(h.high, 4.4, 13) : h.area > 7000 && f.r(2) < 0.4 ? 8.2 : HIGH.school, storeys = H > 6.6 ? Math.round(H / 4) : 1, wall = pick(BRICK, f.r(3)), second = f.r(5) < 0.5 ? pick(RENDER, f.r(4)) : pick(BRICK, f.r(4)), e = f.front, [ux, uz] = across(e), team = teamOf(f.ax + ctx.shift + ctx.world[0], f.ay + ctx.shift + ctx.world[1]);
    walls(b, f, H, { surf: SURF.school, a: Math.floor(f.r(7) * 2), b: storeys, rgb: wall, rgb2: second, glow: 60 }, () => (f.pitched ? 0 : 0.7)); if (f.pitched) slopes(b, h, f, ctx, H, { shape: 'gable', surf: SURF.seam, wall: { a: 1, rgb: wall } }); else flat(b, h, f, ctx, H, () => 0.7, wall);
    // The gym stands where the plan is widest.
    let best = null; for (let i = 0; i < 40; i++) for (let j = 0; j < 40; j++) { const u = (i / 39 - 0.5) * h.W, v = (j / 39 - 0.5) * h.D, x = u * f.dir[0] - v * f.dir[1], z = u * f.dir[1] + v * f.dir[0]; if (!inside(f.ring, x, z)) continue; let d = 99; for (const q of f.edges) { const t = clamp(((x - q.a[0]) * (q.b[0] - q.a[0]) + (z - q.a[1]) * (q.b[1] - q.a[1])) / (q.l * q.l), 0, 1); d = Math.min(d, Math.hypot(q.a[0] + (q.b[0] - q.a[0]) * t - x, q.a[1] + (q.b[1] - q.a[1]) * t - z)); } if (!best || d > best.d) best = { x, z, d }; }
    if (best?.d > 9.5 && !f.pitched) { const w = Math.min(best.d * 1.5, 36), d = Math.min(best.d * 1.25, 27), top = H + 4.4; b.box(best.x, best.z, f.dir, w, d, H, top + 0.6, { surf: SURF.wall, a: 1, b: 2, rgb: wall, rgb2: second }, null); b.box(best.x, best.z, f.dir, w - 0.7, d - 0.7, top - 0.1, top, null, { surf: SURF.deck, rgb: f.roof.map((v) => v * 0.97) }); f.gym = best; }
    if (!f.pitched) units(b, h, f, H, 330, 20);
    const [x, z] = along(e, e.l / 2, 2.6), w = clamp(e.l * 0.3, 7, 15); shade(b, x, z, [ux, uz], w, 5.6, 3.3, 3.9, { surf: SURF.paint, rgb: team }, { surf: SURF.lit, a: 1, rgb: WHITE, glow: 70 }, { surf: SURF.wall, a: 1, rgb: wall }, 0.6);
    const X = x + e.n[0] * 8 + ux * 7, Z = z + e.n[1] * 8 + uz * 7; b.box(X, Z, [ux, uz], 0.12, 0.12, 0, 9.5, { surf: SURF.paint, rgb: ZINC }, null); b.box(X + ux, Z + uz, [ux, uz], 2, 0.04, 8.1, 9.3, { surf: SURF.awning, a: 2, rgb: [170, 40, 44], rgb2: WHITE }, null);
    const name = h.names.find((p) => p.cls === 'school'); b.text((name?.text ?? 'School').toUpperCase(), [x + e.n[0] * 2.86, 4.0, z + e.n[1] * 2.86], e.n, 0.8, WHITE, Math.max(w, 12), { glow: 150 });
    // Buses wait along the longest road on the grounds.
    const road = h.area > 2500 && ctx.site.chains.filter((q) => q.cls === 'service' && q.service !== 'parking_aisle' && q.lenM > 30 && Math.hypot(place(q, q.lenM / 2)[0] - ctx.shift - f.ax, place(q, q.lenM / 2)[1] - ctx.shift - f.ay) < 60 + h.W * 0.6).sort((p, q) => Math.min(q.lenM, 130) - Math.min(p.lenM, 130))[0];
    if (road) for (let i = 0, n = Math.min(9, Math.floor(road.lenM / 14)); i < n; i++) { const [X1, Z1, dx, dz] = place(road, 9 + i * 13.4, 2.3); if (!inside(f.ring, X1 - ctx.shift - f.ax, Z1 - ctx.shift - f.ay)) schoolBus(b, X1 - ctx.shift - f.ax, Z1 - ctx.shift - f.ay, [dx, dz], 0.94 + 0.08 * f.r(700 + i)); }
  },
  church(b, h, f, ctx) {
    const wide = Math.min(h.D, 24), H = h.high ? clamp(h.high * 0.55, 4, 9) : clamp(3.4 + wide * 0.2, 4.4, 7.4), style = f.r(2), white = style < 0.34, stone = style > 0.8, wall = pick(white ? [[226, 223, 214]] : stone ? STONE : BRICK, f.r(3)), long = f.dir, e = f.edges.filter((q) => !q.cut && Math.abs(q.n[0] * long[0] + q.n[1] * long[1]) > 0.85 && q.l > 5).sort((p, q) => q.lot - p.lot)[0] ?? f.front, [ux, uz] = across(e), kind = white ? 0 : stone ? 2 : 1;
    f.pitched = true; walls(b, f, H, (w) => ({ surf: SURF.church, a: kind, b: w === e ? 1 : 0, rgb: wall, rgb2: WHITE, glow: 110 }));
    slopes(b, h, f, ctx, H, { shape: 'gable', steep: 1.55, surf: SURF.shingle, wall: { a: kind, rgb: wall } });
    // The steeple over the door.
    const [x, z] = along(e, e.l / 2, -2.2), w = clamp(wide * 0.2, 2.8, 4.6), y1 = H + wide * 0.42 + 3.6, y2 = y1 + w * 0.95, y3 = y2 + w * (2.4 + 1.6 * f.r(5)), at = Math.atan2(uz, ux) + Math.PI / 4;
    b.box(x, z, [ux, uz], w, w, 0, y1, { surf: SURF.wall, a: kind, b: 0, rgb: wall }, { surf: SURF.paint, rgb: WHITE }); b.box(x, z, [ux, uz], w + 0.4, w + 0.4, y1, y1 + 0.35, { surf: SURF.paint, rgb: WHITE }, { surf: SURF.paint, rgb: WHITE }); b.box(x, z, [ux, uz], w * 0.78, w * 0.78, y1 + 0.35, y2, { surf: SURF.church, a: 0, b: 2, rgb: WHITE, rgb2: WHITE, glow: 150 }, { surf: SURF.paint, rgb: WHITE });
    b.cone(x, z, f.r(6) < 0.5 ? 8 : 4, w * 0.56, 0.05, y2, y3, { surf: SURF.seam, rgb: white || f.r(7) < 0.4 ? [206, 206, 200] : f.r(7) < 0.7 ? [92, 128, 116] : [84, 84, 86] }, at); b.box(x, z, [ux, uz], 0.14, 0.14, y3 - 0.2, y3 + 1.9, { surf: SURF.lit, a: 0, rgb: [230, 226, 205], glow: 40 }, null); b.box(x, z, [ux, uz], 0.95, 0.14, y3 + 1.05, y3 + 1.2, { surf: SURF.lit, a: 0, rgb: [230, 226, 205], glow: 40 }, null);
    if (h.names[0]) f.sign = { text: h.names[0].text, high: 2.6, low: true }; f.lamps.push([x + e.n[0] * 5, z + e.n[1] * 5, 12, 1.1]);
  },
  shed(b, h, f, ctx) {
    const H = h.high ? clamp(h.high, 4, 16) : clamp(5 + Math.sqrt(h.area) * 0.045, 5, 11), metal = h.area < 1600, wall = pick(PANEL, f.r(3)), band = pick(paints('#38557a', '#6d3b33', '#3f5c49', '#5a5d60', '#8a7a5c'), f.r(4)), open = f.edges.filter((e) => !e.cut && e.l > 12).sort((p, q) => q.paved * Math.min(q.l, 120) - p.paved * Math.min(p.l, 120)), dock = open.find((e) => e !== f.front) ?? open[0];
    walls(b, f, H, { surf: SURF.wall, a: metal ? 4 : 7, b: 8, rgb: wall, rgb2: band }, () => (f.pitched ? 0 : 0.5));
    if (f.pitched) slopes(b, h, f, ctx, H, { shape: 'low', surf: SURF.seam, wall: { a: 4, rgb: wall } }); else { flat(b, h, f, ctx, H, () => 0.5, wall); units(b, h, f, H, 700, 24); }
    if (dock) docks(b, h, f, dock, Math.min(H, 6.4), wall, Math.min(4, dock.l * 0.1), dock.l - Math.min(4, dock.l * 0.1), h.area > 2500 ? 0.55 : 0.12);
    if (f.front !== dock) { const e = f.front, w = Math.min(e.l * 0.5, 16), [x, z] = along(e, w / 2 + 1, 0.25); b.box(x, z, across(e), w, 0.9, -1, 4.3, { surf: SURF.glass, a: 1, rgb: [70, 92, 104], rgb2: ZINC, glow: 90 }, { surf: SURF.paint, rgb: band }); if (h.names[0]) b.text(h.names[0].text, [x + e.n[0] * 0.6, 4.7, z + e.n[1] * 0.6], e.n, 1.1, band, e.l * 0.7, { glow: 160 }); }
  },
  storage(b, h, f, ctx) { const door = pick(paints('#c2592a', '#2f6a9a', '#2f7a52', '#a8322c', '#d0a032'), hash(Math.round(f.ax / 240), Math.round(f.ay / 240), 3)), H = HIGH.storage; walls(b, f, H, (e) => (e.l > 14 ? { surf: SURF.store, b: Math.max(1, Math.round(e.l / 3.2)), rgb: [196, 190, 176], rgb2: door, glow: 50 } : { surf: SURF.wall, a: 4, rgb: [196, 190, 176] })); f.pitched = true; slopes(b, h, f, ctx, H, { shape: 'low', surf: SURF.seam, wall: { a: 4, rgb: [196, 190, 176] } }); },
  flats(b, h, f, ctx) {
    const storeys = h.high ? clamp(Math.round(h.high / 3.05), 1, 5) : h.area > 900 ? 3 : 2, H = storeys * HIGH.flats + 0.2, era = hash(Math.round(f.ax / 320), Math.round(f.ay / 320), 7), brick = pick(BRICK, era), wall = pick(SIDING, hash(Math.round(era * 999), 4)), pen = { surf: SURF.flats, a: h.use === USE.hotel ? 2 : Math.floor(era * 7) & 1, b: storeys, rgb: wall, rgb2: brick, glow: 100 };
    walls(b, f, H, pen, () => (f.pitched ? 0 : 0.8)); if (f.pitched) slopes(b, h, f, ctx, H, { shape: era < 0.5 ? 'gable' : 'hip', surf: SURF.shingle, wall: { a: 0, rgb: wall } }); else { flat(b, h, f, ctx, H, () => 0.8, wall); units(b, h, f, H, 95, 40); }
  },
  hotel(b, h, f, ctx) { h.high ||= 10; BUILD.flats(b, h, f, ctx); const e = f.front, [x, z] = along(e, e.l / 2, 0.2), q = bannerOf(h.names[0]?.text ?? 'Hotel', 'lodging', f.r(6)), H = h.high; b.text(q.text, [x, H - 0.4, z], e.n, 1.2, q.ink, e.l * 0.8, { glow: 235 }); const [X, Z] = along(e, e.l / 2, 5); shade(b, X, Z, across(e), 9, 8.5, 3.9, 4.8, { surf: SURF.paint, rgb: TRIM }, { surf: SURF.lit, a: 1, rgb: WHITE, glow: 130 }, { surf: SURF.wall, a: 1, rgb: pick(BRICK, f.r(7)) }, 0.8); f.lamps.push([X, Z, 14, 1.8]); },
  rows(b, h, f, ctx) {
    const storeys = h.high ? clamp(Math.round(h.high / 3.1), 1, 3) : 2, H = storeys * HIGH.rows, era = hash(Math.round(f.ax / 260), Math.round(f.ay / 260), 9), wall = pick(SIDING, era), brick = pick(BRICK, hash(Math.round(era * 999), 6));
    walls(b, f, H, (e) => ({ surf: SURF.rows, a: e.l > h.D * 1.25 ? (e.front || !e.rear ? 1 : 2) : 0, b: Math.max(1, Math.round(e.l / 7.2)), rgb: wall, rgb2: brick, glow: 100 })); f.pitched = true; slopes(b, h, f, ctx, H, { shape: 'gable', surf: SURF.shingle, wall: { a: 0, rgb: wall } });
  },
  barn(b, h, f, ctx) {
    const metal = h.area > 420 || f.r(2) < 0.35 || (f.look?.light ?? 120) > 176, H = h.high ? clamp(h.high * 0.6, 3, 7) : metal ? 4.6 : HIGH.barn, wall = metal ? pick(paints('#d9d6cb', '#8d2f28', '#c9c3b2', '#5f6f66', '#aab0b2'), f.r(3)) : pick(paints('#8a2b22', '#7a251e', '#96382b', '#e2dfd4'), f.r(3) * 0.99);
    walls(b, f, H, { surf: SURF.barn, a: metal ? 1 : 0, rgb: wall, rgb2: WHITE }); f.pitched = true; slopes(b, h, f, ctx, H, { shape: metal ? 'low' : 'gable', steep: metal ? 1.5 : 1.25, surf: SURF.seam, wall: { a: metal ? 4 : 6, rgb: wall } });
    if (!metal || f.r(5) < 0.4) for (let i = 0; i < 1 + Math.floor(f.r(6) * 2.6); i++) { const r0 = 2.3 + 1.1 * f.r(7), high = 12 + 8 * f.r(8), blue = f.r(9) < 0.3, u = h.W / 2 + r0 + 1.2 + i * (2 * r0 + 0.8), v = (f.r(10) - 0.5) * h.D * 0.6, x = u * f.dir[0] - v * f.dir[1], z = u * f.dir[1] + v * f.dir[0], pen = { surf: SURF.wall, a: blue ? 4 : 8, rgb: blue ? [44, 66, 108] : [186, 180, 168] }; b.cone(x, z, 14, r0, r0, -1, high - 1.5 * i, pen); b.cone(x, z, 14, r0 + 0.05, 0.3, high - 1.5 * i, high - 1.5 * i + r0 * 0.62, { surf: SURF.seam, rgb: blue ? [44, 66, 108] : [196, 198, 196] }); }
  },
  small(b, h, f, ctx) { const H = h.high ? clamp(h.high, 2.8, 8) : HIGH.small, brick = f.r(3) < 0.4, wall = pick(brick ? BRICK : SIDING, f.r(4)); walls(b, f, H, { surf: SURF.office, a: 0, b: H > 5.4 ? 2 : 1, rgb: wall, rgb2: WHITE, glow: 60 }, () => (f.pitched ? 0 : 0.5)); if (f.pitched) slopes(b, h, f, ctx, H, { shape: f.r(7) < 0.5 ? 'hip' : 'gable', surf: SURF.shingle, wall: { a: brick ? 1 : 0, rgb: wall } }); else { flat(b, h, f, ctx, H, () => 0.5, wall); units(b, h, f, H, 160, 2); } },
  garage(b, h, f, ctx) { const H = h.high ? clamp(h.high, 2.3, 6) : HIGH.garage, wall = pick(SIDING, f.r(4)); walls(b, f, H, (e) => (e === f.front && e.l > 3 ? { surf: SURF.store, b: Math.max(1, Math.round(e.l / 3.4)), rgb: wall, rgb2: WHITE } : { surf: SURF.wall, a: 0, rgb: wall })); if (f.pitched || h.area < 90) slopes(b, h, f, ctx, H, { shape: 'gable', surf: SURF.shingle, wall: { a: 0, rgb: wall } }); else flat(b, h, f, ctx, H, () => 0.25, wall); },
  /** In a park: low walls of field stone or brick with piers at the corners, tall windows, a wide hipped roof of slate, cedar or green copper, a lantern on the larger ones. */
  pavilion(b, h, f, ctx) {
    const H = h.high ? clamp(h.high * 0.7, 3.2, 5.8) : HIGH.pavilion, stone = f.r(3) < 0.55, wall = pick(stone ? STONE : BRICK, f.r(4)), copper = f.r(5) < 0.34 || h.area > 700; f.roof = copper ? [97, 121, 109] : pick([[92, 95, 99], [112, 88, 68], [98, 92, 84]], f.r(6));
    walls(b, f, H, (e) => (e.l > 5 && !stone ? { surf: SURF.school, a: 0, b: 1, rgb: wall, rgb2: STONE[1], glow: 90 } : { surf: SURF.wall, a: stone ? 2 : 1, b: e.l > 5 ? 2 : 0, rgb: wall, rgb2: STONE[1] }));
    for (const p of clean(f.ring, 1.2)) b.box(p[0], p[1], f.dir, 0.75, 0.75, -1, H - 0.05, { surf: SURF.wall, a: 2, rgb: STONE[0] }, null);
    slopes(b, h, f, ctx, H, { shape: 'hip', steep: 0.92, surf: copper ? SURF.seam : SURF.shingle, wall: { a: stone ? 2 : 1, rgb: wall } });
    if (h.area > 260 && inside(f.ring, 0, 0)) { const top = H + Math.min(h.D * 0.27, 4.4); b.box(0, 0, f.dir, 1.7, 1.7, top - 1, top + 1.1, { surf: SURF.paint, rgb: WHITE, near: 1 }, null); b.cone(0, 0, 4, 1.5, 0.05, top + 1.1, top + 2.3, { surf: copper ? SURF.seam : SURF.shingle, rgb: f.roof }, Math.atan2(f.dir[1], f.dir[0]) + Math.PI / 4); }
  },
  shelter(b, h, f, ctx) { const H = HIGH.shelter; for (const p of clean(f.ring, 1)) b.box(p[0] * 0.92, p[1] * 0.92, f.dir, 0.3, 0.3, -0.4, H, { surf: SURF.wall, a: 2, rgb: STONE[0] }, null); b.deck([f.ring], 0.06, { surf: SURF.paint, rgb: WALK }, f.dir); slopes(b, h, f, ctx, H, { shape: 'hip', surf: SURF.shingle, wall: { a: 6, rgb: [120, 90, 62] } }); },
  canopy(b, h, f) {
    const q = bannerOf(h.names[0]?.text ?? 'Gas', 'fuel', f.r(6)), w = h.W, d = clamp(h.D, 6, 24), dir = f.dir, y = HIGH.canopy; shade(b, 0, 0, dir, w, d, y - 0.95, y, { surf: SURF.lit, a: 0, rgb: q.cloth, glow: 90 }, { surf: SURF.lit, a: 2, rgb: WHITE, glow: 255 }, { surf: SURF.paint, rgb: [198, 198, 194] }, 0.45);
    for (const k of [-1, 1]) { const n = [-dir[1] * k, dir[0] * k]; b.text(q.text, [n[0] * (d / 2 + 0.06), y - 0.8, n[1] * (d / 2 + 0.06)], n, 0.62, WHITE, w * 0.6, { glow: 255 }); }
    const nu = Math.max(2, Math.round(w / 7.5)); for (let i = 0; i < nu; i++) for (const v of d > 6.5 ? [-0.28, 0.28] : [0]) { const u = ((i + 0.5) / nu - 0.5) * w, V = v * d; for (const s of [-1.5, 1.5]) b.box((u + s) * dir[0] - V * dir[1], (u + s) * dir[1] + V * dir[0], dir, 0.95, 0.55, 0.12, 2.05, { surf: SURF.paint, rgb: s < 0 ? q.cloth : [225, 224, 218], near: 1 }, { surf: SURF.paint, rgb: DARK, near: 1 }); b.box(u * dir[0] - V * dir[1], u * dir[1] + V * dir[0], dir, 5.4, 1.2, -0.3, 0.14, { surf: SURF.paint, rgb: WALK }, { surf: SURF.paint, rgb: WALK }); }
    f.lamps.push([0, 0, Math.max(w, d) * 0.5 + 8, 4]); f.sign = { text: q.text, high: 7.2, prices: `3.${Math.floor(f.r(8) * 4)}9` };
  },
};

/** halls: readUses(..), each with a seed. Returns { mesh, lamps: [[x, y, reach, power]] metres in the tile, solid: rows of x y (0..1) r top } . */
export function buildHalls(halls, ctx) {
  const b = new Bricks(), lamps = [], solid = [], { m, T, site } = ctx, wanted = halls.slice().sort((p, q) => q.area - p.area);
  for (const h of wanted) {
    if (b.n > 110000) break;
    if (h.loose) { const t = site.street(h.R.x * m + ctx.shift, h.R.y * m + ctx.shift)?.turn ?? 0, c = Math.cos(t), s = Math.sin(t); h.R.turn = t; h.outer = h.outer.map(({ x, y }) => ({ x: h.R.x + (x - h.R.x) * c - (y - h.R.y) * s, y: h.R.y + (x - h.R.x) * s + (y - h.R.y) * c })); }
    const f = facts(h, ctx); f.site = site; f.lamps = []; f.roof = roofPaint(f.look, f.pitched); b.site((h.R.x * m) / T, (h.R.y * m) / T, h.seed); b.pen.size = clamp(h.W / 2, 4, 120);
    BUILD[h.use](b, h, f, ctx);
    if (f.sign) roadSign(b, f, ctx);
    if (ctx.hang) hangOut(h, f, ctx);
    for (const [x, z, reach, power] of f.lamps) lamps.push([x + f.ax, z + f.ay, reach, power]);
    const top = (h.high || HIGH[h.use] * (h.use === USE.flats ? 3 : 1)) + 1, n = Math.max(1, Math.round(h.W / Math.max(4, h.D))); for (let i = 0; i < n; i++) { const u = ((i + 0.5) / n - 0.5) * h.W; solid.push((f.ax + u * f.dir[0]) / T, (f.ay + u * f.dir[1]) / T, Math.min(h.D, h.W / n) / 2, top); }
  }
  lamps.push(...buildFields(b, ctx.fields ?? [], ctx));
  return { mesh: b.arrays(), lamps, solid: Float32Array.from(solid) };
}
/** At Christmas: a string along the roofs of every other shop and office, a stable on the lawn before a church. */
const LIT = { shops: 0.5, pad: 0.55, bank: 0.6, office: 0.3, hotel: 0.6, care: 0.5, market: 0.25, church: 0.5, pavilion: 0.35, small: 0.12 };
function hangOut(h, f, { hang, site, shift }) {
  const dice = f.r(90), set = f.r(91) < 0.74 ? 0 : f.r(91) < 0.88 ? 4 : 1, out = f.pitched ? 0.5 : 0.16; if (!f.rim) return;
  if (h.use === USE.church) { const { front: e } = f, x = (e.a[0] + e.b[0]) / 2 + e.n[0] * 9 + across(e)[0] * 7, z = (e.a[1] + e.b[1]) / 2 + e.n[1] * 9 + across(e)[1] * 7, q = Math.floor((z + f.ay + shift) / site.cell) * site.n + Math.floor((x + f.ax + shift) / site.cell); if (site.solid[q] === 0) hang.figure(f.ax + x, f.ay + z, [0, -0.1, 0], 'stable', dice, { size: 3.6 }); }
  if (dice > (LIT[h.use] ?? 0)) return; const round = f.r(92) < 0.5;
  for (const e of f.edges) if (!e.cut && e.l > 3 && (round || e.front)) { const y = f.rim(e) + (f.pitched ? 0 : 0.08), at = (p) => [p[0] + e.n[0] * out, y, p[1] + e.n[1] * out], n = Math.ceil(e.l / 70); for (let i = 0; i < n; i++) { const p = (t) => [e.a[0] + (e.b[0] - e.a[0]) * t, e.a[1] + (e.b[1] - e.a[1]) * t]; hang.string(f.ax, f.ay, at(p(i / n)), at(p((i + 1) / n)), set, dice, { wide: clamp(h.W / 2, 4, 120) }); } }
}
/** A sign beside the street the hall belongs to: on a post for fuel and food, on the lawn for a church. */
function roadSign(b, f, { site, shift }) {
  const st = site.street(f.ax + shift + f.front.n[0] * 30, f.ay + shift + f.front.n[1] * 30) ?? site.street(f.ax + shift, f.ay + shift); if (!st) return;
  const x = st.x - shift - f.ax, z = st.y - shift - f.ay, l = Math.hypot(x, z) || 1, back = st.chain.widthM / 2 + 3.2, X = x - (x / l) * back, Z = z - (z / l) * back, q = f.at(X, Z); if (l > 85 || l < 9 || inside(f.ring, X, Z) || q < 0 || site.solid[q] === 1 || site.solid[q] === 3) return;
  const dir = [-Math.sin(st.turn), Math.cos(st.turn)]; // read by who drives along
  if (f.sign.low) { b.box(X, Z, dir, 3.2, 0.5, -0.3, 1.7, { surf: SURF.wall, a: 1, rgb: BRICK[1] }, { surf: SURF.paint, rgb: TRIM }); for (const k of [1, -1]) b.text(f.sign.text, [X - dir[1] * 0.29 * k, 0.75, Z + dir[0] * 0.29 * k], [-dir[1] * k, dir[0] * k], 0.45, WHITE, 2.9, { glow: 90, near: 1 }); } else pylon(b, X, Z, dir, f.sign.text, f.sign.high, f.sign.prices);
}
