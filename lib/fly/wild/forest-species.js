/**
 * WILD EARTH B (FOREST): the tree forms, and which of them grow where.
 * Pure tables and arithmetic, shared by the worker (which writes a form per
 * tree), the main thread (near lists) and the model builder.
 */
export const FORMS = Object.freeze([
  // name, crown radius m, height m in a closed stand
  { name: 'oak', r: 5.5, h: 20 }, { name: 'oak-broken', r: 5.1, h: 18.5 }, { name: 'beech', r: 4.7, h: 23 }, { name: 'birch', r: 3.5, h: 17 },
  { name: 'spruce', r: 3.0, h: 25 }, { name: 'fir', r: 3.5, h: 23 }, { name: 'pine', r: 3.9, h: 22 }, { name: 'cypress', r: 1.7, h: 14 },
  { name: 'emergent', r: 7.6, h: 34 }, { name: 'rainforest', r: 5.9, h: 23 }, { name: 'palm', r: 3.6, h: 14 }, { name: 'gum', r: 5.2, h: 23 },
  { name: 'bare', r: 4.7, h: 19 }, { name: 'snag', r: 1.9, h: 13 }, { name: 'shrub', r: 1.8, h: 2.5 }, { name: 'scrub', r: 1.35, h: 1.6 },
  // A patch of canopy, for the far ring: about nine crowns in one.
  { name: 'stand-broad', r: 11.5, h: 22 }, { name: 'stand-conifer', r: 10.5, h: 25 }, { name: 'stand-tropic', r: 12.5, h: 28 }, { name: 'stand-bare', r: 11.5, h: 18 },
]);
export const [OAK, OAK2, BEECH, BIRCH, SPRUCE, FIR, PINE, CYPRESS, EMERGENT, RAIN, PALM, GUM, BARE, SNAG, SHRUB, SCRUB, STAND_BROAD, STAND_CONIFER, STAND_TROPIC, STAND_BARE] = FORMS.keys();
export const TREE_FORMS = 16;
/** Forms that drop their leaves; in leaf-off imagery most of them stand bare. */
export const DECIDUOUS = Object.freeze([1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]);

const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * Relative weight of each tree form at a place. Latitude, longitude and height
 * above the sea (NaN when the terrain is not resident yet) stand in for
 * climate: 140 m of height counts as a degree of latitude.
 * site: 0 closed woodland, 1 park / street / yard, 2 shrubland.
 */
export function formWeights(lat, lon, altM, site, arid, W) {
  W.fill(0);
  const known = Number.isFinite(altM), alt = known ? Math.max(0, altM) : 200, a = Math.abs(lat), eff = a + alt / 140;
  const naWest = lon < -103 && lon > -170 && lat > 31, naEast = lon >= -103 && lon < -52 && lat > 24;
  const europe = lon > -12 && lon < 45 && lat > 35, asia = lon > 98 && lon < 150 && lat > 21;
  const oz = lon > 110 && lon < 155 && lat < -10, warm = 1 - ss(23, 30, a);
  let con = .85 * ss(47, 58, eff), pine = .35, birch = .13 + .35 * ss(52, 62, eff);
  // The dry West: open oak, juniper and brush until the slopes catch enough rain.
  const dry = naWest ? 1 - ss(1300, 2100, alt + (a - 32) * 150) : 0;
  if (naWest) { con = (.5 + .46 * ss(36, 43, eff)) * (1 - .8 * dry); pine = .62 - .42 * ss(42, 49, eff) + .3 * dry; }
  else if (naEast) { con = .10 + .78 * ss(47, 53.5, eff) + .38 * (1 - ss(31, 36.5, a)); pine = a < 38 ? .92 : .35; }
  else if (europe) { con = .16 + .62 * ss(280, 950, alt) + .42 * ss(56, 61, a); pine = a > 56 ? .45 : .18; }
  else if (asia) { con = .40 + .42 * ss(45, 54, eff); pine = .3; }
  else if (lat < -33) { con = lon > 160 ? .3 : .06; pine = .4; }
  const med = (europe || lon > -10 && lon < 40 && a > 29) && a < 45 && alt < 900;
  if (med) { con = Math.max(con, .34); pine = .86; }
  con = Math.min(.95, con);
  if (site === 1) { con *= .4; birch *= .8; }
  const b = (1 - con) * (1 - warm), c = con * (1 - warm);
  W[OAK] = b * .34; W[OAK2] = b * .24; W[BEECH] = b * .42 * (1 - birch); W[BIRCH] = b * birch;
  W[PINE] = c * pine; W[SPRUCE] = c * (1 - pine) * .56; W[FIR] = c * (1 - pine) * .44;
  W[EMERGENT] = warm * .20; W[RAIN] = warm * .68; W[PALM] = warm * (site === 1 ? .55 : .10);
  if (med) { W[CYPRESS] = .07; W[SHRUB] = .10; }
  if (oz) { W.fill(0); const wet = 1 - ss(16, 20, a); W[GUM] = .82 * (1 - wet); W[RAIN] = wet * .7 + .05; W[EMERGENT] = wet * .15; W[SHRUB] = .10; if (site === 1) W[PALM] = .08; }
  if (dry > 0) { W[BEECH] *= 1 - dry; W[BIRCH] *= 1 - dry; W[OAK] *= 1 - .6 * dry; W[OAK2] += .35 * dry; W[CYPRESS] += .12 * dry; W[SHRUB] += .45 * dry; W[SCRUB] += .15 * dry; }
  if (naWest && a < 39 && alt < 900) { if (site === 1) { W[PALM] += a < 36 ? .35 : .06; W[GUM] += .12; } }
  else if (site === 1 && a < 34 && !warm) W[PALM] += .18;
  if (site === 0 && !arid) W[SNAG] = .012 + .02 * con;
  if (arid || site === 2) { for (let i = 0; i < SHRUB; i++) W[i] *= site === 2 ? .10 : .35; W[SHRUB] += .65; W[SCRUB] += .85; }
  return W;
}
/** How much shorter and narrower trees grow toward the tree line. */
export const treelineScale = (lat, altM) => 1 - .42 * ss(54, 66, Math.abs(lat) + (Number.isFinite(altM) ? Math.max(0, altM) : 200) / 140);
