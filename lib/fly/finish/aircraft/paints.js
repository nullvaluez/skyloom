import { US_PAINTS, US_STYLES } from './us-paints.js';

/** The patterns paint-glsl.js can draw; 0 to 3 are the older ones of hero-material.js. */
export const DRAWN = {
  bands: 4, dazzle: 5, sunburst: 6, stars: 7, checker: 8, scales: 9, koi: 10, tiger: 11, aurora: 12, heat: 13,
  moth: 14, lacquer: 15, bolt: 16, wasp: 17, linen: 18, dragonfly: 19, jetset: 20, targets: 21, belly: 22,
  ...US_STYLES,
};

/**
 * The paints to be won: two for every aircraft, one that honours how such aircraft once looked and one that is bold.
 * All are our own; they copy no unit, no airline, no maker. A design is a handful of numbers, drawn by the shader.
 *
 *   PAINTS[aircraftId] -> [{ id, name, note, kind: 'heritage' | 'bold', swatches: [#, #, #], won: { medal, count }, ... }]
 *
 * won: this many Lines flown for this medal or a better one, in any aircraft. GAME counts, SCREENS shows, `paintById`
 * is what the hull asks for. The rest of a row is for hero-material.js: pattern, a fourth colour, `fit` (what the four
 * numbers mean stands beside each pattern in paint-glsl.js), `metal` = share of bare metal, `cover` = 1 where the
 * design runs over fins, edges and tips too.
 */
const row = (id, name, note, kind, won, [hull, trim, accent, more = accent], drawn = {}) =>
  Object.freeze({ id, name, note, kind, won: { medal: won[0], count: won[1] }, swatches: drawn.shows ?? [hull, trim, accent], hull, trim, accent, more, pattern: 0, fit: [0, 0, 0, 0], metal: 0, cover: 0, ...drawn });
const old = (id, count, name, note, colours, drawn) => row(id, name, note, 'heritage', ['bronze', count], colours, drawn);
const bold = (id, won, name, note, colours, drawn) => row(id, name, note, 'bold', won, colours, { cover: 1, ...drawn });

export const PAINTS = Object.freeze({
  bane: [
    row('moon-metal', 'Moon Metal', 'Brushed aluminum with charcoal edges', 'heritage', ['silver', 3], ['#bfc9d1', '#26333b', '#f6ad63'], { metal: .74 }),
    bold('solar-wind', ['silver', 10], 'Solar Wind', 'A polar sky over an ink blue wing', ['#10263d', '#267878', '#aafacf', '#5580d0'], { pattern: DRAWN.aurora, fit: [-13, 26, 1.2, 4.7] }),
  ],
  shrike: [
    row('chase-camera', 'Chase Camera', 'A silver test aircraft with orange high-visibility tips', 'heritage', ['silver', 5], ['#c0c5c4', '#e35019', '#282933'], { metal: .59 }),
    bold('crosswind', ['silver', 11], 'Crosswind', 'An angular break in black, ivory and red', ['#e4dfd1', '#172132', '#b4282d'], { pattern: DRAWN.dazzle, fit: [2.2, 0, 0, 0] }),
  ],
  fighter: [
    old('century', 1, 'Century', 'Bare metal and arctic red, the way interceptors stood alert in the fifties', ['#c6cacc', '#c2341d', '#f1ede2'], { metal: 0.8 }),
    bold('nightfall', ['gold', 1], 'Nightfall', 'Midnight lacquer with a sky in it; the stars flash as you turn', ['#1b2c63', '#050816', '#6d4591', '#a9c8ff'], { pattern: DRAWN.stars, fit: [-10, 20, 1, 0], shows: ['#050816', '#1b2c63', '#6d4591'] }),
  ],
  f35: [
    old('monsoon', 2, 'Monsoon', 'Two greens and a tan over a pale belly, brushed on in the jungle heat', ['#a3895c', '#46563a', '#2c3829', '#c4c8c2'], { pattern: DRAWN.belly, fit: [3.1, 0, 0, 0], cover: 0.9 }),
    bold('razzle', ['gold', 5], 'Razzle', 'Dazzle paint: nobody can say which way it is going', ['#ece9e0', '#14161a', '#d43d25'], { pattern: DRAWN.dazzle, fit: [2.6, 0, 0, 0] }),
  ],
  'warbird-prop': [
    old('june-morning', 3, 'June Morning', 'Black and white bands, laid on by hand in one night in June 1944', ['#c2c6c8', '#25281f', '#a92a20', '#ebe7da'], { pattern: DRAWN.bands, fit: [0.457, 2.02, 1.52, 0.8], metal: 0.75 }),
    bold('barnstormer', ['gold', 2], 'Barnstormer', 'The rising sun of every county fair', ['#f3e5c0', '#21365f', '#c1291b', '#f0a51c'], { pattern: DRAWN.sunburst, fit: [15, -4.1, 0.95, 0], cover: 0.6 }),
  ],
  military: [
    old('sparring-partner', 4, 'Sparring Partner', 'The colours of the other side, worn to teach', ['#a5b6bd', '#3f566b', '#c4ae86'], { pattern: 2, cover: 0 }),
    bold('tiger', ['gold', 8], 'Tiger', 'It has been a tradition since somebody first dared', ['#df8420', '#15110d', '#f3ead8', '#f2e8d2'], { pattern: DRAWN.tiger, fit: [1.25, 0.30, 0.50, 0] }),
  ],
  airliner: [
    old('golden-route', 5, 'Golden Route', 'Polished belly, navy and gold: long distance as it was in 1959', ['#f4f1e8', '#1b3458', '#d6a03e', '#bfc3c6'], { pattern: DRAWN.jetset, fit: [0.35, 9.5, 14, 28] }),
    bold('koi', ['gold', 4], 'Koi', 'A white carp with vermilion on its back, 57 metres long', ['#f4f0e6', '#23262c', '#df3d1b'], { pattern: DRAWN.koi, fit: [1.7, -28, 57, 1] }),
  ],
  cargo: [
    old('orange-crate', 6, 'Orange Crate', 'Brown, orange and gold from 1974', ['#f2ecdd', '#6f341a', '#df741c', '#babec1'], { pattern: DRAWN.jetset, fit: [0.2, 12, 14, 34] }),
    bold('deep-sea', ['gold', 7], 'Deep Sea', 'Scales from the foam at its bow to the dark at its tail', ['#1f6d90', '#0a2445', '#58b9b4', '#eef4ec'], { pattern: DRAWN.scales, fit: [2.3, -35, 70, 0.9] }),
  ],
  concorde: [
    old('first-flight', 7, 'First Flight', 'White, orange edges and marks for the cameras of a test flight', ['#f3f3ee', '#e2521d', '#1c1f24', '#f7f4ea'], { pattern: DRAWN.targets, fit: [0.5, -0.8, -15, 9.5] }),
    bold('mach-two', ['gold', 3], 'Mach Two', 'As hot as its skin gets: yellow at the nose, blue where it is only warm', ['#ffd25a', '#1c2467', '#ee531e', '#9a1d59'], { pattern: DRAWN.heat, fit: [-30.8, -1.05, 58, 0], shows: ['#ffd25a', '#ee531e', '#1c2467'] }),
  ],
  c17: [
    old('candy-run', 8, 'Candy Run', 'Bare metal and dayglow, for the airlift of 1948', ['#c4c8ca', '#da4a1f', '#22304c'], { metal: 0.7 }),
    bold('polar-night', ['gold', 9], 'Polar Night', 'Northern lights down both sides; they glow after dark', ['#122043', '#050a18', '#36df8c', '#8b4de0'], { pattern: DRAWN.aurora, fit: [-26, 53, -0.6, 3.6] }),
  ],
  'flying-wing': [
    old('forty-seven', 9, 'Forty-Seven', 'The first flying wings were polished like cutlery', ['#c8cccd', '#2b2e33', '#b32e1d'], { metal: 0.85 }),
    bold('atlas-moth', ['gold', 6], 'Atlas Moth', 'Its eyes are not its eyes', ['#b0602a', '#3a2217', '#dea04a', '#f0e1bf'], { pattern: DRAWN.moth, fit: [0.655, -9.3, 11.6, 0.2] }),
  ],
  prop: [
    old('gravel-strip', 10, 'Gravel Strip', 'Cream and barn red over bare metal, home before dark', ['#efe5cc', '#96281f', '#d6892a', '#c4c8ca'], { pattern: DRAWN.jetset, fit: [0.1, 1.5, 1.2, 4.9] }),
    bold('checkmate', ['gold', 10], 'Checkmate', 'So that they can follow you from the ground', ['#f1b408', '#17181b', '#d6301d', '#f4f1e7'], { pattern: DRAWN.checker, fit: [0.46, 1.5, 1.9, 0], cover: 0 }),
  ],
  bizjet: [
    old('expense-account', 11, 'Expense Account', 'White, burgundy and gold: 1964, and somebody else is paying', ['#f3efe6', '#5c1d2b', '#c79f47', '#c1c5c8'], { pattern: DRAWN.jetset, fit: [0.05, 3.1, 3.5, 9.6] }),
    bold('kintsugi', ['ace', 1], 'Kintsugi', 'Black lacquer, broken and mended with gold', ['#17161a', '#0d0d10', '#dba845'], { pattern: DRAWN.lacquer, fit: [2.3, 0.02, 0, 0] }),
  ],
  'warbird-jet': [
    old('fair-weather', 12, 'Fair Weather', 'Polished metal and a lightning bolt, for flying displays only', ['#cacecf', '#b0221a', '#efb021', '#f7f2e2'], { pattern: DRAWN.bolt, fit: [0.06, 0.3, -3.4, 5.2], metal: 0.85 }),
    bold('hornet', ['gold', 11], 'Hornet', 'Yellow and black mean the same thing everywhere', ['#f1b010', '#14130f', '#f4f0e2'], { pattern: DRAWN.wasp, fit: [1.35, 0.55, -1.2, 0], cover: 0.4 }),
  ],
  glider: [
    old('ply-and-linen', 13, 'Ply and Linen', 'Glued, varnished and doped, as sailplanes were in the thirties', ['#ecdfbd', '#6e2119', '#a8652d'], { pattern: DRAWN.linen, fit: [0.33, -0.23, 0.011, 0.34], cover: 0.5 }),
    bold('dragonfly', ['ace', 3], 'Dragonfly', 'Veined wings that change colour with the light', ['#a5e4db', '#13222b', '#0f6d68', '#7ee06a'], { pattern: DRAWN.dragonfly, fit: [0.8, 0.34, 0.6, 0] }),
  ],
});

/** The number of what the shader draws, 0 to 3 for the older patterns. */
export const styleOf = (paint) => (paint?.fit ? paint.style ?? paint.pattern : 0);
/**
 * The patterns an aircraft's hull must be able to draw, as defines of its program (paint-glsl.js): those that can be won, and
 * those of the free paints that are put on or, in the hangar, laid out. Each makes the program longer: in flight nobody waits for one that nobody chose.
 */
export const patternsOf = (aircraftId, ...paints) => Object.fromEntries([...(PAINTS[aircraftId] ?? []), ...paints].map(styleOf).filter((style) => style > 3).flatMap((style) => [[`DRAWN_${style}`, 1], ...(style > US_STYLES.chevron ? [['DRAWN_US', 1]] : [])]));

/** Does a design lie on the hull's plain colour map (hero.js)? Whatever runs over all of it. One that leaves fins, nose and edges to the house's own trim needs the map that knows them. */
export const wearsPlain = (paint) => styleOf(paint) > 3 && (paint.style > 3 || paint.cover > 0.85);

/** The row of a won paint, or null. */
export const paintById = (aircraftId, id) => PAINTS[aircraftId]?.find((p) => p.id === id) ?? null;
