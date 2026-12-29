/**
 * The facade families and where each is used. Pure data, for the material and
 * for both workers. A family is two layers of the pack (public/finish/city/facades),
 * four bays wide and four storeys tall:
 *   shaft  typical A, typical B, typical C, belt / balcony / plant storey
 *   trim   ground storey, second storey, top storey with cornice, blank wall
 *
 * bay, storey   metres
 * glass         [mirror strength seen square on, light in and out through the pane, pane tilt in radians, then how much of the wall its own relief shades]
 * window        [bottom, top] of the glass as a share of the storey, panes a bay
 * belt          [mode, a, b, least storeys]. 1: storey a and storey n-b. 2: at the shares a and b of the height. +10: it may be the top storey too
 * use           0 nobody at night, 1 homes over shops, 2 offices over a lobby, 3 houses, 4 as 1 with lit signs on every floor
 */
export const FAMILIES = [
  { name: 'ny_masonry', bay: 3.2, storey: 3.6, glass: [0.10, 0.62, 0.025, 1], window: [0.24, 0.81, 1], belt: [11, 3, 4, 12], use: 1 },
  { name: 'curtain', bay: 3.0, storey: 4.0, glass: [0.30, 0.30, 0.013, 0.8], window: [0.14, 0.845, 2], belt: [2, 0.34, 0.67, 28], use: 2 },
  { name: 'deco', bay: 2.9, storey: 3.65, glass: [0.11, 0.62, 0.025, 1.1], window: [0.28, 1, 1], belt: [11, 4, 3, 14], use: 2 },
  { name: 'haussmann', bay: 2.55, storey: 3.25, glass: [0.09, 0.66, 0.025, 1.4], window: [0.10, 0.81, 1], belt: [1, 2, 2, 5], use: 1 },
  { name: 'house_us', bay: 3.6, storey: 2.9, glass: [0.08, 0.66, 0.02, 0.3], window: [0.28, 0.78, 1], belt: [1, 9, 9, 99], use: 3 },
  { name: 'tenement', bay: 2.7, storey: 3.2, glass: [0.09, 0.64, 0.025, 1.4], window: [0.24, 0.84, 1], belt: [1, 2, 9, 5], use: 1 },
  { name: 'precast_grid', bay: 3.2, storey: 3.7, glass: [0.13, 0.46, 0.012, 1.2], window: [0.26, 0.82, 2], belt: [1, 9, 2, 12], use: 2 },
  { name: 'shed', bay: 6.0, storey: 6.0, glass: [0.08, 0.5, 0.01, 0.7], window: [0.4, 0.8, 5], belt: [1, 9, 9, 99], use: 0 },
  { name: 'rowhouse_ny', bay: 2.6, storey: 3.4, glass: [0.09, 0.64, 0.025, 1.3], window: [0.18, 0.75, 1], belt: [1, 2, 9, 5], use: 3 },
  { name: 'postwar', bay: 3.4, storey: 2.9, glass: [0.10, 0.60, 0.012, 1.5], window: [0.34, 0.83, 2], belt: [2, 0.4, 0.8, 9], use: 1 },
  { name: 'slab_brick', bay: 3.3, storey: 2.8, glass: [0.09, 0.62, 0.02, 0.6], window: [0.33, 0.84, 2], belt: [1, 3, 9, 8], use: 3 },
  { name: 'stone_80s', bay: 3.0, storey: 3.9, glass: [0.16, 0.40, 0.01, 0.8], window: [0.24, 0.78, 2], belt: [1, 9, 2, 14], use: 2 },
  { name: 'intl_steel', bay: 2.9, storey: 3.8, glass: [0.24, 0.36, 0.010, 0.7], window: [0.25, 1, 2], belt: [2, 0.33, 0.66, 24], use: 2 },
  { name: 'curtain_fin', bay: 3.0, storey: 4.1, glass: [0.29, 0.30, 0.012, 1.3], window: [0.2, 1, 3], belt: [2, 0.3, 0.62, 26], use: 2 },
  { name: 'ribbon', bay: 6.0, storey: 3.8, glass: [0.17, 0.42, 0.012, 0.7], window: [0.27, 0.79, 8], belt: [1, 9, 2, 10], use: 2 },
  { name: 'warehouse', bay: 5.0, storey: 4.6, glass: [0.08, 0.60, 0.02, 0.8], window: [0.24, 0.88, 5], belt: [1, 9, 9, 99], use: 1 },
  { name: 'jp_tile', bay: 3.0, storey: 3.0, glass: [0.09, 0.66, 0.012, 2.4], window: [0.04, 0.82, 2], belt: [1, 9, 9, 99], use: 1 },
  { name: 'jp_lowrise', bay: 3.2, storey: 3.1, glass: [0.10, 0.60, 0.015, 0.8], window: [0.26, 0.78, 2], belt: [1, 9, 9, 99], use: 4 },
  { name: 'london_stock', bay: 2.7, storey: 3.2, glass: [0.09, 0.64, 0.025, 1], window: [0.24, 0.79, 1], belt: [1, 9, 9, 99], use: 3 },
  { name: 'med_render', bay: 3.0, storey: 3.1, glass: [0.09, 0.64, 0.02, 0.9], window: [0.2, 0.79, 1], belt: [1, 2, 9, 4], use: 1 },
  { name: 'latam_tower', bay: 3.6, storey: 2.9, glass: [0.10, 0.60, 0.012, 2.6], window: [0.04, 0.88, 2], belt: [1, 9, 9, 99], use: 1 },
  { name: 'hk_tower', bay: 2.9, storey: 2.8, glass: [0.10, 0.62, 0.012, 1.2], window: [0.26, 0.79, 2], belt: [1, 9, 9, 99], use: 1 },
  { name: 'gulf', bay: 3.3, storey: 3.4, glass: [0.09, 0.60, 0.012, 1], window: [0.17, 0.8, 1], belt: [1, 9, 2, 6], use: 1 },
  // Not a house: what climbs a tall wall without windows, one kind a bay: stair windows, a steel stair, ducts, drains (worker/near.js). It has no trim.
  { name: 'service', bay: 3.0, storey: 3.2, glass: [0.09, 0.50, 0.02, 1], window: [0.2, 0.8, 1], belt: [1, 9, 9, 99], use: 1 },
  // Whole parts of the world (blocks/): raw brick in a concrete frame, Soviet panels, Chinese flats, the Eixample.
  { name: 'raw_brick', bay: 3.4, storey: 2.9, glass: [0.08, 0.5, 0.02, 1.2], window: [0.36, 0.76, 2], belt: [1, 9, 9, 99], use: 1 },
  { name: 'panel', bay: 3.2, storey: 2.7, glass: [0.10, 0.62, 0.015, 1.6], window: [0.31, 0.85, 2], belt: [1, 9, 9, 99], use: 3 },
  { name: 'flat_cn', bay: 3.3, storey: 2.9, glass: [0.11, 0.6, 0.015, 1.6], window: [0.3, 0.8, 2], belt: [1, 9, 9, 99], use: 1 },
  { name: 'eixample', bay: 2.8, storey: 3.7, glass: [0.09, 0.62, 0.02, 1.4], window: [0.05, 0.77, 2], belt: [1, 2, 9, 5], use: 1 },
];
/** What a surface is, byte 1 of the attribute aCity: one of 0 to 6, plus the marks that hold. */
export const KIND = {
  roof: 0, wall: 1, slope: 2, plant: 3, parapet: 4, trim: 5, sign: 6, // slope: a pitched roof. plant: louvres on glass towers, else plain wall. trim: a cornice standing out from the wall. sign: signs.js
  blank: 16, // no openings
  street: 32, // stands on the pavement: shops or a lobby at its foot
  plain: 64, // no cornice and no lit crown at its top: a court, or a tier with another tier on it
  mansard: 128, // a far box whose top is a steep slate roof
};
/** The pack layers of these families. */
export const sheetsOf = (ids) => ids.flatMap((i) => (FAMILIES[i].name === 'service' ? ['service-shaft'] : [`${FAMILIES[i].name}-shaft`, `${FAMILIES[i].name}-trim`]));
export const ROOFS = ['roof_gravel', 'roof_membrane', 'roof_metal', 'roof_shingle', 'roof_tile', 'roof_pavers'];
export const FAMILY = Object.fromEntries(FAMILIES.map((f, i) => [f.name, i]));

// What each kind of building wears, by height: to 22 m | to 62 m | above. A name given twice is twice as likely.
// Kinds in order (building-profiles.js): house, apartment, masonry, concrete, glass, industrial, attached, airport.
const OFFICES = 'ribbon curtain curtain | curtain curtain_fin ribbon | curtain curtain curtain_fin', PLANT = 'shed warehouse | precast_grid warehouse | precast_grid', HANGAR = 'shed | precast_grid | curtain';
const NEW_YORK = [
  'rowhouse_ny rowhouse_ny tenement house_us | tenement rowhouse_ny | ny_masonry', 'tenement tenement rowhouse_ny ny_masonry | ny_masonry tenement postwar slab_brick | ny_masonry postwar postwar deco',
  'ny_masonry warehouse tenement ny_masonry | ny_masonry ny_masonry warehouse deco | deco deco ny_masonry stone_80s', 'precast_grid ny_masonry ribbon | precast_grid deco ribbon stone_80s | precast_grid stone_80s intl_steel curtain_fin',
  'curtain ribbon | curtain ribbon curtain_fin intl_steel | curtain curtain curtain_fin intl_steel', 'shed warehouse | warehouse ny_masonry | precast_grid', 'rowhouse_ny rowhouse_ny tenement tenement | rowhouse_ny tenement | ny_masonry', HANGAR,
];
const AMERICA = [
  'house_us | tenement | ny_masonry', 'house_us tenement postwar slab_brick | slab_brick postwar ny_masonry precast_grid | postwar precast_grid', 'ny_masonry tenement warehouse | ny_masonry deco warehouse | deco stone_80s',
  'precast_grid ribbon | precast_grid ribbon stone_80s curtain | precast_grid curtain stone_80s curtain_fin', OFFICES, PLANT, 'tenement house_us rowhouse_ny | ny_masonry tenement | ny_masonry', HANGAR,
];
// Rows of painted wooden houses, stucco in the Marina and the Sunset, brick and stone downtown.
const SAN_FRANCISCO = [
  'house_us rowhouse_ny med_render house_us | med_render rowhouse_ny | ny_masonry', 'med_render rowhouse_ny house_us tenement | ny_masonry med_render postwar | postwar precast_grid', 'ny_masonry med_render warehouse | ny_masonry deco warehouse | deco stone_80s',
  'precast_grid ribbon warehouse | precast_grid ribbon stone_80s curtain | precast_grid curtain stone_80s curtain_fin', OFFICES, PLANT, 'rowhouse_ny house_us med_render | med_render rowhouse_ny | ny_masonry', HANGAR,
];
const PARIS = [
  'haussmann | haussmann | precast_grid', 'haussmann | haussmann haussmann haussmann postwar | postwar precast_grid', 'haussmann | haussmann | deco', 'haussmann precast_grid ribbon | haussmann precast_grid ribbon | curtain precast_grid',
  OFFICES, 'haussmann shed warehouse | precast_grid haussmann | precast_grid', 'haussmann | haussmann | precast_grid', HANGAR,
];
const EUROPE = [
  'med_render med_render london_stock | med_render haussmann | postwar', 'med_render med_render haussmann | med_render haussmann postwar | postwar precast_grid', 'med_render haussmann | haussmann med_render | deco stone_80s', 'precast_grid ribbon | precast_grid ribbon curtain | precast_grid curtain',
  OFFICES, PLANT, 'med_render haussmann | haussmann med_render | postwar', HANGAR,
];
const MEDITERRANEAN = [
  'med_render | med_render | postwar', 'med_render | med_render med_render postwar | postwar latam_tower', 'med_render med_render haussmann | haussmann med_render | deco', 'precast_grid ribbon | precast_grid ribbon curtain | precast_grid curtain',
  OFFICES, PLANT, 'med_render | med_render | postwar', HANGAR,
];
const LONDON = [
  'london_stock | london_stock | slab_brick', 'london_stock london_stock tenement | slab_brick london_stock postwar | slab_brick postwar', 'london_stock ny_masonry warehouse | ny_masonry haussmann deco | deco stone_80s', 'precast_grid ribbon | precast_grid deco stone_80s curtain | curtain precast_grid stone_80s',
  OFFICES, PLANT, 'london_stock | london_stock | slab_brick', HANGAR,
];
const JAPAN = [
  'house_us jp_lowrise jp_tile | jp_tile | jp_tile', 'jp_tile jp_tile jp_lowrise | jp_tile | jp_tile postwar', 'jp_lowrise jp_lowrise jp_tile | jp_lowrise jp_tile precast_grid | stone_80s precast_grid', 'jp_lowrise precast_grid ribbon | precast_grid ribbon jp_tile stone_80s | curtain precast_grid stone_80s',
  OFFICES, PLANT, 'jp_lowrise jp_tile | jp_tile | jp_tile', HANGAR,
];
const HONGKONG = [
  'jp_tile hk_tower | hk_tower | hk_tower', 'hk_tower | hk_tower | hk_tower hk_tower hk_tower postwar', 'hk_tower jp_lowrise | hk_tower jp_lowrise | hk_tower', 'hk_tower precast_grid | precast_grid ribbon hk_tower | curtain precast_grid stone_80s',
  OFFICES, PLANT, 'hk_tower jp_lowrise | hk_tower | hk_tower', HANGAR,
];
const EAST_ASIA = [
  'jp_tile house_us | jp_tile hk_tower | hk_tower', 'jp_tile hk_tower | postwar hk_tower jp_tile | hk_tower postwar', 'jp_lowrise jp_tile | jp_tile precast_grid | precast_grid stone_80s', 'precast_grid jp_tile ribbon | precast_grid ribbon curtain | curtain precast_grid stone_80s',
  OFFICES, PLANT, 'jp_lowrise jp_tile | jp_tile hk_tower | hk_tower', HANGAR,
];
const SOUTH = [
  'med_render med_render house_us | latam_tower | latam_tower', 'med_render latam_tower | latam_tower latam_tower postwar | latam_tower latam_tower latam_tower postwar', 'med_render precast_grid | latam_tower med_render precast_grid | latam_tower precast_grid', 'precast_grid ribbon | precast_grid ribbon latam_tower | curtain precast_grid latam_tower',
  OFFICES, PLANT, 'med_render | latam_tower | latam_tower', HANGAR,
];
const ARID = [
  'gulf | gulf | gulf', 'gulf gulf med_render | gulf postwar | gulf curtain_fin postwar', 'gulf | gulf precast_grid | gulf stone_80s', 'precast_grid gulf ribbon | precast_grid ribbon gulf | curtain curtain_fin precast_grid',
  'curtain ribbon | curtain curtain_fin | curtain curtain_fin', PLANT, 'gulf | gulf | gulf', HANGAR,
];
const REGIONS = {
  manhattan: NEW_YORK, brooklyn: NEW_YORK, temperate: AMERICA, southwest: AMERICA, pacific: AMERICA, sanfrancisco: SAN_FRANCISCO, oceania: AMERICA,
  paris: PARIS, parisSuburb: EUROPE, europe: EUROPE, mediterranean: MEDITERRANEAN, london: LONDON,
  japan: JAPAN, hongkong: HONGKONG, 'east-asia': EAST_ASIA, latam: SOUTH, tropical: SOUTH, africa: SOUTH, arid: ARID,
};
const parsed = new Map();
function draws(region) {
  const rows = REGIONS[region] ?? AMERICA;
  if (!parsed.has(rows)) parsed.set(rows, rows.map((row) => row.split('|').map((band) => band.trim().split(/\s+/).map((name) => FAMILY[name]))));
  return parsed.get(rows);
}
/** The families a kind of building draws from. `band` 0, 1, 2 = to 22, to 62 and over 62 m. */
export const familiesOf = (region, kind, band) => draws(region)[kind][band];
/** Every family a region can show: those it draws from, and those character.js reaches for by itself. */
export const familiesIn = (region) => [...new Set([...draws(region).flat(2), ...['deco', 'stone_80s', 'curtain', 'curtain_fin', 'intl_steel', 'ribbon', 'service'].map((n) => FAMILY[n])])];
export const heightBand = (hM) => (hM < 22 ? 0 : hM < 62 ? 1 : 2);

// Walls of a place in eight paints for the surveyed horizon, which knows a building's height, not its colour. Places of PAINTED also paint their mapped houses from their whole list.
const TONES = {
  newyork: ['#8f4a37', '#9a5b43', '#c9bea8', '#b08463', '#d9d2c2', '#7d4a3a', '#b9b3a8', '#dccfae'],
  america: ['#d8d4c8', '#c6bba4', '#b8a58c', '#a98471', '#cfcabd', '#e0dccf', '#a9aca9', '#9a5f4a'],
  // Painted wood: cream and white, then every colour there is, none of them loud. The first eight are the horizon's.
  sanfrancisco: ['#ece6d8', '#8fb0c4', '#e3c988', '#b9c9ae', '#d99c86', '#e6dcc4', '#7d8fa6', '#c9b8c9', '#6f9a94', '#f1ebdf', '#c4705a', '#a9c2cf', '#d9b45e', '#93ab8b', '#eac3b2', '#5f7488', '#dfd3b8', '#a45a4a', '#cfe0dc', '#8a7a96', '#e9d7a4', '#4f6e6a', '#f4efe6', '#b98a6a'],
  paris: ['#d8ccb2', '#cfc1a4', '#e1d6c0', '#dacfb7', '#c9bc9f', '#e4dccb', '#c7bfae', '#cdc9be'],
  london: ['#b29c7a', '#a48d6c', '#9a5a44', '#e3dfd3', '#8c4f3d', '#c9c1ae', '#b8a27e', '#d2c9b3'],
  europe: ['#d9cdb8', '#e3dccb', '#c9a98c', '#b5795f', '#d2c2a5', '#ddd6c6', '#bfb5a4', '#c98f6d'],
  japan: ['#e4e1d9', '#d8d2c6', '#cbb598', '#8f6a52', '#b9a68c', '#9da09f', '#efeae0', '#a8684c', '#6b5446', '#c2c6c6', '#d9bfb0', '#8b7f72'],
  hongkong: ['#d9b3a6', '#e2d6bc', '#b9c9b4', '#dedcd4', '#cdb99c', '#b8c6cf', '#9a6a58', '#e6ddd0', '#cfa56f', '#b5b3ad', '#a9b8a2', '#c79a86'],
  asia: ['#e2ddd2', '#cfc6b6', '#b98a70', '#a9aeb0', '#d8c3a0', '#e8e4da', '#9c6f5c', '#c7cdca', '#c9b79b', '#b7a69a'],
  south: ['#ece6d8', '#e3d2ae', '#d9a878', '#c7b08c', '#f0ebe0', '#c98466', '#dcd6c8', '#b9c8c9', '#d8bfae', '#a7785a', '#8f705c', '#c3a9a0'],
  mediterranean: ['#e0b888', '#efe0c2', '#d9a070', '#e8cfa2', '#d9cdb4', '#c98a62', '#e5c08a', '#d8b59a', '#c77b5a', '#b96f52'],
  arid: ['#e2cfa9', '#ecdfc4', '#d8c096', '#f0e8d6', '#c9ae82', '#e6d8bd', '#cbb497', '#b99a74'],
};
export const PAINTED = new Set(['sanfrancisco', 'japan', 'hongkong', 'east-asia', 'latam', 'tropical', 'africa', 'arid', 'mediterranean']);
const PLACE = {
  manhattan: 'newyork', brooklyn: 'newyork', sanfrancisco: 'sanfrancisco', paris: 'paris', london: 'london', parisSuburb: 'europe', europe: 'europe', mediterranean: 'mediterranean',
  japan: 'japan', hongkong: 'hongkong', 'east-asia': 'asia', latam: 'south', tropical: 'south', africa: 'south', arid: 'arid',
};
export const tonesOf = (region) => TONES[PLACE[region] ?? 'america'];

// Roofs of a place: pitched homes, dark flat, light flat, red. Indices into ROOFS.
const [GRAVEL, MEMBRANE, ZINC, SHINGLE, TILE, PAVERS] = ROOFS.keys();
export const ROOF_SETS = [
  [SHINGLE, GRAVEL, MEMBRANE, TILE], [ZINC, ZINC, ZINC, TILE], [TILE, GRAVEL, MEMBRANE, TILE], [ZINC, GRAVEL, MEMBRANE, TILE], [PAVERS, PAVERS, MEMBRANE, TILE],
  [TILE, TILE, TILE, TILE], [SHINGLE, SHINGLE, SHINGLE, SHINGLE], [ZINC, ZINC, ZINC, ZINC], // folded roofs (blocks/index.js)
];
/** Which set a region builds with. Every building carries its own, so a town keeps its roofs when the player leaves it. */
export const roofSetOf = (region) => ({ paris: 1, europe: 2, mediterranean: 2, south: 2, asia: 3, japan: 3, hongkong: 3, arid: 4 })[PLACE[region]] ?? 0;

const frac = (x) => x - Math.floor(x);
/** This building's own bay and storey in metres. material.js does the same sum for the far boxes. */
export const bayOf = (family, seed) => [FAMILIES[family].bay * (0.88 + 0.32 * frac(seed * 0.618034)), FAMILIES[family].storey * (0.92 + 0.22 * frac(seed * 0.7548777))];

/**
 * How a family is built. lip: metres its parapet stands over the roof. party: the
 * walls above a lower neighbour are plain brick, the rear has no cornice. steps:
 * tall ones step back towards the top, where the others carry a screened plant room.
 * cornice: metres it stands out over the street, and its height.
 */
export const FORMS = {
  ny_masonry: { lip: 1.0, party: true, steps: true, cornice: [0.6, 0.55] }, curtain: { lip: 1.3 }, deco: { lip: 1.1, steps: true, cornice: [0.25, 0.4] }, haussmann: { lip: 0.35, party: true, cornice: [0.55, 0.4] },
  house_us: { lip: 0.3, party: true }, tenement: { lip: 0.8, party: true, cornice: [0.75, 0.75] }, precast_grid: { lip: 1.1 }, shed: { lip: 0.6, party: true },
  rowhouse_ny: { lip: 0.6, party: true, cornice: [0.85, 0.8] }, postwar: { lip: 1.0, party: true }, slab_brick: { lip: 0.9, party: true }, stone_80s: { lip: 1.2, steps: true, cornice: [0.3, 0.45] }, intl_steel: { lip: 1.2 }, curtain_fin: { lip: 1.4 },
  ribbon: { lip: 1.0 }, warehouse: { lip: 1.0, party: true, cornice: [0.2, 0.35] }, jp_tile: { lip: 1.1, party: true }, jp_lowrise: { lip: 1.1, party: true }, london_stock: { lip: 0.8, party: true, cornice: [0.3, 0.35] },
  med_render: { lip: 0.6, party: true, cornice: [0.4, 0.4] }, latam_tower: { lip: 1.2, party: true }, hk_tower: { lip: 1.1, party: true }, gulf: { lip: 0.9, party: true },
  raw_brick: { lip: 0.5, party: true }, panel: { lip: 0.55 }, flat_cn: { lip: 0.9, party: true }, eixample: { lip: 1.1, party: true, cornice: [0.5, 0.45] },
};
/**
 * What a single mapped body does at its top, inside its mapped height: [{ inset (metres
 * from the outline), from (height where it begins), plant }], lowest first. Both rings ask here.
 */
export function crownOf(family, seed, hM, narrowM, towers = false) {
  if (hM < 34 || narrowM < 15) return [];
  const [, storey] = bayOf(family, seed);
  // FINISH_US: a flat cap, screened plant or recessed occupied floors. Reuse the single
  // top tier and stay inside the 26 m shoulder used by the neighbour test.
  if (towers && hM >= 80 && (family === FAMILY.curtain || family === FAMILY.curtain_fin || family === FAMILY.intl_steel || family === FAMILY.ribbon)) {
    const profile = (seed >> 3) % 8; // the low bits describe the block's lights
    if (profile === 0) return [];
    const plant = profile <= 3;
    const depth = plant ? 3.5 + profile : 1.6 + .78 * (profile - 4);
    const height = plant ? 4.5 + profile * 1.35 : Math.min(25, storey * (profile - 2));
    return [{ inset: Math.min(depth, narrowM * .21), from: hM - height, plant }];
  }
  if (!FORMS[FAMILIES[family].name].steps || hM <= 45) return [{ inset: Math.min(6.5, narrowM * 0.2), from: hM - (hM > 90 ? 8 : 4.6), plant: true }];
  const top = narrowM > 21 ? storey * 2 : 0, steps = [{ inset: Math.min(3.2, narrowM * 0.13), from: hM - top - storey * (2 + (seed % 3)), plant: false }];
  if (top) steps.push({ inset: Math.min(6.4, narrowM * 0.26), from: hM - top, plant: false });
  return steps;
}
const OLD_WORLD = new Set(['paris', 'parisSuburb', 'london', 'europe', 'mediterranean']);
const PITCHED = { manhattan: 0, brooklyn: 0.45, sanfrancisco: 0.32, japan: 0.55, hongkong: 0, arid: 0, latam: 0.5, africa: 0.6, tropical: 0.6, 'east-asia': 0.35 }; // share of houses under a pitched roof, elsewhere nearly all
/** flat | gable | hip | low (a shed's) | mansard. kind: building-profiles.js family, 0 house and 6 attached. */
export function roofFormOf(region, name, kind, hM, areaM2, narrowM, seed) {
  const r = frac(seed * 0.4142136), home = kind === 0 || kind === 6 || name === 'house_us';
  if (name === 'haussmann' && region === 'paris') return hM > 11 && hM < 36 && r < 0.88 ? 'mansard' : 'flat';
  if (name === 'shed') return areaM2 < 4500 && narrowM < 42 && hM < 18 && r < 0.55 ? 'low' : 'flat';
  if (OLD_WORLD.has(region) && (home || name === 'tenement' || name === 'haussmann' || name === 'med_render' || name === 'london_stock') && hM < 24 && areaM2 < 1100) return r < 0.1 ? 'flat' : r < 0.78 ? 'gable' : 'hip';
  if (home && hM > 3.4 && hM < 13.5 && areaM2 < 900 && r < (PITCHED[region] ?? 0.94)) return seed % 5 < 3 ? 'gable' : 'hip';
  return 'flat';
}
