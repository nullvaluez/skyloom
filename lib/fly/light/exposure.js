/**
 * ONE WORLD LIGHT: exposure in one place (light report §5 step 5).
 *
 * One number scales the scene-linear frame, once, immediately before the
 * display curve (AgX). It is metered from the law's scene illuminance, not
 * from a histogram, so a white aircraft entering the view cannot pump it, and
 * not from the clock, so nothing is keyed by time of day:
 *   stops = baseStops + clamp(adapt * log2(refIlluminance / sceneE), min, max)
 * Partial adaptation (adapt < 1) keeps night darker than day and golden hour
 * lower than noon. Damped in log space; a jump past snapStops is taken at once.
 * Pure: no three, no DOM.
 */
import { LIGHT_CONFIG } from './config.js';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

/** The exposure, in stops, the law asks for at this scene illuminance. */
export function exposureTargetStops(sceneE, cfg = LIGHT_CONFIG.exposure) {
  const e = Math.max(1e-6, Number.isFinite(sceneE) ? sceneE : cfg.refIlluminance);
  return cfg.baseStops + clamp(cfg.adapt * Math.log2(cfg.refIlluminance / e), cfg.minStops, cfg.maxStops);
}

/** One damped step toward the target, in stops. `snap` forces the target. */
export function stepExposureStops(current, target, dt, snap = false, cfg = LIGHT_CONFIG.exposure) {
  if (!Number.isFinite(current) || snap || Math.abs(target - current) > cfg.snapStops) return target;
  const k = 1 - Math.exp(-Math.max(0, dt) / Math.max(1e-3, cfg.tauSec));
  return current + (target - current) * k;
}

/** Bloom reads the frame before exposure: its threshold in pre-exposure units. */
export function bloomThresholdPre(exposure, cfg = LIGHT_CONFIG.exposure) {
  return cfg.bloomThreshold / Math.max(1e-4, exposure);
}
