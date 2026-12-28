/** Five houses nobody lives in, as sheets for lib/fly/finish/doorstep/house.js: every part of the language is used once. verify-doorstep.mjs builds them, doorstep-stand.cjs shows them (gabled.mjs, towered.mjs, ranch.mjs beside this file). */
const hung = (x, y, w = 0.85, h = 1.5, more = {}) => ({ x, y, w, h, bars: [3, 1], ...more });

/** Lap siding, shakes in the gables, a porch on tapered columns, a lower garage on the right. */
export const gabled = {
  name: 'gabled', seed: 0.21, floor: 0.45,
  paints: { wall: ['siding', [122, 128, 132]], gable: ['shakes', [104, 110, 116]], base: ['ashlar', [128, 120, 108]], trim: ['paint', [232, 230, 222]], roof: ['shingle', [74, 72, 72]], cap: ['cap', [70, 68, 68]], door: ['paint', [38, 62, 78]], porch: ['siding', [122, 128, 132]] },
  walls: { zones: [[99, 'wall']], boards: 0.11, frieze: 0.17 },
  bodies: [
    { id: 'main', at: [-7.2, -9.4, 5.4, -1.6], eave: 6.2, slope: { f: 0.7, b: 0.7 }, over: { f: 0.4, b: 0.4, l: 0.3, r: 0.3 }, plinths: [{ to: 0.45, slot: 'foot', out: 0.012 }], sides: { l: { zones: [[6.0, 'wall'], [99, 'gable']], courses: [{ y: 6.0, kind: 'board' }] } },
      holes: { f: [hung(-5.6, 1.1), hung(-3.9, 1.1), { x: -1.6, y: 0.47, w: 0.96, h: 2.06, door: 'door', deep: 0.06 }, hung(0.6, 1.1), hung(-5.8, 4.35, 0.85, 1.35), hung(-0.4, 4.35, 0.85, 1.35), hung(1.3, 4.35, 0.85, 1.35)], l: [hung(-4, 1.1), hung(-7, 1.1), hung(-5.5, 4.1)], b: [hung(-4.5, 1.1, 1.8, 1.5, { parts: [1, 1] }), hung(1, 1.1, 1.8, 1.5, { parts: [1, 1] })] } },
    { id: 'cross', at: [-4.6, -6, -1.0, -0.9], eave: 6.2, slope: { l: 0.95, r: 0.95 }, over: { l: 0.3, r: 0.3, f: 0.3, b: 0 }, foot: 3.5, walls: { zones: [[99, 'gable']] }, holes: { f: [hung(-2.8, 4.3, 1.6, 1.5, { parts: [1, 1] })] } },
    { id: 'garage', at: [4.6, -7.6, 11.4, 0.6], eave: 3.3, slope: { l: 0.8, r: 0.8 }, over: { l: 0.35, r: 0.35, f: 0.3, b: 0.3 }, plinths: [{ to: 0.8, slot: 'base', out: 0.05, sides: 'fr', cap: 'sill' }], sides: { f: { zones: [[3.1, 'wall'], [99, 'gable']], courses: [{ y: 3.1, kind: 'board' }] } },
      holes: { f: [{ x: 8, y: 0.05, w: 4.88, h: 2.13, door: 'garage8', deep: 0.12 }], r: [hung(-3, 1.2)] } },
    { id: 'porch', at: [-7.1, -2.1, 4.9, 0.55], eave: 3.3, slope: { f: 0.26 }, over: { f: 0.3, l: 0.2, r: 0, b: 0 }, open: true },
  ],
  things: [{ slab: [-6.9, -2.0, 4.9, 0.3], y: 0.45 }, { slab: [-2.5, 0.3, -0.7, 0.65], y: 0.23, side: 'foot' }, { beam: [[-6.7, 2.85, 0.15], [4.9, 2.85, 0.15]], h: 0.28 }, ...[-6.6, -3.0, 0.4, 4.3].map((x) => ({ part: 'taper', at: [x, 0, 0.15], H: 2.85 })), { part: 'lantern', at: [-0.75, 2.05, -2.0] }, { part: 'gablevent', at: [8, 4.6, 0.3] }, { spout: [-6.9, 6.09, -1.54], wall: 0.42 }, { part: 'vent', roof: [2.4, -7] }],
};

/** Render over ledge stone, a tower of three arches on round columns before a niche, arched windows in a field. */
export const towered = {
  name: 'towered', seed: 0.63, floor: 0.45, trim: 'band',
  paints: { wall: ['stucco', [196, 184, 164]], base: ['ledge', [112, 104, 96]], trim: ['paint', [226, 218, 200], [0.7, 0, 0, 0]], inner: ['stucco', [206, 196, 178]], roof: ['shingle', [82, 76, 72]], cap: ['cap', [78, 72, 68]], gutter: ['paint', [222, 214, 196]], soffit: ['boards', [220, 212, 194]], door: ['paint', [64, 40, 28]] },
  walls: { zones: [[99, 'wall']], boards: 0, frieze: 0.24 },
  bodies: [
    { id: 'main', at: [-8, -13, 8, -1.6], eave: 6.4, slope: 0.8, over: 0.36, plinths: [{ to: 3.1, slot: 'base', out: 0.05, sides: 'f' }], sides: { f: { courses: [{ y: 3.18, kind: 'belt', h: 0.26, out: 0.05 }] } }, plates: { f: [{ x: -5, y: 0.55, w: 2, h: 2.7, arch: 'round', out: 0.07, band: 0.12 }] },
      holes: { f: [...[-0.45, 0.45].map((d) => hung(-5 + d, 0.62, 0.76, 2.1, { arch: 'round', trim: 'none', deep: 0.05 })), hung(-5, 4.1, 1.6, 1.7, { parts: [0.3, 1, 0.3], kind: ['fixed', 'hung', 'fixed'], trim: 'band', deep: 0.09 }), hung(5.2, 1.0, 1.7, 1.8, { parts: [1, 1], trim: 'band', deep: 0.09 }), hung(5.2, 4.1, 1.6, 1.7, { parts: [1, 1], trim: 'band', deep: 0.09 }),
        { x: 0, y: 0.45, w: 3.7, h: 5.2, niche: 1.6, holes: [{ x: 0, y: 0.47, w: 1.86, h: 2.12, door: 'entry', trim: 'band', band: 0.1, deep: 0.05 }, { x: 0, y: 3.4, w: 1.6, h: 1.5, arch: 0.34, kind: 'fixed', bars: [4, 3], trim: 'band', band: 0.1, deep: 0.05 }] }], r: [hung(-5, 1.2, 0.85, 1.5, { trim: 'band', deep: 0.09 })] } },
    { id: 'tower', ring: [[-1.2, -0.5], [1.2, -0.5], [2.25, -1.55], [2.25, -4], [-2.25, -4], [-2.25, -1.55]], eave: 6.38, slope: [0.76, 0.74, 0.74, undefined, 0.74, 0.74], over: [0.36, 0.36, 0.36, 0, 0.36, 0.36], foot: 4.0, shell: 0.38, walls: { zones: [[99, 'base']], frieze: 0.3 }, holes: { 0: [{ x: 0, y: 3.8, w: 1.76, h: 1.08, arch: 'round', shell: 0.38, trim: 'band', band: 0.13 }], 1: [{ x: 0.6, y: 3.8, w: 0.9, h: 0.65, arch: 'round', shell: 0.38, trim: 'band', band: 0.13 }], 5: [{ x: 0.6, y: 3.8, w: 0.9, h: 0.65, arch: 'round', shell: 0.38, trim: 'band', band: 0.13 }] } },
  ],
  things: [{ pad: [[-1.9, -1.96], [-1.9, -1.45], [-1.1, -0.65], [1.1, -0.65], [1.9, -1.45], [1.9, -1.96], [1.8, -3.5], [-1.8, -3.5]], y: 0.45 }, { slab: [-1.0, -0.7, 1.0, -0.3], y: 0.23, side: 'foot' }, ...[[-1.0, -1.0], [1.0, -1.0], [1.7, -1.72], [-1.7, -1.72]].map(([x, z]) => ({ part: 'round', at: [x, 0.45, z], H: 3.55 })), { part: 'flue', roof: [-3, -8.6] }],
};

/** One floor of brick, two dormers, shutters, a stoop, white heads over two windows, a wing behind in one line with the side wall. */
export const ranch = {
  name: 'ranch', seed: 0.87, floor: 0.4, trim: 'brick',
  paints: { wall: ['brick', [136, 84, 66]], gable: ['siding', [226, 222, 212]], trim: ['paint', [234, 232, 226]], roof: ['shingle', [88, 78, 72]], cap: ['cap', [84, 74, 68]], shutter: ['paint', [34, 44, 40]], door: ['paint', [120, 32, 28]], foot: ['concrete', [140, 136, 128]] },
  walls: { zones: [[0.4, 'foot'], [99, 'wall']], boards: 0, frieze: 0.14 },
  bodies: [
    { id: 'main', at: [-8.6, -8.4, 8.6, 0], eave: 3.1, slope: { f: 0.62, b: 0.62 }, over: { f: 0.4, b: 0.4, l: 0.25, r: 0.25 }, sides: { l: { zones: [[0.4, 'foot'], [2.9, 'wall'], [99, 'gable']], courses: [{ y: 2.9, kind: 'board' }] }, r: { zones: [[0.4, 'foot'], [2.9, 'wall'], [99, 'gable']], courses: [{ y: 2.9, kind: 'board' }] } },
      holes: { f: [hung(-6.6, 1.1, 0.9, 1.45, { shutters: 'louver', bars: [3, 2], low: [3, 2], deep: 0.07 }), hung(-3.7, 1.1, 0.9, 1.45, { shutters: 'shutter', bars: [3, 2], low: [3, 2], deep: 0.07, trim: 'head' }), { x: -0.6, y: 0.42, w: 0.96, h: 2.06, door: 'door6', deep: 0.08 }, hung(2.6, 0.9, 2.6, 1.6, { parts: [0.5, 1.4, 0.5], kind: ['hung', 'fixed', 'hung'], bars: [[1, 1], [1, 1], [1, 1]], deep: 0.07 }), hung(6.4, 1.1, 0.9, 1.45, { shutters: 'batten', deep: 0.07, trim: 'head' })], r: [hung(-4, 1.1)] } },
    { id: 'wing', at: [1.6, -12.2, 8.6, -7.4], eave: 3.1, slope: { b: 0.62, l: 0.62 }, over: { b: 0.4, l: 0.4, r: 0.25, f: 0 }, holes: { b: [hung(3.4, 1.1), hung(6.2, 1.1)] } },
    ...[-3, 3].map((x) => ({ id: 'dormer', at: [x - 0.95, -4.4, x + 0.95, -0.75], eave: 4.75, slope: { l: 0.7, r: 0.7 }, over: { l: 0.18, r: 0.18, f: 0.18, b: 0 }, foot: 3.4, gutter: false, walls: { zones: [[99, 'gable']], boards: 0.08, frieze: 0.1 }, holes: { f: [hung(x, 3.68, 0.72, 0.92, { bars: [3, 2], trim: 'none' })] } })),
  ],
  things: [{ slab: [-1.7, -0.45, 0.5, 0.9], y: 0.4, top: 'floor', side: 'wall' }, { slab: [-1.4, 0.9, 0.2, 1.25], y: 0.2, side: 'wall' }, { part: 'letter', at: [4.6, 0, 11.5] }, { part: 'boxvent', roof: [0, -5.2] },
    { pad: [[-8.2, -0.1], [-8.2, 1.5], [-2.2, 1.5], [-2.2, -0.1]], y: 0.05, top: 'mulch', side: 'mulch' }, ...[['box', -7.6, 0.5, 0.36, 0.6], ['yew', -6.6, 0.55, 0.5, 0.9], ['holly', -5.5, 0.6, 0.5, 0.9], ['laurel', -4.4, 0.6, 0.5, 0.8], ['juniper', -3.4, 0.7, 0.6, 0.45], ['heads', -2.6, 0.5, 0.45, 0.9], ['spire', 8.2, 0.7, 0.42, 1.9], ['cedar', 7.2, 0.7, 0.45, 0.95], ['leafy', 6.0, 0.8, 0.6, 1.2], ['bare', 4.8, 0.8, 0.6, 1.2], ['grass', 3.7, 0.7, 0.5, 1.0], ['tuft', 3.0, 0.9, 0.25, 0.3], ['tree', -7.0, 4.2, 1.3, 3.8], ['crown', 7.4, 4.2, 1.3, 3.6]].map(([green, x, z, r, h], i) => ({ green, at: [x, z], r, h, foot: 0.05, seed: i * 7.3 })), { green: 'yew', at: [-5, 1.9], r: 0.3, h: 0.7, foot: 0, seed: 3, clipped: [1.4, 0] }],
};

/** Board and batten under a roof that reaches out over its porch, flat arches between posts, a downpipe that runs back under the eave, a hedge, bushes behind a low wall. */
export const lodge = {
  name: 'lodge', seed: 0.54, floor: 0.3, trim: 'board',
  paints: { wall: ['boards', [214, 210, 198]], gable: ['shakes', [150, 142, 126]], base: ['ledge', [120, 112, 104]], trim: ['paint', [232, 229, 220]], roof: ['shingle', [78, 80, 82]], cap: ['cap', [74, 76, 78]], door: ['wood', [122, 84, 52]], leaf2: ['leaf', [96, 70, 40]] },
  walls: { zones: [[99, 'wall']], boards: 0.1, frieze: 0.14 },
  bodies: [
    { id: 'main', at: [-6.3, -9.2, 6.3, 0], eave: { f: 2.95, b: 3.05 }, slope: { f: 0.52, b: 0.6 }, over: { f: 2.3, b: 0.4, l: 0.3, r: 0.3 }, plinths: [{ to: 0.6, slot: 'base', out: 0.05, sides: 'lr', cap: 'sill' }], sides: { l: { zones: [[3.0, 'wall'], [99, 'gable']] }, r: { zones: [[3.0, 'wall'], [99, 'gable']] } },
      holes: { f: [hung(-4.4, 0.85, 0.85, 1.55), hung(-2.6, 0.85, 0.85, 1.55), { x: -0.2, y: 0.32, w: 1.86, h: 2.12, door: 'entry', deep: 0.05 }, hung(3.4, 0.8, 2.3, 1.5, { parts: [1, 1, 1] })], r: [hung(-5, 1, 0.85, 1.4)], b: [hung(-3, 1, 1.7, 1.4, { parts: [1, 1] }), hung(3, 1, 0.85, 1.4)] } },
  ],
  things: [
    { arcade: [[-5.7, -2.3], [-5.7, -0.35], [-1.5, -0.35], [1.1, -0.35], [5.7, -0.35], [5.7, -2.3]], y: 2.28, top: 2.77, rise: 0.3, w: 0.28 }, ...[-5.7, -1.5, 1.1, 5.7].map((x) => ({ part: 'post', at: [x, 0.3, -0.35], H: 1.98 })),
    { pad: [[-5.9, -0.12], [5.9, -0.12], [5.9, -2.4], [-5.9, -2.4]], y: 0.3 }, { slab: [-1.2, -0.2, 0.8, 0.2], y: 0.15, side: 'foot' }, { spout: [6.15, 2.84, 0.06], wall: 2.2, fall: 0.08 }, { spout: [-6.15, 2.84, 0.06], wall: 0.5, to: 2.3 }, { part: 'lantern', at: [1.0, 2.0, -2.3] },
    { hedge: [-5.2, 0.3, -1.9, 0.95], h: 0.7 }, { box: [1.6, 0, 0.9, 5.6, 0.3, 1.15], slot: 'base', edge: 0.02 }, ...[[2.4, 0.35, 0.45, 0.7, 'leaf', 0], [3.7, 0.3, 0.55, 0.95, 'leaf2', 0.4], [5.0, 0.35, 0.45, 0.75, 'leaf', 0]].map(([x, z, r, h, slot, gold]) => ({ bush: [x, z], r, h, slot, gold, foot: 0.2 })),
  ],
};
/** A long plain house of two bodies whose walls, eaves and boards go on in one line, its upper windows right under the board at the eave, a chimney on its ridge and one at its end. */
export const row = {
  name: 'row', seed: 0.35, floor: 0.4, trim: 'board',
  paints: { wall: ['siding', [188, 184, 170]], trim: ['paint', [234, 232, 226]], roof: ['shingle', [84, 82, 80]], cap: ['cap', [80, 78, 76]], door: ['paint', [44, 60, 52]] },
  walls: { zones: [[0.4, 'foot'], [99, 'wall']], boards: 0.11, frieze: 0.15, courses: [{ y: 3.1, kind: 'board' }] },
  bodies: [
    { id: 'left', at: [-9.4, -8.4, 0, 0], eave: 6, slope: { f: 0.6, b: 0.6 }, over: { f: 0.4, b: 0.4, l: 0.25, r: 0 }, holes: { f: [hung(-7.2, 1.2), hung(-4.6, 1.2), { x: -1.8, y: 0.42, w: 0.96, h: 2.06, door: 'door6', deep: 0.07 }, hung(-7.2, 4.1), hung(-4.6, 4.1), hung(-1.8, 4.1)], b: [hung(-5, 1.2, 1.8, 1.4, { parts: [1, 1] })] } },
    { id: 'right', at: [-1, -8.4, 8.6, 0], eave: 6, slope: { f: 0.6, b: 0.6 }, over: { f: 0.4, b: 0.4, l: 0, r: 0.25 }, holes: { f: [hung(2.2, 1.2, 2.2, 1.5, { parts: [1, 2, 1], kind: ['hung', 'fixed', 'hung'], bars: [[1, 1], [2, 2], [1, 1]] }), hung(6.4, 1.2), hung(2.2, 4.1), hung(6.4, 4.1)], r: [hung(-4, 4.1)] } },
  ],
  things: [{ slab: [-2.6, -0.4, -1, 0.7], y: 0.4 }, { stack: [2.4, -4.6, 3.3, -3.9], y: 9.6 }, { stack: [8.35, -5, 8.95, -3.6], y: 9.4 }],
};
const houses = { gabled, towered, ranch, lodge, row };
export default houses;
