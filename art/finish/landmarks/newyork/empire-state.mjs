import { ccw, circle, inset, rect } from '../kit.mjs';

/**
 * Empire State Building, Shreve, Lamb & Harmon, 1931.
 * Sources: Wikipedia "Empire State Building": lot 425 x 197 ft, base of five storeys, setbacks at floors 6, 21, 25, 30,
 * 72, 81 and 85, observatory on the 86th at 1,050 ft (320 m), mast to 1,250 ft (381 m), antenna to 1,454 ft (443.2 m);
 * limestone piers, windows in ones, twos and threes, chrome-nickel mullions, aluminium spandrels. The outline of every
 * tier and its height are the map's own (measure.mjs), metres from the point.
 */
const LOT = [[-71.1, -6.6], [-42.1, -58.6], [71, 4.2], [42, 56.3]];
const TIERS = [
  [18, 75, [[-32.2, -39.6], [-22.2, -34.2], [-20.4, -37.8], [-1.4, -27.4], [-3.7, -23.8], [20.8, -9.8], [23, -13.9], [41.6, -3.4], [39.8, 0.6], [49.7, 6.1], [29.8, 42.2], [19.4, 36.4], [17.1, 40.4], [-1.4, 30], [0.9, 26], [-24, 12.4], [-26.3, 16.5], [-44.8, 6.1], [-42.6, 2], [-52.5, -3.4]]],
  [75, 90, [[41.6, -3.4], [33, 12.4], [31.6, 11.5], [24.4, 24.6], [25.7, 25.5], [17.1, 40.4], [-1.4, 30], [0.9, 26], [-24, 12.4], [-26.3, 16.5], [-44.8, 6.1], [-36.2, -9.8], [-34.9, -8.9], [-27.6, -21.5], [-29, -22.4], [-20.4, -37.8], [-1.4, -27.4], [-3.7, -23.8], [16.7, -12.5], [20.8, -9.8], [23, -13.9]]],
  [90, 115, [[33, -3.4], [29.8, 2.4], [35.2, 5.1], [21.2, 30], [15.8, 26.9], [12.6, 32.7], [-35.8, 5.6], [-32.6, -0.3], [-38, -3], [-24, -27.9], [-19, -25.2], [-15.9, -30.6]]],
  [115, 255, [[-15.9, -30.6], [0.9, -21.1], [-2.3, -15.7], [13.5, -7.1], [16.7, -12.5], [33, -3.4], [12.6, 32.7], [-3.7, 23.7], [-0.5, 18.3], [-16.3, 9.2], [-19.5, 14.6], [-35.8, 5.6]]],
  [255, 290, [[-18.1, 8.3], [-20.4, 11.9], [-33.1, 4.7], [-15, -27.9], [-1.9, -20.6], [-4.1, -16.6], [13.5, -7.1], [15.3, -5.7], [17.1, -9.8], [30.3, -2.5], [11.7, 30], [-0.9, 22.8], [1.3, 19.2]]],
  [290, 310, [[-15, -20.6], [-12.3, -21.1], [23, -1.6], [24.4, 2], [12.2, 23.2], [9.5, 24.1], [-26.3, 3.8], [-27.2, 1.1]]],
  [310, 320.5, [[-14.5, -19.7], [-12.3, -20.2], [21.7, -1.2], [22.6, 2.4], [11.7, 22.3], [9.5, 22.8], [-25.4, 3.3], [-26.3, 1.5]]],
  [320.5, 330, [[-13.2, -15.7], [-10.9, -16.1], [18.5, 0.6], [19.4, 2.4], [10.4, 18.3], [8.6, 18.7], [-21.3, 2], [-22.2, 0.2]]],
];
const L = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const CX = -1.35, CZ = 1.4, TURN = 29.2; // the mast stands over the middle, its faces with the streets
const STONE = '#cdc0a6', FACADE = { facade: 'esb', tint: STONE, seed: 25, storey: 3.6, bay: 2.2 };

export default function build(k) {
  const near = k.lod === 0, roof = { sheet: 'roof_gravel', tint: '#7a766e' };
  const tier = (ring, y0, y1, raised, rows = 1, lit = false) => {
    ring = ccw(ring);
    for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length], narrow = L(a, b) < 3.4; k.use(narrow ? { sheet: 'limestone', tint: STONE } : { ...FACADE, raised }).wall(a, b, y0, y1, { rows, ...(narrow ? {} : { bays: Math.max(2, 2 * Math.round(L(a, b) / 4.4)), cols: lit && near ? Math.max(2, 2 * Math.round(L(a, b) / 4.4)) : 1 }) }); }
    k.use(roof).cap(ring, y1);
    if (near) { const rim = inset(ring, -0.18), inner = inset(ring, 0.5); k.use({ sheet: 'limestone', tint: STONE }).walls(rim, y1 - 0.5, y1 + 1.0); k.cap(rim, y1 + 1.0, { holes: [inner] }); k.walls(inner.slice().reverse(), y1, y1 + 1.0); }
  };
  k.solid('base', () => tier(LOT, -3, 18, false));
  TIERS.forEach(([y0, y1, ring], i) => k.solid(`tier${i}`, () => tier(ring, y0, y1, true, k.lod > 1 ? 1 : y0 >= 255 ? Math.round((y1 - y0) / (near ? 1.8 : 5)) : 1, y0 >= 255)));

  k.solid('mast', () => k.at([CX, 0, CZ], TURN, () => {
    const steel = { sheet: 'stainless', tint: '#c9ccce', crown: [0.34, 338, 20] }, glass = { sheet: 'panes', tint: '#ffffff', glow: [0.42, 344, 17], group: 1 };
    const oct = (r, c) => [[-c, r], [c, r], [r, c], [r, -c], [c, -r], [-c, -r], [-r, -c], [-r, c]];
    for (const [w, d, y0, y1] of [[30, 16, 330, 333.5], [22, 13.6, 333.5, 337]]) k.use({ sheet: 'limestone', tint: STONE }).prism(rect(w, d), y0, y1, { roof });
    k.use(steel); k.prism(oct(7.6, 4.6), 337, 341.5); k.prism(oct(6.6, 3.6), 341.5, 345);
    k.walls(oct(5.1, 2.6), 345, 367.5, { rows: near ? 4 : 1 });
    for (let i = 0; i < 4; i++) k.at([0, 0, 0], i * 90, () => {
      k.use(glass).face([[-2.05, 338.5, 7.66], [2.05, 338.5, 7.66], [2.05, 341, 7.66], [-2.05, 341, 7.66]]); // the glass of the four faces is lit from inside, strongest at its foot
      for (let j = 0; j < 3; j++) for (let r = 0; r < 5; r++) { const x = -2.1 + j * 1.45, y = 346 + r * 4.16; k.use(glass).face([[x, y, 5.16], [x + 1.3, y, 5.16], [x + 1.3, y + 4.16, 5.16], [x, y + 4.16, 5.16]]); }
      if (near) for (let j = 0; j < 4; j++) k.use(steel).beam([-2.16 + j * 1.45, 345.4, 5.2], [-2.16 + j * 1.45, 367.4, 5.2], 0.16, 0.34, { up: [0, 0, 1] }); // steel ribs between them
      if (k.lod < 2) k.at([0, 0, 0], 45, () => k.use(steel).plate([[3.6, 341], [9.4, 341], [9.2, 345], [7.6, 352], [6.7, 360], [6.2, 368], [3.6, 368]], [], 0.9, { right: [0, 0, 1], back: true })); // the wings
    });
    k.use(steel).lathe([[5.6, 367.5], [6.5, 368.6], [6.5, 370], [6.0, 370.2]], { sides: near ? 32 : 10 });
    k.use({ ...glass, glow: 0.3 }).lathe([[6.0, 370.2], [6.0, 373.2]], { sides: near ? 32 : 10 });
    k.use(steel).lathe([[6.0, 373.2], [6.4, 373.6], [6.4, 374.6], [5.2, 375.4], [4.6, 377.6], [3.4, 379.6], [2.4, 381], [2.1, 386]], { sides: near ? 32 : 10 });
    k.use({ sheet: 'steel', tint: '#a9a7a2' });
    for (const [r, y0, y1] of [[1.9, 386, 402], [1.35, 402, 420], [0.75, 420, 434], [0.3, 434, 443.2]]) k.lathe([[r, y0], [r, y1], [0, y1]], { sides: near ? 12 : 5 });
    if (near) for (let y = 388; y < 432; y += 2.6) { const r = y < 402 ? 2.9 : y < 420 ? 2.2 : 1.4; for (let a = 0; a < 4; a++) k.at([0, y, 0], a * 90 + 45, () => k.box(0.5, 1.8, 0.35, [0, 0, r])); }
  }));
  if (k.lod) return;
  // Floodlight on the upper setbacks (LEDs since 2012): lamps stand on the terraces of the 72nd, 81st and 85th floors, one
  // before every second pier, a wide one for the foot of the wall and a narrow one that reaches up it.
  for (const [ring, y] of [[TIERS[4][2], 255.6], [TIERS[5][2], 290.6], [TIERS[6][2], 310.6]]) {
    const wall = ccw(ring), out = inset(wall, -1.7);
    wall.forEach((c, i) => {
      const d = wall[(i + 1) % wall.length], a = out[i], b = out[(i + 1) % out.length], n = Math.max(1, Math.round(L(c, d) / 4.4));
      for (let j = 0; j < n; j++) { const t = (j + 0.5) / n, p = [a[0] + (b[0] - a[0]) * t, y + 0.5, a[1] + (b[1] - a[1]) * t], q = [c[0] + (d[0] - c[0]) * t, 0, c[1] + (d[1] - c[1]) * t]; k.lamp(p, [q[0], y + 26, q[2]], { angle: 34, power: 0.8, size: 1.1 }); k.lamp(p, [q[0], y + 20, q[2]], { angle: 10, power: 1.7, size: 1.1 }); }
    });
  }
  for (const [x, z] of circle(13.5, 8)) k.lamp([CX + x, 334, CZ + z], [CX, 366, CZ], { group: 1, angle: 26, power: 1.5, size: 1 });
  for (const [x, z] of circle(4.8, 6)) k.lamp([CX + x, 380, CZ + z], [CX, 420, CZ], { group: 1, angle: 16, power: 0.55 });
  k.point([CX, 443.8, CZ], '#ff2a12', { power: 2, kind: 1 });
  for (const s of [-1, 1]) k.point([CX + s * 1.6, 402, CZ], '#ff2a12', { power: 1.2, kind: 1 });
}
