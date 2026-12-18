// Resolve once after app/page.js installs URL pins. The shell must stay engine-free.
import { FAST_START, CLOUD_ARRIVAL, AVIATION_MOTION, FIRST_FLIGHT, LOW_SUN_BALANCE } from './fly-constants.js';
import { installUrlFlags, pinned } from './fly-pins.js';

// This reader now runs in the page bundle, ahead of the engine.
if (globalThis.window?.location && !globalThis.window.__flyUrlFlags) installUrlFlags();

export const FAST_START_ACTIVE = pinned(FAST_START, '__flyFastStartOverride');
export const CLOUD_ARRIVAL_ACTIVE = pinned(CLOUD_ARRIVAL, '__flyCloudArrivalOverride');
export const AVIATION_MOTION_ACTIVE = pinned(AVIATION_MOTION, '__flyAviationMotionOverride');
export const FIRST_FLIGHT_ACTIVE = pinned(FIRST_FLIGHT, '__flyFirstFlightOverride');
export const LOW_SUN_BALANCE_ACTIVE = pinned(LOW_SUN_BALANCE, '__flyLowSunBalanceOverride');

const blocks = {
  FAST_START: FAST_START_ACTIVE,
  CLOUD_ARRIVAL: CLOUD_ARRIVAL_ACTIVE,
  AVIATION_MOTION: AVIATION_MOTION_ACTIVE,
  FIRST_FLIGHT: FIRST_FLIGHT_ACTIVE,
  LOW_SUN_BALANCE: LOW_SUN_BALANCE_ACTIVE,
};

export function launchPassOn(name, sub) {
  const block = blocks[name];
  return block?.enabled === true && (sub === undefined || block[sub] === true);
}

export const FAST_START_ON = launchPassOn('FAST_START');
export const CLOUD_ARRIVAL_ON = launchPassOn('CLOUD_ARRIVAL');
export const AVIATION_MOTION_ON = launchPassOn('AVIATION_MOTION');
export const FIRST_FLIGHT_ON = launchPassOn('FIRST_FLIGHT');
export const LOW_SUN_BALANCE_ON = launchPassOn('LOW_SUN_BALANCE');
