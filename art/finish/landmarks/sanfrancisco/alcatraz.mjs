import { circle, rect } from '../kit.mjs';
import { range } from '../span.mjs';
import { letters } from '../letters.mjs';
import { block, grid, pierced } from '../walls.mjs';

/**
 * Alcatraz. The cell house of 1912, three storeys of concrete 500 ft long on the ridge, dining hall behind it, offices before it; the lighthouse of
 * 1909, 84 ft, its light 214 ft over the water; the warden's house, a burnt shell since 1970; the water tower of 1940, 94 ft and
 * 250,000 gallons, with its words of the occupation of 1969 to 1971; Building 64 over the casemates at the dock; the power house
 * with its chimney, warehouse, New and Model Industries, the recreation yard (National Park Service; Wikipedia). Every outline is
 * the map's, the ground the game's own elevation. x east, z south of 37.8267, -122.4230, y above the sea.
 */
const PALE = { sheet: 'concrete', tint: '#d6cfbd' }, CREAM = { sheet: 'concrete', tint: '#dccfa9' }, BUFF = { sheet: 'concrete', tint: '#c9b596' }, WHITE = { sheet: 'concrete', tint: '#dfdbd0' }, BURNT = { sheet: 'concrete', tint: '#c2b9a6' };
const SASH = { sheet: 'panes', tint: '#8f979a' }, ROOF = { sheet: 'roof_gravel', tint: '#8b867b' }, IRON = { sheet: 'steel', tint: '#8b8e8a' };
const AXIS = 45.8, HERE = [6, 0, 7.9]; // the ridge runs to the south-east; the cell house's own middle

function cellhouse(k) {
  const near = k.lod === 0, G = 39.5, LIT = { ...PALE, lit: 0.05 }, tall = [[3, 7.1], [7.8, 12]], box = (u0, u1, v0, v1) => [[u0, v1], [u1, v1], [u1, v0], [u0, v0]];
  k.solid('cell-house', () => {
    block(k, [[-32.5, 24.6], [15.5, 24.6], [15.5, 13.5], [32.6, 13.5], [32.6, -24.6], [-15.6, -24.6], [-15.6, -14.3], [-32.5, -14.3]], 32, 54, { wall: LIT, glass: SASH, roof: ROOF, rows: tall.map(([a, b]) => [a + G - 32, b + G - 32]), bay: 4.4, w: 1.9, t: 0.7 });
    for (const [v, w] of [[0, 9], [-15.5, 4.4], [15.5, 4.4]]) { const [u0, u1] = v ? [v < 0 ? -12 : -29, v < 0 ? 29 : 12] : [-29, 29]; block(k, box(u0, u1, v - w / 2, v + w / 2), 53, 56.4, { wall: PALE, glass: SASH, roof: ROOF, rows: [[0.9, 2.7]], bay: 3, w: 2.3, t: 0.25, parapet: 0 }); }
    if (k.lod < 2) for (const [u, v] of [[-28, 20], [-8, 20], [8, 21], [-24, -11], [26, 9], [28, -20], [6, -21], [-10, -21]]) k.use(WHITE).box(2.4, 1.9, 2, [u, 53, v]);
  });
  k.solid('dining-hall', () => {
    block(k, [[-77.3, 10.8], [-32.4, 10.8], [-32.4, -9.1], [-77.3, -9.1], [-77.3, -5.7], [-84.5, -5.7], [-84.5, 7.2], [-77.3, 7.2]], 26, 51, { wall: LIT, glass: SASH, roof: ROOF, rows: [[14.6, 18.2], [19.6, 22.6]], bay: 4.2, w: 1.7, t: 0.6 });
    if (near) for (const u of [-70, -58, -46]) k.use(WHITE).box(3, 1.6, 2.4, [u, 50, -3]);
  });
  k.solid('offices', () => {
    block(k, box(32.6, 47.4, -24.5, 10.3), 33, 51, { wall: LIT, glass: SASH, roof: ROOF, rows: [[9.6, 11.9], [13.6, 15.7]], bay: 3.7, w: 1.5, t: 0.5 });
    k.use(WHITE).box(1.2, 5.6, 4.4, [47.8, 41.5, -7]); if (k.lod < 2) k.use({ sheet: 'plain', tint: '#1b1a18' }).box(1.3, 3.2, 1.8, [47.85, 41.5, -7]); // the door under the eagle and the flag
  });
  k.solid('wardens-house', () => { // three storeys of empty windows, the walls broken off where the roof was
    const ring = box(52.4, 63.4, -19.5, -0.1), tops = [50.6, 49.2, 51.4, 50]; ring.forEach((a, i) => { const b = ring[(i + 1) % 4], L = Math.hypot(b[0] - a[0], b[1] - a[1]); pierced(k, a, b, 37, tops[i], grid(0.8, L - 0.8, 3.6, 1.7, [[5.4, 7.6], [8.8, 11.2]]), { wall: { ...BURNT, lit: 0.04 }, t: 0.45 }); });
    if (k.lod < 2) { k.use(BURNT).box(2.2, 14.6, 2.2, [54.6, 38, -10]); k.box(0.4, 9, 10.6, [58.4, 38, -14.4]); }
  });
  k.solid('yard', () => { // the recreation yard behind its walls, the steps the men sat on towards the cell house
    const [u0, u1, v0, v1] = [-78, -34, 13, 52], ring = box(u0, u1, v0, v1), wall = { ...PALE, lit: 0.03 }; ring.forEach((a, i) => { const b = ring[(i + 1) % 4]; k.use(wall).wall(a, b, 18, 38); k.wall(b, a, 30, 38); });
    k.use({ sheet: 'concrete', tint: '#a9a498' }).cap(ring, 31.2); for (let i = 0; i < (near ? 6 : 3); i++) { const s = near ? 1 : 2; k.box(u1 - u0 - 6, 0.95 * s, (6 - i * s) * 1.5, [(u0 + u1) / 2, 31.2 + i * 0.95 * s, v0 + ((6 - i * s) * 1.5) / 2]); }
    if (k.lod < 2) for (const [u, v] of [[u0, v1], [u1, v1]]) { k.use(PALE).box(2.6, 3.4, 2.6, [u, 38, v]).box(3.4, 0.3, 3.4, [u, 41.4, v]); }
  });
}
function lighthouse(k) {
  const n = [16, 8, 8][k.lod], S = { ...WHITE, lit: 0.05 };
  k.solid('lighthouse', () => {
    k.use(S).box(8.6, 4.4, 7.4, [0, 38, 0], { top: true }); k.taper(circle(2.7, 8), 42, circle(2.05, 8), 61); // eight sides, narrower with height
    if (k.lod < 2) for (const y of [46.5, 51, 55.5]) for (const s of [1, -1]) k.use(SASH).box(0.9, 1.5, 0.3, [0, y, s * (2.62 - (y - 42) * 0.034)]);
    k.use(S).taper(circle(2.05, 8), 61, circle(3.1, 8), 62.4); k.cap(circle(3.1, 8), 62.4); k.use(WHITE).prism(circle(1.7, n), 62.4, 63.6);
    k.use({ sheet: 'panes', tint: '#c9d2d4', crown: 0.6 }).walls(circle(1.45, n), 63.6, 66.2); k.use({ sheet: 'steel', tint: '#3d3c39' }).taper(circle(1.8, n), 66.2, circle(0.25, n), 67.8).cap(circle(1.8, n), 66.2, { down: true });
    if (k.lod === 0) for (let i = 0; i < 16; i++) { const t = (i / 16) * 2 * Math.PI, x = 3 * Math.cos(t), z = 3 * Math.sin(t), u = ((i + 1) / 16) * 2 * Math.PI; k.use(IRON).box(0.07, 1.1, 0.07, [x, 62.4, z]).beam([x, 63.5, z], [3 * Math.cos(u), 63.5, 3 * Math.sin(u)], 0.07); }
  });
}
function waterTower(k) {
  const n = [24, 14, 10][k.lod], foot = 26, S = { sheet: 'steel', tint: '#cdcbc2', lit: 0.05 }, leg = (i, y) => { const t = ((i + 0.5) / 6) * 2 * Math.PI, r = 6 - ((y - foot) / 20) * 1.1; return [r * Math.cos(t), y, r * Math.sin(t)]; };
  k.solid('water-tower', () => {
    for (let i = 0; i < 6; i++) { k.use(S).beam(leg(i, foot), leg(i, 46.4), 0.55); if (k.lod < 2) for (const [a, b] of [[foot + 1, 36], [36, 46]]) { k.beam(leg(i, a), leg((i + 1) % 6, b), 0.14); k.beam(leg((i + 1) % 6, a), leg(i, b), 0.14); k.beam(leg(i, b), leg((i + 1) % 6, b), 0.3); } }
    k.use(S).lathe([[0.6, 43.2], [3.4, 44], [5.3, 45.4], [5.9, 46.8], [5.9, 54.2]], { sides: n, hard: false }); k.taper(circle(6.1, n), 54.2, circle(0.5, n), 56.9); k.use(IRON).prism(circle(0.45, 6), 27, 44, { roof: null });
    k.use({ sheet: 'steel', tint: '#9a9a94' }).lathe([[5.9, 46.6], [6.9, 46.6], [6.9, 46.85], [5.9, 46.85]], { sides: n });
  });
  if (k.lod > 1) return;
  // the words of the occupation, in red
  k.use({ sheet: 'plain', tint: '#a3241c' }); const R = 5.96;
  for (const turn of [20, 200]) [['PEACE AND FREEDOM', 1.05, 52.4], ['WELCOME', 1.5, 50.4], ['HOME OF THE FREE', 1.05, 48.9], ['INDIAN LAND', 1.05, 47.4]].forEach(([text, high, y]) => letters(text, high, (x0, y0, x1, y1) => { const p = (x, h) => { const t = ((turn * Math.PI) / 180) - x / R; return [R * Math.cos(t), y + h, R * Math.sin(t)]; }, m = ((turn * Math.PI) / 180) - (x0 + x1) / 2 / R; k.face([p(x0, y0), p(x1, y0), p(x1, y1), p(x0, y1)], null, [Math.cos(m), 0, Math.sin(m)]); }, 0.82));
}
/** The dock: Building 64 on the old casemates, with the sign that has greeted everybody since 1934 and what the occupation wrote over it. */
function dock(k) {
  const near = k.lod === 0, ring = [[87.4, -35.5], [148.2, 8.9], [143.5, 32.5], [125.6, 29.2], [128.4, 16.4], [77, -21.3]];
  k.solid('building-64', () => {
    block(k, ring, 9.6, 26.4, { wall: { ...CREAM, lit: 0.04 }, glass: SASH, roof: { sheet: 'roof_gravel', tint: '#7f776b' }, rows: [[1.6, 3.7], [5.5, 7.6], [9.4, 11.5], [13, 14.9]], bay: 3.7, w: 1.25, t: 0.45, parapet: 0.5 });
    block(k, ring, 1, 9.6, { wall: { sheet: 'brickwork', tint: '#a48a70' }, glass: { sheet: 'plain', tint: '#1d1a17' }, rows: [[3.4, 6.6]], bay: 6.6, w: 2.4, arch: true, t: 0.8 });
    if (k.lod < 2) { k.use(CREAM); for (const y of [9.4, 26.2]) for (let i = 0; i < 6; i++) { const [a, b] = [ring[(i + 1) % 6], ring[i]]; k.beam([a[0], y, a[1]], [b[0], y, b[1]], 0.9, 0.5); } }
  });
  if (k.lod < 2) { // on the wall over the landing
    const [a, b] = [ring[1], ring[0]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), r = [(b[0] - a[0]) / L, 0, (b[1] - a[1]) / L], n = [-r[2], 0, r[0]], s = n[0] > 0 ? 1 : -1, at = (u, y, d) => [a[0] + r[0] * u + s * n[0] * d, y, a[1] + r[2] * u + s * n[2] * d], out = n.map((v) => v * s);
    const sign = (text, high, mid, y, tint, board) => { if (board) { const w = text.length * high * 0.42 + 1; k.use({ sheet: 'plain', tint: '#e8e4d8' }).face([at(mid - w, y - 0.4, 0.09), at(mid + w, y - 0.4, 0.09), at(mid + w, y + high + 0.4, 0.09), at(mid - w, y + high + 0.4, 0.09)], null, out); } k.use({ sheet: 'plain', tint }); letters(text, high, (x0, y0, x1, y1) => k.face([at(mid + x0, y + y0, 0.12), at(mid + x1, y + y0, 0.12), at(mid + x1, y + y1, 0.12), at(mid + x0, y + y1, 0.12)], null, out), 0.95); };
    sign('UNITED STATES PENITENTIARY', 0.95, 26, 13.55, '#22211f', true); sign('INDIANS WELCOME', 1.25, 26, 15.05 + 2.3, '#a3241c');
  }
  k.solid('dock-guard', () => { const x = 158, z = -10; k.use(IRON); for (const a of [-1.7, 1.7]) for (const b of [-1.7, 1.7]) k.beam([x + a * 1.3, 2, z + b * 1.3], [x + a, 13, z + b], 0.32); if (near) for (const [a, b] of [[4, 8], [8, 12.6]]) for (const s of [1, -1]) k.beam([x - 2, a, z + s * 2], [x + 2, b, z + s * 2], 0.12).beam([x + 2, a, z + s * 2], [x - 2, b, z + s * 2], 0.12).beam([x + s * 2, a, z - 2], [x + s * 2, b, z + 2], 0.12).beam([x + s * 2, a, z + 2], [x + s * 2, b, z - 2], 0.12);
    k.use(WHITE).prism(circle(2.7, 8, x, z), 13, 14.1).walls(circle(2.7, 8, x, z), 15.7, 16.2); k.use(SASH).walls(circle(2.6, 8, x, z), 14.1, 15.7); k.use({ sheet: 'steel', tint: '#6d5a4c' }).taper(circle(3.3, 8, x, z), 16.2, circle(0.2, 8, x, z), 17.8).cap(circle(3.3, 8, x, z), 16.2, { down: true }); });
}
/** The other houses: outline, foot, head and windows. */
const HOUSES = [
  ['new-industries', [[-176.8, -122.7], [-159.3, -132.6], [-114, -51], [-131.5, -41.1]], 6, 23.2, { wall: BUFF, rows: [[8.6, 11.8], [13.2, 16]], bay: 6.2, w: 5 }],
  ['model-industries', [[-214, -165.2], [-199.4, -153.9], [-207.9, -142.5], [-189, -128.4], [-194.7, -120.8], [-206, -129.3], [-208.8, -125.6], [-223.9, -136.9], [-218.3, -144.4], [-225.8, -150.1]], 5, 26, { wall: PALE, rows: [[9.8, 12], [13.6, 15.8], [17.3, 19.4]], bay: 3.6, w: 2.4 }],
  ['power-house', [[-148, -156], [-162.6, -156.2], [-163.1, -168.5], [-148.5, -168.9], [-148.5, -171.3], [-140.9, -171.3], [-141.4, -180.7], [-134.3, -181.2], [-133.8, -170.4], [-119.2, -170.8], [-119.2, -165.6], [-122, -156.2]], 1, 16.5, { wall: PALE, rows: [[6.6, 12.4]], bay: 4.2, w: 2.1, arch: true }],
  ['warehouse', [[-106.5, -167.1], [-80.1, -146.3], [-87.6, -136.9], [-114, -157.2]], 8, 27, { wall: WHITE, rows: [[8.8, 10.8], [12.4, 14.4], [15.8, 17.6]], bay: 3.5, w: 1.3 }],
  ['repair-shop', [[-28.6, -126.5], [-1.3, -111.4], [-6.9, -101], [-34.3, -116.1]], 0, 17, { wall: PALE, rows: [[11, 13.4]], bay: 4.6, w: 2.6 }],
  ['exchange', [[30.3, -64.7], [13.8, -75.6], [17.6, -81.2], [34.1, -70.4]], 6, 17.4, { wall: CREAM, rows: [[7.2, 9.3]], bay: 3.8, w: 1.4 }],
  ['landing', [[141.6, -31.7], [151.5, -25.6], [146.8, -18.5], [137.4, -25.1]], 1, 8.2, { wall: CREAM, rows: [[4, 5.9]], bay: 3.4, w: 1.4 }],
];
function houses(k) {
  for (const [name, ring, y0, y1, spec] of HOUSES) k.solid(name, () => block(k, ring, y0, y1, { glass: SASH, roof: ROOF, t: 0.4, ...spec }));
  k.solid('chimney', () => { const n = [20, 10, 6][k.lod], c = [-135, -141.1]; k.use(PALE).prism(circle(3, 8, ...c), 14, 23); k.lathe([[2.5, 23], [1.75, 52.5], [2, 52.5], [2, 53.6], [1.3, 53.6]], { sides: n, cx: c[0], cz: c[1] }); k.use({ sheet: 'plain', tint: '#171614' }).cap(circle(1.35, n, ...c), 53.4); });
  k.solid('social-hall', () => { // the officers' club, burnt out in the same night as the warden's house
    for (const ring of [[[53.9, -72.3], [63.8, -65.6], [61.4, -61.4], [70.4, -55.3], [64.7, -47.3], [45.4, -60]], [[45.4, -60], [44.5, -59], [37.4, -63.8], [46.4, -77.4], [53.9, -72.3]]]) block(k, ring, 5, 20.4, { wall: BURNT, rows: [[8.4, 10.6], [12, 14.2]], bay: 3.8, w: 1.8, t: 0.4 });
  });
  k.solid('chapel', () => { // white, with a red roof and a small belfry
    const W = { ...WHITE, lit: 0.04 }, R = { sheet: 'brickwork', tint: '#9a5a45' };
    k.at([95.2, 0, 41.6], 49.6, () => { block(k, rect(18, 9.4), 28, 44.4, { wall: W, glass: SASH, rows: [[9.6, 11.6], [13, 15]], bay: 3.4, w: 1.2, t: 0.35 }); for (const s of [1, -1]) k.use(R).face(s > 0 ? [[-9.5, 44.2, 5.3], [9.5, 44.2, 5.3], [9.5, 47.2, 0], [-9.5, 47.2, 0]] : [[9.5, 44.2, -5.3], [-9.5, 44.2, -5.3], [-9.5, 47.2, 0], [9.5, 47.2, 0]]); for (const s of [1, -1]) k.use(W).face(s > 0 ? [[9, 44.4, 4.7], [9, 44.4, -4.7], [9, 47.1, 0]] : [[-9, 44.4, -4.7], [-9, 44.4, 4.7], [-9, 47.1, 0]]); k.box(3, 7.4, 3, [-7, 43, 0]); k.use(R).taper(rect(3.7, 3.7, 0, -7, 0), 50.4, rect(0.2, 0.2, 0, -7, 0), 51.8); });
  });
}
export default (k) => {
  k.at(HERE, AXIS, () => cellhouse(k)); k.at([68.3, 0, 58.4], AXIS, () => lighthouse(k)); k.at([-81.8, 0, -97.4], 0, () => waterTower(k)); dock(k); houses(k);
  if (k.lod) return;
  k.at(HERE, AXIS, () => { // the wash on the long walls; everything else is dark
    for (const u of range(-26, 28, 13.5)) for (const s of [1, -1]) k.lamp([u, 40.4, s * 34], [u, 49, s * 20], { angle: 46, power: 5, size: 1.2 }); for (const u of [-70, -56, -42]) k.lamp([u, 40, -20], [u, 47, -9], { angle: 46, power: 3.4, size: 1.2 });
    for (const v of [-18, -4, 8]) k.lamp([60, 40.6, v], [47, 47, v], { angle: 46, power: 3, size: 1.2 });
    for (const [u, v] of [[70, -20], [70, 4], [50, 18], [-20, -34], [20, -34], [-60, -18], [-86, 14]]) { k.point([u, 46.5, v], '#ffcf9a', { power: 1, size: 0.3 }); k.lamp([u, 46.4, v], [u, 38, v], { angle: 66, power: 0.7 }); }
  });
  for (const [x, z] of [[120, -36], [140, -8], [156, 6], [100, -44], [-120, -60], [-150, -108], [-100, -130]]) k.point([x, z < -100 ? 24 : x < 0 ? 26 : 13, z], '#ffcf9a', { power: 1, size: 0.3 });
  k.lamp([80, 42, 70], [68, 54, 58], { angle: 34, power: 4 }); k.lamp([58, 42, 70], [68, 54, 58], { angle: 34, power: 4 }); k.lamp([-70, 30, -84], [-82, 48, -97], { angle: 40, power: 5 }); k.lamp([-94, 30, -110], [-82, 48, -97], { angle: 40, power: 5 });
  k.point([-81.8, 57.6, -97.4], '#ff2a12', { power: 1.6, kind: 1 });
  for (const kind of [6, 7]) k.point([68.3, 65, 58.4], '#fff6e4', { power: 1.1, size: 1.6, kind }); k.point([68.3, 65, 58.4], '#fff6e4', { power: 3, size: 0.6, kind: 8 });
};
