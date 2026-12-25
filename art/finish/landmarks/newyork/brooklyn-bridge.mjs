import { inset, rect } from '../kit.mjs';
import { band, cable, lanes, parabola, pointed, profile, range, strip, truss, viaduct } from '../span.mjs';

/**
 * Brooklyn Bridge, John, Washington and Emily Roebling, 1883.
 * Sources: Wikipedia "Brooklyn Bridge" after HAER NY-18 and NYC DOT: main span 1,595.5 ft (486.3 m), side spans 930 ft,
 * deck 85 ft wide, 127 ft clear at mid-span, towers 278 ft over high water, 140 x 59 ft at the water, arches 117 ft
 * high and 33.75 ft wide, road at the towers 119.25 ft, four cables of 15.75 in, hangers every 7.5 ft, some 400 stays
 * 138 to 449 ft long, promenade 18 ft above the roads. Tower plan (three shafts, six buttresses), axis and tower
 * positions are measured on the map's own outline. Tan and silver paint: NYC DOT.
 */
const MAIN = 243.15, SIDE = MAIN + 283.5, HOUSE = SIDE + 36, NORTH = -880, SOUTH = 838;
const ROAD = 36.35, SADDLE = 79.6, SAG = 38.2;
const STONE = { sheet: 'ashlar', tint: '#a79b88' }, TAN = '#a88f6b', DARK = '#4a443b';
const deck = profile([[-1200, 5], [NORTH, 8.2], [-HOUSE, 26.8], [-MAIN, ROAD + 0.4], [0, 41], [MAIN, ROAD + 0.4], [HOUSE, 28.2], [SOUTH, 21.2], [1200, 19]], 26);
const curve = (x) => (Math.abs(x) <= MAIN ? parabola(-MAIN, SADDLE, MAIN, SADDLE, SAG)(x) : parabola(MAIN, SADDLE, SIDE + 6, 29.5, SAG * ((SIDE - MAIN) / (2 * MAIN)) ** 2)(Math.abs(x)));
const ground = (x) => profile([[-1200, 12], [-900, 7.3], [-800, 4.2], [-650, 7], [-500, 2.7], [500, 6], [650, 11], [750, 15], [838, 20], [1200, 21]], 20)(x);
const PLANES = [-12.9, -3.15, 3.15, 12.9], ROADS = [[-12.4, -3.6], [3.6, 12.4]];

/** The plan of a tower: three shafts with buttresses front and back; x is the bridge's axis. */
const plan = (d) => {
  const half = [[3.7, 21.5], [3.7, 18.8], [8.2, 18.8], [8.2, 12.5], [3.7, 12.5], [3.7, 3.05], [8.2, 3.05], [8.2, -3.05], [3.7, -3.05], [3.7, -12.5], [8.2, -12.5], [8.2, -18.8], [3.7, -18.8], [3.7, -21.5]];
  return inset([...half, ...half.map(([x, z]) => [-x, -z])], -d); // east side north to south, then the west side back
};
function tower(k) {
  const fine = k.lod === 0;
  k.use(STONE);
  if (k.lod > 1) {
    k.walls(rect(17, 43), -8, ROAD - 1);
    k.plate([[-21.5, ROAD - 1], [21.5, ROAD - 1], [21.2, 84.8], [-21.2, 84.8]], [-7.75, 7.75].map((z) => pointed(z, 9.5, ROAD, 72, { steps: 3 })), 14.5, { right: [0, 0, 1] });
    return;
  }
  // the foot, stepping back as it rises
  const steps = [[-8, 1.7], [2.4, 1.7], [3.2, 0.9], [19, 0.8], [19.8, 0.35], [ROAD - 1.3, 0.3]];
  for (let i = 0; i + 1 < steps.length; i++) { const [y0, d0] = steps[i], [y1, d1] = steps[i + 1]; if (Math.abs(d0 - d1) > 0.2) k.taper(plan(d0), y0, plan(d1), y1); else k.walls(plan(d0), y0, y1, { rows: fine ? Math.ceil((y1 - y0) / 6) : 1 }); }
  k.walls(plan(0.85), ROAD - 1.3, ROAD - 0.35); // the course that carries the road
  k.cap(plan(0.85), ROAD - 0.35); k.cap(plan(0.85), ROAD - 1.3, { down: true });
  // two pointed arches between the shafts
  const holes = (w, top) => [-7.75, 7.75].map((z) => pointed(z, w, ROAD - 0.4, top, { steps: fine ? 12 : 6 }));
  k.plate([[-21.35, ROAD - 0.4], [21.35, ROAD - 0.4], [21, 77], [-21, 77]], holes(9.5, 72), 7.4, { right: [0, 0, 1], smoothHoles: true });
  if (fine) for (const side of [1, -1]) for (const z of [-7.75, 7.75]) { // the ring of voussoirs, a hand proud of the wall
    const outer = pointed(z, 11.3, 61.5, 73.2, { steps: 12 }), inner = pointed(z, 9.5, 61.4, 72, { steps: 12 });
    k.plate(outer, [inner], 0.5, { origin: [side * 3.75, 0, 0], right: [0, 0, -side], back: false });
  }
  // buttresses with weathered heads, then the cornice that follows the plan
  for (const side of [1, -1]) for (const z of [-15.65, 0, 15.65]) {
    const w = z ? 6.2 : 6.1, at = (d, r) => rect(4.5 + r, w + d * 2, 0, side * (3.7 + (4.5 + r) / 2), z);
    k.walls(at(0.25, 0.25), ROAD - 0.4, 55, { rows: fine ? 4 : 1 }); k.taper(at(0.25, 0.25), 55, at(0, 0), 55.8); k.walls(at(0, 0), 55.8, 75.6, { rows: fine ? 3 : 1 });
  }
  const rise = fine ? [[75, 0.1, 75.8, 0.55], [75.8, 0.55, 76.6, 0.55], [76.6, 0.95, 77.5, 0.95], [77.5, 1.45, 79.6, 1.45]] : [[75, 0.1, 77.5, 1.3], [77.5, 1.45, 79.6, 1.45]];
  for (const [y0, d0, y1, d1] of rise) { if (d0 !== d1) k.taper(plan(d0), y0, plan(d1), y1); else { k.walls(plan(d0), y0, y1); k.cap(plan(d0), y0, { down: true }); } }
  k.cap(plan(1.45), 79.6);
  k.walls(plan(0.6), 79.6, 83.4); k.cap(plan(0.6), 83.4);
  if (fine) { k.walls(plan(0.95), 82.2, 82.9); k.cap(plan(0.95), 82.2, { down: true }); k.cap(plan(0.95), 82.9); }
  k.walls(rect(9.4, 41), 83.4, 84.8); k.cap(rect(9.4, 41), 84.8);
}

export default function build(k) {
  const near = k.lod === 0, step = [9.144, 24, 60][k.lod];
  for (const x of [-MAIN, MAIN]) k.solid(x < 0 ? 'tower-north' : 'tower-south', () => k.at([x, 0, 0], 0, () => tower(k)));

  // The suspended floor, in pieces of 60 m, leaving the towers free.
  for (const [a, b] of [[-SIDE, -MAIN - 4], [-MAIN + 4, MAIN - 4], [MAIN + 4, SIDE]]) for (const xs = range(a, b, 60), pieces = xs.length - 1, i = { v: 0 }; i.v < pieces; i.v++) {
    const x0 = xs[i.v], x1 = xs[i.v + 1];
    k.solid(`deck${Math.round(x0)}`, () => {
      for (const [z0, z1] of ROADS) lanes(k, deck, x0, x1, z0, z1, 2.67, step);
      k.use({ sheet: 'floorbeams', tint: DARK }); strip(k, deck, x0, x1, -13.1, 13.1, -1.5, step, { down: true }); strip(k, deck, x0, x1, -13.05, 13.05, -0.03, step);
      k.use({ sheet: 'steelwork', tint: TAN });
      for (const s of [1, -1]) { band(k, deck, x0, x1, s * 13.1, -1.5, 0.45, step, s); if (near) { band(k, deck, x0, x1, s * 12.7, 0, 0.45, step, -s); strip(k, deck, x0, x1, s > 0 ? 12.7 : -13.1, s > 0 ? 13.1 : -12.7, 0.45, step); } }
      if (k.lod > 1) return;
      k.use({ sheet: 'planks', tint: '#808080' }); strip(k, deck, x0, x1, -2.35, 2.35, 4.4, step); // the promenade
      k.use({ sheet: 'steel', tint: DARK }); strip(k, deck, x0, x1, -2.45, 2.45, 4.1, step, { down: true });
      if (near) for (const s of [1, -1]) for (const y of [4.9, 5.45]) band(k, deck, x0, x1, s * 2.38, y, y + 0.05, step, s), band(k, deck, x0, x1, s * 2.38, y, y + 0.05, step, -s);
    });
    for (const z of PLANES) truss(k, deck, x0, x1, z, -0.9, 5.2, { panel: 2.286, paint: TAN, chord: 0.34, post: 0.17, tie: 0.09 });
    if (near) { k.use({ sheet: 'steel', tint: TAN }); for (const x of range(x0, x1, 4.572).slice(0, -1)) { k.beam([x, deck(x) + 5.35, -12.9], [x, deck(x) + 5.35, 12.9], 0.22, 0.36, { sides: 'tblr' }); k.use({ sheet: 'steel', tint: DARK }); k.beam([x, deck(x) - 1.75, -12.8], [x, deck(x) - 1.75, 12.8], 0.3, 0.55, { sides: 'blr' }); k.use({ sheet: 'steel', tint: TAN }); } }
  }
  // Through the towers.
  for (const x of [-MAIN, MAIN]) for (const [z0, z1] of ROADS) { lanes(k, deck, x - 4, x + 4, z0, z1, 2.67, 8); if (k.lod < 2) { k.use({ sheet: 'planks', tint: '#808080' }); strip(k, deck, x - 9, x + 9, z0 < 0 ? -6.2 : 3.1, z0 < 0 ? -3.1 : 6.2, 4.4, 9); k.use({ sheet: 'steel', tint: DARK }); strip(k, deck, x - 9, x + 9, z0 < 0 ? -6.2 : 3.1, z0 < 0 ? -3.1 : 6.2, 4.1, 9, { down: true }); } }

  // Anchorages and the masonry approaches.
  for (const s of [-1, 1]) {
    k.solid(s < 0 ? 'anchorage-north' : 'anchorage-south', () => {
      const [a, b] = s < 0 ? [-HOUSE, -SIDE] : [SIDE, HOUSE];
      viaduct(k, deck, ground, a, b, 17.5, { bay: 18, pier: 7, recess: 6, stone: STONE, cap: 0.4 });
      k.use(STONE); for (const e of [a, b]) band2(k, e, e === a ? -1 : 1, 17.5, ground(e) - 4, deck(e) + 0.4);
      strip(k, deck, a, b, -17.5, 17.5, 0.35, 18);
    });
    const [a, b] = s < 0 ? [NORTH, -HOUSE] : [HOUSE, SOUTH];
    k.solid(s < 0 ? 'approach-north' : 'approach-south', () => { viaduct(k, deck, ground, a, b, 14.6, { bay: 16.5, pier: 4.6, recess: 4, stone: STONE }); k.use(STONE); strip(k, deck, a, b, -14.6, 14.6, 0, 20); for (const t of [1, -1]) if (k.lod < 2) { band(k, deck, a, b, t * 13.7, 0, 1.1, 20, -t); strip(k, deck, a, b, t > 0 ? 13.7 : -14.6, t > 0 ? 14.6 : -13.7, 1.1, 20); } });
    for (const [z0, z1] of ROADS) lanes(k, deck, Math.min(s * SIDE, s < 0 ? NORTH : SOUTH), Math.max(s * SIDE, s < 0 ? NORTH : SOUTH), z0, z1, 2.67, 20, 0.45);
    if (k.lod < 2) { k.use({ sheet: 'planks', tint: '#808080' }); strip(k, deck, a, b, -2.35, 2.35, 1.6, 20); k.use({ sheet: 'steel', tint: TAN }); for (const t of [1, -1]) band(k, deck, a, b, t * 2.4, 0.3, 2.7, 20, t), band(k, deck, a, b, t * 2.4, 0.3, 2.7, 20, -t); }
  }
  if (k.lod > 1) return;

  // Cables, hangers and the fans of stays that make its net.
  const chordTop = (x) => deck(x) + 5.2;
  for (const z of PLANES) {
    const lamps = Math.abs(z) > 5 ? 13.7 : 0;
    cable(k, curve, -MAIN, MAIN, z, { radius: 0.2, step: 10.1, hangers: 2.286, foot: chordTop, lights: lamps });
    for (const s of [-1, 1]) cable(k, (x) => curve(s * x), Math.min(s * MAIN, s * (SIDE + 6)), Math.max(s * MAIN, s * (SIDE + 6)), z, { radius: 0.2, step: 10.1, hangers: 2.286, foot: chordTop, lights: lamps });
    for (const x of [-MAIN, MAIN]) for (const s of [-1, 1]) for (let i = 0; i < 25; i++) { const d = 10.5 + i * 4.572; k.wire([x + s * 3, SADDLE - 1.2 - i * 0.05, z], [x + s * d, chordTop(x + s * d), z], 0.024, '#5a5750'); }
  }
  // Floodlight on the towers from the water and from the road, since 2024: 56 lamps, warm white.
  for (const x of [-MAIN, MAIN]) for (const s of [-1, 1]) {
    for (const z of [-19, -7.75, 7.75, 19]) k.lamp([x + s * 17, 2, z * 1.05], [x + s * 6, 30, z * 0.9], { angle: 34, power: 7 });
    for (const z of [-15.6, -7.7, 0, 7.7, 15.6]) k.lamp([x + s * 14, ROAD + 5.5, z], [x + s * 4, 66, z], { angle: 38, power: 5 });
    // the river sees the ends of the towers: they are washed as evenly as the fronts
    for (const u of [-6, 6]) k.lamp([x + u, 2, s * 37], [x + u * 0.5, 26, s * 21], { angle: 34, power: 9 }), k.lamp([x + u, ROAD - 4, s * 36], [x + u * 0.5, 64, s * 20], { angle: 34, power: 9 });
    k.lamp([x + s * 1.5, ROAD + 1, 7.75], [x, 72, 7.75], { angle: 60, power: 1.6 }); k.lamp([x + s * 1.5, ROAD + 1, -7.75], [x, 72, -7.75], { angle: 60, power: 1.6 });
    k.point([x, 86.2, s * 18], '#ff2a12', { power: 1.4, kind: 1 });
  }
  // Street lamps along the roads.
  for (const x of range(NORTH + 10, SOUTH - 10, 36)) if (Math.abs(Math.abs(x) - MAIN) > 12) for (const s of [-1, 1]) k.point([x, deck(x) + 7.2, s * 3.4], '#ffc98a', { power: 1.1, size: 0.3 }), k.lamp([x, deck(x) + 7, s * 5], [x, deck(x), s * 7], { angle: 68, power: 0.5 });
}
/** The end wall of a pier house. */
const band2 = (k, x, side, half, y0, y1) => k.face(side > 0 ? [[x, y0, half], [x, y0, -half], [x, y1, -half], [x, y1, half]] : [[x, y0, -half], [x, y0, half], [x, y1, half], [x, y1, -half]], null, [side, 0, 0]);
