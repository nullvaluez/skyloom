/**
 * ONE WORLD GROUND: the main-thread implementation installed behind
 * lib/fly/ground/index.js (installGround). Mounted by
 * components/fly/ground/GroundLayer.jsx inside FlyScene's OW GROUND block; the
 * mount owns install and uninstall, so with the stream off nothing here runs.
 */
import { installGround } from './index.js';
import { patchGroundMaterial } from './material.js';
import { worldPreset } from '../world/preset.js';

let active = null;

function anisotropy() {
  return worldPreset()?.ground?.anisotropy ?? 16;
}

/** The implementation object (exported for the prewarm twin and the gates). */
export const groundImpl = {
  applyGroundMaterial(material /* , model */) {
    if (!patchGroundMaterial(material)) return false;
    // The photo is sampled at the preset's anisotropy (FlyScene's tile hook
    // reads this before its tier default).
    material.userData.owGroundAnisotropy = anisotropy();
    return true;
  },
  groundCanopyBand() {
    // The canopy surface is not drawn yet, so no band is published: the
    // forest keeps its trees to its own reach.
    return null;
  },
};

/** Install the ground (idempotent). Returns an uninstall function. */
export function startGround() {
  const token = {};
  active = token;
  installGround(groundImpl);
  return () => {
    if (active !== token) return;
    active = null;
    installGround(null);
  };
}
