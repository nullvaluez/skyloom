import { ccw, circle, inset, rect } from '../kit.mjs';

/**
 * New York towers from short recipes, one function each; sites.js names them with make: 'towers'. Every tower stands in
 * its own frame (yaw 29.2 of the street grid: x to the east side, z to the south). Heights and plans: CTBUH and
 * Wikipedia pages named at each; plans and centres checked against the map (notes/newyork-towers.txt).
 */
const ROOF = { sheet: 'roof_membrane', tint: '#6d7072' };
const glass = (tint, seed, extra) => ({ facade: 'curtain', tint, seed, storey: 4.0, bay: 3.0, ...extra });

/** 432 Park Avenue, Rafael Vinoly 2015: 1,396 ft (425.5 m), 93.5 ft square, six windows of 10 ft a side, twelve storeys then two open ones. */
function park432(k) {
  const face = { facade: 'park432', tint: '#e8e6e0', seed: 29, storey: 4.72, bay: 4.75 }, W = 28.5, gap = 9.4, part = (425.5 - 30) / 6;
  k.use({ ...face }).walls(rect(W, W), -2, 30);
  for (let i = 0; i < 6; i++) {
    const y = 30 + i * part, top = y + part - (i < 5 ? gap : 0);
    k.use({ ...face, raised: true }).walls(rect(W, W), y, top); k.use(ROOF).cap(rect(W, W), top);
    if (i === 5) continue;
    k.use(ROOF).cap(rect(W, W), top + gap, { down: true }); // the open plant floors: a dark core behind the grid
    k.use({ sheet: 'louvres', tint: '#4a4c4e' }).walls(rect(W - 7, W - 7), top, top + gap);
    k.use({ sheet: 'concrete', tint: '#e8e6e0' });
    for (let s = 0; s < 4; s++) k.at([0, 0, 0], s * 90, () => { for (let j = 0; j <= 6; j++) if (k.lod < 2 || j % 3 === 0) k.box(1.5, gap, 1.1, [-W / 2 + 0.75 + (j * (W - 1.5)) / 6, top, W / 2 - 0.55], { top: false }); if (k.lod < 2) k.box(W, 1.3, 1.0, [0, top + gap / 2 - 0.6, W / 2 - 0.5], { bottom: true }); });
  }
}
/** Steinway Tower, 111 West 57th, SHoP 2021: 1,428 ft (435.3 m) on 60 ft; the south side steps back like feathers, terracotta and bronze east and west. */
function steinway(k) {
  const tops = [435, 417, 405, 393, 383, 366, 349, 331, 312, 292, 270, 245, 215], deep = [4.7, 1.6, 1.6, 2, 2, 1.6, 1.6, 1.6, 1.6, 1.6, 1.6, 1.6, 1.8], x = -5.7;
  let z = -24.4;
  tops.forEach((top, i) => {
    const z1 = z + deep[i], skin = { facade: 'deco', tint: '#cbb692', seed: 33, storey: 4.6, bay: 1.9, raised: i > 0 }, pane = glass('#7d8a90', 23, { raised: i > 0 });
    // each slab shows its south face above the next one, and its sides all the way down
    k.use(pane).wall([x - 9.15, z1], [x + 9.15, z1], i + 1 < tops.length ? tops[i + 1] : -2, top);
    k.use(skin).wall([x + 9.15, z1], [x + 9.15, z], -2, top, { bays: Math.max(1, Math.round(deep[i] / 1.9)) }).wall([x - 9.15, z], [x - 9.15, z1], -2, top, { bays: Math.max(1, Math.round(deep[i] / 1.9)) });
    if (!i) k.use(pane).wall([x + 9.15, z], [x - 9.15, z], -2, top);
    k.use(ROOF).cap(rect(18.3, deep[i], 0, x, (z + z1) / 2), top); z = z1;
  });
}
/** One Vanderbilt, KPF 2020: roof 1,301 ft, spire 1,401 ft (427 m); four volumes that lean together as they rise. */
function vanderbilt(k) {
  const skin = glass('#93a7b0', 25, { storey: 4.45 }), leaf = (w0, d0, x0, z0, w1, d1, x1, z1, top, sk = skin) => { const a = rect(w0, d0, 0, x0, z0), b = rect(w1, d1, 0, x1, z1); k.use(sk).taper(a, -2, b, top, { rows: k.lod > 1 ? 1 : 3 }); k.use(ROOF).cap(b, top - 0.4); };
  leaf(58, 60, 0, 0, 38, 35, -3, -4, 278); leaf(46, 56, -4, -1, 30, 26, -4, -6, 338, glass('#a9b8bd', 7, { storey: 4.45 })); leaf(40, 42, -5, -5, 19, 17, -5, -7, 397);
  k.use({ sheet: 'metal', tint: '#d9dcdd' }).taper(rect(6, 6, 0, -5, -7), 390, rect(1.2, 1.2, 0, -5, -7), 427);
}
/** Citigroup Center (601 Lexington), Hugh Stubbins 1977: 915 ft (279 m), 157 ft square on four stilts of 114 ft in the middle of its sides, roof cut at 45 degrees towards the south. */
function citigroup(k) {
  const W = 48, h = W / 2, skin = { facade: 'citi', tint: '#d6dadc', seed: 26, storey: 3.87, bay: 3.0, raised: true }, y0 = 34.7, low = 241, y1 = 279, cut = h - (y1 - low); // north edge of the slope
  k.use(skin).walls(rect(W, W), y0, low); k.use({ sheet: 'metal', tint: '#a9afb2' }).cap(rect(W, W), y0, { down: true });
  const n = 9; k.use(skin).wall([h, -h], [-h, -h], low, y1);
  for (const s of [1, -1]) k.use(skin).facet(s > 0 ? [[h, low, h], [h, low, -h], [h, y1, -h], [h, y1, cut]] : [[-h, low, -h], [-h, low, h], [-h, y1, cut], [-h, y1, -h]], [low, low + n * 3.87]);
  k.use({ sheet: 'metal', tint: '#c3c8ca' }).face([[-h, low, h], [h, low, h], [h, y1, cut], [-h, y1, cut]]); k.use(ROOF).cap([[-h, cut], [h, cut], [h, -h], [-h, -h]], y1);
  k.use({ sheet: 'metal', tint: '#cfd4d6' }); for (let s = 0; s < 4; s++) k.at([0, 0, 0], s * 90, () => k.box(7.3, y0 + 2, 7.3, [0, -2, h - 3.7])); k.use(skin).walls(rect(20, 20), -2, y0);
}
/** Central Park Tower, AS+GG 2020: 1,550 ft (472.4 m), glass, the east side hung out over its neighbour from 290 ft. */
function centralPark(k) {
  const skin = glass('#7f97a8', 33, { storey: 4.3 });
  k.use(skin).prism(rect(30, 24, 0, 0, 0), -2, 392, { roof: ROOF }); k.use({ ...skin, raised: true }).prism(rect(23, 24, 0, -3, 0), 392, 472.4, { roof: ROOF });
  k.prism(rect(8.6, 24, 0, 19.3, 0), 89, 433, { roof: ROOF, raised: true }); k.use(ROOF).cap(rect(8.6, 24, 0, 19.3, 0), 89, { down: true });
  k.use({ sheet: 'stainless', tint: '#c5cacd' }); if (k.lod < 2) for (let x = -14; x <= 8; x += 3.6) for (const z of [12.15, -12.15]) k.box(0.18, 470, 0.3, [x, 0, z], { top: false });
}
/** Woolworth Building, Cass Gilbert 1913: 792 ft (241.4 m), cream terracotta, a green copper pyramid between four corner turrets. */
function woolworth(k) {
  const skin = { facade: 'deco', tint: '#ded4bb', seed: 21, storey: 4.0, bay: 2.6 }, oct = (w, c) => { const h = w / 2; return [[-c, h], [c, h], [h, c], [h, -c], [c, -h], [-c, -h], [-h, -c], [-h, c]]; }, COPPER = { sheet: 'metal', tint: '#86ab98', metal: 0.15, rough: 1.7 };
  k.use(skin).prism(rect(58.3, 44.3, 90, 0, -10.5), -2, 120, { roof: ROOF }); // the block behind the tower
  k.use(skin).prism(oct(29.7, 12), -2, 170, { roof: ROOF }); k.use({ ...skin, raised: true }).prism(oct(24.4, 9), 170, 196, { roof: ROOF });
  // Its crown is washed with light from the setbacks since 2021: cream stone, then the green roof, fading to the tip.
  const upper = { ...skin, raised: true, crown: [0.6, 196, 8] }, lit = { ...COPPER, crown: [0.42, 206, 10] };
  k.use(upper).prism(oct(19, 7), 196, 206, { roof: ROOF, rows: 3 });
  k.use(lit).taper(oct(18.4, 6.8), 206, oct(6.4, 2.4), 226, { rows: k.lod ? 1 : 5 }); k.use({ ...upper, crown: 0.5 }).prism(oct(6, 2.3), 226, 231, { roof: ROOF }); k.use({ ...lit, crown: [0.5, 231, 8] }).taper(oct(6.6, 2.5), 231, oct(0.6, 0.2), 241.4);
  for (const [x, z] of rect(24, 24)) { k.use({ ...upper, crown: [0.5, 170, 16] }).prism(circle(2.1, 8, x, z), 170, 205, { roof: null, rows: 4 }); k.use(lit).taper(circle(2.4, 8, x, z), 205, circle(0.15, 8, x, z), 214); }
}
/**
 * One Manhattan Square, Adamson Associates 2019: 847 ft (258 m), 80 storeys of blue glass over the East River, two slabs
 * that have slid along each other; plan: the map's own ring. Grey metal at every floor, a dark belt every sixteen.
 */
function manhattanSquare(k) {
  const ring = ccw([[-8.3, -35.9], [17, -6], [4.8, 4.4], [22, 24.3], [8.4, 35.6], [-16.5, 6.7], [-4.2, -3.3], [-21.9, -24.1]]), tops = [52, 105, 158, 211, 251], belt = 3.4, back = inset(ring, 0.7);
  let y = -2;
  for (const [i, top] of tops.entries()) {
    k.use(glass('#285684', 26, { storey: 3.3, facade: 'homeglass', bay: 3.2, raised: i > 0 })).walls(ring, y, top - belt);
    k.use({ sheet: 'louvres', tint: '#39424c' }).walls(back, top - belt, top); k.use(ROOF).cap(ring, top - belt); if (i < 4) k.cap(ring, top, { down: true }); y = top;
  }
  k.use(glass('#41556b', 7, { storey: 3.5, raised: true })).walls(inset(ring, 1.2), 251, 258); k.use(ROOF).cap(ring, 251); k.cap(inset(ring, 1.2), 256.8);
}
/**
 * A tower cut like a crystal: upright or leaning faces from ring `a` at y0 to the points `b` ([x, y, z]), split at the level `at`
 * so that only the top glows. Corners that fall together at the foot make a triangle that opens upwards. Returns its roof.
 */
function crystal(k, a, y0, b, at, skin, top) {
  const n = a.length, range = [y0, Math.max(...b.map((p) => p[1]))], cut = (i) => { const [x, z] = a[i], t = (at - y0) / (b[i][1] - y0); return [x + (b[i][0] - x) * t, at, z + (b[i][2] - z) * t]; };
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, p = [a[i][0], y0, a[i][1]], q = [a[j][0], y0, a[j][1]], [u, v] = [cut(i), cut(j)], middle = [(p[0] + q[0]) / 2, 0, (p[2] + q[2]) / 2];
    for (const [s, f] of [[skin, [p, q, v, u]], [top, [u, v, b[j], b[i]]]]) {
      const same = (c, d) => Math.hypot(c[0] - d[0], c[1] - d[1], c[2] - d[2]) < 0.01; k.use(s);
      if (same(f[0], f[1])) k.facet([f[0], f[2], f[3]], range, { middle }); else for (const t of [[f[0], f[1], f[2]], [f[0], f[2], f[3]]]) k.facet(t, range, { middle });
    }
  }
  k.use(ROOF); for (let i = 1; i + 1 < n; i++) k.face([b[0], b[i], b[i + 1]]);
}
/**
 * 30 Hudson Yards, KPF 2019: 1,270 ft (387 m), its east and south faces lean back in the upper third, the roof falls towards the city.
 * Edge, the triangular deck at 1,131 ft (344.7 m), points south-east, 80 ft out. Plan and deck: the map's own parts.
 */
function hudson30(k) {
  const skin = glass('#86a2b5', 33, { storey: 4.3 }), B = [[-37, 28.4], [37.5, 28.4], [37.5, -28.4], [-37, -28.4]];
  k.use(skin).prism(rect(37.5, 56.8, 0, 56.2, 0), -2, 131, { roof: ROOF }); k.use(skin).walls(B, -2, 233);
  crystal(k, B, 233, [[-37, 380, 11], [5, 352, 14.3], [30, 372, -28.4], [-37, 387, -28.4]], 338, { ...skin, raised: true }, { ...skin, raised: true, crown: [0.3, 387, -26] });
  const deck = [[-27, 17], [33.5, 21.5], [20, -12]], STEEL = { sheet: 'metal', tint: '#b4bcc1' };
  k.use(STEEL).taper([[-18, 14], [11, 16], [9, -8]], 325, deck, 342.6); k.use({ sheet: 'lampglass', tint: '#eef4ff', glow: 0.5 }).walls(deck, 342.6, 343.1);
  k.use(STEEL).walls(deck, 343.1, 344.7); k.use({ sheet: 'concrete', tint: '#b9bbba' }).cap(deck, 344.7);
  if (k.lod < 2) k.use({ sheet: 'panes', tint: '#a9c3cf' }).walls(deck, 344.7, 347.4);
}
/** Bank of America Tower, COOKFOX 2009: 1,200 ft (366 m) with its spire, screens of glass to 945 ft (288 m): two crystals side by side, their corners cut by long triangles. */
function bryantPark(k) {
  const skin = glass('#a3b9c1', 49, { storey: 4.4 }), lit = { sheet: 'stainless', tint: '#86a9ba', metal: 0.5, glow: [0.24, 288, -26], group: 1 }; // screens of glass before the open air
  k.use(skin).prism(rect(131, 61.5, 0, -25.6, 2.2), -2, 27, { roof: ROOF });
  crystal(k, [[-37, 26], [-37, 26], [33, 26], [33, 26], [33, -1], [-37, -1]], 27, [[-37, 248, 12], [-23, 253, 26], [16, 279, 26], [33, 288, 9], [33, 282, -1], [-37, 246, -1]], 240, skin, lit);
  crystal(k, [[-33, -1], [38, -1], [38, -26], [38, -26], [-33, -26], [-33, -26]], 27, [[-33, 262, -1], [38, 246, -1], [38, 240, -13], [23, 236, -26], [-19, 252, -26], [-33, 264, -12]], 226, skin, lit);
  k.use({ sheet: 'metal', tint: '#e3e7e9', crown: 0.9 }).taper(circle(2.7, 6, 1.5, 8.2), 250, circle(0.45, 6, 1.5, 8.2), 366, { rows: k.lod ? 1 : 4 });
}
const MAKE = { 'hudson-30': hudson30, 'bryant-park': bryantPark, 'manhattan-square': manhattanSquare, 'park-432': park432, steinway, vanderbilt, citigroup, 'central-park-tower': centralPark, woolworth };
const TIP = { vanderbilt: [-5, -7], steinway: [-5.7, -22], 'central-park-tower': [-3, 0], citigroup: [0, -10], 'hudson-30': [-36, -27], 'bryant-park': [1.5, 8.2] }; // where its red light stands
export default function build(k, site) {
  k.solid(site.id, () => MAKE[site.id](k));
  if (k.lod) return;
  const [x, z] = TIP[site.id] ?? [0, 0];
  k.point([x, site.height + 1, z], '#ff2a12', { power: 1.6, kind: 1 });
}
