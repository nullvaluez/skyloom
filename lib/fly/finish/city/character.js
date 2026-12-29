import { frontsOf, isRaw } from './blocks/looks.js';
import { FAMILY, PAINTED, familiesOf, heightBand, tonesOf } from './families.js';

/**
 * What a building is made of: one answer for the detailed ring and the far
 * boxes, so a tower does not change as the ring reaches it. Pure, in workers.
 *
 * The mapped material speaks first, then the mapped colour, then the kind of
 * building, its height and its region. The sky adds blue to the coating.
 * Nothing over 150 m is guessed as brick.
 */
const srgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const linear = (s) => s.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
const paints = (...hex) => hex.map((h) => linear(srgb(h)));

// OpenMapTiles writes the building:material tag as one of these exact colours.
const MATERIAL = {
  '#bd8161': 'brick', '#5a81a0': 'glass', '#d3c2b0': 'concrete', '#b4a995': 'stone', '#b7b1a6': 'metal', '#dadbdb': 'plaster',
  '#d48741': 'wood', '#6a7880': 'block', '#9d8b75': 'mud', '#b3b0a9': 'timber',
};
// Towers the map says nothing about, in New York.
const TOWERS = paints('#d9d2c2', '#cbbfa8', '#e4dfd3', '#b9b3a8', '#c9a988', '#b0766a', '#a9b0b3', '#dccfae', '#9a5846', '#d3cec6');
// What stands between the brick of its streets: brownstone, limestone, painted fronts. A row was built and is painted alike.
const ROWS = paints('#6d5648', '#58463c', '#7b6656', '#66302a', '#ddd8ca', '#cdc0a4', '#dccda6', '#7f8d95', '#8d9a86', '#cbb080', '#a9563c', '#3f3a38');
const RED_BRICK = paints('#8f4a37', '#7d3f31', '#9a5b43', '#a8654a', '#b08463', '#6f3a30', '#96584a');
const STOCK_BRICK = paints('#b29c7a', '#a48d6c', '#9a5a44', '#8c4f3d', '#b8a27e'); // London
const PAINT = {
  stone: paints('#cdc3ad', '#c3b9a4', '#ded7c6', '#b8b0a2', '#d6c8ab', '#e6e1d5'),
  // The tallest stone fronts, each beside colours that differ from it: white, grey and rose granite, sand, brown.
  tower: paints('#e6e1d5', '#8f8b84', '#cdbfa2', '#a88673', '#dedad0', '#7c6a5e', '#c2b8a8', '#b7b9b6', '#e0d3b6', '#9a8f7c'),
  concrete: paints('#b9b4a8', '#c8c3b8', '#a9a69d', '#cfc8ba', '#bdb3a2'),
  metal: paints('#8f9391', '#a5a9a8', '#7d8486'),
  plaster: paints('#dcd9d0', '#e3dccb', '#d0cbc2', '#dccfb8'),
  wood: paints('#a87548', '#b98a5e', '#8c6446'),
  block: paints('#9aa1a2', '#a9aca9'), mud: paints('#b09a7c', '#a58c6c'), timber: paints('#b3a58e', '#a3957e'),
};
// Coatings are read as a hue: steel, blue, teal, sea green. The mirror adds the sky.
const BLUE = { coating: paints('#4c5f6f', '#43596f', '#47646a', '#4f6661', '#445e6c', '#546b76'), silver: paints('#8a9195', '#97a0a2') };
// FINISH_US: anodized surrounds, green and blue glass, warm low-emissivity coatings and dark spandrels.
const MIXED = { coating: paints('#43596f', '#456575', '#4a6864', '#678075', '#586763', '#627370'), silver: paints('#8a9195', '#97a0a2', '#8c8b83', '#888787') };
const WARM = paints('#856d57', '#897972', '#726158', '#716c5d');
const GRAPHITE = paints('#3a3b3c', '#484447', '#343e40', '#544c45');
const BRONZE = paints('#595044')[0];
const SMOKED = paints('#2f3f4a', '#2c4348', '#323c48', '#354643'); // "black" on the map is dark glass, and dark glass is blue or teal

const painted = new Map(); // the walls of a place, linear
const tones = (region) => { if (!painted.has(region)) painted.set(region, paints(...tonesOf(region))); return painted.get(region); };
/** A list of paints of a look (atlas/city-look.js), linear. */
export const paintsOf = (list) => { if (!painted.has(list)) painted.set(list, paints(...list)); return painted.get(list); };

const hash = (a, b) => {
  let h = Math.imul((a >>> 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((b >>> 0) + 0x632be5ab, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return ((h ^ (h >>> 12)) >>> 0) / 4294967296;
};
const pick = (list, r) => list[Math.min(list.length - 1, Math.floor(r * list.length))];
const luma = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

function coating(id, cell, height, towers) {
  if (Math.floor(hash(cell, 3) * 8) === Math.floor(hash(id, 5) * 8)) return BRONZE; // so rarely two in one block
  const r = hash(id, 7), of = towers ? MIXED : BLUE;
  if (towers && height >= 62 && r > .62) return pick(r > .82 ? GRAPHITE : WARM, hash(id, 9));
  return pick(r < .2 ? of.silver : of.coating, hash(id, 9));
}
/** Which kind of glass front: dark coatings stand between black steel, tall blue ones often behind fins, low ones in ribbons. */
function glassFamily(id, hM, rgb) {
  const r = hash(id, 59);
  if (rgb === BRONZE || SMOKED.includes(rgb) || GRAPHITE.includes(rgb)) return r < 0.6 ? FAMILY.intl_steel : FAMILY.curtain;
  if (WARM.includes(rgb)) return r < .45 ? FAMILY.ribbon : r < .8 ? FAMILY.intl_steel : FAMILY.curtain_fin;
  return hM < 40 && r < 0.35 ? FAMILY.ribbon : r > (hM > 90 ? 0.6 : 0.78) ? FAMILY.curtain_fin : FAMILY.curtain;
}
/**
 * A wall's paint in this building's own shade. Stone and render stand nearer to
 * white than the map's creams; brick, terracotta and pink keep all of their hue. least: what the pale ones keep.
 */
function shade(lin, id, least = 0.7) {
  const y = luma(lin), top = Math.max(...lin), sat = top > 0 ? (top - Math.min(...lin)) / top : 0;
  const t = Math.min(1, Math.max(0, (sat - 0.4) / 0.28)), keep = Math.min(least + (1 - least) * t * t * (3 - 2 * t), 0.76 / Math.max(sat, 0.01)); // no brick is as red as a signal
  // Red brick runs from orange to plum; stone, and a tan that would turn mustard, hardly change.
  const red = t * Math.min(1, Math.max(0, (0.62 - lin[1] / Math.max(lin[0], 1e-4)) / 0.2)), warm = 0.06 * (hash(id, 17) - 0.5), kiln = [0, red * 0.36 * (hash(id, 31) - 0.36), red * 0.32 * (hash(id, 37) - 0.64)];
  const value = Math.min(0.68, Math.max(0.07, y * (0.88 + 0.34 * hash(id, 13)))) / Math.max(1e-4, y);
  return lin.map((c, i) => Math.min(1, (y + (c - y) * keep) * value * (1 + warm * (1 - i) + kiln[i])));
}
/** Pure red and lime on the map are symbols, not paint. */
const calm = (rgb) => {
  const top = Math.max(...rgb), sat = top > 0 ? (top - Math.min(...rgb)) / top : 0, green = rgb[1] > rgb[0] + 0.03 && rgb[1] > rgb[2] - 0.08; // no wall's green is as deep as a leaf's: the pigment is dull
  const most = green ? 0.2 : sat > 0.75 ? 0.35 : 0.55, keep = sat > most ? most / sat : 1;
  const lin = linear(rgb), y = Math.max(0.02, luma(lin)), out = lin.map((c) => y + (c - y) * keep);
  // A red that leans to pink ("brown", "maroon") is a dark brick.
  return out[0] > 2 * out[1] && out[2] > 0.7 * out[1] ? [out[0], out[1] + 0.06 * (out[0] - out[1]), out[2] * 0.7] : out;
};

/** A mapped glass colour as a coating: its hue, never deeper than the coatings above. */
const tinted = (lin) => {
  const top = Math.max(...lin), low = Math.min(...lin) / top, t = Math.max(0, 0.42 - low) / (1 - low);
  return lin.map((c) => (c + (top - c) * t) * 0.62);
};

/**
 * tag      '#rrggbb' of the map, or null
 * hM       height of the whole structure, 0 when the map does not say
 * areaM2   footprint
 * kind     building-profiles.js family: 0 house .. 7 airport
 * wall     the region's own paint for an untagged wall of this kind, linear rgb
 * region   regionKey()
 * id, cell, quarter  stable numbers of the structure, of its 96 m block and of its part of town
 * apart    0..1 of the block: next to each other they are never nearly the same
 * look     what this city is built of, where it has a look of its own (blocks/looks.js)
 * Returns { family, rgb (linear), seed 0..255 }. The seed's low three bits say how busy the block is at night (material.js).
 */
/** Nobody is in at night in a house of this seed: cityHash4(vec2(seed, 43.)).x < .24 in material.js. */
const asleep = (seed) => { const f = (v) => v - Math.floor(v), x = f(seed * 0.1031), y = f(43 * 0.103), z = f(seed * 0.0973), w = f(43 * 0.1099), d = x * (w + 33.33) + y * (z + 33.33) + z * (x + 33.33) + w * (y + 33.33); return f((x + y + 2 * d) * (z + d)) < 0.26; };
export function characterOf({ tag, hM, areaM2, kind, wall, region, id, cell, quarter, apart = hash(cell, 67), look = null, towers = false }) {
  const busy = Math.min(7, Math.max(0, Math.floor((0.5 * hash(cell, 23) + 0.7 * hash(quarter, 29) - 0.1) * 8)));
  let nth = Math.floor(hash(id, 11) * 32); if (hM > 280) for (let k = 0; k < 32 && asleep(nth * 8 + busy); k++) nth = (nth + 1) % 32; // the tallest of a city are never dark
  const seed = nth * 8 + busy, r = hash(id, 1), tall = hM > 150, band = heightBand(hM);
  const families = (of) => frontsOf(look, of, band) ?? familiesOf(region, of, band), stone = (kindOf = 2) => pick(families(kindOf), r);
  const material = tag && MATERIAL[tag], silver = (towers ? MIXED : BLUE).silver, glass = (rgb) => ({ family: glassFamily(id, hM, rgb), rgb, seed });
  if (material === 'glass') return glass(coating(id, cell, hM, towers));
  if (material === 'brick') return { family: tall ? FAMILY.deco : pick(families(6), r), rgb: shade(pick(region === 'london' ? STOCK_BRICK : RED_BRICK, hash(id, 2)), id), seed };
  if (material === 'metal' && hM > 30) return { family: FAMILY.curtain, rgb: pick(silver, r), seed };
  if (material) return { family: stone(material === 'concrete' ? 3 : 2), rgb: shade(pick(PAINT[material], hash(id, 2)), id), seed };
  if (tag) {
    const c = srgb(tag), top = Math.max(...c), low = Math.min(...c), sat = top > 0 ? (top - low) / top : 0;
    const cool = c[2] > c[0] + 0.03 || (c[1] > c[0] + 0.03 && c[1] > c[2]);
    // On a tower a blue, a green or a black is its glass, not its paint.
    if (hM > 25 && top < 0.36 && sat < 0.4) return glass(pick(SMOKED, r));
    if (hM > 25 && cool && sat > 0.1) return glass(tinted(linear(c)));
    if (tall && cool && sat > 0.04) return glass(pick(silver, r)); // a pale cool one is aluminium and glass (262 Fifth Avenue)
    // A dark gold on a tower is bronze between its panes (270 Park Avenue), brown and never signal yellow.
    if (tall && top < 0.6 && sat > 0.4 && c[1] > 0.7 * c[0] && c[2] < 0.7 * c[1]) return glass(BRONZE);
    const warm = sat > 0.3 && c[0] > c[2] + 0.12;
    return { family: warm && !tall ? pick(families(6), r) : stone(sat < 0.1 && top < 0.85 ? 3 : 2), rgb: shade(calm(c), id), seed }; // a plain grey is concrete
  }
  const glazed = tall ? r < 0.78 : kind === 4 || (hM > 62 && r < (areaM2 > 1500 ? 0.4 : 0.2));
  if (glazed) return glass(coating(id, cell, hM, towers));
  if (tall) return { family: (apart * 2 + 0.4 * hash(id, 61)) % 1 < 0.55 ? FAMILY.deco : FAMILY.stone_80s, rgb: shade(pick(PAINT.tower, (apart + 0.15 * hash(id, 2)) % 1), id), seed };
  const own = region === 'manhattan' && hM >= 45 ? pick(TOWERS, hash(id, 19))
    : (region === 'manhattan' || region === 'brooklyn') && hM < 26 && areaM2 < 520 && hash(id, 41) < 0.42 ? pick(ROWS, hash(id, 43) < 0.55 ? hash(cell, 47) : hash(id, 53))
      : (PAINTED.has(region) || look?.walls) && kind !== 5 && kind !== 7 && hash(id, 71) < 0.86 ? pick(look?.walls ? paintsOf(look.walls) : tones(region), hash(id, 73)) : wall;
  const family = pick(families(kind), hash(id, 15)), brick = look?.brick && isRaw(family);
  return { family, rgb: shade(brick ? pick(paintsOf(look.brick), hash(id, 73)) : own, id, region === 'sanfrancisco' ? 1 : undefined), seed }; // its paint is what San Francisco is known for
}
