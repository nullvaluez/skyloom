import {
  FINISH_AIRCRAFT, FINISH_AIRLINERS, FINISH_CITY, FINISH_COCKPIT, FINISH_FLIGHT,
  FINISH_IMAGE, FINISH_LAND, FINISH_SCREENS, FINISH_SKY,
  FINISH_EFFECTS, FINISH_GAME, FINISH_LANDMARKS, FINISH_NATURE, FINISH_PACE, FINISH_PHYSICS,
  FINISH_AIRPORTS, FINISH_HOMES, FINISH_LIGHT, FINISH_NEWYEAR, FINISH_LIFE, FINISH_CABINS, FINISH_ARRIVAL, FINISH_WAY, FINISH_ROCKET, FINISH_WING, FINISH_SPOTTERS, FINISH_LANDING,
  FINISH_FOOT, FINISH_NUMBERS, FINISH_STEADY, FINISH_DOORSTEP, FINISH_ADDRESS, FINISH_US, FINISH_WHOLE,
  FINISH_ENCOUNTERS, FINISH_FLIGHT_DETAIL, FINISH_XMAS,
} from './fly-constants.js';
import { isMobileGraphicsClass } from './device-class.js';
import { installUrlFlags, pinned } from './fly-pins.js';

/**
 * FINISH LINE (FLY_FINISH_LINE.md): the one reader of its owner blocks.
 *
 * Every `_ON` is fixed for the page, so it may decide shader text, workers,
 * buffers and which component mounts. The pass is for the desktop at High and
 * Ultra: a touch device, or a player who saved Medium or Low, boots the game
 * before it. Changing the quality during a flight never switches a system;
 * the new choice counts from the next page load. A worker has no pins and no
 * storage: send it the answer.
 */
// The flags of the address first (launch-pass.js does the same): whoever loads this file before anybody else would settle every switch without them.
if (globalThis.window?.location && !globalThis.window.__flyUrlFlags) installUrlFlags();
export const FINISH_IMAGE_CFG = pinned(FINISH_IMAGE, '__flyFinishImageOverride');
export const FINISH_SKY_CFG = pinned(FINISH_SKY, '__flyFinishSkyOverride');
export const FINISH_CITY_CFG = pinned(FINISH_CITY, '__flyFinishCityOverride');
export const FINISH_LAND_CFG = pinned(FINISH_LAND, '__flyFinishLandOverride');
export const FINISH_AIRCRAFT_CFG = pinned(FINISH_AIRCRAFT, '__flyFinishAircraftOverride');
export const FINISH_AIRLINERS_CFG = pinned(FINISH_AIRLINERS, '__flyFinishAirlinersOverride');
export const FINISH_COCKPIT_CFG = pinned(FINISH_COCKPIT, '__flyFinishCockpitOverride');
export const FINISH_FLIGHT_CFG = pinned(FINISH_FLIGHT, '__flyFinishFlightOverride');
export const FINISH_SCREENS_CFG = pinned(FINISH_SCREENS, '__flyFinishScreensOverride');
export const FINISH_PACE_CFG = pinned(FINISH_PACE, '__flyFinishPaceOverride');
export const FINISH_NATURE_CFG = pinned(FINISH_NATURE, '__flyFinishNatureOverride');
export const FINISH_LANDMARKS_CFG = pinned(FINISH_LANDMARKS, '__flyFinishLandmarksOverride');
export const FINISH_EFFECTS_CFG = pinned(FINISH_EFFECTS, '__flyFinishEffectsOverride');
export const FINISH_PHYSICS_CFG = pinned(FINISH_PHYSICS, '__flyFinishPhysicsOverride');
export const FINISH_GAME_CFG = pinned(FINISH_GAME, '__flyFinishGameOverride');
export const FINISH_LIGHT_CFG = pinned(FINISH_LIGHT, '__flyFinishLightOverride');
export const FINISH_HOMES_CFG = pinned(FINISH_HOMES, '__flyFinishHomesOverride');
export const FINISH_AIRPORTS_CFG = pinned(FINISH_AIRPORTS, '__flyFinishAirportsOverride');
export const FINISH_NEWYEAR_CFG = pinned(FINISH_NEWYEAR, '__flyFinishNewyearOverride');
export const FINISH_ROCKET_CFG = pinned(FINISH_ROCKET, '__flyFinishRocketOverride');
export const FINISH_LIFE_CFG = pinned(FINISH_LIFE, '__flyFinishLifeOverride');
export const FINISH_SPOTTERS_CFG = pinned(FINISH_SPOTTERS, '__flyFinishSpottersOverride');
export const FINISH_WING_CFG = pinned(FINISH_WING, '__flyFinishWingOverride');
export const FINISH_LANDING_CFG = pinned(FINISH_LANDING, '__flyFinishLandingOverride');
export const FINISH_FOOT_CFG = pinned(FINISH_FOOT, '__flyFinishFootOverride');
export const FINISH_NUMBERS_CFG = pinned(FINISH_NUMBERS, '__flyFinishNumbersOverride');
export const FINISH_STEADY_CFG = pinned(FINISH_STEADY, '__flyFinishSteadyOverride');
export const FINISH_DOORSTEP_CFG = pinned(FINISH_DOORSTEP, '__flyFinishDoorstepOverride');
export const FINISH_ADDRESS_CFG = pinned(FINISH_ADDRESS, '__flyFinishAddressOverride');
export const FINISH_US_CFG = pinned(FINISH_US, '__flyFinishUsOverride');
export const FINISH_CABINS_CFG = pinned(FINISH_CABINS, '__flyFinishCabinsOverride');
export const FINISH_ARRIVAL_CFG = pinned(FINISH_ARRIVAL, '__flyFinishArrivalOverride');
export const FINISH_WAY_CFG = pinned(FINISH_WAY, '__flyFinishWayOverride');
export const FINISH_WHOLE_CFG = pinned(FINISH_WHOLE, '__flyFinishWholeOverride');
export const FINISH_ENCOUNTERS_CFG = pinned(FINISH_ENCOUNTERS, '__flyFinishEncountersOverride');
export const FINISH_FLIGHT_DETAIL_CFG = pinned(FINISH_FLIGHT_DETAIL, '__flyFinishFlightDetailOverride');
export const FINISH_XMAS_CFG = pinned(FINISH_XMAS, '__flyFinishXmasOverride');

function desktopTier() {
  if (!globalThis.window || isMobileGraphicsClass()) return false;
  try {
    // The key is lib/fly/fly-settings.js QUALITY_TIER_KEY. With nothing saved a desktop plays the new game, also where its start is measured at Medium or Low.
    return !['medium', 'low'].includes(globalThis.window.localStorage.getItem('fly-quality-tier'));
  } catch {
    return true;
  }
}

const allowed = desktopTier();
export const FINISH_IMAGE_ON = allowed && FINISH_IMAGE_CFG.enabled === true;
export const FINISH_SKY_ON = allowed && FINISH_SKY_CFG.enabled === true;
export const FINISH_CITY_ON = allowed && FINISH_CITY_CFG.enabled === true;
export const FINISH_LAND_ON = allowed && FINISH_LAND_CFG.enabled === true;
export const FINISH_AIRCRAFT_ON = allowed && FINISH_AIRCRAFT_CFG.enabled === true;
export const FINISH_AIRLINERS_ON = FINISH_AIRCRAFT_ON && FINISH_AIRLINERS_CFG.enabled === true;
export const FINISH_COCKPIT_ON = allowed && FINISH_COCKPIT_CFG.enabled === true;
export const FINISH_FLIGHT_ON = allowed && FINISH_FLIGHT_CFG.enabled === true;
export const FINISH_SCREENS_ON = allowed && FINISH_SCREENS_CFG.enabled === true;
export const FINISH_PACE_ON = allowed && FINISH_PACE_CFG.enabled === true;
export const FINISH_NATURE_ON = allowed && FINISH_NATURE_CFG.enabled === true;
export const FINISH_LANDMARKS_ON = allowed && FINISH_LANDMARKS_CFG.enabled === true;
export const FINISH_EFFECTS_ON = allowed && FINISH_EFFECTS_CFG.enabled === true;
export const FINISH_PHYSICS_ON = allowed && FINISH_PHYSICS_CFG.enabled === true;
export const FINISH_GAME_ON = allowed && FINISH_GAME_CFG.enabled === true;
export const FINISH_LIGHT_ON = allowed && FINISH_LIGHT_CFG.enabled === true;
export const FINISH_HOMES_ON = allowed && FINISH_HOMES_CFG.enabled === true;
export const FINISH_AIRPORTS_ON = allowed && FINISH_AIRPORTS_CFG.enabled === true;
export const FINISH_NEWYEAR_ON = allowed && FINISH_NEWYEAR_CFG.enabled === true;
export const FINISH_ROCKET_ON = allowed && FINISH_ROCKET_CFG.enabled === true;
export const FINISH_LIFE_ON = allowed && FINISH_LIFE_CFG.enabled === true;
export const FINISH_SPOTTERS_ON = allowed && FINISH_SPOTTERS_CFG.enabled === true;
export const FINISH_WING_ON = FINISH_AIRCRAFT_ON && FINISH_FLIGHT_ON && FINISH_EFFECTS_ON && FINISH_IMAGE_ON && FINISH_SKY_ON && FINISH_WING_CFG.enabled === true;
export const FINISH_LANDING_ON = FINISH_PHYSICS_ON && FINISH_FLIGHT_ON && FINISH_SCREENS_ON && FINISH_LANDING_CFG.enabled === true;
export const FINISH_FOOT_ON = FINISH_PHYSICS_ON && FINISH_FLIGHT_ON && FINISH_SCREENS_ON && FINISH_FOOT_CFG.enabled === true;
/** Every aircraft has a way out of its own (finish/foot/exit/), and its hull an opening while somebody stands in its door. */
export const FOOT_EXITS_ON = FINISH_FOOT_ON && FINISH_FOOT_CFG.exits === true;
/** The ground at one's feet, once somebody is out of the aircraft (finish/foot/ground/). */
export const FOOT_GROUND_ON = FINISH_FOOT_ON && FINISH_LAND_ON && FINISH_FOOT_CFG.ground === true;
/** The world is another one for whoever stands in it (finish/foot/world/). */
export const FOOT_WORLD_ON = FINISH_FOOT_ON && FINISH_FOOT_CFG.world === true;
export const FINISH_NUMBERS_ON = FINISH_HOMES_ON && FINISH_NUMBERS_CFG.enabled === true;
export const FINISH_STEADY_ON = FINISH_PACE_ON && FINISH_STEADY_CFG.enabled === true;
export const FINISH_DOORSTEP_ON = FINISH_HOMES_ON && FINISH_DOORSTEP_CFG.enabled === true;
export const FINISH_ADDRESS_ON = FINISH_NUMBERS_ON && FINISH_SCREENS_ON && FINISH_ADDRESS_CFG.enabled === true;
const US_ON = allowed && FINISH_US_CFG.enabled === true;
export const US_PAINTS_ON = US_ON && FINISH_AIRCRAFT_ON && FINISH_US_CFG.paints === true;
export const PAINTS_OPEN = US_ON && FINISH_US_CFG.open === true;
export const US_PLAIN_ON = US_ON && FINISH_AIRCRAFT_ON && FINISH_US_CFG.plain === true;
export const US_TOWERS_ON = US_ON && FINISH_CITY_ON && FINISH_US_CFG.towers === true;
export const US_LANDMARKS_ON = US_ON && FINISH_LANDMARKS_ON && FINISH_US_CFG.landmarks === true;
export const FINISH_CABINS_ON = FINISH_COCKPIT_ON && FINISH_CABINS_CFG.enabled === true;
/** The World Pass under the new areas: height maps, forest and far towns. HOMES draws nothing without them. */
export const FINISH_WHOLE_ON = FINISH_WHOLE_CFG.enabled === true && (FINISH_HOMES_ON || FINISH_NATURE_ON || FINISH_CITY_ON || FINISH_LAND_ON);
/** Will the next page load have it too? What is saved by then decides. */
export const wholeNextTime = () => FINISH_WHOLE_ON && desktopTier();
export const FINISH_ENCOUNTERS_ON = allowed && FINISH_ENCOUNTERS_CFG.enabled === true;
export const TWILIGHT_ON = FINISH_ENCOUNTERS_ON && FINISH_ROCKET_ON && FINISH_ENCOUNTERS_CFG.twilight === true;
export const FINISH_FLIGHT_DETAIL_ON = FINISH_FLIGHT_ON && FINISH_FLIGHT_DETAIL_CFG.enabled === true;
export const FINISH_XMAS_ON = FINISH_HOMES_ON && FINISH_XMAS_CFG.enabled === true;
export const FINISH_WAY_ON = FINISH_SCREENS_ON && FINISH_WAY_CFG.enabled === true;
export const FINISH_ARRIVAL_ON = FINISH_SCREENS_ON && FINISH_ARRIVAL_CFG.enabled === true; // it stands in front of the finish pass's own title
