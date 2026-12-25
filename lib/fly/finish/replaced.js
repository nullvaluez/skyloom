import {
  FINISH_AIRCRAFT_ON, FINISH_CITY_ON, FINISH_COCKPIT_ON, FINISH_FLIGHT_ON,
  FINISH_IMAGE_ON, FINISH_LAND_ON, FINISH_SCREENS_ON, FINISH_SKY_ON,
  FINISH_EFFECTS_ON, FINISH_GAME_ON, FINISH_LANDMARKS_ON, FINISH_NATURE_ON, FINISH_PACE_ON, FINISH_PHYSICS_ON,
  FINISH_AIRPORTS_ON, FINISH_HOMES_ON, FINISH_LIGHT_ON, FINISH_NEWYEAR_ON, FINISH_LIFE_ON,
} from '../finish-line.js';
import aircraft from './aircraft/replaces.js';
import city from './city/replaces.js';
import cockpit from './cockpit/replaces.js';
import flight from './flight/replaces.js';
import image from './image/replaces.js';
import land from './land/replaces.js';
import screens from './screens/replaces.js';
import sky from './sky/replaces.js';
import effects from './effects/replaces.js';
import game from './game/replaces.js';
import landmarks from './landmarks/replaces.js';
import nature from './nature/replaces.js';
import pace from './pace/replaces.js';
import physics from './physics/replaces.js';
import airports from './airports/replaces.js';
import homes from './homes/replaces.js';
import light from './light/replaces.js';
import newyear from './newyear/replaces.js';
import life from './life/replaces.js';

/**
 * FINISH LINE: which parts of the game before the pass still mount.
 *
 * FlyScene, FlyCanvas and FlyMode wrap each mount in keep('Name'). An area
 * takes a part over by naming it in its own replaces.js, so no two areas edit
 * the same mount list. scripts/verify-finish-line.mjs holds the names, their
 * uses and the lists together.
 */
export const LEGACY = Object.freeze([
  // FlyScene, scene root
  'GroundImmersionRig', 'AtmosphereRig', 'CinemaEnvironmentRig', 'SkyDome', 'CinemaShadowRig', 'CinemaResourceRig',
  'CoastalReflectionRig', 'PilotInterior', 'TrafficLayer', 'PoiLetters', 'TrafficTracers', 'EncounterFeelRig',
  'SatNightLite', 'TerrainShadowRig', 'LandmarkMonuments', 'MonumentModels', 'PrecipLayer', 'WaterStrike', 'Contrail',
  'PlayerGroundShadow', 'SatDepthRig',
  // FlyScene, inside worldRoot
  'AirportOperationsLayer', 'AirportAreas', 'EarthSurfaceLayer', 'SatBuildingLayer', 'SatRoadLayer', 'SatSkylineLayer',
  'HorizonFillLayer', 'SatGroundDetailLayer', 'SatClutterLayer', 'PlayerPlane',
  // FlyCanvas
  'Effects', 'NightGroundRig', 'LightBubbleRig', 'PhotoCapture', 'JuiceSystems', 'PerfGovernor',
  // FlyMode, DOM
  'LabelCanvas', 'FlyHUD', 'EncounterExperience', 'Minimap', 'InfoCard', 'InspectModal', 'SpotToast', 'Contracts',
  'Atlas', 'Logbook', 'HangarPanel', 'OperationsHUD', 'ArrivalBanner', 'WarpFlash', 'CrashFlash', 'PhotoModeBar',
  'JuiceHud', 'PauseMenu', 'AttributionBar', 'BootScreen', 'ExplorerGuide', 'AdventureExperience', 'EncounterMoment', 'ExitZone',
]);

const replaced = new Set([
  ...(FINISH_IMAGE_ON ? image : []),
  ...(FINISH_SKY_ON ? sky : []),
  ...(FINISH_CITY_ON ? city : []),
  ...(FINISH_LAND_ON ? land : []),
  ...(FINISH_AIRCRAFT_ON ? aircraft : []),
  ...(FINISH_COCKPIT_ON ? cockpit : []),
  ...(FINISH_FLIGHT_ON ? flight : []),
  ...(FINISH_SCREENS_ON ? screens : []),
  ...(FINISH_PACE_ON ? pace : []),
  ...(FINISH_NATURE_ON ? nature : []),
  ...(FINISH_LANDMARKS_ON ? landmarks : []),
  ...(FINISH_EFFECTS_ON ? effects : []),
  ...(FINISH_PHYSICS_ON ? physics : []),
  ...(FINISH_GAME_ON ? game : []),
  ...(FINISH_LIGHT_ON ? light : []),
  ...(FINISH_HOMES_ON ? homes : []),
  ...(FINISH_AIRPORTS_ON ? airports : []),
  ...(FINISH_NEWYEAR_ON ? newyear : []),
  ...(FINISH_LIFE_ON ? life : []),
]);

/** True while the part before the pass is still the one to mount. */
export const keep = (name) => !replaced.has(name);
