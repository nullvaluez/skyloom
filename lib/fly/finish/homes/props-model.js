import { BufferAttribute, BufferGeometry, DataTexture, FloatType, NearestFilter, RGBAFormat } from 'three';
import { THING } from './thing-kinds.js';

/**
 * What stands round a home, as boxes: each kind is a row of at most twelve,
 * the ones that show from afar first. A box is [x, y, z, half x, half y,
 * half z, stuff, shape]: metres from the thing's foot, z towards its front.
 * Shape 0 box, 1 roof (its top is a ridge along x), 2 leans to the front, 3 to
 * the back; 4 and 5 are as long as the thing itself (x counts in its length,
 * 5 keeps its own width), 6 and 7 as long and as deep; 8 to 13 a piece of a ring as
 * wide as the thing is long, turned by its number times 30 degrees.
 */
export const STUFF = { paint: 0, wood: 1, white: 2, black: 3, green: 4, water: 5, roof: 6, glass: 7, metal: 8, blue: 9, red: 10, picket: 11, stone: 12, yellow: 13, cloth: 14, earth: 15, thorn: 16, straw: 17, linen: 18, fur: 19, log: 20, clay: 21 };
export const BOXES = 12, FEW = 3;
const S = STUFF, post = (x, z, h, r = 0.05, s = S.wood) => [x, h / 2, z, r, h / 2, r, s, 0];
const KINDS = {
  shed: [[0, 1.1, 0, 1.6, 1.1, 1.25, S.paint, 0], [0, 2.62, 0, 1.78, 0.5, 1.45, S.roof, 1], [0, 0.95, 1.27, 0.75, 0.95, 0.03, S.white, 0], [0, 0.95, 1.31, 0.03, 0.9, 0.02, S.paint, 0]],
  boards: [[0, 0.92, 0, 0.5, 0.9, 0.03, S.wood, 4], [0, 1.86, 0, 0.5, 0.03, 0.06, S.wood, 4]],
  rails: [[0, 1.05, 0, 0.5, 0.06, 0.03, S.wood, 4], [0, 0.65, 0, 0.5, 0.06, 0.03, S.wood, 4], [0, 0.28, 0, 0.5, 0.06, 0.03, S.wood, 4], [-0.5, 0.62, 0, 0.09, 0.62, 0.09, S.wood, 5], [-0.167, 0.62, 0, 0.09, 0.62, 0.09, S.wood, 5], [0.167, 0.62, 0, 0.09, 0.62, 0.09, S.wood, 5]],
  pickets: [[0, 0.62, 0, 0.5, 0.60, 0.02, S.picket, 4], [0, 0.92, -0.03, 0.5, 0.05, 0.03, S.white, 4], [0, 0.35, -0.03, 0.5, 0.05, 0.03, S.white, 4]],
  playset: [[-1.6, 2.75, 0, 0.75, 0.34, 0.75, S.green, 1], [-1.6, 1.42, 0, 0.7, 0.07, 0.7, S.wood, 0], [-1.6, 0.86, 1.5, 0.26, 0.05, 1.05, S.yellow, 2], [0.75, 2.12, 0, 1.75, 0.07, 0.07, S.wood, 0], post(-2.25, -0.65, 2.5), post(-0.95, -0.65, 2.5), post(-2.25, 0.65, 2.5), post(-0.95, 0.65, 2.5), [2.45, 1.05, 0.5, 0.06, 1.1, 0.06, S.wood, 3], [2.45, 1.05, -0.5, 0.06, 1.1, 0.06, S.wood, 2], [0.5, 0.55, 0, 0.22, 0.025, 0.09, S.blue, 0], [1.5, 0.55, 0, 0.22, 0.025, 0.09, S.blue, 0]],
  trampoline: [[0, 0.88, 0, 1.9, 0.05, 0.86, S.black, 0], [0, 0.88, 0, 0.86, 0.049, 1.9, S.black, 0], [0, 0.86, 0, 1.42, 0.075, 1.42, S.blue, 0], post(-1.8, 0, 2.6, 0.03, S.metal), post(1.8, 0, 2.6, 0.03, S.metal), post(0, -1.8, 2.6, 0.03, S.metal), post(0, 1.8, 2.6, 0.03, S.metal), post(-1.27, -1.27, 2.6, 0.03, S.metal), post(1.27, -1.27, 2.6, 0.03, S.metal), post(-1.27, 1.27, 2.6, 0.03, S.metal), post(1.27, 1.27, 2.6, 0.03, S.metal)],
  mailbox: [[0, 1.12, 0, 0.12, 0.13, 0.26, S.black, 0], post(0, 0, 1.0, 0.055, S.white), [0.14, 1.2, -0.05, 0.012, 0.09, 0.05, S.red, 0]],
  lantern: [post(0, 0, 3.7, 0.055, S.black), [0, 3.95, 0, 0.15, 0.24, 0.15, S.glass, 0], [0, 4.3, 0, 0.21, 0.09, 0.21, S.black, 1], [0, 0.35, 0, 0.11, 0.35, 0.11, S.black, 0]],
  arm: [post(0, 0, 8.6, 0.085, S.metal), [0, 8.62, 1.15, 0.05, 0.05, 1.2, S.metal, 0], [0, 8.55, 2.4, 0.14, 0.07, 0.34, S.metal, 0]],
  bins: [[-0.38, 0.52, 0, 0.29, 0.52, 0.34, S.blue, 0], [0.38, 0.52, 0, 0.29, 0.52, 0.34, S.green, 0]],
  hoop: [[0, 3.1, 0.55, 0.68, 0.46, 0.025, S.white, 0], post(0, 0, 3.1, 0.07, S.black), [0, 2.82, 0.82, 0.23, 0.02, 0.23, S.red, 0], [0, 2.95, 0.27, 0.05, 0.05, 0.3, S.black, 0]],
  pool: [[0, 0.06, 0, 0.5, 0.05, 0.5, S.stone, 6], [0, 0.12, 0, 0.5, 0.012, 0.5, S.water, 7]],
  table: [[0, 2.25, 0, 1.25, 0.22, 1.25, S.cloth, 1], [0, 0.72, 0, 0.62, 0.03, 0.62, S.black, 0], post(0, 0, 2.3, 0.03, S.metal), [-1.1, 0.42, 0, 0.24, 0.04, 0.24, S.black, 0], [1.1, 0.42, 0, 0.24, 0.04, 0.24, S.black, 0], [0, 0.42, 1.1, 0.24, 0.04, 0.24, S.black, 0], [0, 0.42, -1.1, 0.24, 0.04, 0.24, S.black, 0]],
  cooler: [[0, 0.42, 0, 0.42, 0.42, 0.42, S.metal, 0], [0, 0.85, 0, 0.34, 0.012, 0.34, S.black, 0]],
  flag: [post(0, 0, 6.4, 0.045, S.white), [0.78, 5.75, 0, 0.75, 0.42, 0.02, S.red, 0], [0.38, 5.94, 0, 0.32, 0.23, 0.03, S.blue, 0]],
  hut: [[0, 1.12, -0.35, 1.5, 1.12, 0.95, S.wood, 0], [0, 2.72, 0, 1.85, 0.52, 1.6, S.roof, 1], [0, 1.55, 0.62, 1.28, 0.5, 0.03, S.glass, 0], [0, 0.55, 0.72, 1.5, 0.55, 0.14, S.wood, 0], [0, 1.12, 0.85, 1.55, 0.04, 0.3, S.wood, 0], post(-1.45, 1.05, 2.3, 0.06), post(1.45, 1.05, 2.3, 0.06), [0, 2.28, 1.62, 1.82, 0.04, 0.03, S.glass, 0], [0, 2.28, -1.62, 1.82, 0.04, 0.03, S.glass, 0], [-0.7, 1.24, 0.9, 0.22, 0.1, 0.16, S.red, 0], [0.55, 1.24, 0.9, 0.3, 0.09, 0.16, S.yellow, 0]],
  wall: [[0, 1.0, 0, 0.5, 1.05, 0.13, S.earth, 4], [0, 2.1, 0, 0.5, 0.05, 0.2, S.earth, 4]],
  gate: [[-1.62, 1.25, 0, 0.24, 1.3, 0.24, S.earth, 0], [1.62, 1.25, 0, 0.24, 1.3, 0.24, S.earth, 0], [0, 1.0, 0, 1.36, 1.0, 0.04, S.paint, 0], [0, 2.62, 0, 1.95, 0.09, 0.32, S.earth, 0]],
  wood: [[0, 0.72, 0, 0.5, 0.72, 0.27, S.log, 4], [0, 1.62, 0.08, 0.53, 0.04, 0.42, S.wood, 4], [-0.5, 0.82, 0, 0.05, 0.82, 0.3, S.wood, 5], [0.5, 0.82, 0, 0.05, 0.82, 0.3, S.wood, 5]],
  washing: [post(-2.7, 0, 2.05, 0.035), post(2.7, 0, 2.05, 0.035), [0, 1.98, 0, 2.7, 0.012, 0.012, S.black, 0], [-2, 1.46, 0.02, 0.42, 0.5, 0.02, S.linen, 0], [-1.05, 1.6, -0.02, 0.4, 0.36, 0.02, S.linen, 0], [-0.1, 1.42, 0.03, 0.43, 0.54, 0.02, S.linen, 0], [0.95, 1.56, -0.02, 0.44, 0.4, 0.02, S.linen, 0], [1.95, 1.5, 0.02, 0.36, 0.46, 0.02, S.linen, 0]],
  trough: [[0, 0.36, 0, 1.7, 0.36, 0.62, S.stone, 0], [0, 0.74, 0, 1.52, 0.02, 0.46, S.black, 0], [-1.35, 1.15, 0, 0.21, 1.15, 0.21, S.stone, 0], [-1.35, 2.42, 0, 0.3, 0.14, 0.3, S.stone, 1], [-0.98, 1.25, 0, 0.22, 0.03, 0.03, S.metal, 0]],
  oven: [[0, 0.5, 0, 0.72, 0.5, 0.66, S.earth, 0], [0, 1.14, 0, 0.62, 0.3, 0.56, S.earth, 1], [0, 0.5, 0.67, 0.2, 0.2, 0.02, S.black, 0]],
  thorns: Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return [0.46 * Math.sin(a), 0.62, 0.46 * Math.cos(a), 0.135, 0.66, 0.05, S.thorn, 8 + (i % 6)]; }),
  dog: [[0, 0.44, 0, 0.11, 0.12, 0.3, S.fur, 0], [0, 0.62, 0.33, 0.08, 0.1, 0.13, S.fur, 0], [0, 0.17, 0.2, 0.09, 0.17, 0.03, S.fur, 0], [0, 0.17, -0.22, 0.09, 0.17, 0.03, S.fur, 0], [0, 0.6, -0.36, 0.02, 0.03, 0.12, S.fur, 0]],
  hens: [[0, 0.2, 0, 0.08, 0.1, 0.13, S.fur, 0], [0.7, 0.2, 0.4, 0.13, 0.1, 0.08, S.fur, 0], [-0.5, 0.2, 0.75, 0.08, 0.1, 0.13, S.fur, 0], [0.35, 0.2, -0.8, 0.13, 0.1, 0.08, S.fur, 0], [-0.9, 0.2, -0.25, 0.08, 0.1, 0.13, S.fur, 0]],
  cart: [[0, 0.72, 0, 0.62, 0.06, 1.05, S.wood, 0], [-0.64, 0.95, 0, 0.03, 0.2, 1.05, S.wood, 0], [0.64, 0.95, 0, 0.03, 0.2, 1.05, S.wood, 0], [-0.74, 0.5, -0.1, 0.05, 0.5, 0.36, S.black, 0], [-0.74, 0.5, -0.1, 0.05, 0.36, 0.5, S.black, 0], [0.74, 0.5, -0.1, 0.05, 0.5, 0.36, S.black, 0], [0.74, 0.5, -0.1, 0.05, 0.36, 0.5, S.black, 0], [-0.4, 0.62, 1.75, 0.03, 0.03, 0.75, S.wood, 2], [0.4, 0.62, 1.75, 0.03, 0.03, 0.75, S.wood, 2]],
  hay: [[0, 0.75, 0, 1.25, 0.75, 1.25, S.straw, 0], [0, 1.9, 0, 1.0, 0.42, 1.0, S.straw, 0], [0, 2.75, 0, 0.72, 0.48, 0.72, S.straw, 1]],
  barrel: [[0, 0.44, 0, 0.29, 0.44, 0.29, S.blue, 0], [0.75, 0.32, 0.15, 0.22, 0.32, 0.22, S.clay, 0], [-0.6, 0.26, 0.3, 0.19, 0.26, 0.19, S.clay, 0]],
  bench: [[0, 0.44, 0, 0.85, 0.035, 0.2, S.wood, 0], [-0.68, 0.22, 0, 0.04, 0.22, 0.17, S.wood, 0], [0.68, 0.22, 0, 0.04, 0.22, 0.17, S.wood, 0], [0, 0.78, -0.2, 0.85, 0.1, 0.025, S.wood, 0]],
  stall: [[0, 2.3, 0, 1.55, 0.16, 1.3, S.cloth, 2], [0, 0.8, 0.15, 1.3, 0.05, 0.62, S.wood, 0], [-0.75, 0.94, 0.15, 0.42, 0.1, 0.45, S.yellow, 0], [0.1, 0.94, 0.15, 0.36, 0.1, 0.45, S.red, 0], [0.85, 0.94, 0.15, 0.36, 0.1, 0.45, S.green, 0], post(-1.45, 1.05, 2.0, 0.03), post(1.45, 1.05, 2.0, 0.03), post(-1.45, -1.05, 2.5, 0.03), post(1.45, -1.05, 2.5, 0.03)],
  raised: [[0, 0.62, 0, 0.5, 0.62, 0.5, S.white, 6], [0, 1.24, 0, 0.5, 0.02, 0.5, S.water, 7]],
};

/** The table as a texture: two texels a box, a row a kind. */
export function thingTable() {
  const names = Object.keys(THING), data = new Float32Array(BOXES * 2 * names.length * 4);
  names.forEach((name, j) => KINDS[name].forEach(([x, y, z, a, b, c, stuff, shape], i) => data.set([x, y, z, stuff + 1, a, b, c, shape], (j * BOXES * 2 + i * 2) * 4)));
  const t = new DataTexture(data, BOXES * 2, names.length, RGBAFormat, FloatType); t.minFilter = t.magFilter = NearestFilter; t.needsUpdate = true;
  return t;
}

/** position = (box, side 0..4, corner 0..3): four sides and a lid. */
export function buildThing(boxes) {
  const pos = [], idx = [];
  for (let b = 0; b < boxes; b++) for (let f = 0; f < 5; f++) { const o = pos.length / 3; for (let c = 0; c < 4; c++) pos.push(b, f, c); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setIndex(new BufferAttribute(new Uint16Array(idx), 1));
  return g;
}
