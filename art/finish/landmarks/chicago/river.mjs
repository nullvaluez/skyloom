import { ccw, circle, rect } from '../kit.mjs';
import { column } from '../classical.mjs';
import { GRAVEL, RED, ROOF, around, mast, parapet } from './towers.mjs';

/**
 * Chicago along its river, one function each; sites.js names them with make: 'river'. x is east, z south. Plans and heights from the map's
 * building parts, dimensions and dates from Wikipedia's articles and the city's landmark reports.
 */
const turnAbout = (k, fn) => { for (let s = 0; s < 4; s++) k.at([0, 0, 0], s * 90, () => fn(s)); };
const on = (r, a) => [r * Math.cos(a), -r * Math.sin(a)];

/**
 * Marina City, Bertrand Goldberg 1964: 587 ft (179 m), 65 storeys round a core of 32 ft. Nineteen turns of an open ramp where the cars stand with
 * their noses out over the river, an open storey, then forty of flats, each with sixteen balconies like the petals of a flower.
 */
function marina(k) {
  const near = k.lod === 0, CONCRETE = { sheet: 'concrete', tint: '#cbc3b2' }, LIT = { sheet: 'concrete', tint: '#cbc3b2', crown: 0.34 }, TAU = 2 * Math.PI, STEP = 2.82, FLATS = 55.5, TOP = FLATS + 40 * STEP;
  const petals = (m) => Array.from({ length: 16 * m }, (_, j) => { const a = (Math.floor(j / m) / 16) * TAU, b = ((j % m) / m - 0.5) * Math.PI + Math.PI / m / 2, [x, z] = on(16.7, a), [u, v] = on(3.28, a + b); return [x + u, z + v]; });
  k.solid('flats', () => {
    if (k.lod) { k.use({ facade: 'flats', tint: '#cbc3b2', seed: 14, storey: STEP, bay: 3.3, raised: true }); around(k, k.lod > 1 ? circle(19, 12) : petals(3), FLATS, TOP); k.use(CONCRETE).cap(circle(19, 12), TOP).cap(circle(19, 12), FLATS, { down: true }); } else {
      const ring = petals(6); k.use({ facade: 'homeglass', tint: '#7e8f96', seed: 14, storey: STEP, bay: 3.1, raised: true }); around(k, circle(15.7, 32), FLATS, TOP);
      for (let i = 0; i <= 40; i++) { const y = FLATS + i * STEP; k.use(CONCRETE).walls(ring, y, y + 0.42).cap(ring, y + 0.42).cap(ring, y, { down: true }); }
      k.use({ sheet: 'steel', tint: '#6d6a63' }); for (let i = 0; i < 40; i++) k.walls(ring.filter((_, j) => j % 2 === 0), FLATS + i * STEP + 1.38, FLATS + i * STEP + 1.46); // the handrails
    }
    if (near) { k.use(CONCRETE); for (let i = 0; i < 16; i++) { const [x, z] = on(16.5, ((i + 0.5) / 16) * TAU); k.box(0.9, TOP + 1, 0.9, [x, 0, z], { yaw: (-(i + 0.5) / 16) * 360, top: false }); } }
  });
  k.solid('ramp', () => {
    const y0 = 5, y1 = 46.5, turns = 18, pitch = (y1 - y0) / turns, n = near ? 32 : 0; if (!near) { k.use({ sheet: 'louvres', tint: '#a49d8e', crown: 0.2 }).walls(circle(19.4, k.lod > 1 ? 12 : 20), -2, y1).cap(circle(19.4, 12), y1); return; }
    const line = (r, up) => Array.from({ length: turns * n + 1 }, (_, i) => { const [x, z] = on(r, (i / n) * TAU); return [x, y0 + (i / n) * pitch + up, z]; });
    k.use(LIT).sheet([line(19.5, 0), line(19.5, 0.8)], { normal: (p) => [p[0] / 19.5, 0, p[2] / 19.5] }).sheet([line(6, 0), line(19.5, 0)], { normal: () => [0, -1, 0] }).sheet([line(19.3, 0.38), line(6, 0.38)], { normal: () => [0, 1, 0] }).sheet([line(19.3, 0.8), line(19.3, 0.38)], { normal: (p) => [-p[0] / 19.3, 0, -p[2] / 19.3] });
    const PAINT = ['#8d1f1c', '#d9dcde', '#20262e', '#3b5f86', '#b9bcbf', '#54575a', '#e8e4da', '#2f4a3a', '#a8794a'];
    for (let i = 3; i < turns * 15; i++) { const a = ((i + 0.5) / 15) * TAU, h = (i * 7919) % 97; if (h < 14) continue; const [x, z] = on(17.5, a), y = y0 + (i / 15) * pitch + 0.55; k.use({ sheet: 'metal', tint: PAINT[h % 9], metal: 0.2 }).box(4, 0.75, 1.75, [x, y, z], { yaw: (-a / TAU) * 360 }).use({ sheet: 'lampglass', tint: '#20262a' }).box(2.1, 0.55, 1.5, [x * 0.985, y + 0.75, z * 0.985], { yaw: (-a / TAU) * 360 }); }
    k.use(CONCRETE).cap(circle(19.5, 32), y1 + pitch);
  });
  k.solid('core', () => {
    const m = [24, 12, 8][k.lod]; k.use(CONCRETE).walls(circle(5, m), 0, 180).cap(circle(5, m), 179); k.walls(circle(5.4, m), 172.5, 177); k.use(ROOF).walls(circle(8, m), -3, 5).cap(circle(19.6, m * 2), 5); k.use(CONCRETE).walls(circle(16.4, m), TOP, TOP + 2.2); k.use({ sheet: 'lampglass', tint: '#fff1d2', glow: 0.7, group: 1 }).walls(circle(6.4, m), TOP + 0.6, TOP + 3.2); k.use(CONCRETE).cap(circle(9, m), TOP + 3.3).cap(circle(9, m), TOP + 3.2, { down: true });
  });
  if (near) k.point([0, 181, 0], RED, { power: 1, kind: 1 });
}

/**
 * Crain Communications Building, 150 North Michigan, A. Epstein and Sons 1984: 582 ft (177 m), 41 storeys in bands of white metal and glass. Two wedges that slid along each
 * other, a dark cleft between them from the north-west corner to the south-east; one slope cuts both and turns a diamond towards Grant Park, its edges lit at night.
 */
function crain(k) {
  const WHITE = { facade: 'citi', tint: '#e9eaec', seed: 47, storey: 4.15, bay: 3 }, DARK = { facade: 'curtain', tint: '#39434a', seed: 8, storey: 4.15, bay: 3 }, LINE = { sheet: 'lampglass', tint: '#ffffff', glow: 1.9, group: 1 }, EDGE = { sheet: 'metal', tint: '#eceef0' };
  // plan of a wedge, the height of its slope at its highest corner, which of its walls stand in the cleft
  const WEDGES = [[[[-15.7, -19.1], [-6.4, -9.8], [-9.9, -5.8], [11.8, 15.5], [19.4, 8], [19, -23.1], [-19.3, -22.7]], 177.5, [1, 2, 3, 4]], [[[-19.7, -15.1], [-18.8, 23.1], [19.8, 22.7], [11.8, 14.6], [-10.6, -6.4]], 173, [2, 3, 4]]];
  k.solid('wedges', () => {
    for (const [plan, high, cleft] of WEDGES) {
      const s = (p) => (p[0] + p[1]) / Math.SQRT2, least = Math.min(...plan.map(s)), y = (p) => high - (s(p) - least), n = plan.length, area = plan.reduce((q, p, i) => q + (plan[(i + 1) % n][0] - p[0]) * (plan[(i + 1) % n][1] + p[1]), 0) > 0, ring = area ? plan : plan.slice().reverse(), dark = (i) => cleft.includes(area ? i : (n - 2 - i + n) % n);
      ring.forEach((p, i) => { const q = ring[(i + 1) % n], skin = dark(i) ? DARK : WHITE; k.use(skin).wall(p, q, -2, 100); k.use({ ...skin, raised: true }).facet([[p[0], 100, p[1]], [q[0], 100, q[1]], [q[0], y(q), q[1]], [p[0], y(p), p[1]]], [100, high]); });
      // the slope: one leaning wall with storeys of its own
      const top = ring.map((p) => [p[0], y(p), p[1]]), m = top.reduce((a, p) => a.map((v, c) => v + p[c] / n), [0, 0, 0]); k.use({ ...WHITE, raised: true }); for (let i = 0; i < n; i++) k.facet([m, top[i], top[(i + 1) % n]], [100, high], { middle: m });
      if (k.lod > 1) continue; const up = [Math.SQRT1_2 * Math.SQRT1_2, Math.SQRT1_2, Math.SQRT1_2 * Math.SQRT1_2]; ring.forEach((p, i) => { const q = ring[(i + 1) % n], a = [p[0], y(p) + 0.15, p[1]], b = [q[0], y(q) + 0.15, q[1]]; if (dark(i)) return; k.use(EDGE).beam(a, b, 1.1, 0.7, { up }); k.use(LINE).beam(a.map((v, c) => v + up[c] * 0.4), b.map((v, c) => v + up[c] * 0.4), 0.5, 0.12, { up, sides: 't' }); });
    }
  });
}

/**
 * Wrigley Building, Graham, Anderson, Probst and White 1924: white glazed terracotta, 425 ft (130 m) with its clock tower after the Giralda in Seville, dials 19 ft 7 in across; two
 * blocks with a bridge between them, floodlit from across the river from dusk on, the whitest thing in the city.
 */
function wrigley(k) {
  const near = k.lod === 0, LIT = [0.95, 60, 260], TERRA = { facade: 'leveque', tint: '#f3f2ec', seed: 27, storey: 3.95, bay: 2.45, lit: LIT }, TRIM = { sheet: 'limestone', tint: '#f3f2ec', lit: LIT }, INK = { sheet: 'plain', tint: '#17181a' };
  const south = ccw([[5.5, -20.7], [6.4, -19.9], [-16.7, 14.4], [-39.4, 17.5], [-40.2, -9.6]]), north = ccw([[12.2, -39], [-40.7, -26.5], [-42, -63.4], [25.5, -65.6], [26.4, -63.4], [18, -40.3]]);
  const block = (ring, top) => {
    k.use(TERRA).walls(ring, -2, top - 6); k.use({ ...TERRA, raised: true, storey: 5 }).walls(ring, top - 6, top - 1); parapet(k, ring, top - 1, 1.6, TRIM, GRAVEL); if (k.lod > 1) return;
    for (const [y, h, out] of [[11.5, 0.9, 0.5], [top - 6.6, 0.7, 0.5], [top - 1.4, 1, 1]]) { const o = ring.map((p, i) => { const n = ring.length, a = ring[(i + n - 1) % n], b = ring[(i + 1) % n], e = (u, v) => { const l = Math.hypot(v[0] - u[0], v[1] - u[1]); return [-(v[1] - u[1]) / l, (v[0] - u[0]) / l]; }, [n1, n2] = [e(a, p), e(p, b)], w = Math.max(0.4, 1 + n1[0] * n2[0] + n1[1] * n2[1]); return [p[0] + ((n1[0] + n2[0]) * out) / w, p[1] + ((n1[1] + n2[1]) * out) / w]; }); k.use(TRIM).walls(o, y, y + h).cap(o, y + h).cap(o, y, { down: true }); }
    if (near) ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(1, Math.round(L / 7.4)); for (let j = 0; j < m; j++) { const t = j / m; k.box(0.9, 2.7, 0.9, [a[0] + (b[0] - a[0]) * t, top - 0.4, a[1] + (b[1] - a[1]) * t]); } }); // the finials along its parapet
  };
  k.solid('south', () => block(south, 66)); k.solid('north', () => block(north, 88));
  k.solid('bridges', () => { for (const [y, h] of [[9, 4.6], [54, 4.4]]) k.use({ ...TERRA, storey: 4.5, raised: true }).box(5, h, 22, [-24, y, -22], { bottom: true }); });
  k.at([-10, 0, -6.6], -57.3, () => k.solid('tower', () => {
    const course = (w, y, h, out) => { const o = rect(w + 2 * out, w + 2 * out); k.use(TRIM).walls(o, y, y + h).cap(o, y + h); if (k.lod < 2) k.cap(o, y, { down: true }); }, GOLD = { ...TRIM, crown: 0.45 };
    k.use({ ...TERRA, raised: true, bay: 2.05 }).walls(rect(12.3, 12.3), 60, 92); course(12.3, 91.4, 1.4, 0.9); k.use(TRIM).walls(rect(11, 11), 92, 105).cap(rect(11, 11), 105); course(11, 104.2, 1.2, 1); if (k.lod < 2) turnAbout(k, () => { for (const x of [-5.9, -2.05, 2.05, 5.9]) k.use(TRIM).box(0.6, 32, 0.5, [x, 60, 6.2]); });
    turnAbout(k, () => { // a dial on every side, round it a frame, over it a low gable
      const n = near ? 36 : 14, z = 5.56, y = 98.4, p = (r, t, d) => [r * Math.sin(t), y + r * Math.cos(t), z + d], band = (surface, r0, r1, d) => { k.use(surface); for (let i = 0; i < n; i++) { const a = (-i / n) * 2 * Math.PI, b = (-(i + 1) / n) * 2 * Math.PI; k.face([p(r0, a, d), p(r1, a, d), p(r1, b, d), p(r0, b, d)]); } };
      k.use({ sheet: 'plain', tint: '#fbf6e2', glow: 1.5, group: 1 }).face(Array.from({ length: n }, (_, i) => p(2.98, (-i / n) * 2 * Math.PI, 0.05))); if (k.lod > 1) return; band(TRIM, 2.98, 3.5, 0.2); band(INK, 2.78, 2.86, 0.09); k.use(TRIM).face([[-5.6, 105.4, 5.7], [5.6, 105.4, 5.7], [0, 107.6, 5.7]]).face([[-5.6, 105.4, 5.7], [0, 107.6, 5.7], [0, 107.6, 0], [-5.6, 105.4, 0]].reverse()).face([[5.6, 105.4, 5.7], [0, 107.6, 5.7], [0, 107.6, 0], [5.6, 105.4, 0]]);
      if (!near) return; k.use(INK); for (let i = 0; i < 12; i++) { const t = (i / 12) * 2 * Math.PI, at = (r, o) => [r * Math.sin(t) + o * Math.cos(t), y + r * Math.cos(t) - o * Math.sin(t), z + 0.1]; k.face([at(2.1, -0.11), at(2.1, 0.11), at(2.7, 0.11), at(2.7, -0.11)]); } for (const x of [-5.6, 5.6]) k.use(TRIM).taper(rect(1.2, 1.2, 0, x, 5.6), 105.4, rect(0.1, 0.1, 0, x, 5.6), 109.6);
    });
    const m = [16, 10, 6][k.lod]; k.use(GOLD).walls(circle(5, m), 105, 107.5).cap(circle(5, m), 107.5).walls(circle(3, m), 107.5, 114.6); if (k.lod < 2) for (let i = 0; i < 12; i++) { const [x, z] = on(4.3, ((i + 0.5) / 12) * 2 * Math.PI); column(k, GOLD, x, z, 107.5, 114, 0.7); }
    k.use(GOLD).walls(circle(5, m), 114, 115.2).cap(circle(5, m), 115.2).cap(circle(5, m), 114, { down: true }).walls(circle(3.1, m), 115.2, 117).walls(circle(2, m), 117, 121.6).cap(circle(3.1, m), 117); if (near) for (let i = 0; i < 8; i++) { const [x, z] = on(2.7, (i / 8) * 2 * Math.PI); column(k, GOLD, x, z, 117, 121.4, 0.5); }
    k.use(GOLD).lathe([[3.2, 121.4], [3.2, 122.2], [2.3, 122.6], [1.5, 124.6], [0.8, 126], [0.5, 127.6], [0.1, 130]], { sides: m, hard: false });
  }));
}

/**
 * Tribune Tower, Howells and Hood 1925: 463 ft (141 m) of Indiana limestone. Piers run unbroken from the street to the 24th storey and turn into eight flying buttresses round
 * an eight-sided crown, after the Butter Tower of Rouen; the crown is lit from within the buttresses.
 */
function tribune(k) {
  const near = k.lod === 0, LIME = { sheet: 'limestone', tint: '#cfc6b2' }, SKIN = { facade: 'deco', tint: '#cfc6b2', seed: 16, storey: 3.8, bay: 2.7 }, CROWN = { ...LIME, crown: [0.75, 98, 60] }, plan = ccw([[-11.1, -15.4], [10.7, -15.8], [14.7, -12.7], [15.2, 11.3], [10.7, 15.3], [-10.2, 15.7], [-14.6, 13.1], [-15.1, -12.3]]), HEAD = 97;
  k.solid('shaft', () => {
    k.use({ ...SKIN, storey: 6 }).walls(plan, -2, 16); k.use({ ...SKIN, raised: true }).walls(plan, 16, HEAD); parapet(k, plan, HEAD, 1.6, CROWN, ROOF); if (k.lod > 1) return;
    plan.forEach((a, i) => { const b = plan[(i + 1) % 8], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / L, 0, (b[0] - a[0]) / L], m = L > 15 ? 4 : 1; k.use(LIME); for (let j = 0; j <= m; j++) { const t = (j / m) * (1 - 1.8 / L) + 0.9 / L, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; k.beam([x, -1, z], [x, HEAD + 1.6, z], 1.5, 1.5, { up: n, sides: 'tlr' }); if (near) k.use(CROWN).taper(rect(1.3, 1.3, 0, x, z), HEAD + 1.6, rect(0.12, 0.12, 0, x, z), HEAD + 6.4).use(LIME); } });
  });
  k.solid('crown', () => {
    const oct = (r) => circle(r, 8).map(([x, z]) => { const c = Math.cos(Math.PI / 8), s = Math.sin(Math.PI / 8); return [x * c - z * s, x * s + z * c]; }), R = 9; k.use({ ...SKIN, raised: true, storey: 9, bay: 3.4, crown: [0.7, 98, 50] }).walls(oct(R), HEAD, 124); k.use(CROWN).walls(oct(R + 0.5), 124, 126.4).cap(oct(R + 0.5), 124, { down: true }); k.use(ROOF).cap(oct(R + 0.5), 126); k.use({ ...SKIN, raised: true, storey: 5, bay: 2.6, crown: 0.6 }).walls(oct(6.6), 126, 134); k.use(CROWN).walls(oct(7), 134, 136).cap(oct(7), 134, { down: true }); k.use(ROOF).cap(oct(7), 135.6);
    for (const [i, [x, z]] of oct(1).entries()) { // a pier with its pinnacle, two arcs from it to the crown
      const px = x * 14.6, pz = z * 14.6, yaw = (-(i + 0.5) / 8) * 360, at = (r, y) => [x * r, y, z * r]; k.use(CROWN).box(2.4, 17, 1.9, [px, HEAD, pz], { yaw }).taper(rect(2.4, 1.9, yaw, px, pz), HEAD + 17, rect(0.1, 0.1, yaw, px, pz), HEAD + 25); if (k.lod > 1) continue;
      for (const [y0, y1, w] of [[HEAD + 13.5, 120.6, 1.1], [HEAD + 8, 113.5, 0.9]]) { const m = near ? 6 : 2; for (let j = 0; j < m; j++) { const p = (t) => at(13.6 - (13.6 - R * 0.95) * t, y0 + (y1 - y0) * Math.sin((t * Math.PI) / 2)); k.beam(p(j / m), p((j + 1) / m), 0.9, w); } }
      k.taper(rect(1.5, 1.5, yaw, x * (R + 0.2), z * (R + 0.2)), 126.4, rect(0.1, 0.1, yaw, x * (R + 0.2), z * (R + 0.2)), 133); k.taper(rect(1, 1, yaw, x * 6.9, z * 6.9), 136, rect(0.1, 0.1, yaw, x * 6.9, z * 6.9), 140.6);
    }
  });
  if (near) { k.use({ sheet: 'steel', tint: '#d8dadb' }); mast(k, 0, 0, [[0.18, 135.6, 141, { sheet: 'steel', tint: '#d8dadb' }]]); }
}
const MAKE = { 'marina-east': marina, 'marina-west': marina, crain, wrigley, tribune };
export default function build(k, site) { MAKE[site.id](k); }
