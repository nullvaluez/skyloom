/**
 * Pieces that belong to the houses of one part of the world (atlas/city-look.js).
 * kit.js takes the list, kit-models.js the shapes: metres, x along the building,
 * y up from the roof, z across. BLOCK_FAR: the same outline from far away.
 */
export const BLOCK_PIECES = [
  { name: 'stackwall', r: 2.7, far: 2600 }, // the chimney wall between two Paris houses, a row of pots on it
  { name: 'stackblock', r: 1.2, far: 2000 }, // London: a block of brick with two rows of pots
  { name: 'heater', r: 2.6, far: 1500 }, // three solar water heaters in a row: glass tubes under a steel drum
  { name: 'blacktanks', r: 1.5, far: 1300 }, // two black plastic tanks on a slab
  { name: 'tarp', r: 2.2, far: 1700 }, // a blue tarpaulin held down with stones
  { name: 'hut', r: 1.9, far: 1700 }, // a room of raw brick or tin on a roof
  { name: 'starters', r: 2.5, far: 1300 }, // columns and iron left standing for the next storey
  { name: 'dishes', r: 2.0, far: 1100 }, // satellite dishes in a row, all looking the same way
  { name: 'redlamp', r: 0.4, far: 6000 }, // the lamp that warns aircraft
  { name: 'washing', r: 2.2, far: 800 }, // a line of washing
  { name: 'awning', r: 1.5, far: 1100 }, // a cloth awning let down over a balcony, in the paint of its house
];
const own = { c: '#ffffff', tint: 1 }, POT = ['#b0623f', '#a4573a', '#bb7350'], STEEL = '#8d9192';
const pots = (s, z, n, from, step, h, y, r = 0.15) => { for (let i = 0; i < n; i++) s.turn(from + i * step, z, [[r, y], [r * 0.78, y + h + 0.12 * ((i * 7) % 3)]], 4, { c: POT[(i * 5) % 3] }, { c: '#2c2523' }); };
const drum = (s, x0, x1, y, z, r, look) => { const p = (x, k) => [x, y + Math.sin((k * Math.PI) / 3) * r, z + Math.cos((k * Math.PI) / 3) * r]; for (let k = 0; k < 6; k++) s.face([p(x0, k), p(x1, k), p(x1, k + 1), p(x0, k + 1)], look); s.face([0, 1, 2, 3, 4, 5].map((k) => p(x1, -k)), look).face([0, 1, 2, 3, 4, 5].map((k) => p(x0, k)), look); };
export const BLOCK_MODELS = {
  stackwall: (s) => { s.box(-2.5, -1.1, -0.27, 2.5, 2.05, 0.27, own, { skip: 'b' }).box(-2.6, 2.05, -0.36, 2.6, 2.2, 0.36, { c: '#c3baa8' }); pots(s, 0, 9, -2.2, 0.55, 0.52, 2.2); },
  stackblock: (s) => { s.box(-1.05, -0.9, -0.46, 1.05, 1.75, 0.46, own).box(-1.15, 1.75, -0.56, 1.15, 1.95, 0.56, own); pots(s, 0.22, 4, -0.78, 0.52, 0.5, 1.95, 0.14); pots(s, -0.22, 4, -0.78, 0.52, 0.55, 1.95, 0.14); },
  heater: (s) => { for (const x of [-1.75, 0, 1.75]) { s.face([[x - 0.75, 0.25, 0.85], [x + 0.75, 0.25, 0.85], [x + 0.75, 1.25, -0.45], [x - 0.75, 1.25, -0.45]], { c: '#1a2133', finish: 'solar', uv: [[0, 0], [1.5, 0], [1.5, 1.6], [0, 1.6]] }).face([[x - 0.75, 0, -0.5], [x - 0.75, 1.2, -0.5], [x + 0.75, 1.2, -0.5], [x + 0.75, 0, -0.5]], { c: '#3a3d40' }); drum(s, x - 0.8, x + 0.8, 1.42, -0.55, 0.24, { c: '#c9ccce' }); } },
  blacktanks: (s) => { s.box(-1.3, 0, -0.7, 1.3, 0.5, 0.7, { c: '#a19a8c' }); for (const x of [-0.65, 0.65]) s.turn(x, 0, [[0.55, 0.5], [0.57, 1.45], [0.22, 1.72]], 8, { c: '#1b1d20' }, { c: '#26282b' }); },
  tarp: (s) => { s.face([[-1.9, 0.12, 1.4], [1.9, 0.1, 1.5], [1.8, 0.5, 0.1], [-1.8, 0.46, 0]], { c: '#1f5aa8' }).face([[-1.8, 0.46, 0], [1.8, 0.5, 0.1], [1.9, 0.12, -1.4], [-1.9, 0.1, -1.5]], { c: '#2a66b6' }); for (const [x, z] of [[-1.5, 1.1], [1.4, 1.2], [1.5, -1.1], [-1.3, -1.2], [0.2, 1.25]]) s.box(x - 0.16, 0.1, z - 0.13, x + 0.16, 0.36, z + 0.13, { c: '#5b534a' }); },
  hut: (s) => { s.box(-1.5, 0, -1.2, 1.5, 2.15, 1.2, { c: '#9a5d43' }, { skip: 't' }).face([[0.35, 0, 1.23], [1.15, 0, 1.23], [1.15, 1.85, 1.23], [0.35, 1.85, 1.23]], { c: '#3c332c' }).face([[-1.75, 2.12, 1.5], [1.75, 2.12, 1.5], [1.75, 2.5, -1.45], [-1.75, 2.5, -1.45]], { c: '#8f9192', finish: 'louvre', uv: [[0, 0], [0, 3.5], [3, 3.5], [3, 0]] }).face([[-1.75, 2.12, 1.5], [-1.75, 2.5, -1.45], [1.75, 2.5, -1.45], [1.75, 2.12, 1.5]], { c: '#4a4a48' }); },
  starters: (s) => { for (const [x, z] of [[-1.9, -1.6], [1.9, -1.6], [1.9, 1.6], [-1.9, 1.6]]) { s.box(x - 0.15, 0, z - 0.15, x + 0.15, 0.95, z + 0.15, { c: '#a39d90' }); for (const [a, b] of [[-0.1, -0.1], [0.1, 0.1]]) s.bar([x + a, 0.95, z + b], [x + a * 1.9, 1.95, z + b * 1.7], 0.022, { c: '#5a3a2a' }); } },
  dishes: (s) => { for (let i = 0; i < 4; i++) { const x = -1.6 + i * 1.05, y = 0.95 + 0.18 * (i % 2), z = 0.12 * ((i * 3) % 4), at = (r, d, k) => { const a = (k / 8) * 2 * Math.PI, u = Math.cos(a) * r, v = Math.sin(a) * r; return [x + u, y + v * 0.82 - d * 0.57, z + v * 0.57 + d * 0.82]; }; s.bar([x, 0, z], [x, y, z], 0.035, { c: '#6b6d6c' }).face([0, 1, 2, 3, 4, 5, 6, 7].map((k) => at(0.42, 0, k)), { c: '#cfcdc5' }).face([7, 6, 5, 4, 3, 2, 1, 0].map((k) => at(0.42, -0.02, k)), { c: '#8b8982' }); } },
  redlamp: (s) => s.turn(0, 0, [[0.05, 0], [0.05, 1.5]], 4, { c: STEEL }, null).box(-0.24, 1.5, -0.24, 0.24, 1.98, 0.24, { c: '#ff2010', finish: 'lamp' }),
  washing: (s) => { s.bar([-2.1, 0, 0], [-2.1, 1.9, 0], 0.03, { c: '#77736a' }).bar([2.1, 0, 0], [2.1, 1.9, 0], 0.03, { c: '#77736a' }); ['#e6e4dd', '#b8433c', '#dfe3e8', '#3f6da4', '#e2c55a'].forEach((c, i) => { const x = -1.85 + i * 0.75, w = 0.62, h = 0.75 + 0.35 * (i % 2); s.face([[x, 1.85 - h, 0], [x + w, 1.85 - h, 0], [x + w, 1.85, 0], [x, 1.85, 0]], { c }).face([[x + w, 1.85 - h, 0], [x, 1.85 - h, 0], [x, 1.85, 0], [x + w, 1.85, 0]], { c }); }); },
  awning: (s) => s.face([[-1.35, 0, 1.15], [1.35, 0, 1.15], [1.35, 1.05, 0.06], [-1.35, 1.05, 0.06]], own).face([[-1.35, 0, 1.15], [-1.35, 1.05, 0.06], [1.35, 1.05, 0.06], [1.35, 0, 1.15]], { c: '#8a8478', tint: 0.6 }).face([[-1.35, -0.22, 1.16], [1.35, -0.22, 1.16], [1.35, 0, 1.15], [-1.35, 0, 1.15]], own),
};
export const BLOCK_FAR = {
  stackwall: (s) => s.box(-2.55, -1.1, -0.3, 2.55, 2.2, 0.3, own, { skip: 'b', top: { c: '#c3baa8' } }).box(-2.3, 2.2, -0.12, 2.3, 2.76, 0.12, { c: '#a35c40' }),
  stackblock: (s) => s.box(-1.1, -0.9, -0.5, 1.1, 1.95, 0.5, own).box(-0.9, 1.95, -0.3, 0.9, 2.4, 0.3, { c: '#9c5a40' }),
  heater: (s) => s.face([[-2.5, 0.2, 0.85], [2.5, 0.2, 0.85], [2.5, 1.3, -0.45], [-2.5, 1.3, -0.45]], { c: '#1a2133' }).box(-2.55, 1.2, -0.78, 2.55, 1.65, -0.32, { c: '#c0c3c5' }),
  blacktanks: (s) => s.box(-1.2, 0, -0.55, 1.2, 1.65, 0.55, { c: '#202225' }),
  tarp: (s) => s.face([[-1.9, 0.15, 1.45], [1.9, 0.15, 1.45], [1.9, 0.4, -1.45], [-1.9, 0.4, -1.45]], { c: '#2560b0' }),
  hut: (s) => s.box(-1.5, 0, -1.2, 1.5, 2.3, 1.2, { c: '#9a5d43' }, { top: { c: '#8f9192' } }),
  starters: (s) => { for (const [x, z] of [[-1.9, -1.6], [1.9, -1.6], [1.9, 1.6], [-1.9, 1.6]]) s.box(x - 0.16, 0, z - 0.16, x + 0.16, 1.5, z + 0.16, { c: '#8d8274' }, { skip: 't' }); },
};
