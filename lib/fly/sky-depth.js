import { pinned } from './fly-pins.js';
import { SKY_DEPTH } from './fly-constants.js';

export const skyDepth = () => pinned(SKY_DEPTH, '__flySkyDepthOverride');

export function skyDepthOn() {
  return skyDepth().enabled === true;
}

/**
 * Shader text is chosen once at module load (like PHYS_SKY), so the flag-off
 * programs are byte-identical; the per-frame look-tier weight then rides a
 * uniform that is exactly 0 off High/Ultra or on the mobile class.
 */
export const SKY_DEPTH_TEXT_ON = skyDepthOn();

/**
 * Ease a 0/1 look-tier target so a governor rung change never steps exposure
 * or the cloud deck. Pure: returns the next weight.
 */
export function easeSkyDepth(current, allowed, dt, cfg = skyDepth()) {
  const target = allowed ? 1 : 0;
  const c = Number.isFinite(current) ? current : target;
  const tau = Math.max(1e-3, cfg.easeSec ?? 0.8);
  const step = 1 - Math.exp(-Math.max(0, Math.min(0.25, Number.isFinite(dt) ? dt : 0.016)) / tau);
  const next = c + (target - c) * step;
  return Math.abs(next - target) < 1e-3 ? target : next;
}

/**
 * Distant glow discs (glow-points.js). Shared plain uniform holders, merged
 * into every GlowPoints material only when SKY_DEPTH_TEXT_ON:
 *   uGlowDepthW  the eased look-tier weight (0 = authored footprint exactly)
 *   uGlowDepthK  x = DPR share of the authored min footprint, y = far taper share
 */
export const GLOW_DEPTH_UNIFORMS = { uGlowDepthW: { value: 0 }, uGlowDepthK: { value: [1, 1] } };

export function glowDprK(dpr, cfg = skyDepth()) {
  const ref = Math.max(0.5, cfg.glowDprRef ?? 2);
  const d = Number.isFinite(dpr) && dpr > 0 ? dpr : ref;
  return Math.min(1, Math.max(cfg.glowMinK ?? 0.6, d / ref));
}

export function setGlowDepth(w, cfg = skyDepth(), renderScale = 1) {
  GLOW_DEPTH_UNIFORMS.uGlowDepthW.value = Number.isFinite(w) ? Math.max(0, Math.min(1, w)) : 0;
  const k = GLOW_DEPTH_UNIFORMS.uGlowDepthK.value;
  k[0] = glowDprK(renderScale, cfg);
  k[1] = Math.min(1, Math.max(0.5, cfg.glowFarK ?? 0.8));
}
