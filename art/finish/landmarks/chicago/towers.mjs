import { add, ccw, circle, cross, inset, mix, rect, sub, turn, unit } from '../kit.mjs';

/**
 * Chicago's towers from short recipes, one function each; sites.js names them with make: 'towers'. The streets run true north
 * within a degree: x is east, z south. Heights, storeys and the lights at night: the CTBUH's and Wikipedia's pages named at each;
 * plans, and the steps by height, from the map's building parts (measure.mjs buildings 41.885 -87.627).
 */
export const ROOF = { sheet: 'roof_membrane', tint: '#6b6e70' }, GRAVEL = { sheet: 'roof_gravel', tint: '#8f8d88' }, RED = '#ff2a12', YAW = -1; // the bearing of the sites that say yaw: -1
export const local = (ring) => ccw(turn(ring, -YAW));
/** A wall's edge above a flat roof, seen from inside too. */
export function parapet(k, ring, y, high, skin, roof = ROOF) { const r = ccw(ring); k.use(roof).cap(r, y); k.use(skin).walls(r, y, y + high); if (k.lod < 2) r.forEach((a, i) => k.wall(r[(i + 1) % r.length], a, y, y + high)); }
/** A plan with its corners cut out, `a` along x and `b` along z. */
const notched = (w, d, a, b = a) => { const [x, z] = [w / 2, d / 2]; return [[-x + a, z], [x - a, z], [x - a, z - b], [x, z - b], [x, -z + b], [x - a, -z + b], [x - a, -z], [-x + a, -z], [-x + a, -z + b], [-x, -z + b], [-x, z - b], [-x + a, z - b]]; };
export const eight = (h, c) => [[-c, h], [c, h], [h, c], [h, -c], [c, -h], [-c, -h], [-h, -c], [-h, c]];
/** A mast of pipes, each thinner than the one below: [radius, foot, head, surface]. */
export function mast(k, x, z, pipes) { pipes.forEach(([r, y0, y1, skin], i) => { k.use(skin); if (k.lod > 1) return k.box(r * 1.8, y1 - y0, r * 1.8, [x, y0, z]); k.lathe([[r, y0], [r, y1], [0.02, y1 + r * 0.4]], { sides: k.lod ? 6 : 14, cx: x, cz: z }); if (!k.lod && i) k.use({ sheet: 'steel', tint: '#5b5e61' }).lathe([[r, y0 - 0.25], [pipes[i - 1][0] + 0.55, y0 - 0.05], [pipes[i - 1][0] + 0.55, y0 + 0.2], [r, y0 + 0.25]], { sides: 14, cx: x, cz: z }); }); }
/** A column cover on a wall that looks towards n, in lengths a sheet can follow. */
export function post(k, x, z, y0, y1, n, w, deep) { for (let y = y0; y < y1 - 0.01; y += 180) k.beam([x, y, z], [x, Math.min(y1, y + 180), z], w, deep * 2, { up: n, sides: 'tlr', ends: y + 180 >= y1 }); }
/** Walls that lean in with their tower: every bay narrows towards the top, so columns, panes and corners run together. bays: a number for each side. */
function leaning(k, a, y0, b, y1, bays, { rows = 1, cols = 1 } = {}) {
  const s = k.surface, st = Math.max(1, Math.round((y1 - y0) / s.storey));
  a.forEach((_, i) => {
    const j = (i + 1) % a.length, N = bays[i % bays.length], at = (u, t) => { const p = mix(a[i], b[i], t), q = mix(a[j], b[j], t); return [p[0] + (q[0] - p[0]) * u, y0 + (y1 - y0) * t, p[1] + (q[1] - p[1]) * u]; };
    const n = unit(cross(sub(at(1, 0), at(0, 0)), sub(at(0, 1), at(0, 0)))), ids = [];
    for (let r = 0; r <= rows; r++) { const t = r / rows, w = [st, Math.hypot(...sub(at(1, t), at(0, t))) / N, (y1 - y0) / st, s.raised ? 2 : 1]; ids.push(Array.from({ length: cols + 1 }, (__, c) => k.vertex(at(c / cols, t), n, [(N * c) / cols, st * t], w))); }
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { k.tri(ids[r][c], ids[r][c + 1], ids[r + 1][c + 1]); k.tri(ids[r][c], ids[r + 1][c + 1], ids[r + 1][c]); }
  });
}
/** The wall round a plan with curves: its bays run on from edge to edge, and corners of less than 40 degrees are round. */
export function around(k, ring, y0, y1) {
  const s = k.surface, n = ring.length, long = ring.map((p, i) => Math.hypot(ring[(i + 1) % n][0] - p[0], ring[(i + 1) % n][1] - p[1])), all = long.reduce((a, b) => a + b, 0);
  const out = ring.map((p, i) => { const q = ring[(i + 1) % n]; return [-(q[1] - p[1]) / long[i], 0, (q[0] - p[0]) / long[i]]; }), soft = (i, j) => { const [a, b] = [out[(i + n) % n], out[(j + n) % n]]; return a[0] * b[0] + a[2] * b[2] > 0.766 ? unit(add(a, b)) : a; };
  if (!s.facade) return ring.forEach((p, i) => { const q = ring[(i + 1) % n]; k.wall(p, q, y0, y1); });
  const bays = Math.max(1, Math.round(all / s.bay)), st = Math.max(1, Math.round((y1 - y0) / s.storey)), w = [st, all / bays, (y1 - y0) / st, s.raised ? 2 : 1]; let run = 0;
  ring.forEach((p, i) => { const q = ring[(i + 1) % n], u0 = (run / all) * bays, u1 = ((run += long[i]) / all) * bays, na = soft(i, i - 1), nb = soft(i, i + 1), ids = [k.vertex([p[0], y0, p[1]], na, [u0, 0], w), k.vertex([q[0], y0, q[1]], nb, [u1, 0], w), k.vertex([q[0], y1, q[1]], nb, [u1, st], w), k.vertex([p[0], y1, p[1]], na, [u0, st], w)]; k.tri(ids[0], ids[1], ids[2]); k.tri(ids[0], ids[2], ids[3]); });
}
/** The map draws a round corner with a few points: twice as many, where the plan turns gently. */
export const rounder = (ring) => ring.flatMap((p, i) => {
  const n = ring.length, a = ring[(i + n - 1) % n], b = ring[(i + 1) % n], u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]], lu = Math.hypot(...u), lv = Math.hypot(...v), bend = (u[0] * v[0] + u[1] * v[1]) / lu / lv;
  if (bend > 0.985 || bend < 0.64 || Math.min(lu, lv) > 9 || Math.min(lu, lv) < 1.6) return [p]; const c = Math.min(lu, lv) * 0.28; return [[p[0] - (u[0] / lu) * c, p[1] - (u[1] / lu) * c], [p[0] + (v[0] / lv) * c, p[1] + (v[1] / lv) * c]];
});

/**
 * Willis Tower, SOM (Bruce Graham, Fazlur Khan) 1974: 1,451 ft (442.1 m), nine tubes of 75 ft (22.86 m) of black aluminium and bronze glass. Two end at
 * the 50th storey, two at the 66th, three at the 90th, two go on to the roof; white masts to 1,729 ft (527 m) and 1,707 ft. Black belts are its plant floors.
 */
function willis(k) {
  const near = k.lod === 0, T = 23.3, x = (i) => (i - 1.5) * T, LID = 442.1, BELTS = [[114, 130], [256, 264], [350, 358], [417, 437]], H = [[201, 358, 264], [LID, LID, 358], [264, 358, 201]], at = (r, c) => H[r]?.[c] ?? -2;
  const SKIN = { facade: 'willis', tint: '#26272b', seed: 41, storey: 3.92, bay: T / 5 }, DARK = { sheet: 'louvres', tint: '#17181a' }, METAL = { sheet: 'metal', tint: '#292a2e', metal: 0.5 }, WHITE = { sheet: 'metal', tint: '#eef0f2', metal: 0, crown: [0.85, 446, 46] };
  k.solid('tubes', () => {
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      const top = H[r][c], [x0, x1, z0, z1] = [x(c), x(c + 1), x(r), x(r + 1)];
      for (const [low, a, b, n] of [[at(r + 1, c), [x0, z1], [x1, z1], [0, 0, 1]], [at(r, c + 1), [x1, z1], [x1, z0], [1, 0, 0]], [at(r - 1, c), [x1, z0], [x0, z0], [0, 0, -1]], [at(r, c - 1), [x0, z0], [x0, z1], [-1, 0, 0]]]) {
        if (low >= top) continue; const cuts = [low, ...BELTS.flat().filter((y) => y > low && y < top), top];
        for (let i = 0; i + 1 < cuts.length; i++) { const belt = BELTS.some(([p, q]) => cuts[i] >= p && cuts[i + 1] <= q); k.use(belt ? DARK : { ...SKIN, raised: cuts[i] > 0 }).wall(a, b, cuts[i], cuts[i + 1]); }
        if (near) { k.use(METAL); for (let j = 0; j < 6; j++) { const u = j / 5 + (j ? j === 5 ? -0.225 / T : 0 : 0.225 / T); post(k, a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, low, top + 0.7, n, 0.95, 0.25); } }
      }
      k.use(ROOF).cap([[x0, z1], [x1, z1], [x1, z0], [x0, z0]], top);
    }
    if (k.lod < 2) { parapet(k, rect(2 * T, T, 0, -T / 2, 0), LID, 1.7, METAL); k.use(DARK).box(17, 5.5, 13, [-11.6, LID, 0]); for (const [r, c] of [[0, 0], [2, 2], [0, 2], [2, 0]]) k.use(METAL).box(9, 3.2, 7, [x(c) + T / 2, H[r][c], x(r) + T / 2]); }
    if (near) for (const z of [-7, -2.4, 2.4, 7]) k.use({ sheet: 'panes', tint: '#cfe2ee', glow: 0.3, group: 1 }).box(1.3, 3.3, 3, [-1.5 * T - 0.9, 412.4, z], { bottom: true }); // the Ledge: glass boxes out over Wacker Drive
  });
  k.solid('masts', () => { mast(k, -T, 0, [[3.2, LID, 452, WHITE], [2.3, 452, 478, WHITE], [1.55, 478, 503, WHITE], [0.85, 503, 520, WHITE], [0.32, 520, 527, WHITE]]); mast(k, 0, 0, [[3.2, LID, 452, WHITE], [2.3, 452, 475, WHITE], [1.55, 475, 498, WHITE], [0.85, 498, 514, WHITE], [0.32, 514, 520.3, WHITE]]); });
  const foot = local([[39.9, -43.2], [40.4, -12.1], [34.6, -12.1], [35, 11.4], [40.8, 11.4], [42.2, 75.9], [12.8, 76.3], [12.8, 72.3], [-9.9, 72.3], [-9.9, 76.3], [-49.9, 77.2], [-51.2, 11.9], [-43.2, 11.9], [-43.6, -9.9], [-51.6, -9.9], [-52.1, -41.9]]);
  k.solid('podium', () => {
    k.use({ facade: 'curtain', tint: '#5a6167', seed: 12, storey: 4.8, bay: 3 }).walls(foot, -2, 21); parapet(k, foot, 21, 1.3, METAL, { sheet: 'concrete', tint: '#a5a29a' }); if (k.lod > 1) return;
    k.use({ sheet: 'panes', tint: '#bcd0da', glow: 0.42, group: 1 }).box(23, 1.6, 21, [2, 21, 55]); for (const [w, d, a, b] of [[26, 12, -32, 66], [26, 14, -32, 46], [16, 26, 30, 56], [40, 5, -2, 39]]) k.use({ sheet: 'pitch', tint: '#5d6b3c' }).box(w, 0.7, d, [a, 21, b]);
  });
  if (!near) return; for (const [px, y] of [[-T, 528], [0, 521.5], [-T, 480], [0, 477]]) k.point([px, y, 0], RED, { power: 2, kind: 1 }); for (const px of [x(0), x(2)]) for (const pz of [x(1), x(2)]) k.point([px, LID + 2.2, pz], RED, { power: 0.8, kind: 1 });
}
/**
 * 875 North Michigan Avenue, the John Hancock Center, SOM (Graham, Khan) 1969: 1,128 ft (344 m), 265 x 165 ft at the foot and 160 x 100 at the head, black
 * aluminium over the great crosses that carry it, masts to 1,500 ft (457 m). A band of light runs round the storey under its roof: white, red and green in December.
 */
function hancock(k) {
  const near = k.lod === 0, W = (y) => 82.3 - 0.0992 * y, D = (y) => 52.5 - 0.0648 * y, ring = (y) => rect(W(y), D(y)), BAYS = [18, 12, 18, 12], NODES = [0, 62, 124, 186, 248, 309];
  const BLACK = { sheet: 'metal', tint: '#232427', metal: 0.5 }, DARK = { sheet: 'louvres', tint: '#141517' }, PALE = { sheet: 'metal', tint: '#eceef0', metal: 0, lit: [0.35, 345, 40] }, RUST = { sheet: 'metal', tint: '#b8402c', metal: 0, lit: [0.35, 345, 40] };
  const face = (i) => { const p = (u, y) => { const [a, b] = [ring(y)[i], ring(y)[(i + 1) % 4]]; return [a[0] + (b[0] - a[0]) * u, y, a[1] + (b[1] - a[1]) * u]; }, n = unit(cross(sub(p(1, 0), p(0, 0)), sub(p(0, 300), p(0, 0)))); return { n, p: (u, y, out = 0) => add(p(u, y), n, out) }; };
  k.solid('body', () => {
    const skin = (y0, y1, surface) => { k.use(surface); leaning(k, ring(y0), y0, ring(y1), y1, BAYS, { rows: Math.max(1, Math.ceil((y1 - y0) / [13, 45, 90][k.lod])), cols: [6, 3, 2][k.lod] }); }, base = { tint: '#222326', bay: 4.4 };
    skin(-2, 10, { ...base, facade: 'willis', seed: 5, storey: 6 }); skin(10, 155, { ...base, facade: 'willis', seed: 5, storey: 3.82, raised: true }); skin(155, 326, { ...base, facade: 'hancock', seed: 9, storey: 3.2, raised: true });
    k.use(DARK).taper(ring(326), 326, ring(333), 333); k.taper(ring(336.4), 336.4, ring(344), 344);
    for (let i = 0; i < 4; i++) { const f = face(i); for (let t = 0; t < 3; t++) k.use({ sheet: 'lampglass', tint: '#ffffff', glow: 1.5, group: t === 1 ? 2 : 1 }).face([f.p(t / 3, 333), f.p((t + 1) / 3, 333), f.p((t + 1) / 3, 336.4), f.p(t / 3, 336.4)], null, f.n); }
    k.use(GRAVEL).cap(ring(342.6), 342.6); if (k.lod < 2) { k.use(DARK); const r = ring(344); r.forEach((a, i) => k.wall(r[(i + 1) % 4], a, 342.6, 344)); k.box(15, 4.5, 12, [0, 342.6, 0]); }
  });
  k.solid('braces', () => {
    k.use(BLACK); for (let i = 0; i < 4; i++) {
      const f = face(i), wide = i % 2 ? D : W, bar = (u0, y0, u1, y1, w, out) => k.beam(f.p(u0, y0), f.p(u1, y1), w, out * 2, { up: f.n, sides: k.lod > 1 ? 't' : 'tlr' }), edge = (y) => 0.9 / wide(y);
      NODES.forEach((y, j) => { const up = NODES[j + 1]; if (up) { bar(edge(y), y, 1 - edge(up), up, 1.7, 0.62); bar(1 - edge(y), y, edge(up), up, 1.7, 0.6); } else { bar(edge(y), y, 0.5, 333, 1.7, 0.62); bar(1 - edge(y), y, 0.5, 333, 1.7, 0.6); } if (j) bar(0, y, 1, y, 2.3, 0.56); });
      for (const u of [0, 1]) bar(u ? 1 - edge(0) : edge(0), 0, u ? 1 - edge(332) : edge(332), 332, 2, 0.5); if (k.lod > 1) continue;
      const n = i % 2 ? 4 : 6; for (let j = 1; j < n; j++) bar(j / n, 0, j / n, 332, 1, 0.4);
    }
  });
  k.solid('masts', () => { for (const x of [-12.5, 12.5]) mast(k, x, 0, [[3.1, 342.6, 358, PALE], [2.1, 358, 373, PALE], [1.6, 373, 397, RUST], [1.25, 397, 419, PALE], [0.85, 419, 440, RUST], [0.36, 440, 457, PALE]]); });
  if (near) for (const x of [-12.5, 12.5]) for (const y of [458, 420, 374]) k.point([x, y, 0], RED, { power: 1.9, kind: 1 });
}
/**
 * Aon Center, Edward Durell Stone 1973: 1,136 ft (346.3 m), 194 ft square with its corners notched. White granite piers with an edge like the bow of a ship
 * stand 10 ft apart from the ground to the roof, dark glass between them. The slots under the roof are lit in the colours of the season.
 */
function aon(k) {
  const h = 29.5, a = 21.35, b = 23.7, c = 26.9, corner = [[a, h], [b, c], [b, b], [c, b], [h, a]], ring = [0, 1, 2, 3].flatMap((r) => corner.map(([x, z]) => { for (let i = 0; i < r; i++) [x, z] = [z, -x]; return [x, z]; })), top = 346.3;
  const STONE = { sheet: 'granite', tint: '#eceae4' }, SKIN = { facade: 'nationwide', tint: '#eceae4', seed: 17, bay: 3.05, storey: 3.86 }, SLOT = (group) => ({ sheet: 'lampglass', tint: '#ffffff', glow: 0.85, group });
  k.solid('body', () => {
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % 20], kind = i % 5; if (kind === 0 || kind === 3) return k.use(STONE).wall(p, q, -2, top); // the cut edges are solid stone
      k.use({ ...SKIN, storey: 13 }).wall(p, q, -2, 11); k.use({ ...SKIN, raised: true }).wall(p, q, 11, 330); k.use(SLOT(1)).wall(p, q, 330, 336); k.use(SLOT(2)).wall(p, q, 336, 341); k.use(STONE).wall(p, q, 341, top);
    });
    k.use(GRAVEL).cap(ring, top - 1.3); if (k.lod > 1) return; k.use(STONE); ring.forEach((p, i) => k.wall(ring[(i + 1) % 20], p, top - 1.3, top)); k.use({ sheet: 'louvres', tint: '#b9b8b3' }).box(24, 3.4, 24, [0, top - 1.3, 0]);
    for (let s = 0; s < 4; s++) k.at([0, 0, 0], s * 90, () => { k.use(STONE); for (let j = 0; j < 15; j++) { const x = -a + (j * 2 * a) / 14, w = j && j < 14 ? 0.78 : 0.5; k.wall([x - w, h], [x, h + 0.82], -2, top); k.wall([x, h + 0.82], [x + w, h], -2, top); k.cap([[x - w, h], [x, h + 0.82], [x + w, h]], top); } });
  });
  k.solid('plaza', () => k.use({ sheet: 'granite', tint: '#d6d3cb' }).prism(rect(104, 92, 0, 0, 4), -3, 0.9, { roof: { sheet: 'granite', tint: '#cfccc4' } }));
  if (k.lod === 0) for (const [x, z] of rect(50, 50)) k.point([x, top + 1.5, z], RED, { power: 1.4, kind: 1 });
}
/**
 * Trump International Hotel and Tower, SOM (Adrian Smith) 2009: 1,389 ft (423.4 m) with its spire, roof 1,171 ft. Blue-silver glass behind fins of polished
 * steel; it steps back at the height of the Wrigley Building, of Marina City and of the IBM tower across the street, every step with round ends.
 */
function trump(k) {
  const SKIN = { facade: 'curtain_fin', tint: '#c3d6e0', seed: 52, storey: 3.72, bay: 3 }, STEEL = { sheet: 'stainless', tint: '#cdd7dc' }, BELT = { sheet: 'louvres', tint: '#aebbc2' }, TERRACE = { sheet: 'concrete', tint: '#a9abab' };
  const TIERS = [
    [60, [[-38.5, 28.2], [-38.9, 12.6], [18, -40.8], [23.3, -42.1], [28.6, -40.8], [33.1, -37.6], [35.3, -33.6], [36.2, -16.7], [38, -15.9], [38, -1.2], [-18.9, 52.2], [-23.8, 53.9], [-26.9, 53.5], [-32.3, 51.3], [-36.7, 45], [-37.6, 29.5]]],
    [120, [[-18.9, 52.2], [-23.8, 53.9], [-26.9, 53.5], [-32.3, 51.3], [-35.8, 47.3], [-37.2, 42.8], [-37.6, 29.5], [-38.5, 28.2], [-38.9, 12.6], [3.3, -25.6], [9.5, -28.3], [12.6, -28.8], [18, -27], [21.1, -23.9], [22, -21.6], [22.8, -4.7], [24.6, -3.4], [25.1, 9.5]]],
    [200, [[-7.4, 37.9], [-10.9, 39.3], [-14.9, 39.3], [-20.3, 37], [-23.4, 32.6], [-24.3, 17.5], [-25.2, 16.2], [-25.2, 4.6], [3.3, -25.6], [9.5, -28.3], [15.3, -27.9], [19.7, -25.2], [22, -21.6], [22.8, -4.7], [24.6, -3.4], [25.1, 9.5], [11.3, 21.9]]],
    [345, [[-12.3, -7.9], [-7.4, -12.7], [-3.8, -14.1], [-0.7, -14.1], [2.4, -13.2], [7.3, -9.6], [9.5, -3.4], [9.1, 6.8], [11.3, 9.5], [10.8, 20.2], [-7.4, 37.9], [-10.9, 39.3], [-14.9, 39.3], [-20.3, 37], [-23.4, 32.6], [-24.3, 17.5], [-25.2, 16.2], [-25.2, 4.6]]],
    [357, [[8.2, -3], [7.7, -0.3], [5.5, 3.7], [-4.7, 13], [-7.8, 13.9], [-10.5, 12.1], [-11.4, 9.9], [-11.4, -4.7], [-10.9, -7], [-7.4, -11], [-2.9, -12.7], [2.4, -11.4], [6.4, -8.3]]],
  ];
  k.solid('body', () => {
    let y = -2; TIERS.forEach(([top, plan], i) => {
      const ring = k.lod ? ccw(plan) : rounder(rounder(ccw(plan))), last = i === 4, head = last ? 1 : 4.6; k.use({ ...SKIN, raised: i > 0, ...(last ? { crown: [0.35, 357, -14] } : {}) }); around(k, ring, y, top - head); k.use(BELT); around(k, ring, top - head, top - 0.9);
      const lip = k.lod ? ring : inset(ring, -0.35); k.use(STEEL); around(k, lip, top - 0.9, top + 0.5); if (k.lod < 2) ring.forEach((a, j) => k.wall(ring[(j + 1) % ring.length], a, top - 0.6, top + 0.5)); k.use(last ? ROOF : TERRACE).cap(lip, top - 0.6); y = top - 0.6;
    });
    if (k.lod < 2) { k.use({ sheet: 'louvres', tint: '#9ba6ac' }).box(13, 6, 14, [-13, 344.4, 25], { yaw: -45 }); for (const [w, d, a, b, top] of [[9, 14, 28, -24, 59.4], [11, 9, -27, 38, 119.4], [9, 10, 10, -8, 199.4]]) k.use({ sheet: 'pitch', tint: '#66743f' }).box(w, 0.7, d, [a, top, b]); }
  });
  k.solid('spire', () => k.use({ sheet: 'metal', tint: '#e9eef1', metal: 0.4, crown: 0.95 }).lathe([[2.7, 350], [2.4, 370], [1.6, 394], [0.8, 413], [0.2, 423.4]], { sides: [14, 8, 5][k.lod], cx: -1.6, cz: 0.5, hard: false }));
  if (k.lod === 0) for (const y of [424.4, 392]) k.point([-1.6, y, 0.5], RED, { power: 1.6, kind: 1 });
}
/**
 * The St. Regis Chicago, Studio Gang 2020: 1,198 ft (365 m), 101 storeys. Three stems side by side and a low one, each a pile of cut pyramids of twelve
 * storeys, one the right way up and the next on its head; the neighbour is narrow where a stem is wide. The glass is darker where it is wider. The 83rd storey stands open for the wind.
 */
function stRegis(k) {
  const P = 43.3, slim = 12.7, wide = 14.9, near = k.lod === 0, SHADE = ['#d9efee', '#b4d9dc', '#86bac4', '#5a97a8', '#37778b', '#205a70'], part = (y, phase) => Math.abs((((y / P + phase) % 2) + 2) % 2 - 1), half = (y, phase) => slim + (wide - slim) * part(y, phase);
  const stem = (x, z, top, phase, open) => {
    const strips = k.lod > 1 ? 1 : 3, cuts = new Set([-2, top]); for (let n = 0; n * P < top; n++) for (let s = 0; s < strips; s++) cuts.add(Math.min(top, (n + s / strips) * P || -2)); if (open) open.forEach((y) => cuts.add(y));
    const list = [...cuts].sort((p, q) => p - q), plan = (y) => rect(2 * half(Math.max(0, y), phase), 1.9 * half(Math.max(0, y), phase), 0, x, z);
    for (let i = 0; i + 1 < list.length; i++) {
      const [y0, y1] = [list[i], list[i + 1]]; if (y1 - y0 < 0.05) continue; if (open && y0 >= open[0] - 0.01 && y1 <= open[1] + 0.01) continue;
      k.use({ facade: 'homeglass', tint: SHADE[Math.min(5, Math.floor(part(Math.max(0, (y0 + y1) / 2), phase) * 6))], seed: 61 + Math.round(x), storey: 3.6, bay: 3.2, raised: y0 > 0 }).taper(plan(y0), y0, plan(y1), y1);
    }
    parapet(k, plan(top), top - 1.6, 1.6, { sheet: 'metal', tint: '#8fa9b2' }); if (k.lod < 2) k.use({ sheet: 'louvres', tint: '#7e9299' }).box(11, 3.4, 10, [x, top - 1.6, z]);
    if (!open) return; const r = plan(open[0]), up = plan(open[1]); k.use({ sheet: 'concrete', tint: '#b9bcbb' }).cap(r, open[0]); k.use({ sheet: 'lampglass', tint: '#cfe4ff', glow: 0.55, group: 1 }).cap(up, open[1], { down: true });
    k.use({ sheet: 'louvres', tint: '#4b555a' }).walls(rect(13, 12, 0, x, z), ...open); if (k.lod < 2) for (const [px, pz] of [...inset(r, 1.1), ...rect(2 * half(open[0], phase) - 2.2, 8, 0, x, z), ...rect(8, 1.9 * half(open[0], phase) - 2.2, 0, x, z)]) k.use({ sheet: 'concrete', tint: '#c9cccb' }).box(1.1, open[1] - open[0], 1.1, [px, open[0], pz], { top: false });
  };
  k.solid('west', () => stem(-26.4, -4.9, 365, 0, [300, 307.2])); k.solid('middle', () => stem(0, -2, 264, 1)); k.solid('east', () => stem(26.7, 1.8, 184, 0)); k.solid('low', () => stem(53, 6, 59, 1));
  k.solid('foot', () => k.use({ facade: 'curtain', tint: '#9fb9c0', seed: 3, storey: 5, bay: 3 }).prism(rect(118, 36, 0, 14, 1.5), -4, 9, { roof: { sheet: 'concrete', tint: '#a3a5a2' } }));
  if (near) k.point([-26.4, 366.5, -4.9], RED, { power: 1.6, kind: 1 });
}
/**
 * 311 South Wacker Drive, KPF 1990: 961 ft (293 m), red granite. An eight-sided shaft with a glazed bay up the middle of each side; the bays end in turrets, each
 * with a small drum of glass, round a drum of 105 ft that nearly two thousand white tubes light from inside: the brightest crown of the city.
 */
function wacker311(k) {
  const STONE = { facade: 'huntington', tint: '#a08a80', seed: 23, storey: 3.95, bay: 2.9 }, GRANITE = { sheet: 'granite', tint: '#a08a80' }, BAY = { facade: 'curtain', tint: '#6f8c93', seed: 31, storey: 3.95, bay: 2.33 }, LAMP = { sheet: 'panes', tint: '#fbfdff', glow: 2.6, group: 1 }, STEEL = { sheet: 'metal', tint: '#dfe5e8' };
  const n = [32, 16, 8][k.lod], small = [16, 8, 6][k.lod], drum = (r, y0, y1, x, z, sides) => { k.use(LAMP).walls(circle(r, sides, x, z), y0, y1); k.use(STEEL).walls(circle(r * 1.03, sides, x, z), y1, y1 + r * 0.09).cap(circle(r * 1.03, sides, x, z), y1 + r * 0.09); };
  k.solid('shaft', () => {
    k.use(STONE).prism(eight(20.5, 10.3), -2, 257, { roof: ROOF }); k.use({ ...GRANITE, crown: [0.3, 261, -9] }); k.walls(eight(20.9, 10.5), 257, 261.6); k.use(ROOF).cap(eight(20.9, 10.5), 260.6); k.use(GRANITE).cap(eight(20.9, 10.5), 257, { down: true });
    k.use(STONE).prism(ccw([[20.5, 10.3], [21.2, 34], [4.3, 34.4], [4, 20.5], [10.3, 20.5]]), -2, 203, { roof: ROOF });
    for (let s = 0; s < 4; s++) k.at([0, 0, 0], s * 90, () => { // a glazed bay between two stone piers, a turret at its head
      const z = 21.1; k.use(BAY).wall([-4.3, z], [4.3, z], -2, 262); k.use({ ...GRANITE, crown: [0.45, 262, 14] }).prism(rect(9.6, 9.3, 0, 0, 16.6), 260, 275, { roof: ROOF }); k.use({ ...BAY, raised: true, crown: [0.3, 262, 14] }).wall([-2.9, 21.35], [2.9, 21.35], 263, 272.5);
      k.use(GRANITE); for (const x of [-4.8, 4.8]) k.box(1.1, 262, 1.6, [x, -1, 20.9], { top: false }); drum(3, 275, 281.6, 0, 16.4, small);
    });
  });
  k.solid('crown', () => {
    k.use({ ...GRANITE, crown: 0.4 }).walls(circle(9.7, n), 260, 264.4).cap(circle(9.7, n), 264.4); drum(9.1, 264.4, 291.8, 0, 0, n); if (k.lod > 1) return;
    k.use({ sheet: 'steel', tint: '#e8edef' }); for (let i = 0; i < 16; i++) { const t = (i * Math.PI) / 8, [c, s] = [Math.cos(t), Math.sin(t)]; k.beam([c * 9.25, 264.4, s * 9.25], [c * 9.25, 293, s * 9.25], 0.28, 0.5, { up: [c, 0, s], sides: 'tlr' }); } for (const y of [271, 278, 285]) k.walls(circle(9.3, n), y, y + 0.35);
  });
  k.solid('garden', () => { // the winter garden and the arcade round its foot
    const ring = local([[4.7, -37.2], [2.9, -37.2], [2.9, -34.5], [19.4, -34.5], [21.2, 34], [4.3, 34.4], [4.3, 37.1], [6, 37.1], [6, 44.7], [-1.5, 45.1], [-2, 42], [-29.5, 15.3], [-29.5, 11.3], [-70.9, 11.8], [-70.9, -9.1], [-30.4, -10], [-30.9, -14.5], [-3.3, -41.2], [-3.3, -44.7], [4.3, -45.2]]);
    k.use({ ...STONE, storey: 6.5, bay: 4.4 }).walls(ring, -2, 14).use({ sheet: 'panes', tint: '#c7d9de', glow: 0.4, group: 1 }).cap(ring, 14);
  });
}
/**
 * Franklin Center, the AT&T Corporate Center, SOM (Adrian Smith) 1989: 1,007 ft (307 m), rose granite over a dark red foot. It steps back at the 30th, 45th
 * and 49th storeys, corners first, and ends in four sharp lanterns of glass and steel.
 */
function franklin(k) {
  const ROSE = '#aa978d', pier = (tint, y0) => ({ facade: 'rhodes', tint, seed: 37, storey: 4.1, bay: 2.1, raised: y0 > 0 }), strip = (y0, lit) => ({ facade: 'esb', tint: ROSE, seed: 19, storey: 4.1, bay: 2.3, raised: y0 > 0, ...lit }), GRANITE = { sheet: 'granite', tint: ROSE };
  const TIERS = [[22, 67, 42.7, 0.01, 0.01, '#7d4d44'], [137, 67, 42.7, 5, 4, ROSE], [203, 58, 42.7, 6, 5, ROSE], [222, 51, 38, 6, 5, ROSE], [262, 43, 32, 6, 5, ROSE]];
  k.solid('body', () => {
    let y0 = -2; for (const [top, w, d, a, b, tint] of TIERS) {
      const ring = a < 1 ? rect(w, d) : notched(w, d, a, b), glow = { crown: [0.32, y0, 9] }; k.use({ ...pier(tint, y0), ...(y0 > 100 ? glow : {}) }).walls(ring, y0, top, { rows: k.lod ? 1 : 3 }); parapet(k, ring, top, 1.6, { ...GRANITE, tint });
      if (y0 > 0) for (let s = 0; s < 4; s++) k.at([0, 0, 0], s * 90, () => { // the tall windows up the middle of each side, a little proud
        const half = (s % 2 ? w : d) / 2, m = (s % 2 ? d : w) * 0.2, z = half + 0.9; k.use(strip(y0, y0 > 100 ? glow : {})).wall([-m, z], [m, z], y0, top + 4, { rows: k.lod ? 1 : 3 }); k.use({ ...GRANITE, tint }); if (k.lod < 2) { k.wall([m, z], [m, half], y0, top + 4).wall([-m, half], [-m, z], y0, top + 4); for (const x of [-m, m]) k.box(1.6, top + 6.5 - y0, 1.8, [x, y0, z]); } k.face([[-m, top + 4, z], [m, top + 4, z], [m, top + 4, half - 2], [-m, top + 4, half - 2]]);
      });
      if (k.lod < 2 && y0 > 100) for (const [x, z] of notched(w, d, a, b).filter((_, i) => i % 3 !== 2)) k.use({ ...GRANITE, crown: [0.4, y0, 12] }).taper(rect(1.7, 1.7, 0, x, z), top + 1.6, rect(0.1, 0.1, 0, x, z), top + 9);
      y0 = top;
    }
    k.use(strip(262, { crown: [0.45, 262, 12] })).prism(rect(30, 21), 262, 274, { roof: ROOF }); k.use({ ...GRANITE, crown: 0.4 }); for (const s of [0, 180]) k.at([0, 0, 0], s, () => k.face([[-9, 274, 10.6], [9, 274, 10.6], [0, 283, 10.6]])); k.use({ sheet: 'metal', tint: '#6f7d7a', crown: 0.25 }).face([[-9, 274, 10.6], [0, 283, 10.6], [0, 283, -10.6], [-9, 274, -10.6]].reverse()).face([[9, 274, 10.6], [0, 283, 10.6], [0, 283, -10.6], [9, 274, -10.6]]);
  });
  k.solid('lanterns', () => { for (const [x, z] of rect(27, 18)) { k.use({ ...GRANITE, crown: [0.6, 262, 16] }).walls(circle(3.1, 8, x, z), 262, 277); k.use({ sheet: 'panes', tint: '#fff3da', glow: 1.3, group: 1 }).walls(circle(2.5, 8, x, z), 277, 284); k.use(GRANITE).cap(circle(3.1, 8, x, z), 277); k.use({ sheet: 'metal', tint: '#aeb7b6', crown: [0.75, 284, 14] }).taper(circle(3, 8, x, z), 284, circle(0.12, 8, x, z), 307, { rows: k.lod ? 1 : 3 }); } });
  if (k.lod === 0) for (const [x, z] of rect(27, 18)) k.point([x, 307.8, z], RED, { power: 0.9, kind: 1 });
}
/**
 * Two Prudential Plaza, Loebl Schlossman and Hackl 1990: 995 ft (303 m) with its spire, grey granite and glass. North and south it ends in chevrons, one stepped
 * back behind the other, their edges lines of white light at night; over them a pyramid turned by 45 degrees. Beside it One Prudential Plaza, Naess and Murphy
 * 1955: 601 ft (183 m) of limestone and aluminium, its mast 912 ft (278 m).
 */
function prudential(k) {
  const GREY = { facade: 'rhodes', tint: '#8f9498', seed: 43, storey: 3.95, bay: 2.05 }, PANE = { facade: 'curtain', tint: '#6d8896', seed: 28, storey: 3.95, bay: 2.4 }, SLATE = { sheet: 'metal', tint: '#7b888f' }, PALE = { sheet: 'granite', tint: '#c9cbcc' }, LINE = { sheet: 'lampglass', tint: '#f6f8ff', glow: 1.9, group: 1 };
  const slope = 1.62, gable = (w, l, y0, eave) => {
    const x = w / 2, z = l / 2, top = eave + x * slope; for (const s of [1, -1]) k.at([0, 0, 0], s > 0 ? 0 : 180, () => {
      k.use({ ...GREY, raised: y0 > 0 }).facet([[-x, y0, z], [x, y0, z], [x, eave, z], [0, top, z], [-x, eave, z]], [y0, top], { middle: [0, 0, z] }); k.wall([x, z], [x, -z], y0, eave);
      const m = Math.min(6.4, x * 0.42), mid = top - m * slope; k.use({ ...PANE, raised: y0 > 0 }).facet([[-m, y0, z + 0.7], [m, y0, z + 0.7], [m, mid, z + 0.7], [0, top, z + 0.7], [-m, mid, z + 0.7]], [y0, top], { middle: [0, 0, z] }); if (k.lod < 2) k.use(PALE).wall([m, z + 0.7], [m, z], y0, mid).wall([-m, z], [-m, z + 0.7], y0, mid);
      k.use(SLATE).face([[x, eave, z], [x, eave, -z], [0, top, -z], [0, top, z]]); // the slope towards the east, and turned round the one to the west
      for (const e of [-1, 1]) { const a = [e * x, eave, z + 0.45], b = [0, top, z + 0.45]; k.use(PALE).beam(a, b, 1.7, 1.1, { up: [0, 0, 1], ends: true, sides: k.lod > 1 ? 't' : 'tlrb' }); k.use(LINE).beam(add(a, [0, 0, 0.62]), add(b, [0, 0, 0.62]), 0.75, 0.2, { up: [0, 0, 1], sides: 't' }); }
    });
  };
  k.solid('two', () => {
    gable(40.9, 56.5, -2, 190); gable(34, 46, 190, 211); gable(27, 36, 211, 230); k.use({ ...GREY, raised: true }).walls(rect(18.5, 18.5, 45), 232, 251); k.use({ sheet: 'metal', tint: '#93a3ab', crown: [0.55, 251, 26] }).taper(rect(19.6, 19.6, 45), 251, rect(1, 1, 45), 280, { rows: k.lod ? 1 : 3 });
    k.use(LINE); if (k.lod < 2) for (const [x, z] of rect(19.8, 19.8, 45)) k.beam([x, 251, z], [0, 280, 0], 0.5, 0.5); k.use({ sheet: 'metal', tint: '#eef1f3', crown: 0.9 }).lathe([[0.75, 279], [0.5, 291], [0.12, 303.3]], { sides: [10, 6, 4][k.lod], hard: false });
    for (const s of [90, -90]) k.at([0, 0, 0], s, () => { k.use(PANE).wall([-9, 21.2], [9, 21.2], -2, 184); k.use(PALE); for (const x of [-9, 9]) k.box(1.2, 187, 1.4, [x, -1, 21]); });
  });
  k.solid('one', () => {
    const LIME = { facade: 'deco', tint: '#c8c1b2', seed: 11, storey: 3.75, bay: 2.6 }, slab = local([[-77.4, 74.3], [-77.4, 67.7], [-80.1, 67.2], [-80.5, 52.1], [-63.6, 51.7], [-63.6, 36.1], [-34.7, 35.7], [-34.3, 51.2], [-5.8, 50.8], [-5.8, 73]]), base = local([[22.6, 88.1], [-15.6, 88.6], [-15.6, 73.4], [-57.8, 74.3], [-65.8, 89], [-90.7, 89.4], [-92.5, 21], [-20, 20.5], [-20, 28.5], [20.9, 27.2]]);
    k.use({ ...LIME, storey: 4.4 }).walls(base, -2, 24); parapet(k, base, 24, 1.2, { sheet: 'limestone', tint: '#d3ccbc' }); k.use({ ...LIME, raised: true }).walls(slab, 24, 179); k.use({ sheet: 'limestone', tint: '#ddd7c8' }).walls(slab, 179, 183); k.use(GRAVEL).cap(slab, 181.8);
    k.use({ sheet: 'limestone', tint: '#cfc8b8' }).box(20, 9, 13, [-42, 181, 56]); mast(k, -42, 56, [[1.9, 190, 212, { sheet: 'steel', tint: '#c9cdcf' }], [1.25, 212, 240, { sheet: 'steel', tint: '#b8432f' }], [0.7, 240, 264, { sheet: 'steel', tint: '#e6e8ea' }], [0.28, 264, 278, { sheet: 'steel', tint: '#b8432f' }]]);
  });
  if (k.lod === 0) { k.point([0, 304, 0], RED, { power: 1.2, kind: 1 }); for (const y of [279, 240]) k.point([-42, y, 56], RED, { power: 1.4, kind: 1 }); }
}

const MAKE = { willis, hancock, 'aon-center': aon, 'trump-tower': trump, 'st-regis': stRegis, 'wacker-311': wacker311, 'franklin-center': franklin, prudential };
export default function build(k, site) { MAKE[site.id](k); }
