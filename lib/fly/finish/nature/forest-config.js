import { FOREST } from '../../wild/forest-config.js';

/**
 * The forest's tunables: those of WILD_FOREST, and what differs. `lod` are the
 * bands, in true metres from the eye, in which one level gives way to the next
 * and the last to the impostor: a leaf is a pixel wide at 80 m. In `castLod`
 * the shadows of the models give way to those of the impostors, and at `cast`
 * the trees stop throwing any: past it the floor of the wood is dark by itself
 * (ground-materials.js) and so are the crowns. `bare` is where a leafless tree
 * becomes a picture (bare-crowns.js), out of its second level: it has no third.
 */
export const CAST = [260, 400];
/** The single trees of a far town (plant.js) begin before the groves do, by these shares of `hand`: near by stand HOMES' garden trees, and those end sooner. */
export const LONE = [0.94, 0.768];
const TIERS = {
  // Every tree is drawn, at its own size, up to where stands take over: spread apart and made wider instead, firs turned into thimbles.
  // Trees hand over to stands over a long way, so that no front runs through a wood.
  ultra: { ...FOREST.ultra, dense: 2600, hand: [2000, 3400], lod: [[52, 72], [104, 132], [235, 305]], bare: [104, 146], castLod: [70, 100], cast: CAST },
  high: { ...FOREST.high, hand: [1400, 2400], lod: [[36, 52], [78, 102], [170, 225]], bare: [78, 108], castLod: [50, 75], cast: CAST },
};
export const forestTier = (preset) => TIERS[preset === 'ultra' ? 'ultra' : 'high'];
/** What the planting worker is told (plant.js). Shares of a lattice cell that holds a tree, by what the ground is. */
export const FOREST_CFG = {
  ...FOREST,
  worker: { ...FOREST.worker, nature: true, blocks: 8, jitter: 0.94, pTree: 0.98, pWood: 0.86, pPark: 0.13, pYard: 0.11, pShrub: 0.34, pBuilt: 0.022, pComm: 0.014, near: { spacingM: 7.4 }, far: { spacingM: 21.5 } },
};
