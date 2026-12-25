/**
 * NATURE: the trees there are, and which of them grow where. Pure tables and
 * arithmetic for the worker that plants them, the main thread and the model
 * loader. The first sixteen keep the numbers of lib/fly/wild/forest-species.js.
 */
import { TREES } from './tree-forms.js';

// The same tree under another name: an oak or a young beech that keeps its dead leaves until spring.
const HELD = [['oak-held', 'oak'], ['beech-held', 'beech']].map(([name, model]) => ({ ...TREES.find((t) => t.name === model), name, model }));
export const FORMS = Object.freeze([
  ...TREES, ...HELD,
  // A patch of canopy for the far ring, set together from the trees above (trees.js).
  { name: 'stand-broad', r: 14, h: 25, low: 0.3 }, { name: 'stand-conifer', r: 11, h: 28, low: 0.1 }, { name: 'stand-tropic', r: 14, h: 32, low: 0.35 }, { name: 'stand-bare', r: 14, h: 24, low: 0.3 }, { name: 'stand-mixed', r: 13, h: 27, low: 0.2 },
]);
const at = Object.fromEntries(FORMS.map((f, i) => [f.name, i]));
export const TREE_FORMS = TREES.length + HELD.length, STAND = TREE_FORMS;
/** Whose pictures a form wears, among the forms that have their own. */
export const OWN = FORMS.filter((f) => !f.model), PICTURE_OF = Object.freeze(FORMS.map((f) => OWN.findIndex((o) => o.name === (f.model ?? f.name))));
export const F = at;
export const [OAK, MAPLE, BEECH, BIRCH, SPRUCE, FIR, PINE, CYPRESS, EMERGENT, RAIN, PALM, GUM, OAK_BARE, SNAG, SHRUB, SCRUB, POPLAR, PLANE, JUNIPER, ACACIA, STONE_PINE, BEECH_BARE, BIRCH_BARE, THICKET, THICKET_BARE, YOUNG, HEDGE, COW, LOG, OLIVE, BAOBAB, BAMBOO, SAGUARO, MANGROVE, DATE, CANE, OAK_HELD, BEECH_HELD, STAND_BROAD, STAND_CONIFER, STAND_TROPIC, STAND_BARE, STAND_MIXED] = FORMS.keys();

/** What a tree is without its leaves; itself where it keeps them. */
export const BARE_OF = Object.freeze(FORMS.map((_, i) => ({ [OAK]: OAK_BARE, [MAPLE]: BEECH_BARE, [BEECH]: BEECH_BARE, [BIRCH]: BIRCH_BARE, [POPLAR]: BIRCH_BARE, [PLANE]: OAK_BARE, [THICKET]: THICKET_BARE, [STAND_BROAD]: STAND_BARE })[i] ?? i));
/** 1 turns and falls, 2 turns and keeps half of its dead leaves. */
export const DECIDUOUS = Object.freeze(FORMS.map((_, i) => ([OAK, MAPLE, BEECH, BIRCH, POPLAR, PLANE, SHRUB, THICKET, STAND_BROAD, STAND_MIXED].includes(i) ? 1 : i === OAK_HELD || i === BEECH_HELD ? 2 : 0)));

/** Trees that stand without a leaf in winter, drawn as wood one sees through (bare-crowns.js). A snag stands among green ones too and stays with them. */
export const HAZE = Object.freeze([OAK_BARE, BEECH_BARE, BIRCH_BARE, THICKET_BARE, STAND_BARE]);
export const isBare = (i) => [OAK_BARE, BEECH_BARE, BIRCH_BARE, THICKET_BARE, SNAG, STAND_BARE].includes(i);
/** What a tree likes: [wet ground and ravines, slopes that face the pole]. Below 0: ridges, sun. */
export const LIKES = Object.freeze(FORMS.map((_, i) => ({ [OAK]: [-0.8, -0.5], [MAPLE]: [0.5, 0.3], [BEECH]: [0.5, 0.6], [BIRCH]: [0.1, 0.5], [POPLAR]: [1.1, 0], [PLANE]: [1.2, 0], [SPRUCE]: [0.5, 1], [FIR]: [0.7, 0.8], [PINE]: [-1.3, -0.8], [STONE_PINE]: [-0.6, -0.5], [JUNIPER]: [-1, -0.8], [RAIN]: [0.3, 0], [BAMBOO]: [0.9, 0], [OLIVE]: [-0.7, -0.6], [EMERGENT]: [0.4, 0], [GUM]: [0.4, 0] })[i] ?? [0, 0]));

const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * Relative weight of each form at a place; 140 m of height count as a degree of
 * latitude. altM is NaN while the terrain is unknown.
 * site: 0 closed woodland, 1 park, street or yard, 2 shrubland.
 */
export function formWeights(lat, lon, altM, site, arid, W) {
  W.fill(0);
  const alt = Number.isFinite(altM) ? Math.max(0, altM) : 200, a = Math.abs(lat), eff = a + alt / 140;
  const naWest = lon < -103 && lon > -170 && lat > 31, naEast = lon >= -103 && lon < -52 && lat > 24;
  const europe = lon > -12 && lon < 45 && lat > 35, asia = lon > 98 && lon < 150 && lat > 21, oz = lon > 110 && lon < 155 && lat < -10, africa = lon > -18 && lon < 52 && lat < 18 && lat > -35;
  const warm = 1 - ss(23, 30, a), coast = lon < -121 && lat > 40; // the wet American west
  let con = 0.85 * ss(47, 58, eff), pine = 0.35, birch = 0.1 + 0.4 * ss(52, 62, eff), poplar = 0.05;
  const dry = naWest && !coast ? 1 - ss(1300, 2100, alt + (a - 32) * 150) : 0;
  if (naWest) { con = coast ? 0.88 : (0.5 + 0.46 * ss(36, 43, eff)) * (1 - 0.8 * dry); pine = coast ? 0.1 : 0.62 - 0.42 * ss(42, 49, eff) + 0.3 * dry; birch = 0.05; poplar = 0.4; }
  else if (naEast) { con = 0.08 + 0.78 * ss(47, 53.5, eff) + 0.38 * (1 - ss(31, 36.5, a)); pine = a < 38 ? 0.92 : 0.35; poplar = 0.08 + 0.2 * ss(46, 50, eff); }
  else if (europe) { con = 0.16 + 0.62 * ss(280, 950, alt) + 0.42 * ss(56, 61, a); pine = a > 56 ? 0.45 : 0.16; }
  else if (asia) { con = 0.4 + 0.42 * ss(45, 54, eff); pine = 0.3; }
  else if (lat < -33) { con = lon > 160 ? 0.3 : 0.06; pine = 0.4; }
  const med = (europe || lon > -10 && lon < 40 && a > 29) && a < 45 && alt < 900;
  if (med) { con = Math.max(con, 0.3); pine = 0.8; }
  con = Math.min(0.95, con);
  if (site === 1) { con *= 0.35; birch *= 0.8; }
  const b = (1 - con) * (1 - warm), c = con * (1 - warm), leaf = b * (1 - birch - poplar);
  W[OAK] = leaf * (europe ? 0.42 : 0.36); W[MAPLE] = leaf * (naEast || asia ? 0.38 : 0.2); W[BEECH] = leaf * (europe ? 0.38 : 0.26); W[BIRCH] = b * birch; W[POPLAR] = b * poplar;
  if (site === 1) { const s = b * 0.55; W[OAK] *= 0.5; W[MAPLE] *= 0.6; W[BEECH] *= 0.35; W[PLANE] = s; }
  W[PINE] = c * pine; W[SPRUCE] = c * (1 - pine) * (coast ? 0.3 : 0.62); W[FIR] = c * (1 - pine) * (coast ? 0.7 : 0.38);
  W[EMERGENT] = warm * 0.12; W[RAIN] = warm * 0.76; W[PALM] = warm * (site === 1 ? 0.55 : 0.08);
  // The Sierra and the southern Rockies: pine and fir, hardly a spruce.
  if (naWest && !coast && a < 41) { const s = W[SPRUCE] * 0.85; W[SPRUCE] -= s; W[PINE] += s * 0.6; W[FIR] += s * 0.4; }
  if (med) { W[STONE_PINE] = W[PINE] * 0.7; W[PINE] *= 0.3; W[CYPRESS] = site === 1 ? 0.12 : 0.05; W[SHRUB] = 0.1; }
  if (africa && site !== 1) { const open = arid || site === 2 ? 1 : ss(5, 12, a); W[ACACIA] = warm * open * 1.2; W[RAIN] *= 1 - 0.7 * open; W[EMERGENT] *= 1 - open; }
  if (oz) { W.fill(0); const wet = 1 - ss(16, 20, a); W[GUM] = 0.82 * (1 - wet); W[RAIN] = wet * 0.7 + 0.05; W[EMERGENT] = wet * 0.1; W[ACACIA] = 0.1; W[SHRUB] = 0.08; if (site === 1) W[PALM] = 0.08; }
  if (dry > 0) { W[BEECH] *= 1 - dry; W[BIRCH] *= 1 - dry; W[MAPLE] *= 1 - dry; W[OAK] *= 1 - 0.4 * dry; W[POPLAR] *= 1 - 0.7 * dry; W[JUNIPER] += 0.5 * dry; W[SHRUB] += 0.3 * dry; W[SCRUB] += 0.15 * dry; }
  if (naWest && a < 39 && alt < 900 && site === 1) { W[PALM] += a < 36 ? 0.35 : 0.06; W[GUM] += 0.12; W[CYPRESS] += 0.06; }
  else if (site === 1 && a < 34 && !warm) W[PALM] += 0.18;
  // The woodlots of the old Northwest: no spruce or fir of their own, a red cedar here and there.
  if (naEast && a > 36.5 && a < 44.5 && lon < -80 && alt < 500 && !arid) { if (site === 0) { W[SPRUCE] *= 0.08; W[FIR] = 0; W[PINE] *= 0.35; W[JUNIPER] = 0.03; } else { W[SPRUCE] *= 1.5; W[FIR] *= 0.4; W[JUNIPER] = 0.035; } }
  if (site === 0 && !arid) W[SNAG] = 0.008 + 0.014 * con;
  if (arid || site === 2) { for (let i = 0; i < TREE_FORMS; i++) if (i !== SHRUB && i !== SCRUB && i !== ACACIA && i !== JUNIPER) W[i] *= site === 2 ? 0.1 : 0.35; W[SHRUB] += 0.6; W[SCRUB] += 0.9; }
  // Trees that tell where one is.
  if (med && lon < 40 && a < 44.5 && alt < 750) { let t = 0; for (let i = 0; i < TREE_FORMS; i++) t += W[i]; W[OLIVE] = t * (site === 0 ? 0.10 : 0.45); }
  if (lon > -115.2 && lon < -109.2 && lat > 27 && lat < 34.6 && alt < 1350 && site !== 1) { for (let i = 0; i < TREE_FORMS; i++) if (i !== SHRUB && i !== SCRUB) W[i] *= 0.15; W[SAGUARO] = 0.55; }
  if ((africa && a < 24 && !(lat > -12 && lon < 30 && lat < 6) || lon > 43 && lon < 50.5 && lat < -12 && lat > -25.6) && alt < 1300 && (arid || site === 2 || a > 7)) W[BAOBAB] = 0.10 * warm;
  if (asia && a < 33.5 && site !== 2 && !arid) W[BAMBOO] = (site === 1 ? 0.10 : 0.16) * (1 - ss(700, 1600, alt));
  if (a < 27.5 && site !== 1 && Number.isFinite(altM) && altM < 3.2 && altM > -1.5 && !(naWest)) { for (let i = 0; i < TREE_FORMS; i++) W[i] *= 0.12; W[MANGROVE] = 0.9; }
  return W;
}
const read = new Map();
/** A list of the atlas ('form*size~width:weight ...'): [form, weight, size, width] of each. */
export function mixOf(text) {
  if (!read.has(text)) read.set(text, text.trim().split(/\s+/).map((q) => { const [, name, size, width, weight] = /^([a-z-]+)(?:\*([\d.]+))?(?:~([\d.]+))?(?::([\d.]+))?$/.exec(q) ?? []; if (at[name] === undefined) throw new Error(`atlas trees: ${q}`); return [at[name], +(weight ?? 1), +(size ?? 1), +(width ?? 1)]; }));
  return read.get(text);
}
/** How much shorter and narrower trees grow toward the tree line. */
export const treelineScale = (lat, altM) => 1 - 0.42 * ss(54, 66, Math.abs(lat) + (Number.isFinite(altM) ? Math.max(0, altM) : 200) / 140);
