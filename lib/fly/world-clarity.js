import { BUILDING_APPROACH, CANOPY_VIEW_LOD, CITY_CONTINUITY, FLIGHT_CLARITY, FLIGHT_RELIEF, ROAD_LIGHT_FILTER, SCENERY_COLOR, SCENERY_DETAIL, SCENERY_DEPTH, TERRAIN_FOREST } from './fly-constants.js';
import { pinned } from './fly-pins.js';
import { isMobileGraphicsClass } from './device-class.js';

const depth = pinned(SCENERY_DEPTH, '__flySceneryDepthOverride');
const detail = pinned(SCENERY_DETAIL, '__flySceneryDetailOverride');
// One review link. An explicit -SCENERY_DETAIL remains a full rollback.
export const sceneryDetail = depth.enabled && detail===SCENERY_DETAIL ? {...detail,enabled:true} : detail;
export const sceneryDepth = depth.enabled && sceneryDetail.enabled && globalThis.window && !isMobileGraphicsClass() ? depth : null;
// The existing relief pass supplies the distant sky and the matching
// near/far architecture. Explicit -FLIGHT_RELIEF retains its review meaning.
// A worker receives the resolved roofline options through worldPassRequest.
const relief = pinned(FLIGHT_RELIEF, '__flyFlightReliefOverride');
const desktopRelief = sceneryDetail.enabled && sceneryDetail.relief &&
  !!globalThis.window && !isMobileGraphicsClass();

const clarity = pinned(FLIGHT_CLARITY, '__flyFlightClarityOverride');
export const FLIGHT_CLARITY_ON = clarity.enabled === true || (clarity === FLIGHT_CLARITY && !!sceneryDepth?.filteredSurfaces);
export const FLIGHT_RELIEF_ON = relief.enabled === true || (relief === FLIGHT_RELIEF && desktopRelief);
export const CITY_CONTINUITY_ON = pinned(CITY_CONTINUITY, '__flyCityContinuityOverride').enabled === true;
export const BUILDING_APPROACH_ON = pinned(BUILDING_APPROACH, '__flyBuildingApproachOverride').enabled === true;
// Both previews use continuous footprint LOD. CITY_CONTINUITY separately
// controls the terrain height survey and its atlas.
export const CITY_GEOMETRY_LOD_ON = CITY_CONTINUITY_ON || BUILDING_APPROACH_ON;
export const SCENERY_COLOR_ON = pinned(SCENERY_COLOR, '__flySceneryColorOverride').enabled === true;
export const CANOPY_VIEW_LOD_ON = pinned(CANOPY_VIEW_LOD, '__flyCanopyViewLodOverride').enabled === true;
export const TERRAIN_FOREST_ON = pinned(TERRAIN_FOREST, '__flyTerrainForestOverride').enabled === true;
export const ROAD_LIGHT_FILTER_ON = pinned(ROAD_LIGHT_FILTER, '__flyRoadLightFilterOverride').enabled === true;
