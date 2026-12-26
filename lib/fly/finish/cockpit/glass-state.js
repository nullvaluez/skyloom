import { FINISH_COCKPIT_CFG } from '../../finish-line.js';

/**
 * What the canopy remembers of the weather: water, ice and mist, each 0..1. Pure; dt in seconds.
 * Water comes with rain and with cloud, whose drops stay water far below freezing on a pane that is heated, and is blown off by speed; ice builds over a minute in freezing cloud and
 * leaves slowly; frost creeps into the corners in the deep cold high up; mist forms when a cold-soaked canopy comes
 * down into damp air.
 */
export const createGlassState = () => ({ wet: 0, ice: 0, frost: 0, mist: 0, soak: null, tempC: 0, run: 0 });
const clamp = (x) => Math.min(1, Math.max(0, x));
/** What a cloud puts on the pane, a second: at 190 m/s two thirds of it are wet after one second inside, and a second after it they are nearly dry. */
export const CLOUD_WATER = 0.8;
/** Below this no drop of a cloud wets the pane, and from here on all do. */
export const waterShare = (tempC) => (FINISH_COCKPIT_CFG.drops === true ? clamp((tempC + 18) / 12) : tempC > 0 ? 1 : 0);
const cloudWater = (tempC) => (FINISH_COCKPIT_CFG.drops === true ? CLOUD_WATER : 0.25) * waterShare(tempC);

export function stepGlass(g, dt, { rain = 0, inCloud = 0, tempC = 15, humid = 0.5, airspeed = 0 }) {
  const warm = tempC > 0 ? 1 : 0, water = cloudWater(tempC);
  g.wet = clamp(g.wet + dt * (0.8 * rain * warm + water * inCloud - g.wet * (0.12 + airspeed / 180)));
  const freezing = tempC < 0 && tempC > -20 ? 1 : 0;
  g.ice = clamp(g.ice + dt * (freezing * inCloud) / 75 - (dt * g.ice * (1 - inCloud)) / (tempC > 2 ? 8 : 40));
  g.frost += ((tempC < -34 ? 0.3 : 0) - g.frost) * Math.min(1, dt / (tempC > 0 ? 10 : 70));
  // A jump of the air is a warp, not weather: the canopy arrives as cold as it left its own air.
  if (g.soak === null || Math.abs(tempC - g.tempC) > 4) g.soak = tempC + (g.soak === null ? 0 : g.soak - g.tempC);
  g.tempC = tempC;
  // The canopy cools over two minutes and warms in half of one; while it is colder than damp air it mists over.
  g.soak += (tempC - g.soak) * Math.min(1, dt / (tempC > g.soak ? 30 : 120));
  g.mist = clamp(g.mist + dt * (0.25 * clamp((tempC - g.soak - 4) / 14) * humid - g.mist / 12));
  g.run += dt * Math.min(2.2, 0.12 + airspeed / 110); // metres the drops have crept along the glass
  return g;
}
