import { ccw, circle, inset, rect } from '../kit.mjs';

/**
 * Downtown Columbus, one function a tower; sites.js names them with make: 'towers'. Plans: the map's own building parts,
 * in metres from 39.9625, -83.0005 (east, south). Heights: Wikipedia "List of tallest buildings in Columbus"; the map
 * counts 3.66 m a storey, so where it is far off its parts are stretched to the published height.
 */
const MAP = [39.9625, -83.0005], WIDE = 111195 * Math.cos((39.97 * Math.PI) / 180);
const ROOF = { sheet: 'roof_membrane', tint: '#77797a' }, GRAVEL = { sheet: 'roof_gravel', tint: '#8a867d' };
/** The map's metres to the tower's own. */
const here = (site) => { const x0 = (site.lon - MAP[1]) * WIDE, z0 = (MAP[0] - site.lat) * 111195; return (...p) => ccw(p.map(([x, z]) => [x - x0, z - z0])); };

/**
 * LeVeque Tower, C. Howard Crane 1927 as the American Insurance Union Citadel: 555 ft 6 in (169.3 m), 47 storeys, 188 ft
 * square with two wings of 18 storeys, cream terracotta; an octagon between four turrets, a drum and a dome on top,
 * washed with coloured light: red and green for the holidays (Wikipedia).
 */
function leveque(k, ring, site) {
  const near = k.lod === 0, skin = { facade: 'leveque', tint: '#e8dcc0', seed: 21 }, stone = { sheet: 'limestone', tint: '#e8dcc0' }, copper = { sheet: 'metal', tint: '#8f9a8c', metal: 0.2, rough: 1.5 }, up = (o, y0, h, a = 0.55) => ({ ...o, lit: [a, y0, h] }), top = (o, y0, h, a = 0.6) => ({ ...o, crown: [a, y0, h] });
  const coping = (r, y, h = 1.4, s = stone) => { if (k.lod > 1) return; k.use(s).walls(inset(r, -0.35), y - h * 0.4, y + h * 0.6); k.cap(inset(r, -0.35), y - h * 0.4, { down: true }); k.cap(inset(r, -0.35), y + h * 0.6, { holes: [inset(r, 0.5)] }); if (near) k.walls(inset(r, 0.5).reverse(), y, y + h * 0.6); };
  // the wings along Broad and Front Street, eighteen storeys
  for (const r of [ring([-132.4, 10], [-100.4, 5.4], [-97.7, 23.3], [-130.2, 28.3]), ring([-156.2, 9.1], [-161.3, -23.9], [-145.7, -26.2], [-141.1, 6.8])]) { k.use(skin).prism(r, -2, 66, { roof: GRAVEL }); coping(r, 66); k.use({ ...skin, raised: true }).prism(inset(r, 3.2), 66, 70.5, { roof: GRAVEL }); }
  // the shaft with its solid corners, stepping back twice near its head
  const shaft = ring([-156.2, 9.1], [-133.6, 5.9], [-130.2, 28.3], [-153, 31.5]), s2 = inset(shaft, 0.9);
  k.use(skin).prism(shaft, -2, 122, { roof: GRAVEL }); coping(shaft, 122, 2); k.use({ ...skin, raised: true }).prism(s2, 122, 131.5, { roof: GRAVEL }); coping(s2, 131.5, 1.8);
  if (k.lod < 2) for (const [x, z] of inset(shaft, 1.1)) k.use(stone).box(2.6, 121, 2.6, [x, 0, z], { yaw: 8.3 });
  // the crown: an octagon with tall loops between four turrets
  k.at([0, 0, 0], -8.3, () => {
    const oct = (r) => circle(r / Math.cos(Math.PI / 8), 8).map(([x, z]) => { const c = Math.cos(Math.PI / 8), s = Math.sin(Math.PI / 8); return [x * c - z * s, x * s + z * c]; });
    const loops = (r, y0, y1, n, light) => { for (let i = 0; i < 8; i++) k.at([0, 0, 0], i * 45, () => { const w = 2 * r * Math.tan(Math.PI / 8), holes = k.lod > 1 ? [] : Array.from({ length: n }, (_, j) => { const x = -w / 2 + ((j + 0.5) * w) / n, h = w / n * 0.24; return [[x - h, y0 + 1.2], [x + h, y0 + 1.2], [x + h, y1 - 2.4], [x, y1 - 1.4], [x - h, y1 - 2.4]]; }); k.use(light(stone)).plate([[-w / 2, y0], [w / 2, y0], [w / 2, y1], [-w / 2, y1]], holes, 0.7, { origin: [0, 0, r - 0.35], back: false }); if (holes.length) k.use({ sheet: 'panes', tint: '#ffdfae', glow: 0.3, group: 2 }).face([[-w / 2, y0, r - 0.6], [w / 2, y0, r - 0.6], [w / 2, y1, r - 0.6], [-w / 2, y1, r - 0.6]]); }); };
    const flood = (s) => up(s, 131.5, 8.5), crown = (s) => top(s, 150, 6.5);
    loops(8.6, 131.5, 150, 3, flood); k.use(GRAVEL).cap(oct(8.6), 149.4);
    for (let i = 0; i < 4; i++) k.at([0, 0, 0], i * 90, () => {
      const [x, z] = [8.3, 8.3], n = [12, 8, 6][k.lod]; k.use(flood(stone)).lathe([[2.5, 126], [2.5, 146.4], [2.9, 146.9], [2.9, 147.6], [2.2, 147.9]], { sides: n, cx: x, cz: z }); k.use(up(copper, 131.5, 14)).lathe([[2.3, 147.9], [1.9, 149.8], [1.0, 151.3], [0.2, 152.4], [0.12, 154.2]], { sides: n, cx: x, cz: z });
      if (near) for (let j = 0; j < 8; j++) { const t = (j / 8) * 2 * Math.PI; k.use({ sheet: 'lampglass', tint: '#2a2826' }).box(0.42, 6.5, 0.1, [x + 2.5 * Math.sin(t), 137.5, z + 2.5 * Math.cos(t)], { yaw: (-t * 180) / Math.PI }); }
    });
    if (k.lod < 2) for (let i = 0; i < 8; i++) k.at([0, 0, 0], i * 45 + 22.5, () => k.use(flood(stone)).plate([[8.6, 148], [11.4, 148], [11.4, 150.4], [9.6, 153.4], [7.2, 156.5], [7.2, 148]], [], 0.7, { right: [0, 0, 1] })); // buttresses up to the drum
    loops(7.0, 150, 160.6, 2, crown); k.use(crown(stone)).walls(oct(7.4), 160, 161.2); k.cap(oct(7.4), 160, { down: true }); k.cap(oct(7.4), 161.2);
    k.use(top(copper, 150, 13, 0.7)).lathe([[6.4, 161.2], [5.9, 162.9], [4.6, 164.7], [2.7, 166.1], [1.5, 166.6], [1.5, 168.0], [0.9, 168.8], [0.1, 169.3]], { sides: [24, 12, 8][k.lod], hard: false });
  });
  if (near) k.point([0, 170, 0], '#ff2a12', { power: 1.4, kind: 1 });
}
/** Rhodes State Office Tower, Brubaker/Brandt 1973: 629 ft (192 m), 41 storeys; coarse red Carnelian granite from Milbank, South Dakota, solid at the corners, 3,144 windows of dark grey glass in strips; antennas, beacons and a helipad on its roof (Wikipedia). */
function rhodes(k, ring) {
  const near = k.lod === 0, STONE = { sheet: 'granite', tint: '#86685f' }, skin = { facade: 'rhodes', tint: '#86685f', seed: 30, storey: 4.35 }, W = 56.6, C = 6.4, D = 1.1, top = 183.5;
  k.at([0, 0, 0], -8.2, () => {
    for (let i = 0; i < 4; i++) k.at([0, 0, 0], i * 90, () => {
      const h = W / 2; k.use(skin).wall([-h + C, h - D], [h - C, h - D], 9.5, top); k.use({ facade: 'curtain', tint: '#3a3d40', seed: 7, storey: 9 }).wall([-h + C, h - 3.4], [h - C, h - 3.4], -1, 9.5);
      if (k.lod < 2) { k.use(STONE).cap([[-h + C, h - D], [h - C, h - D], [h - C, h - 3.4], [-h + C, h - 3.4]], 9.5, { down: true }); for (let x = -h + C + 3.6; x < h - C - 2; x += 7.32) k.box(1.2, 10.5, 1.2, [x, -1, h - D - 0.6], { top: false }); }
      k.use(STONE).walls(rect(C, C, 0, h - C / 2, h - C / 2), -2, top); k.use(STONE).wall([-h, h - 0.25], [h, h - 0.25], top, 192);
    });
    k.use(ROOF).cap(rect(W, W), near ? 190.6 : 192); if (near) k.use(STONE).walls(rect(W - 1.4, W - 1.4).reverse(), 190.6, 192); k.use(STONE).cap(rect(W - 0.5, W - 0.5), top, { down: true });
    k.use({ sheet: 'louvres', tint: '#8c7c72' }).prism(rect(27, 27), 190, 198, { roof: ROOF });
    if (k.lod < 2) { k.use({ sheet: 'concrete', tint: '#8b8d8c' }).lathe([[9, 198], [9, 199], [0, 199]], { sides: 24, cx: 0, cz: 0 }); for (const [x, z, h] of [[-18, -18, 34], [18, -18, 27], [-18, 18, 22], [19, 17, 31]]) k.use({ sheet: 'steel', tint: '#c9c7c2' }).lathe([[0.45, 190], [0.35, 190 + h * 0.6], [0.12, 190 + h]], { sides: 5, cx: x, cz: z }); }
    if (near) for (const [x, z, h] of [[-18, -18, 34], [18, -18, 27], [19, 17, 31]]) k.point([x, 190.5 + h, z], '#ff2a12', { power: 1.5, kind: 1 });
  });
}
/** Huntington Center, SOM 1984: 512 ft (156 m), 37 storeys of Imperial red granite and bronze glass, sawtooth in plan (Hines, Columbus Monthly); two slabs with the glass between them, the roof stepping down from both to the middle (the map). */
function huntington(k, ring) {
  const stone = { facade: 'huntington', tint: '#74493f', seed: 29 }, glass = { facade: 'curtain', tint: '#5a4634', seed: 7, storey: 3.95 }, cap = { sheet: 'metal', tint: '#4a3d32' };
  for (const r of [ring([-16.6, 133.1], [-67.9, 140.4], [-69.3, 131.3], [-13.9, 123], [-12.5, 132.2]), ring([-59.2, 175.7], [-8.4, 168.4], [-7, 177.5], [-61, 185.8], [-62.4, 176.1])]) k.use(stone).prism(r, -2, 156, { roof: ROOF });
  for (const [y, r] of [[153.6, ring([-18.9, 138.2], [-63.8, 144.6], [-64.7, 140], [-16.6, 133.1], [-16.2, 137.7])], [153.6, ring([-56.9, 170.6], [-12.1, 164.2], [-11.6, 168.8], [-59.2, 175.7], [-59.7, 171.1])], [150.6, ring([-57.4, 148.2], [-60.1, 148.7], [-61, 144.1], [-18.9, 138.2], [-18.5, 142.7])], [150.6, ring([-18.5, 160.1], [-15.7, 160.1], [-15.3, 164.7], [-56.9, 170.6], [-57.6, 165.9])], [146.6, ring([-57.4, 148.2], [-21.2, 143.2], [-18.5, 160.1], [-55.1, 165.6])]]) k.use(glass).prism(r, -2, y, { roof: cap });
  k.use(stone).prism(ring([-62.4, 175.7], [-76.6, 177.5], [-81.6, 143.6], [-67.5, 141.4]), -2, 27, { roof: ROOF }); k.use(glass).prism(ring([-45.9, 127.6], [-48.2, 113], [-39.1, 111.6], [-36.8, 126.3]), 5, 15, { roof: ROOF });
}
/** Vern Riffe State Office Tower, 1988: 503 ft (153 m), 32 storeys, a core in a shell of pink granite with rounded ends. */
function riffe(k, ring) {
  const stone = { facade: 'huntington', tint: '#c2a493', seed: 36, storey: 4.3 }, glass = { facade: 'curtain', tint: '#7f9ba0', seed: 26, storey: 4.3 };
  k.use(stone).prism(ring([-68.4, 261.3], [-72.9, 258.5], [-76.1, 236.6], [-68.4, 225.6], [-26.3, 220.5], [-16.6, 227.4], [-12.5, 249.8], [-20.3, 259.9], [-62.4, 265.4]), -2, 134, { roof: ROOF });
  k.use({ ...stone, raised: true }).prism(ring([-22.6, 254.4], [-61.5, 260.4], [-62.4, 254.9], [-70.7, 256.2], [-73.4, 237.5], [-65.6, 236.6], [-67, 228.3], [-27.2, 222.4], [-25.8, 230.6], [-18, 229.2], [-15.3, 248], [-23.1, 248.9]), 134, 153, { roof: ROOF });
  k.use(glass).prism(ring([-61.5, 260.4], [-22.6, 254.4], [-22.1, 257.8], [-61, 266.6]), 8, 148, { roof: ROOF }); k.use(stone).prism(ring([-10.2, 185.8], [-3.4, 233.4], [-14.8, 235.6], [-31.8, 221], [-45.9, 222.8], [-58.3, 219.6], [-62, 190.8]), -2, 17, { roof: ROOF });
}
/** William Green Building, NBBJ 1990: 530 ft (162 m), 33 storeys of pink granite; a tall middle between lower shoulders, an annex of six storeys to the west. */
function green(k, ring) {
  const stone = { facade: 'huntington', tint: '#9c877d', seed: 43, storey: 4.6 }, glass = { facade: 'curtain', tint: '#55676b', seed: 7, storey: 4.6 };
  k.use(stone).prism(ring([-186, -423], [-192, -463], [-113.7, -474.3], [-107.6, -434.8]), -2, 146, { roof: ROOF }); k.use({ ...stone, raised: true }).prism(ring([-176.5, -424.4], [-182.5, -464.4], [-123.2, -472.9], [-117.2, -433.2]), 146, 156, { roof: ROOF }); k.prism(ring([-167, -429], [-172, -462], [-133, -468], [-128, -435]), 156, 162, { roof: ROOF });
  k.use(glass).prism(ring([-160, -426.6], [-160.3, -428.9], [-134, -432.7], [-133.7, -430.5]), -2, 152, { roof: ROOF }); k.prism(ring([-166.4, -466.4], [-166.7, -468.6], [-139.3, -472.6], [-139, -470.4]), -2, 152, { roof: ROOF });
  k.use(stone).prism(ring([-186, -423], [-220.3, -417.5], [-227.6, -466.9], [-193.3, -472]), -2, 27, { roof: ROOF }); k.prism(ring([-112.3, -464.6], [-102.7, -466], [-98.1, -436.3], [-107.6, -434.8]), -2, 27, { roof: ROOF });
}
/** One Nationwide Plaza, Brubaker/Brandt with Harrison and Abramovitz 1978: 485 ft (148 m), 40 storeys, a slab across the grid: dark vertical steel ribs on the long sides, white limestone round the ends, a little of the company's blue at their foot and head at night (Wikipedia). */
function nationwide(k, ring) {
  const steel = { facade: 'nationwide', tint: '#4b4640', seed: 39 }, stone = { sheet: 'limestone', tint: '#c8c2b4', lit: 0.02 }, ends = [[-2, 10, [0.48, 1, 8]], [10, 24, [0.48, 1, 8]], [24, 74, 0.02], [74, 124, 0.02], [124, 137, [0.48, 147, -7]], [137, 148, [0.48, 147, -7]]], r = ring([-190.1, -650], [-160.4, -690.3], [-148, -692.1], [-144.8, -691.2], [-142.1, -688.9], [-140.2, -686.2], [-137.9, -673.8], [-173.6, -625.3], [-186.9, -623.5], [-193.8, -629.4], [-196.1, -642.2]);
  r.forEach((a, i) => { const b = r[(i + 1) % r.length], long = Math.hypot(b[0] - a[0], b[1] - a[1]) > 40; if (long) k.use(steel).wall(a, b, -2, 143); else for (const [y0, y1, lit] of ends) k.use({ ...stone, lit }).wall(a, b, y0, y1); if (long) k.use({ sheet: 'louvres', tint: '#4b4640' }).wall(a, b, 143, 148); });
  k.use(ROOF).cap(r, k.lod ? 148 : 146.6); if (!k.lod) k.use(stone).walls(inset(r, 0.6).reverse(), 146.6, 148);
  k.use({ facade: 'curtain', tint: '#8b8f8c', seed: 7, storey: 5 }).prism(inset(ring([-137.9, -673.8], [-173.6, -625.3], [-169.1, -585.9], [-233.1, -576.3], [-244.1, -649.6], [-208.4, -655.1], [-196.1, -642.2]), 0.15), -2, 13, { roof: GRAVEL });
}
/** AEP Building, One Riverside Plaza, 1983: 456 ft (139 m), 31 storeys, a long octagon in bands of tan stone and bronze glass. */
function aep(k, ring) {
  const r = ring([-451.9, -261], [-453.3, -272], [-426.8, -308.6], [-415.3, -309.9], [-402.5, -301.2], [-398.4, -269.7], [-408.4, -255.9], [-439.6, -251.8]), skin = { facade: 'citi', tint: '#b59d85', seed: 32, storey: 4.2 };
  k.use(skin).prism(r, -2, 132, { roof: ROOF }); k.use({ sheet: 'granite', tint: '#a08a75' }).prism(inset(r, 2.4), 132, 139, { roof: ROOF });
}
/** 180 East Broad, 1974: 438 ft (134 m), 34 storeys of blue-grey glass and steel. */
function borden(k, ring) { const r = ring([372.4, -60.5], [367.4, -95.3], [418.2, -102.1], [423.2, -67.4]); k.use({ facade: 'curtain', tint: '#8fb0bf', seed: 25, storey: 3.9 }).prism(r, -2, 128, { roof: ROOF }); k.use({ sheet: 'louvres', tint: '#8b979c' }).prism(inset(r, 0.5), 128, 134, { roof: ROOF }); }
/** One Columbus Center, 1987: 366 ft (111.6 m), 26 storeys, pink granite, a saw-tooth of bay windows to Broad Street, stepping back from the corner of High Street. */
function oneColumbus(k, ring) {
  const stone = { facade: 'huntington', tint: '#c9ab9a', seed: 22, storey: 3.9 }, up = { ...stone, raised: true };
  k.use(stone).prism(ring([-90.8, -8.8], [-35.4, -16.6], [-31.3, 14.1], [-40.4, 15.5], [-43.7, 13.2], [-46.4, 16.4], [-50.1, 14.1], [-52.3, 16.9], [-56, 15], [-58.3, 18.2], [-61.5, 15.5], [-64.7, 19.1], [-67.9, 16.9], [-70.2, 20.1], [-73.9, 17.8], [-76.6, 21], [-86.7, 22.4]), -2, 77, { roof: ROOF });
  k.use(up).prism(ring([-70.2, 20.1], [-88.5, 6.8], [-90.8, -8.8], [-35.4, -16.6], [-33.6, -1], [-46.4, 16.4], [-58.3, 18.2]), 77, 97, { roof: ROOF }); k.prism(ring([-64.7, 19.1], [-82.1, 5.9], [-84.4, -9.7], [-40.9, -15.6], [-39.1, -0.5], [-52.3, 16.9]), 97, 101, { roof: ROOF });
  k.prism(ring([-58.3, 18.2], [-76.1, 5], [-78.4, -10.6], [-46.9, -14.7], [-45, -0.1]), 101, 105, { roof: ROOF }); k.use({ facade: 'curtain', tint: '#6f8a86', seed: 7, storey: 3.5, raised: true }).prism(ring([-75.2, -11.1], [-50.1, -14.3], [-48.2, -0.1], [-58.8, 15], [-73.4, 4]), 105, 111.6, { roof: ROOF });
}
/** Franklin County Courthouse tower, 1991: 464 ft (141 m), 27 storeys of pale stone. */
function courthouse(k, ring) {
  const stone = { facade: 'huntington', tint: '#cfc0ae', seed: 44, storey: 4.9 };
  k.use(stone).prism(ring([-13.4, 958.8], [42.4, 950.6], [47, 980.8], [-8.4, 989.5]), -2, 141, { roof: ROOF }); k.prism(ring([-13.9, 956.5], [41.9, 947.8], [42.4, 950.6], [-13.4, 958.8]), -2, 131, { roof: ROOF }); k.prism(ring([-8.4, 991.8], [-8.4, 989.5], [47, 980.8], [47.4, 983.1]), -2, 131, { roof: ROOF });
  k.prism(ring([-13, 981.2], [-10.2, 992.2], [-7.5, 1011.5], [50.2, 1002.3], [47.4, 983.1], [-8.4, 991.8]), -2, 26, { roof: ROOF }); k.prism(ring([5.3, 926.3], [4.4, 919], [20.9, 916.7], [43.3, 920.8], [46.5, 943.7], [9.9, 950.1]), -2, 34, { roof: ROOF });
}
/** Miranova, 2000: 314 ft (96 m), 26 storeys of flats that bend with the river, white slabs and blue glass. */
function miranova(k, ring) {
  const r = ring([-377.3, 858.1], [-383.7, 838.9], [-397.9, 832], [-419.4, 824.7], [-442.3, 819.2], [-456, 818.3], [-456, 832.9], [-430, 841]);
  k.use({ facade: 'flats', tint: '#d0c9bb', seed: 33 }).prism(r, -2, 90, { roof: ROOF }); k.use({ facade: 'flats', tint: '#d0c9bb', seed: 33, raised: true }).prism(inset(r, 2.2), 90, 96, { roof: ROOF });
  k.use({ facade: 'huntington', tint: '#cbb7a4', seed: 7, storey: 3.6 }).prism(ring([-424, 870], [-458.3, 851.7], [-452.8, 834.3], [-383.7, 847], [-377.3, 858.1], [-383.7, 875.1]), -2, 16, { roof: ROOF });
}
const MAKE = { leveque, rhodes, huntington, riffe, green, nationwide, aep, borden, 'one-columbus': oneColumbus, courthouse, miranova };
export default function build(k, site) {
  k.solid(site.id, () => MAKE[site.id.replace('cmh-', '')](k, here(site), site));
  if (k.lod === 0 && site.height > 110 && !['cmh-leveque', 'cmh-rhodes'].includes(site.id)) k.point([0, site.height + 1.5, 0], '#ff2a12', { power: 1.3, kind: 1 });
}
