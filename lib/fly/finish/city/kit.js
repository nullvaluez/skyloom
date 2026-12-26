import { BLOCK_PIECES } from './blocks/pieces.js';

/**
 * What stands on roofs. Pure data for the worker that places the pieces
 * (worker/furnish.js) and for the layer that draws them (kit-layer.js).
 * r: metres it keeps free round it. far: metres to which it is drawn, until it is some two pixels wide on the owner's screen.
 */
export const PIECES = [
  { name: 'stairs', r: 2.3, far: 1700 }, // stair head
  { name: 'lift', r: 3.4, far: 2800 }, // lift room
  { name: 'tank', r: 2.6, far: 2800 }, // timber water tank on steel legs
  { name: 'panels', r: 2.6, far: 1900 }, // panel water tank
  { name: 'cistern', r: 1.5, far: 1000 }, // round plastic tanks
  { name: 'chiller', r: 3.9, far: 2200 },
  { name: 'cooler', r: 3.3, far: 2600 }, // cooling tower
  { name: 'handler', r: 2.6, far: 1800 }, // air handler
  { name: 'units', r: 1.7, far: 1100 }, // a row of condensers
  { name: 'vents', r: 1.1, far: 420 },
  { name: 'skylight', r: 1.7, far: 1200 },
  { name: 'solar', r: 4.2, far: 1800 },
  { name: 'mast', r: 1.2, far: 1700 },
  { name: 'dish', r: 1.1, far: 700 },
  { name: 'chimney', r: 0.8, far: 1500 },
  { name: 'dormer', r: 0.9, far: 900 },
  { name: 'helipad', r: 9.5, far: 5000 },
  { name: 'terrace', r: 3.6, far: 1200 },
  { name: 'garden', r: 4.4, far: 2000 },
  { name: 'crane', r: 4.5, far: 2400 }, // for the window cleaners
  ...BLOCK_PIECES,
];
export const PIECE = Object.fromEntries(PIECES.map((p, i) => [p.name, i]));
/** Bytes a piece in the bundle: x, y, z in 1/16 m and the building's run as Int16, then kind, turn / 256, size in 1/100, a number of its own, r, g, b, 0 as Uint8. */
export const KIT_BYTES = 16;
/** A tile's pieces are sorted by kind and by this many cells a side, so that far ones are skipped a cell at a time. */
export const KIT_CELLS = 8;
