/**
 * ONE WORLD GROUND (FLY_ONE_WORLD.md 2.2): the ground stream's numbers. No flag
 * block, no sub-switch: everything the ground system tunes lives here (and the
 * per-preset row in lib/fly/world/preset.js, section `ground`).
 *
 * Pure data. Importable from the world worker (no three, no store, no window).
 */
export const GROUND = Object.freeze({
  /** Worker job protocol for 'ground-*' kinds. Bump when a payload or result shape changes. */
  protocol: 2,

  // ── Geometry (regular grid per terrain tile) ──────────────────────────────
  grid: Object.freeze({
    /** Grid cells per side: tiles at z >= nearZ use `near`, coarser tiles `far`. The
     * same threshold picks the mask size. nearZ 12: the z12 / z13 tiles carry the
     * mountains 5 to 30 km out and the rivers there (a 64-texel mask is ~60 m, the
     * Merced vanished). 64 cells still make a z12 cell ~120 m at 38 deg N: a 1000 m
     * granite face spreads over two or three cells, so the photo's narrow white strip
     * covers little of it (yosemite-low's far wall). That needs the LOD law (ruling 2),
     * not more cells everywhere. */
    near: 64,
    far: 32,
    nearZ: 12,
    /** Skirt drop in metres: max(minM, k * tile width in true metres). */
    skirtMinM: 4,
    skirtK: 0.04,
    /** Tiles coarser than this are a flat plane (far beyond the bent horizon). */
    minZ: 5,
    /** Shading normal map per tile at z >= normalMapMinZ: the DEM at the tile's own
     * level, (normalMapRes + 1)^2 normals (the grid's 64 cells keep the silhouette,
     * the map keeps cliff edges and gullies in the light). */
    normalMapMinZ: 12,
    normalMapRes: 256,
  }),

  // ── DEM (Esri World Elevation Terrain3D LERC, the source the previous world draws) ──
  dem: Object.freeze({
    url: 'https://server.arcgisonline.com/arcgis/rest/services/WorldElevation3D/Terrain3D/ImageServer/tile/{z}/{y}/{x}',
    /** Samples per DEM tile side, edges shared with the neighbour (257 = 256 + 1). */
    size: 257,
    /** Coarsest / finest DEM level requested. */
    minZ: 5,
    maxZ: 16,
    /** Decoded tiles kept per worker. */
    lru: 48,
    /** Persistent Cache API store for the raw LERC bytes (shared by every worker). */
    cacheName: 'ow-ground-dem-v1',
    timeoutMs: 20000,
  }),

  // ── Mask (one RGBA8 per terrain tile, built from the OpenFreeMap vector tile) ──
  mask: Object.freeze({
    /** Texels per side: tiles at z >= nearZ get `near`, coarser `far`. */
    near: 256,
    far: 64,
    /** The coarsest vector zoom with the layers the mask needs. */
    vectorMinZ: 8,
    /** The vector tile zoom a mask reads: min(tile z, this). OpenMapTiles stops at 14. */
    vectorMaxZ: 14,
    tileJson: 'https://tiles.openfreemap.org/planet',
    cacheName: 'ow-ground-mvt-v1',
    /** Open ocean without a vector tile: water where the DEM is at or below this height. */
    seaLevelM: 0.5,
    /** Decoded vector tiles kept per worker (z15+ masks share their z14 vector tile). */
    vectorLru: 24, // a mask reads up to 9 (its own and the neighbours on the sides it pads)
    /** Water coverage supersample per texel axis. */
    supersample: 4,
    /** Coast fit (lib/fly/ground/coast.js, the reference's coast.rs): near the
     * polygon line the water's edge moves to where the tile's photo shows water.
     * bandM / maxBand: how far it may move (m, texels); train: training texels lie
     * this far beyond the band; minSamples per side; minAcc: share of each side's
     * training texels the model must sort right; llrMax: log likelihood clamp. */
    coast: Object.freeze({ bandM: 40, maxBand: 12, train: 24, minSamples: 150, minAcc: 0.92, llrMax: 4 }),
    /** The coast fit's photo: the terrain's own imagery tile at the mask's z / x / y,
     * read from the terrain's Cache API store (TERRA_CACHE.name) and never written
     * there. placeholderBytes: the host's 'no imagery here' tile. */
    photo: Object.freeze({
      url: 'https://server.arcgisonline.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      cacheName: 'fly-raster-v1',
      timeoutMs: 8000,
      placeholderBytes: 2521,
    }),
    /** Shore distance unit in metres (G low bits 0..63, so 63 m of range). The
     * range is short on purpose: a tile's mask window sees only its pad beyond
     * the tile edge, and two neighbours agree on a distance only while both can
     * see it (a 252 m range read 'deep' on one side of a tile edge and 'shallow'
     * on the other: a rectangular seam across the Powell reservoir). */
    shoreStepM: 1,
    /** Road ribbon full widths in metres, by OpenMapTiles transportation class. */
    roadWidthM: Object.freeze({
      motorway: 13, trunk: 11, primary: 9, secondary: 8, tertiary: 7, minor: 5, service: 3.5, track: 3, path: 2,
      rail: 4, transit: 3, raceway: 8, busway: 7, bus_guideway: 6, ferry: 0,
    }),
    /** Runway / taxiway widths when the aeroway line has no polygon. */
    aerowayWidthM: Object.freeze({ runway: 45, taxiway: 20 }),
  }),

  // ── Material ─────────────────────────────────────────────────────────────
  material: Object.freeze({
    /** Program cache key (registered in lib/fly/toy-world/world-bend.js). */
    key: 'world-bend-ow-ground-v1',
    /** Natural ground roughness (photo albedo carries the rest). */
    roughness: 0.92,
    /** Detail bands in metres from the camera (reference R11). */
    nearFullM: 120,
    nearEndM: 180,
    detailFullM: 450,
    detailEndM: 1000,
    /** Ratio detail strength (reference RATIO_SCALE 0.35, chroma 0.5 near / 0.3 mid). */
    ratioScale: 0.85,
    chromaNear: 0.5,
    chromaMid: 0.3,
    /** The canopy surface. Where the mask says wood, beyond the trees' reach, the
     * photo's brightness is the canopy's height (lit crowns up, gaps and shade
     * down), taken as a bump at the pixel's own footprint, so a forest beyond the
     * trees keeps a relief under our sun instead of a painted carpet. It fades in
     * over [canopyStartK x the preset's tree reach, the tree reach]
     * (groundCanopyBand(); FLORA dissolves its trees over the same band) and out
     * over canopyFarM, where a pixel spans whole stands. canopyReliefM: metres of
     * height per unit of linear luminance; canopyMaxSlope: the bump's slope limit
     * (a forest edge against a bright field must not read as a cliff). */
    canopyStartK: 0.8,
    canopyTreeFarM: 2000, // the tree reach where no preset row is latched (High's)
    canopyReliefM: 6,
    canopyMaxSlope: 0.45,
    canopyFarM: Object.freeze([6000, 9000]),
    /** Steep faces (a top-down photo stretched down them). Slope = 1 - n.y of the
     * lighting normal. Each ground class has its own threshold (index = GROUND_CLASS;
     * the reference's rock_thr: grass and bare ground go to rock sooner than wood,
     * paved never). Over [thr + steepGrey] the photo keeps its brightness but is
     * greyed (steepGreyK) and its stretched streaks are flattened toward the
     * photo's local mean (steepFlattenK; the mean's footprint meanFootprintM):
     * stretched trees and baked shadow read as stains on rock, not green paint.
     * Over [thr + steepRock] the rock detail projected on the two vertical planes
     * takes over from the flat detail, out to rockFarM. */
    //            photo wood scrub grass farm  wet  bare rock paved pitch devel snow
    steepThr: Object.freeze([0.22, 0.3, 0.24, 0.26, 0.28, 0.3, 0.2, 0.06, 2, 2, 0.3, 0.3]),
    steepGrey: Object.freeze([-0.04, 0.14]),
    steepRock: Object.freeze([0.04, 0.22]),
    steepGreyK: 0.7,
    steepFlattenK: 0.5,
    meanFootprintM: 24,
    rockFarM: 6000,
  }),

  // ── Detail pack (scripts/build-ow-ground-detail.mjs, Poly Haven CC0 scans) ──
  detail: Object.freeze({
    base: '/materials/ow-ground-detail-v1',
    /** Hex lattice anchor (m): every layer's size divides it. */
    anchorM: 64,
  }),

  // ── Finer regional elevation (the showcase USGS pack, lib/fly/showcase-elevation.js) ──
  fine: Object.freeze({
    root: '/regions/yosemite-v1',
  }),

  // ── Shadows: terrain tiles are casters in the light stream's far cascade ──
  shadow: Object.freeze({ maxCascade: 2 }),

  // ── Water ────────────────────────────────────────────────────────────────
  water: Object.freeze({
    /** The water body (reference composite.wgsl, reduced): the bottom, which is the photo,
     * seen through the water column (two-way extinction over the depth proxy), over the
     * body's own deep colour. Open water never shows the photo's water: its mosaic blocks,
     * baked glare and murk are not the water's colour (the reference ignores the photo's
     * water; the previous world used a physical albedo). The shallows and the shoreline
     * are the photo's. Extinction per metre: sigma + sigmaTurb x turbidity. */
    sigma: Object.freeze([0.36, 0.052, 0.024]),
    sigmaTurb: Object.freeze([0.22, 0.2, 0.3]),
    turbidity: 0.6,
    /** Deep-water albedo (linear): sea, and lakes and rivers (the previous world's
     * physical sea albedo, coastal-water.js; inland water a little greener). */
    deepSea: Object.freeze([0.0045, 0.017, 0.029]),
    deepLake: Object.freeze([0.006, 0.02, 0.022]),
    /** Depth proxy: metres of depth per metre of shore distance, and the cap,
     * reached at the 63 m shore range. */
    depthSlope: 0.2,
    depthMaxM: 12.6,
    /** Roughness of a surface with no waves (the waves add their own, below). */
    roughness: 0.04,
    /** The waves: `octaves` octaves of one train per dirOffs entry (wavelength
     * baseM x ratio^i x dirLen[j], direction windRad + dirOffs[j] x spreadRad, each
     * octave's fan turned by twist x spreadRad; slope amplitude slope x decay^i x
     * dirAmp[j]). Distinct wavelengths and directions per octave: two equal trains
     * per octave read as a regular cross-hatch on the Rio bay. Each octave fades out
     * as its wavelength nears the pixel footprint (fadePx: pixels per wavelength) and
     * its slope variance moves into roughness, so the sun path keeps its energy and
     * widens with distance instead of aliasing. Wave vectors sit on the lattice of
     * anchorM, so the waves continue across terrain tiles and levels. Lakes and rivers
     * are calmer (lake, river); the waves fade in over the first shoreM metres from
     * the shore. speed scales the deep-water dispersion clock. */
    waves: Object.freeze({
      anchorM: 4096, baseM: 3, ratio: 2, octaves: 6, windRad: 0.6, spreadRad: 0.85, twist: 0.6,
      dirOffs: Object.freeze([-0.55, -0.15, 0.2, 0.5]),
      dirLen: Object.freeze([1, 1.13, 0.89, 1.27]),
      dirAmp: Object.freeze([1, 0.85, 0.7, 0.55]),
      slope: 0.06, decay: 0.8, fadePx: Object.freeze([1.75, 4]), lake: 0.6, river: 0.45, shoreM: 6, speed: 1,
    }),
  }),
});

/** Grid cells per side for a terrain tile at zoom z. */
export function gridCellsFor(z) {
  return z >= GROUND.grid.nearZ ? GROUND.grid.near : GROUND.grid.far;
}

/** Mask texels per side for a terrain tile at zoom z. */
export function maskSizeFor(z) {
  return z >= GROUND.grid.nearZ ? GROUND.mask.near : GROUND.mask.far;
}
