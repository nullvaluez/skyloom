import { clamp, smooth } from '../flight/core.js';

/**
 * The air round the aircraft, and when its water shows. One question for wings, vortex cores, the belt at
 * Mach 1 and contrails alike: how many grams a cubic metre fall out when this air is expanded or mixed?
 * Pascal, kelvin, metres. Pure numbers: scripts/finish/verify-effects.mjs runs it in node.
 */
const KELVIN = 273.15;
/** Saturation pressure over water, over ice (Magnus). */
export const eWater = (T) => 610.94 * Math.exp((17.625 * (T - KELVIN)) / (T - KELVIN + 243.04));
export const eIce = (T) => 611.21 * Math.exp((22.587 * (T - KELVIN)) / (T - KELVIN + 273.86));
export const pressureAt = (h) => (h < 11000 ? 101325 * (1 - 2.25577e-5 * Math.max(-500, h)) ** 5.25588 : 22632.1 * Math.exp(-(h - 11000) / 6341.6));

// Dry country, for places without a weather report: centre and reach in degrees (lat, lon).
const ARID = [
  [24, 10, 9, 24], [23, 47, 9, 14], [28, 62, 6, 14], [35, -112, 6, 9], [27, -109, 6, 6], [42, 88, 6, 22], [-25, 130, 7, 16], [-23, 18, 7, 6], [-24, -69, 7, 3], [-46, -69, 6, 3],
];
/** Share of the usual humidity the air over a place holds: about a third in a desert. */
export function dryness(latDeg, lonDeg) {
  let d = 0;
  for (const [lat, lon, a, o] of ARID) d = Math.max(d, Math.exp(-(((latDeg - lat) / a) ** 2) - ((lonDeg - lon) / o) ** 2));
  return 1 - 0.68 * smooth(0.15, 0.7, d);
}

/** T temperature, p pressure, e pressure of the vapour, rh humidity. */
export const createAir = () => ({ T: 288, p: 101325, e: 850, rh: 0.5 });
export function setAir(out, y, tempC, rh) {
  out.T = tempC + KELVIN;
  out.p = pressureAt(y);
  out.rh = clamp(rh, 0.03, 1);
  out.e = out.rh * eWater(out.T);
  return out;
}

/** Grams of water a cubic metre that fall out when this air is expanded to the share `part` of its pressure. */
export function condense(air, part) {
  const r = clamp(part, 0.12, 1);
  const T = air.T * r ** 0.2857;
  // The droplets give their heat back, so in warm air about a third stays vapour.
  const kept = 1 / (1 + 0.55 * Math.exp((T - 288) / 16));
  return Math.max(0, (air.e * r - eWater(T)) * kept * 2.167) / T;
}

/** Extinction a metre of that much water in droplets of a micron: a gram is a wall within a metre. */
export const extinction = (grams) => 1.25 * grams;

/**
 * Schmidt and Appleman: does an exhaust freeze into a trail here, 0..1? eta is the engine's efficiency.
 * Schumann's fit of the warmest air in which the mixing line still touches saturation.
 */
export function contrailForms(air, eta = 0.33) {
  const G = (1.25 * 1004 * air.p) / (0.622 * 43.2e6 * (1 - eta));
  const lg = Math.log(Math.max(1e-3, G - 0.053));
  const top = -46.46 + 9.43 * lg + 0.72 * lg * lg + KELVIN; // at saturation
  // Dry air needs to be colder by up to the slope's reach.
  const warmest = top - ((1 - air.rh) * eWater(top)) / G;
  return smooth(1.5, -1.5, air.T - warmest);
}

/** Relative humidity over ice: above 1 a trail lives on and grows. */
export const overIce = (air) => air.e / eIce(air.T);
