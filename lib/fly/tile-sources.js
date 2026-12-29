// R24 A (W1a): three-tile 0.12.1 is VENDORED at lib/fly/vendor/three-tile/
// (verbatim copy; see that folder's VENDOR.md for the patch ledger). The
// plugin's own `from 'three-tile'` import was rewritten to the vendored core
// so both halves share ONE LoaderFactory singleton — two copies would split
// the loader registry and the DEM/imagery loaders would never be found.
import { TileSource } from './vendor/three-tile/index.js';
import { ArcGisSource, ArcGisDemSource } from './vendor/three-tile/plugin.js';
import { HILLSHADE, TILES, TERRA_SHARP } from './fly-constants';
import { PALETTE } from './toy-world/toy-palette';
import { terraSharpOn, terraCacheOn, terraForce } from './terrain-engine';
import {
  registerRasterCacheLoaders,
  CACHED_IMAGE_TYPE,
  CACHED_LERC_TYPE,
} from './raster-cache';
import { livingWorldOn } from './living-world';
import { CITY_CONTINUITY_ON } from './world-clarity';
import { WILD_CITY_ON } from './wild-earth';
import { horizonFillRequested } from './horizon-fill';
import { showcaseEarthOn } from './premium-earth';
import { registerShowcaseTerrain } from './showcase-elevation';
import { cinemaProfile } from './cinema-policy';
import { FINISH_LAND_ON, FINISH_NATURE_ON, FINISH_NUMBERS_CFG, FINISH_NUMBERS_ON } from './finish-line.js';

/**
 * Round 22 (A TERRA, TERRA_CACHE). The ONLY difference between these and their
 * upstream parents is `dataType`, which is what LoaderFactory keys the loader
 * off — every URL, bound, projection and attribution stays the parent's. The
 * cached dataTypes are registered lazily (idempotent) and only ever selected
 * while the flag is armed, so with TERRA_CACHE off the stock 'image'/'lerc'
 * loaders serve every tile exactly as they did in R21.
 */
class CachedArcGisSource extends ArcGisSource {
  constructor(opts) {
    super(opts);
    this.dataType = CACHED_IMAGE_TYPE;
  }
}
class CachedArcGisDemSource extends ArcGisDemSource {
  constructor(opts) {
    super(opts);
    this.dataType = CACHED_LERC_TYPE;
  }
}

// Toy style: the raster layer is a single solid palette-tan texture (a data
// URI — zero network). The DEM still shapes it, so it doubles as the toy
// world's base ground; every visible feature on top comes from the vector
// chunk pipeline (lib/fly/toy-world/). Client-only (fly mode is ssr:false).
let _solidTileUrl = null;
function solidTileUrl() {
  if (!_solidTileUrl && typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = c.height = 4;
    const ctx = c.getContext('2d');
    ctx.fillStyle = PALETTE.groundBase;
    ctx.fillRect(0, 0, 4, 4);
    _solidTileUrl = c.toDataURL('image/png');
  }
  return _solidTileUrl;
}

/**
 * The ONLY place tile providers are defined. Everything is keyless:
 *  - imagery 'satellite': Esri World Imagery public tiles
 *  - imagery 'toy': solid palette tile (data URI, zero network)
 *  - elevation: Esri World Elevation (Terrain3D) LERC tiles, decoded by
 *    three-tile's vendored LERC worker — no extra dependency
 * (round 7: the 'night' CARTO dark_all branch was retired with the style)
 * Swapping providers (e.g. AWS Terrarium via registerDEMLoader) must only
 * ever touch this file.
 */
/**
 * Round 19 (B, decision 2): the imagery zoom ceiling is per quality tier —
 * z17 on high, the R11 z16 everywhere else. Resolved here rather than at the
 * call sites so there is exactly ONE place that decides how deep imagery goes.
 * An unknown/missing tier falls back to the un-tiered TILES.satMaxZoom, which
 * still holds the R11 value, so nothing can accidentally get z17 by omission.
 */
export function satMaxZoomFor(tier) {
  if (FINISH_NATURE_ON && FINISH_LAND_ON) return 16; // finer photo comes in the ground canvas (finish/nature/photo-pages.js)
  // Round 22 (A TERRA, plan §5.5 — PROBE-BACKED): z18 on the high tier only,
  // behind TERRA_SHARP. Esri World_Imagery was probed at all six R22 poses
  // before this was wired (scripts/r22-a-esri-probe.json): z18 returns real
  // 10–27 KB JPEGs everywhere, so the level is genuine detail and not a
  // stretched z17. Off/pinned ⇒ the frozen R19 by-tier map, unchanged.
  if (terraSharpOn() && tier === 'high' && TERRA_SHARP.maxZoomHigh) {
    const f = terraForce();
    return Number.isFinite(f?.maxZoomHigh) ? f.maxZoomHigh : TERRA_SHARP.maxZoomHigh;
  }
  return TILES.satMaxZoomByTier?.[tier] ?? TILES.satMaxZoom;
}

/**
 * Round 22 (A TERRA, plan §5.5). The DEM ceiling, high tier only, behind
 * TERRA_SHARP. PROBED FIRST (scripts/r22-a-esri-probe.json): Esri Terrain3D
 * serves real LERC at z16 at every R22 pose (20–68 KB blobs) and a degenerate
 * 67-byte constant-surface header at z17 — so 16 is the true data ceiling and
 * asking for 17 would only spend requests on flat tiles. The R21 value (15)
 * stays the fallback for every other tier and for flag-off.
 */
export function demMaxZoomFor(tier) {
  if (terraSharpOn() && tier === 'high' && TERRA_SHARP.demMaxZoom) {
    const f = terraForce();
    return Number.isFinite(f?.demMaxZoom) ? f.demMaxZoom : TERRA_SHARP.demMaxZoom;
  }
  return TILES.demMaxZoom;
}

/**
 * Round 19 (B): the z17 draw clamp is a SATELLITE concern and is gated on the
 * style, not just the tier. Toy's imagery is a single flat tan tile capped at
 * level 10 — it has no texel detail to win from a deeper descent, and it draws
 * its world from the vector chunk pipeline instead. Applying the clamp there
 * only coarsens the toy DEM: MEASURED at 30.1% of subpixels changed and 44
 * fewer draws in a frozen Midtown A/B, which would have silently broken the
 * toy pixel-identity the tile key bump promises. Toy therefore keeps
 * three-tile's default 1 in every tier.
 */
export function lodThresholdFor(style, tier) {
  if (style !== 'satellite') return 1;
  return TILES.lodThresholdByTier?.[tier] ?? 1;
}

export function createImagerySource(style = 'satellite', tier = null) {
  if (style === 'toy') {
    const toy = new TileSource({
      url: solidTileUrl(),
      // Coarse cap: every tile is the same flat tan — deep imagery levels
      // would only multiply draw calls under the vector chunks.
      maxLevel: 10,
      attribution: '© OpenStreetMap contributors',
    });
    // R22: the style/tier stamp (read by TerrainEngine.setImagery). The toy
    // source is a data URI — it is never cached and never zoom-raised.
    toy.flyStyle = 'toy';
    toy.flyTier = tier;
    return toy;
  }
  const cached = terraCacheOn() && registerRasterCacheLoaders();
  const Src = cached ? CachedArcGisSource : ArcGisSource;
  const src = new Src({
    style: 'World_Imagery',
    maxLevel: satMaxZoomFor(tier),
  });
  // R22: carry the resolving style/tier ON the source so a mid-session style
  // hot-swap can re-point the engine's altitude LOD curve (satellite+high
  // only) without FlyScene having to pass them a second time.
  src.flyStyle = 'satellite';
  src.flyTier = tier;
  return src;
}

export function createTerrainSources(style = 'satellite', tier = null) {
  // Round 24 (E CERT) — THE HARNESS-ONLY DEM SEAM. This container 403-blocks
  // elevation3d.arcgis.com (recon HARN-ENV-2, measured), so the offline world
  // fixture serves Mapbox terrain-rgb PNGs instead — three-tile registers that
  // decoder by default, so the swap is a source object, not a code path.
  // Same idiom as the live-weather override (lib/fly/weather-model.js:113):
  // production is BYTE-IDENTICAL when the global is absent, and the global is
  // only ever set from scripts/_boot.js under FLY_TILE_FIXTURE.
  // MEASURED, and the reason imagery is here rather than on a Playwright route:
  // fulfilling every imagery tile through context.route kept three-tile's
  // download queue saturated, and its quadtree walk FREEZES wholesale while
  // `downloadingThreads + 4 >= maxThreads` (recon T3) — the tree stalled at
  // z6, so every building drape sample came back below SAT_BUILDINGS.demZ (12)
  // and the whole satellite pipeline retried forever. Fetching imagery
  // straight from 127.0.0.1 removes the interception cost entirely. Toy keeps
  // its solid data-URI tile (zero network) untouched.
  const cached = terraCacheOn() && registerRasterCacheLoaders();
  const DemSrc = cached ? CachedArcGisDemSource : ArcGisDemSource;
  const fx = (typeof window !== 'undefined' && window.__flyTileFixture) || null;
  const demSource=fx?.dem
    ? new TileSource({ maxLevel: demMaxZoomFor(tier), ...fx.dem, dataType: 'terrain-rgb' })
    : new DemSrc({ maxLevel: demMaxZoomFor(tier) });
  if(!fx?.dem&&style==='satellite'&&showcaseEarthOn()){
    demSource.dataType=registerShowcaseTerrain();
    const profile=cinemaProfile(tier??undefined);
    demSource.flyShowcaseSize=profile.materialSize>=512?2048:profile.materialSize>=256?1024:512;
    demSource.attribution+='; elevation detail: U.S. Geological Survey';
  }
  return {
    imgSource:
      fx?.img && style === 'satellite'
        ? new TileSource({ maxLevel: satMaxZoomFor(tier), ...fx.img })
        : createImagerySource(style, tier),
    demSource,
    maxThreads: TILES.maxThreads,
    // R22 (A TERRA): the engine keeps the style/tier that resolved these so the
    // altitude LOD curve stays satellite + high tier only.
    style,
    tier,
    // Round 19 (B): the anisotropy default must be installed BEFORE TileMap
    // creates its first texture, so it travels with the sources rather than
    // being a module-load-time constant (see terrain-engine.js).
    anisotropy: HILLSHADE.anisotropyByTier?.[tier] ?? HILLSHADE.anisotropy,
    // Round 19 (B): the z17 draw clamp — style-gated, see lodThresholdFor.
    lodThreshold: lodThresholdFor(style, tier),
  };
}

/**
 * LIVING WORLD (GROUND, NIGHT_LIGHTS): city lights seen from altitude at night
 * (lib/fly/night-lights-atlas.js). NASA GIBS serves the VIIRS Black Marble
 * 2016 annual composite (lights only, on a near-black ground) as keyless
 * EPSG:3857 WMTS tiles. Probed 2026-10-20 from the owner's machine: matrix set
 * GoogleMapsCompatible_Level8 (z0-8; z9 answers 400), 256 px PNG, 50-80 KB per
 * city tile, Access-Control-Allow-Origin: *, Cache-Control: no-store (so the
 * tiles ride the raster cache). Public domain imagery; NASA asks for credit.
 * `background` is the product's measured empty-ground value, removed on decode.
 */
export const NIGHT_LIGHTS_SOURCE = {
  layer: 'VIIRS_Black_Marble',
  time: '2016-01-01',
  maxZoom: 8,
  tileSize: 256,
  background: [4, 5, 15],
  url: (z, x, y) =>
    `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/${z}/${y}/${x}.png`,
};

/** The Earth from space, while one falls to it (finish/arrival/fall.js) and on the map (finish/screens/globe-tiles.js). It stands in words wherever that Earth is seen. */
export const EARTH_CREDIT = 'Earth imagery: NASA GIBS. Powered by Esri';
export const EARTH_FROM_SPACE_ATTRIBUTION = {
  label: 'Earth from space: NASA Blue Marble, and VIIRS (NOAA-20, NOAA-21) of the day before, from the Global Imagery Browse Services (GIBS), part of ESDIS',
  href: 'https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api',
};

/** The credit the night-light imagery carries wherever it can be on screen. */
export const NIGHT_LIGHTS_ATTRIBUTION = {
  label: 'Night lights: NASA Black Marble (VIIRS) via GIBS',
  href: 'https://earthdata.nasa.gov/gibs',
};

const COMMON_ATTRIBUTIONS = [
  {
    label: 'Terrain © Esri',
    href: 'https://www.esri.com/en-us/legal/terms/data-attributions',
  },
];

// Every OSM-derived layer (satellite buildings, roads, water, land cover and
// airports; the whole Neon world) comes from OpenFreeMap's OpenMapTiles
// vector tiles. ODbL requires the OpenStreetMap credit wherever that data is
// shown, and OpenFreeMap asks for the OpenMapTiles credit alongside its own.
// TRUE EARTH: the satellite set had none of the three (photo exports included).
const OSM_ATTRIBUTIONS = [
  { label: '© OpenStreetMap contributors', href: 'https://www.openstreetmap.org/copyright' },
  { label: '© OpenMapTiles', href: 'https://www.openmaptiles.org/' },
  { label: 'Tiles © OpenFreeMap', href: 'https://openfreemap.org' },
];

/** GHS-BUILT-H (CC BY 4.0): CITY_CONTINUITY's urban relief and HORIZON FILL's procedural buildings. */
const GHS_BUILT_H_ATTRIBUTION = {
  label: 'Urban relief adapted from GHS-BUILT-H 2018, Pesaresi & Politis, European Commission JRC (CC BY 4.0)',
  href: 'https://doi.org/10.2905/85005901-3A49-48DD-9D19-6261354F56FE',
};

/** FINISH_NUMBERS: whose outlines, house numbers and measured roofs they are. Every register with its licence stands in CREDITS.md (finish/numbers/registers.js). */
const OPEN_HOMES_ATTRIBUTION = {
  label: `Houses and their numbers © OpenStreetMap contributors, Microsoft, Google, Esri Community Maps, Overture Maps Foundation; National Address Database, counties of California, Florida and Idaho, State of Colorado, State of Oregon, MnGeo, MassGIS (Bureau of Geographic Information), Commonwealth of Massachusetts EOTSS, SEMCOG, Ottawa County, Wayne County Pennsylvania, Berrien County and county governments of Georgia, Idaho, Louisiana, Michigan, Missouri, New Hampshire, Pennsylvania and South Carolina (CREDITS.md), and the address registers of 14 other countries and regions${FINISH_NUMBERS_CFG.roofs ? '; their roofs in the United States: U.S. Geological Survey, 3D Elevation Program' : ''}`,
  href: 'https://docs.overturemaps.org/attribution/',
};

/** What four publishers of house numbers want said word for word (finish/numbers/registers.js, COUNTIES_CREDIT). SEMCOG gives its licence to whoever says it prominently: the first stands in the bar and under every photograph, all of them in the credits. */
const COUNTY_NOTICES = [
  { label: 'House numbers round Detroit: Copyright © 2026 SEMCOG. All Rights Reserved. Reproduction or Use Without Permission is Prohibited.', href: 'https://maps-semcog.opendata.arcgis.com/pages/copyright-license-agreement' },
  { label: 'House numbers: Data provided by Ottawa County, Michigan (Geospatial Insights & Solutions)', href: 'https://www.arcgis.com/sharing/rest/content/items/efe5cb49d9a04486a2e4c202e7c0b8b7?f=json' },
  { label: 'House numbers: Source: Berrien County, Michigan', href: 'https://gis.berriencountymi.gov/portal/sharing/rest/content/items/f44b278d004641359fa8552b65db867c?f=json' },
  { label: 'House numbers: Source: Wayne County, Pennsylvania, Department of Planning/GIS. Geographic information provided for informational purposes only.', href: 'https://www.waynecountypa.gov/DocumentCenter/View/10493/Wayne-County-GIS-Data-Terms-of-Use' },
];

/** Per-style imagery credit + the always-on lines (Esri terms / ODbL). */
export const ATTRIBUTIONS_BY_STYLE = {
  satellite: [
    {
      label: '© Esri, Maxar, Earthstar Geographics',
      href: 'https://www.esri.com/en-us/legal/terms/data-attributions',
    },
    {
      label: '© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium',
      href: 'https://esa-worldcover.org/en/data-access',
    },
    ...OSM_ATTRIBUTIONS,
    ...(FINISH_NUMBERS_ON ? [OPEN_HOMES_ATTRIBUTION, COUNTY_NOTICES[0]] : []),
    ...(CITY_CONTINUITY_ON ? [GHS_BUILT_H_ATTRIBUTION] : []),
    // NIGHT_LIGHTS: the lights can be on screen in any satellite flight, so
    // they are credited like the imagery (a page-load flag, like the rest).
    ...(livingWorldOn('NIGHT_LIGHTS') ? [NIGHT_LIGHTS_ATTRIBUTION] : []),
    EARTH_FROM_SPACE_ATTRIBUTION,
    ...COMMON_ATTRIBUTIONS,
  ],
  toy: [...OSM_ATTRIBUTIONS, ...COMMON_ATTRIBUTIONS],
};

/** Back-compat: default (satellite) attribution set, used by CreditsPanel. */
export const TERRAIN_ATTRIBUTIONS = ATTRIBUTIONS_BY_STYLE.satellite;

/**
 * TRUE EARTH: the proxy fails over adsb.lol -> adsb.fi -> airplanes.live and
 * names the serving feed in `x-adsb-source`, but the credit always said
 * adsb.lol (and photo exports baked that in). Keys are the proxy's source names
 * (app/api/aircraft/route.js).
 */
export const FLIGHT_DATA_ATTRIBUTIONS = {
  'adsb.lol': { label: 'Flight data © adsb.lol', href: 'https://adsb.lol' },
  'adsb.fi': { label: 'Flight data © adsb.fi', href: 'https://adsb.fi' },
  'airplanes.live': { label: 'Flight data © airplanes.live', href: 'https://airplanes.live' },
};

/** The style's credits, with the flight-data line naming the feed that actually served the traffic. */
export function attributionsFor(mapStyle, trafficSource) {
  let list = ATTRIBUTIONS_BY_STYLE[mapStyle] ?? ATTRIBUTIONS_BY_STYLE.satellite;
  // HORIZON FILL draws buildings from GHS-BUILT-H in satellite flight. The
  // bar renders before the scene latches the flag, so this reads the request
  // (flag or pin), which never latches: the credit is there from the first frame.
  if (list === ATTRIBUTIONS_BY_STYLE.satellite && !CITY_CONTINUITY_ON && (WILD_CITY_ON || horizonFillRequested())) {
    const at = list.indexOf(OSM_ATTRIBUTIONS[OSM_ATTRIBUTIONS.length - 1]) + 1; // where CITY_CONTINUITY puts it
    list = [...list.slice(0, at), GHS_BUILT_H_ATTRIBUTION, ...list.slice(at)];
  }
  const live = Object.hasOwn(FLIGHT_DATA_ATTRIBUTIONS, trafficSource) && FLIGHT_DATA_ATTRIBUTIONS[trafficSource];
  return live ? [...list, live] : list;
}

/** Where /api/land-cover reads the land cover credited above, and what it does to it (CC BY 4.0 asks for both). */
const LAND_COVER_COPY_ATTRIBUTION = {
  label: 'ESA WorldCover 10 m 2021 v200 (CC BY 4.0), resampled from the copy on the Registry of Open Data on AWS',
  href: 'https://registry.opendata.aws/esa-worldcover-vito/',
};

/** Everything the Credits panel lists: the satellite set with every flight-data feed. */
export const CREDITS_ATTRIBUTIONS = [
  ...ATTRIBUTIONS_BY_STYLE.satellite,
  ...Object.values(FLIGHT_DATA_ATTRIBUTIONS),
  LAND_COVER_COPY_ATTRIBUTION,
  ...(FINISH_NUMBERS_ON ? COUNTY_NOTICES.slice(1) : []),
];
