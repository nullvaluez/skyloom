/**
 * ONE WORLD LIGHT: the lighting law (FLY_ONE_WORLD.md 4.1, light report §5
 * step 1). Pure and node-testable: no three, no DOM.
 *
 * Every number the lit world receives comes from ONE source, the physical
 * atmosphere's CPU mirror (lib/fly/atmosphere/runtime.js physSkyCpu), the
 * same medium whose tables draw the sky:
 *   - the sun's irradiance: sun illuminance x transmittance to the ground x
 *     the disc's visible share, less what the weather's deck and fog remove;
 *   - the sky's irradiance: the cosine-weighted integral (zenith and the 45
 *     degree ring) of the very sky the player sees: the physical radiance,
 *     the night floor and the weather veil the sky shader adds on top;
 *   - the ground bounce: the ground's mean reflectance times what lands on it;
 *   - the moon: the night key, scaled by phase and height;
 *   - the scene illuminance exposure meters on.
 * Nothing here is keyed by time of day: golden hour is warm because the sun's
 * light crossed more air, night is dark because the sun is gone.
 */
import * as M from '../atmosphere/model.js';
import { LIGHT_CONFIG } from './config.js';

const SIN45 = Math.SQRT1_2;
const UP45 = Math.pow(SIN45, 0.46);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, t) => a + (b - a) * t;
export const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

/**
 * The medium at one sample, per unit sun illuminance: transmittance to the
 * sun, the disc's visible share, and the zenith / 45-degree-ring / horizon
 * radiance. Cached on (h, muS) to the same tolerance physSkyCpu uses.
 */
export function createLawSampler(cpu) {
  const k = { h: NaN, muS: NaN, T: [1, 1, 1], vis: 1, zen: [0, 0, 0], r45: [0, 0, 0] };
  const ring = (h, muS) => {
    const a = M.skyRadiance(cpu.p, cpu.trans, cpu.ms, h, SIN45, 1, muS, 16);
    const b = M.skyRadiance(cpu.p, cpu.trans, cpu.ms, h, SIN45, 0, muS, 16);
    const c = M.skyRadiance(cpu.p, cpu.trans, cpu.ms, h, SIN45, -1, muS, 16);
    return [0, 1, 2].map((i) => (a[i] + 2 * b[i] + c[i]) / 4);
  };
  return function sample(h, muS) {
    if (Math.abs(h - k.h) <= 0.002 && Math.abs(muS - k.muS) <= 2e-4) return k;
    k.h = h;
    k.muS = muS;
    k.T = M.lookupTransmittance(cpu.p, cpu.trans, h, muS);
    k.vis = M.sunVisibility(cpu.p, h, muS);
    k.zen = M.skyRadiance(cpu.p, cpu.trans, cpu.ms, h, 1, 1, muS, 16);
    k.r45 = ring(h, muS);
    return k;
  };
}

/** The sky shader's layers on one radiance, as cinemaSky draws them (saturation 1 on the path). */
function shown(L, illum, up, sky, i) {
  const g = Math.max(0, L[i] * illum) + mix(sky.nightH[i], sky.nightZ[i], up) * sky.nightW;
  return Math.max(0, mix(g, mix(sky.veilH[i], sky.veilZ[i], up), sky.veilW));
}

/**
 * Evaluate the law.
 * input: {
 *   sample            createLawSampler(physSkyCpu())
 *   illum             PHYS_SKY.sunIlluminance
 *   sunDir, moonDir   TRUE unit vectors toward the bodies
 *   moonK             the moon's weight (phase x above-horizon x the sun gone)
 *   overcast, fog     0..1, eased by the weather's owner
 *   groundKm          height of the lit ground (km)
 *   sky: { nightW, veilW, nightH, nightZ, veilH, veilZ }  the sky shader's own layers
 * }
 * Writes and returns out = { sunE, moonE, skyE, bounceE, sceneE, sunEl }.
 */
export function evaluateLight(input, out = newLightOut(), cfg = LIGHT_CONFIG.law) {
  const { sample, illum, sunDir, moonDir, sky } = input;
  const overcast = clamp(input.overcast ?? 0, 0, 1);
  const fog = clamp(input.fog ?? 0, 0, 1);
  const h = clamp(input.groundKm ?? cfg.groundFallbackKm, 0.001, 12);
  const muS = clamp(sunDir[1], -1, 1);
  const s = sample(h, muS);
  const weather = (1 - cfg.overcastDirect * overcast) * (1 - cfg.fogDirect * fog);
  for (let i = 0; i < 3; i++) out.sunE[i] = illum * s.T[i] * s.vis * weather;
  const mk = clamp(input.moonK ?? 0, 0, 1) * weather * cfg.moonIlluminance;
  for (let i = 0; i < 3; i++) out.moonE[i] = mk * cfg.moonColor[i];
  // The sky the player sees, integrated over the upper hemisphere: zenith and
  // the 45-degree ring, cosine-weighted (the quadrature physSkyCpu uses).
  for (let i = 0; i < 3; i++) {
    const z = shown(s.zen, illum, 1, sky, i);
    const r = shown(s.r45, illum, UP45, sky, i);
    out.skyE[i] = (Math.PI * (z + 2 * r)) / 3 + cfg.airglow[i];
  }
  const muM = Math.max(0, moonDir[1]);
  const muP = Math.max(0, muS);
  for (let i = 0; i < 3; i++) {
    const ground = out.sunE[i] * muP + out.skyE[i] + out.moonE[i] * muM;
    out.bounceE[i] = cfg.bounceAlbedo[i] * ground;
  }
  out.sceneE = lum(out.sunE) * muP + lum(out.skyE) + lum(out.moonE) * muM;
  out.sunEl = (Math.asin(muS) * 180) / Math.PI;
  return out;
}

export function newLightOut() {
  return { sunE: [0, 0, 0], moonE: [0, 0, 0], skyE: [0, 0, 0], bounceE: [0, 0, 0], sceneE: 0, sunEl: 90 };
}
