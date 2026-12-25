import { circle, rect } from '../kit.mjs';
import { net } from '../span.mjs';

/**
 * Bondinho do Pao de Acucar, the Sugarloaf cable car: 1912, cabins of 1972 and 2009.
 * Sources: Wikipedia "Sugarloaf Cable Car": Praia Vermelha to Morro da Urca 220 m high, on to Sugarloaf 396 m high, cars
 * of glass for 65 people. The line and the outlines of the stations are the map's; the ropes hang between the points it
 * gives (489 and 733 m apart). A cabin is a landmark that rides (sites.js `ride`).
 * Frame: x towards the other station, y up from the station's ground, z to the right.
 */
const CONCRETE = { sheet: 'concrete', tint: '#c2beb4' }, DARK = { sheet: 'louvres', tint: '#4b4e50' }, TRACKS = [-3.4, 3.4];
export const HANG = 7.6; // rope over cabin floor

/** A station: a hall open towards the ropes, its roof far out over the gap, on walls that go down into the rock. */
function station(k, { long, wide, high, floor, storeys = 1, roof = '#d8d5cc' }) {
  const h = wide / 2, near = k.lod === 0;
  k.use(CONCRETE).walls(rect(long, wide, 0, -long / 2, 0), -22, floor); k.cap(rect(long, wide, 0, -long / 2, 0), floor);
  for (const s of [1, -1]) { k.box(long, high, 0.8, [-long / 2, floor, s * (h - 0.4)]); if (near) k.use({ sheet: 'lampglass', tint: '#39424a' }).face((s > 0 ? [[-long + 3, floor + 3, h + 0.03], [-3, floor + 3, h + 0.03], [-3, floor + high - 2, h + 0.03], [-long + 3, floor + high - 2, h + 0.03]] : [[-3, floor + 3, -h - 0.03], [-long + 3, floor + 3, -h - 0.03], [-long + 3, floor + high - 2, -h - 0.03], [-3, floor + high - 2, -h - 0.03]])), k.use(CONCRETE); }
  k.box(0.8, high, wide - 1.6, [-long + 0.4, floor, 0]);
  k.use({ sheet: 'concrete', tint: roof }).box(long + 7, 1.1, wide + 3, [-long / 2 + 3.5, floor + high, 0], { bottom: true });
  if (storeys > 1) { k.use({ facade: 'curtain', tint: '#9fb0b8', seed: 7, storey: 3.6, bay: 2.8, raised: true }).walls(rect(long * 0.6, wide * 0.7, 0, -long * 0.65, 0), floor + high + 1.1, floor + high + 4.9); k.use({ sheet: 'concrete', tint: roof }).box(long * 0.6 + 3, 0.7, wide * 0.7 + 3, [-long * 0.65, floor + high + 4.9, 0], { bottom: true }); }
  if (k.lod > 1) return;
  k.use(DARK).box(5, 3.2, wide - 4, [-long + 5, floor + high - 4.6, 0], { bottom: true }); // the machinery over the bays
  for (const z of TRACKS) { k.use({ sheet: 'steel', tint: '#b8a23a' }).box(long * 0.7, 0.6, 0.5, [-long * 0.35, floor + HANG + 0.2, z], { bottom: true }); if (near) for (const x of [-1.5, -4.5]) k.at([x, floor + HANG + 0.2, z], 0, () => k.tube(circle(1.0, 14).concat([circle(1, 14)[0]]).map(([u, v]) => [u, v, 0]), 0.14, { sides: 5 })); }
  if (near) for (const s of [1, -1]) k.use({ sheet: 'steel', tint: '#dadcdc' }).box(long, 0.06, 0.06, [-long / 2, floor + 1.1, s * (h + 1.4)]);
}
/** The four ropes of a line, from this station to the next. */
function ropes(k, floor, L, rise, sag) {
  const y0 = floor + HANG + 0.5, at = (x) => y0 + (rise * x) / L - (4 * sag * x * (L - x)) / (L * L), xs = Array.from({ length: 21 }, (_, i) => (L * i) / 20);
  for (const z of TRACKS) net(k, at, null, 0, L, () => z);
  if (k.lod) return;
  for (const z of TRACKS) for (const o of [-0.45, 0.45]) k.cable(xs.map((x) => [x, at(x), z + o]), 0.16, '#3b3d3f');
}
/** A cabin: a bubble of glass between a silver roof and floor, on its arm. */
function cabin(k) {
  const n = [28, 14, 8][k.lod], ring = (a, b, y) => Array.from({ length: n + 1 }, (_, i) => { const t = (i / n) * 2 * Math.PI, c = Math.cos(t), s = Math.sin(t); return [a * Math.sign(c) * Math.abs(c) ** 0.6, y, -b * Math.sign(s) * Math.abs(s) ** 0.6]; }), skin = (rows) => k.sheet(rows.map(([a, b, y]) => ring(a, b, y)));
  k.use({ sheet: 'metal', tint: '#d5d8d9' }); skin([[0.1, 0.1, -0.1], [2.4, 1.2, -0.05], [3.0, 1.45, 0.35], [3.15, 1.55, 0.9]]);
  k.use({ sheet: 'panes', tint: '#ffe8c4', glow: 0.55, group: 1 }); skin([[3.15, 1.55, 0.9], [3.2, 1.6, 1.6], [3.05, 1.52, 2.35]]);
  k.use({ sheet: 'metal', tint: '#d5d8d9' }); skin([[3.05, 1.52, 2.35], [2.6, 1.25, 2.8], [1.2, 0.6, 3.0], [0.05, 0.05, 3.02]]);
  k.use({ sheet: 'steel', tint: '#5f6366' }).beam([0, 2.9, 0], [0, HANG - 0.3, 0], 0.35).box(3.6, 0.5, 0.7, [0, HANG - 0.4, 0], { bottom: true });
}
const PLACES = {
  'cable-base': (k) => { station(k, { long: 35, wide: 26.3, high: 8.5, floor: 3.4, storeys: 2 }); ropes(k, 3.4, 489.1, 205, 16); },
  'cable-urca-west': (k) => station(k, { long: 21.8, wide: 19.7, high: 9, floor: 2.4 }),
  'cable-urca-east': (k) => { station(k, { long: 22.7, wide: 20.5, high: 9, floor: 3 }); ropes(k, 3, 732.5, 181, 26); },
  'cable-sugarloaf': (k) => { station(k, { long: 39.5, wide: 20.5, high: 9.5, floor: 2, storeys: 2 }); if (k.lod < 2) { k.use(CONCRETE); for (const [x, z, w, d, y] of [[-34, 22, 34, 14, 0.4], [-58, 4, 20, 30, -2.5], [-30, -20, 26, 12, -1.5]]) { k.walls(rect(w, d, 0, x, z), -26, y + 1); k.cap(rect(w, d, 0, x, z), y); } } },
};
export default function build(k, site) {
  k.solid(site.id, () => (site.ride ? cabin(k) : PLACES[site.id](k)));
  if (k.lod) return;
  if (site.ride) { k.point([0, 0.9, 0], '#fff0d6', { power: 0.6, size: 0.5 }); return; }
  for (const s of [1, -1]) for (const x of [-4, -14]) k.point([x, 11, s * 9], '#ffdcae', { power: 1 }), k.lamp([x, 10.6, s * 8.5], [x, 2, s * 5], { angle: 70, power: 0.8 });
  for (const s of [1, -1]) k.lamp([12, -4, s * 6], [-6, 9, s * 4], { angle: 46, power: 3 });
}
