/**
 * What a corner of a house can be made of. A slot is a place in the house's
 * own list of 32 paints; the list says what stuff it is (KIND) and its colour,
 * so the same mesh takes other colours without being built again.
 */
export const SLOT = {
  wall: 0, second: 1, gable: 2, base: 3, trim: 4, roof: 5, cap: 6, gutter: 7, soffit: 8, metal: 9, door: 10, shutter: 11, garage: 12, frame: 13, glass: 14, floor: 15,
  foot: 16, ceiling: 17, wood: 18, dark: 19, lamp: 20, iron: 21, sill: 22, inner: 23, brass: 24, letter: 25, porch: 26, blind: 27, leaf: 28, leaf2: 29, mulch: 30, stack: 31, // stack: a chimney; its stuff takes no numbers of its own, the seed of the house stands there (paintsOf)
};
/** What stuff there is: how it is drawn (doorstep-glsl.js). From `shakes` on it is baked (art/finish/doorstep/stuff.py), layer LAYER[kind] of the texture pack. */
export const KIND = { paint: 0, siding: 1, boards: 2, metal: 3, glass: 4, lamp: 5, dark: 6, cap: 7, shakes: 8, ashlar: 9, ledge: 10, brick: 11, stucco: 12, shingle: 13, wood: 14, concrete: 15, leaf: 16, twig: 17 }; // twig: no slot is made of it; the cards of green.js ask for its pictures
export const LAYER = { [KIND.shakes]: 'shakes', [KIND.ashlar]: 'ashlar', [KIND.ledge]: 'ledge', [KIND.brick]: 'brick', [KIND.stucco]: 'stucco', [KIND.shingle]: 'shingle', [KIND.wood]: 'wood', [KIND.concrete]: 'concrete', [KIND.leaf]: 'leaf', [KIND.twig]: 'twig' };
/** Metres one picture of a stuff covers; the wall's own numbers repeat in it. */
export const SPAN = { shakes: 2, ashlar: 2, ledge: 2, brick: 1.624, stucco: 1.2, shingle: 2, wood: 1, concrete: 2, leaf: 0.8, twig: 1 };
const line = (v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
/** A paint as light, 0..1. */
export const linear = (rgb) => rgb.map(line);
/** Paints where a sheet names none, sRGB. */
export const PAINTS = {
  wall: ['siding', [196, 190, 176]], second: ['stucco', [190, 178, 160]], gable: ['shakes', [170, 160, 138]], base: ['ashlar', [128, 118, 108]], trim: ['paint', [232, 229, 220]], roof: ['shingle', [96, 90, 84]], cap: ['cap', [96, 90, 84]],
  gutter: ['paint', [226, 223, 214]], soffit: ['boards', [224, 221, 212]], metal: ['metal', [176, 178, 180]], door: ['paint', [96, 28, 26]], shutter: ['paint', [44, 46, 50]], garage: ['paint', [226, 222, 212]], frame: ['paint', [238, 237, 232]], glass: ['glass', [255, 255, 255]],
  floor: ['concrete', [168, 162, 152]], foot: ['concrete', [142, 138, 131]], ceiling: ['boards', [226, 224, 216]], wood: ['wood', [120, 84, 54]], dark: ['dark', [18, 18, 20]], lamp: ['lamp', [255, 214, 160]], iron: ['paint', [28, 27, 27]], sill: ['concrete', [186, 178, 162]],
  inner: ['stucco', [204, 192, 170]], brass: ['metal', [168, 142, 92]], letter: ['paint', [22, 22, 24]], porch: ['boards', [140, 142, 130]], blind: ['paint', [236, 234, 228]],
  leaf: ['leaf', [52, 66, 36]], leaf2: ['leaf', [96, 34, 28]], mulch: ['leaf', [70, 50, 38]], stack: ['brick', [128, 78, 62]],
};
