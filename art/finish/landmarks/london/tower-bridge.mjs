import { add, ccw, circle, rect } from '../kit.mjs';
import { along } from '../lattice.mjs';
import { level, open, pointed, profile, range, streetLamps } from '../span.mjs';

/**
 * Tower Bridge, Horace Jones and John Wolfe Barry 1894: two towers of 213 ft (65 m) on piers in the river, 200 ft between them,
 * two leaves that lift, footways 143 ft over high water, side spans of 270 ft hung from stiffened chains (Wikipedia); steel in
 * light blue and white, cladding of Cornish granite and Portland stone. Plan and height of piers, towers, turrets, footways and
 * of the gatehouses 139 m either side, and the bearing: the map's building parts. x along the road, y above the sea, z downstream.
 */
const STONE = { sheet: 'ashlar', tint: '#c4b89f', lit: [0.35, 8, 40] }, FINE = { sheet: 'limestone', tint: '#d4cab3', lit: [0.35, 8, 40] }, SLATE = { sheet: 'metal', tint: '#59636b', lit: 0.05 }, DARK = { sheet: 'lampglass', tint: '#22262b' }, BLUE = '#76aacb', WHITE = '#e7ebec', GOLD = { sheet: 'metal', tint: '#d9a93f', metal: 1, rough: 0.9, crown: 0.6 };
const T = 41.6, G = 139, ROAD = 10.6, WALK = 40;
const deck = profile([[-300, 8.6], [-150, 9.2], [-60, 10.3], [0, 10.9], [60, 10.3], [150, 9.2], [300, 8.6]], 20);

/** A turret on a corner: eight sides, a string course, a spire with a golden finial. */
function turret(k, x, z, r, y0, y1, top) {
  const near = k.lod === 0, n = k.lod > 1 ? 4 : 8, o = (q) => circle(q, n, x, z); k.use(FINE).walls(o(r), y0, y1); if (k.lod > 1) return void k.taper(o(r), y1, o(0.1), top);
  for (const y of near ? [y0 + (y1 - y0) * 0.36, y0 + (y1 - y0) * 0.68, y1 - 0.5] : [y1 - 0.5]) k.walls(o(r + 0.28), y, y + 0.55).cap(o(r + 0.28), y + 0.55).cap(o(r + 0.28), y, { down: true });
  if (near) for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * 2 * Math.PI, c = [x + (r + 0.05) * Math.cos(a) * 0.93, z - (r + 0.05) * Math.sin(a) * 0.93]; k.at([c[0], 0, c[1]], -90 - (a * 180) / Math.PI, () => { for (const y of [y0 + (y1 - y0) * 0.45, y1 - 4.6]) k.use(DARK).face([[-0.28, y, 0.06], [0.28, y, 0.06], [0.28, y + 3, 0.06], [0, y + 3.6, 0.06], [-0.28, y + 3, 0.06]]); }); }
  k.use(FINE).taper(o(r + 0.1), y1, o(0.12), top); if (near) k.use(GOLD).lathe([[0.1, top - 0.3], [0.34, top + 0.3], [0.1, top + 0.8], [0.03, top + 2.4]], { sides: 6, cx: x, cz: z });
}
/** One of the two towers, its middle at x = 0; the road runs through it under a wide arch. */
function tower(k) {
  const near = k.lod === 0, X = 5.25, Z = 10.1, foot = 4, eave = 47;
  // the two fronts across the road, with the arch and four rows of windows
  const arch = [[-4.9, foot], [4.9, foot], ...Array.from({ length: near ? 13 : 5 }, (_, j) => { const a = (j / (near ? 12 : 4)) * Math.PI; return [4.9 * Math.cos(a), 17.2 + 3.2 * Math.sin(a)]; })];
  for (const s of [1, -1]) {
    k.use(STONE).plate([[-Z, foot], [Z, foot], [Z, eave], [-Z, eave]], k.lod > 1 ? [] : [arch], 1.6, { origin: [s * (X - 0.8), 0, 0], right: [0, 0, -s], back: false });
    k.use(STONE).wall(s > 0 ? [-X, Z] : [X, -Z], s > 0 ? [X, Z] : [-X, -Z], foot, eave); if (k.lod > 1) continue;
    k.at([s * X, 0, 0], s * -90, () => {
      for (const [y, h, w, xs] of [[23.4, 5.2, 1.5, [-4.8, -2.4, 0, 2.4, 4.8]], [31, 5.6, 1.6, [-4.8, -2.4, 0, 2.4, 4.8]], [40.6, 4, 1.3, [-5, -2.6, 0, 2.6, 5]]]) { for (const x of xs) k.use(DARK).face(pointed(x, w, y, y + h, { steps: near ? 4 : 2 }).map(([a, b]) => [a, b, 0.05])); k.use(FINE).box(2 * Z - 4, 0.5, 0.6, [0, y - 1.3, 0.1], { bottom: true }); }
      k.use(FINE).face([[-3.6, eave, 0], [3.6, eave, 0], [3.6, eave + 3.6, 0], [0, eave + 10.4, 0], [-3.6, eave + 3.6, 0]]); for (const x of [-1.7, 0, 1.7]) k.use(DARK).face(pointed(x, 1.1, eave + 0.8, eave + 5.2, { steps: 3 }).map(([a, b]) => [a, b, 0.05]));
      if (near) { k.use(FINE); for (const x of [-7.2, 7.2]) k.box(0.7, eave - 22, 0.5, [x, 22, 0.1]); for (const [a, b] of [[[-3.6, eave + 3.6], [0, eave + 10.6]], [[3.6, eave + 3.6], [0, eave + 10.6]]]) k.beam([...a, 0.1], [...b, 0.1], 0.6, 0.5, { up: [0, 0, 1] }); }
    });
    // narrow sides to the river
    k.at([0, 0, s * Z], s > 0 ? 0 : 180, () => { for (const [y, h] of [[14, 4], [23.4, 5.2], [31, 5.6], [40.6, 4]]) for (const x of [-1.7, 1.7]) k.use(DARK).face(pointed(x, 1.3, y, y + h, { steps: near ? 4 : 2 }).map(([a, b]) => [a, b, 0.05])); });
  }
  if (k.lod < 2) { const q = arch.filter(([, y]) => y > foot); k.use(FINE); for (let i = 0; i + 1 < arch.length; i++) { const [a, b] = [arch[i], arch[i + 1]]; if (a[1] === foot && b[1] === foot) continue; k.face([[-X + 1, a[1], -a[0]], [X - 1, a[1], -a[0]], [X - 1, b[1], -b[0]], [-X + 1, b[1], -b[0]]]); } if (q.length) k.face([[-X + 1, 17.2, 4.9], [X - 1, 17.2, 4.9], [X - 1, foot, 4.9], [-X + 1, foot, 4.9]].reverse()); }
  // roof: steep slate with a lantern on its ridge, gables to the road
  const e = eave + 0.2, r = rect(2 * X - 0.6, 2 * Z - 3), h = rect(2.2, 9, 0, 0, 0); k.use(SLATE).taper(r, e, h, 60.4); k.cap(h, 60.4); k.use(STONE).cap(rect(2 * X, 2 * Z), eave);
  if (k.lod < 2) { for (const s of [1, -1]) { const g = [[s * X, eave + 3.6, 3.6], [s * X, eave + 3.6, -3.6], [s * X, eave + 10.4, 0]], m = [0, eave + 10.4, 0]; k.use(SLATE).face(s < 0 ? [g[2], g[0], [0, eave + 3.6, 3.6], m] : [m, [0, eave + 3.6, 3.6], g[0], g[2]]).face(s < 0 ? [m, [0, eave + 3.6, -3.6], g[1], g[2]] : [g[2], g[1], [0, eave + 3.6, -3.6], m]); } k.use(FINE).box(1.5, 2.2, 1.5, [0, 60.4, 0]); k.use(SLATE).taper(rect(1.9, 1.9), 62.6, rect(0.12, 0.12), 65); }
  for (const x of [-1, 1]) for (const z of [-1, 1]) turret(k, x * (X - 0.4), z * (Z - 0.4), 2.05, foot, 49.5, 58.6);
}
export default function build(k) {
  const near = k.lod === 0, step = [6, 16, 60][k.lod];
  for (const s of [-1, 1]) {
    k.solid(`pier${s}`, () => { const nose = (q) => [[-q, 20], [q, 20], ...[0.3, 0.6, 1].map((t) => [q * (1 - t * 0.75), 20 + 8.4 * t])], p = 10.5, half = nose(p).slice(1), ring = ccw([...half, ...half.map(([x, z]) => [-x, z]).reverse(), ...half.map(([x, z]) => [-x, -z]), ...half.map(([x, z]) => [x, -z]).reverse()].map(([x, z]) => [x + s * T, z])); k.use({ sheet: 'ashlar', tint: '#a99d88', lit: 0.1 }).prism(ring, -6, 8.4, { roof: { sheet: 'concrete', tint: '#9a9284' } }); const rim = (q) => ring.map(([x, z]) => [s * T + (x - s * T) * (1.03 - q), z * (1.02 - q)]); k.use(FINE).walls(rim(0), 7.6, 9.2); k.walls(rim(0.05).reverse(), 8.4, 9.2).cap(rim(0), 9.2, { holes: [rim(0.05)] }); });
    k.solid(`tower${s}`, () => k.at([s * T, 0, 0], 0, () => tower(k)));
    k.solid(`gate${s}`, () => k.at([s * G, 0, 0], 0, () => {
      const X = 3.7, Z = 10.6; for (const t of [1, -1]) { const hole = [[-4.6, 4], [4.6, 4], ...Array.from({ length: near ? 9 : 4 }, (_, j) => { const a = (j / (near ? 8 : 3)) * Math.PI; return [4.6 * Math.cos(a), 14.4 + 2.6 * Math.sin(a)]; })]; k.use(STONE).plate([[-Z, 0], [Z, 0], [Z, 23], [-Z, 23]], k.lod > 1 ? [] : [hole], 2 * X, { origin: [0, 0, 0], right: [0, 0, -t], back: false, rim: t > 0 }); if (t < 0) continue; }
      k.use(STONE).cap(rect(2 * X, 2 * Z), 23); k.use(SLATE).taper(rect(2 * X - 1, 12), 23, rect(1.5, 7), 29); k.cap(rect(1.5, 7), 29); for (const x of [-1, 1]) for (const z of [-1, 1]) turret(k, x * (X - 0.2), z * (Z - 0.4), 1.5, 3, 24.5, 30.5);
    }));
    // the side span and its two chains: girders that dip from the tower to a low point near the gatehouse and climb to it
    k.solid(`span${s}`, () => {
      const [a, b] = s > 0 ? [T + 5, G + 4] : [-G - 4, -T - 5]; level(k, deck, a, b, 8.6, step, { roads: [[-5.6, 5.6, 3]], walks: [[-8.4, -5.8], [5.8, 8.4]], deep: 1.7, paint: BLUE });
      const low = T + 66, line = (u) => (u < low ? deck(u) + 2.4 + 29.4 * ((low - u) / (low - T - 5)) ** 1.9 : deck(u) + 2.4 + 9.6 * ((u - low) / (G - 3 - low)) ** 1.6), fat = along([[T + 5, 1.2], [T + 32, 4.4], [low, 0.8], [low + 14, 1.8], [G - 3, 0.9]]), xs = range(T + 5, G - 3, [4.4, 11, 30][k.lod]);
      for (const z of [-8.9, 8.9]) for (let i = 0; i + 1 < xs.length; i++) {
        const [u, v] = [xs[i], xs[i + 1]], P = (w, up) => [s * w, line(w) + up * fat(w), z]; k.use({ sheet: 'steelwork', tint: BLUE, lit: 0.18 }).beam(P(u, 0), P(v, 0), 0.55, 0.5); if (k.lod < 2) k.beam(P(u, 1), P(v, 1), 0.55, 0.5);
        if (near) { k.use({ sheet: 'steel', tint: WHITE, lit: 0.2 }).beam(P(u, 0), P(v, 1), 0.22).beam(P(u, 1), P(v, 0), 0.22); k.wire(P(v, 0), [s * v, deck(v), z], 0.07, WHITE); } else if (k.lod === 1) open(k, s > 0 ? [P(u, 0), P(v, 0), P(v, 1), P(u, 1)] : [P(v, 0), P(u, 0), P(u, 1), P(v, 1)], { sheet: 'xbrace', paint: WHITE, lit: 0.2 });
      }
      if (k.lod < 2) for (const t of [1, -1]) for (const x of range(a, b, near ? 2.6 : 12).slice(0, -1)) k.use({ sheet: near ? 'steel' : 'lattice', tint: near ? WHITE : BLUE, lit: 0.1 }).beam([x, deck(x) + 1.15, t * 8.7], [x + 2.6, deck(x) + 1.15, t * 8.7], 0.14, 0.1);
    });
  }
  // the two leaves: a road, girders that grow towards their towers, white lattice for a rail
  k.solid('leaves', () => {
    const e = T - 5; level(k, deck, -e, e, 7.4, step, { roads: [[-4.9, 4.9, 2]], walks: [[-7.2, -5], [5, 7.2]], deep: 0.9, paint: BLUE }); const bottom = (x) => deck(x) - 1.5 - 3.6 * (Math.abs(x) / e) ** 2;
    for (const z of [-7, -2.4, 2.4, 7]) for (const xs = range(-e, e, [4.6, 9, 36][k.lod]), i = { v: 0 }; i.v + 1 < xs.length; i.v++) { const [a, b] = [xs[i.v], xs[i.v + 1]]; k.use({ sheet: 'steelwork', tint: Math.abs(z) > 5 ? BLUE : '#5f7f92', lit: 0.12 }); for (const t of [1, -1]) { const q = [[a, bottom(a), z], [b, bottom(b), z], [b, deck(b) - 0.8, z], [a, deck(a) - 0.8, z]]; k.face(t > 0 ? q : [q[1], q[0], q[3], q[2]]); } }
    if (near) for (const z of [-7.5, 7.5]) for (const x of range(-e, e, 2.4).slice(0, -1)) k.use({ sheet: 'steel', tint: WHITE, lit: 0.12 }).beam([x, deck(x) + 0.1, z], [x + 2.4, deck(x) + 1.2, z], 0.08).beam([x, deck(x) + 1.2, z], [x + 2.4, deck(x) + 0.1, z], 0.08).beam([x, deck(x) + 1.2, z], [x + 2.4, deck(x) + 1.2, z], 0.14, 0.1);
  });
  // the footways high above
  k.solid('footways', () => {
    const e = T - 5; for (const z of [-7.35, 7.35]) {
      const w = 1.9, y0 = WALK, y1 = WALK + 4.6; for (const t of [1, -1]) { const p = z + t * w, q = range(-e, e, k.lod > 1 ? 80 : 6.1); for (let i = 0; i + 1 < q.length; i++) { const f = [[q[i], y0, p], [q[i + 1], y0, p], [q[i + 1], y1, p], [q[i], y1, p]]; open(k, t > 0 ? f : [f[1], f[0], f[3], f[2]], { sheet: 'xbrace', paint: WHITE, nu: near ? 2 : 1, lit: 0.5 }); } k.use({ sheet: 'steelwork', tint: BLUE, lit: 0.45 }).beam([-e, y0, p], [e, y0, p], 0.4, 0.7).beam([-e, y1, p], [e, y1, p], 0.4, 0.55); }
      k.use({ sheet: 'panes', tint: '#ffe2ae', glow: 0.35, group: 1 }).box(2 * e, 3.2, 2 * w - 0.5, [0, y0 + 0.5, z], { top: false }); k.use(SLATE).cap(rect(2 * e, 2 * w, 0, 0, z), y1 + 0.2); k.use({ sheet: 'floorbeams', tint: '#8fa9b8', lit: 0.4 }).cap(rect(2 * e, 2 * w, 0, 0, z), y0, { down: true });
    }
  });
  k.solid('approach', () => { for (const s of [-1, 1]) { const [a, b] = s > 0 ? [G + 4, G + 62] : [-G - 62, -G - 4]; level(k, deck, a, b, 8.6, step, { roads: [[-5.6, 5.6, 3]], walks: [[-8.4, -5.8], [5.8, 8.4]], deep: 0.6, paint: '#b6ab95', rail: 0 }); for (const t of [1, -1]) k.use(STONE).wall(t > 0 ? [a, 8.9] : [b, -8.9], t > 0 ? [b, 8.9] : [a, -8.9], -2, deck((a + b) / 2) + 1.1); } });
  if (!near) return;
  for (const s of [-1, 1]) {
    for (const [x, z] of [[-14, 24], [14, 24], [-14, -24], [14, -24]]) k.lamp([s * T + x, 9, z], [s * T + x * 0.25, 44, z * 0.3], { angle: 32, power: 4.2 }); for (const z of [-5, 5]) k.lamp([s * T + z * 0.4, 11, z], [s * T, 20, z * 0.4], { angle: 60, power: 0.5 });
    for (const z of [-13, 13]) k.lamp([s * G, 6, z], [s * G, 26, z * 0.5], { angle: 44, power: 1.6 }); k.point([s * T, 67.6, 0], '#ff2a12', { power: 0.8, kind: 1 });
  }
  for (const [a, b] of [[-G + 6, -T - 8], [-T + 8, T - 8], [T + 8, G - 6]]) streetLamps(k, deck, a, b, 17, [-7.6, 7.6], { up: 4.6, color: '#ffe2b4', power: 0.8, pool: 0.45 });
  for (const z of [-9.35, -5.35, 5.35, 9.35]) for (const x of range(-34, 34, 5.6)) k.point([x, WALK - 0.5, z], '#e9f2ff', { power: 0.5, size: 0.2 });
}
