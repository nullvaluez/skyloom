import { isMobileGraphicsClass } from './device-class.js';
import { FLIGHT_FOCUS, FLIGHT_IMMERSION, WATER_DYNAMICS, SEA_STATE, SCENIC_FLIGHTS, DISTANT_CITY, SCENIC_LIGHT, SCENIC_SKY, SCENIC_ROOFS, NEIGHBORHOODS } from './fly-constants.js';
import { pinned } from './fly-pins.js';
import { WILD_CITY_ON } from './wild-earth.js';

const desktop = !!globalThis.window && !isMobileGraphicsClass();
export const SCENIC_LIGHT_ON = desktop && pinned(SCENIC_LIGHT, '__flyScenicLightOverride').enabled === true;
export const SCENIC_SKY_ON = desktop && pinned(SCENIC_SKY, '__flyScenicSkyOverride').enabled === true;
export const DISTANT_CITY_REQUESTED = pinned(DISTANT_CITY, '__flyDistantCityOverride').enabled === true;
export const neighborhoodPolicy = pinned(NEIGHBORHOODS, '__flyNeighborhoodsOverride');
export const NEIGHBORHOODS_ON = desktop && DISTANT_CITY_REQUESTED && (WILD_CITY_ON || neighborhoodPolicy.enabled === true);
export const SCENIC_ROOFS_ON = desktop && pinned(SCENIC_ROOFS, '__flyScenicRoofsOverride').enabled === true;

export const FLIGHT_IMMERSION_ON = pinned(FLIGHT_IMMERSION, '__flyFlightImmersionOverride').enabled === true;
export const WATER_DYNAMICS_ON = pinned(WATER_DYNAMICS, '__flyWaterDynamicsOverride').enabled === true &&
  pinned(SEA_STATE, '__flySeaStateOverride').enabled === true;
export const WATER_WAKE_ON = WATER_DYNAMICS_ON && FLIGHT_IMMERSION_ON;
export const WATER_SPRAY_ON = WATER_WAKE_ON && desktop &&
  pinned({enabled:true}, '__flyWaterSprayOverride').enabled === true;
export const FLIGHT_FOCUS_ON = pinned(FLIGHT_FOCUS, '__flyFlightFocusOverride').enabled === true;
export const SCENIC_FLIGHTS_ON = pinned(SCENIC_FLIGHTS, '__flyScenicFlightsOverride').enabled === true;
