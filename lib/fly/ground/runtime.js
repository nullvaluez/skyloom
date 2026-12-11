/**
 * ONE WORLD GROUND: the main-thread implementation installed behind
 * lib/fly/ground/index.js (installGround). Mounted by
 * components/fly/ground/GroundLayer.jsx inside FlyScene's OW GROUND block; the
 * mount owns install and uninstall, so with the stream off nothing here runs.
 *
 * Per tile: the material hook patches the tile's material (material.js) and
 * asks the world worker for the tile's mask ('ground-mask'); the mask becomes a
 * DataTexture in a world scheduler task (its upload bytes paced by the one
 * pipeline allowance) and is disposed with the material.
 */
import { DataTexture, LinearFilter, RGBAFormat, UnsignedByteType } from 'three';
import { installGround } from './index.js';
import { groundTileUniforms, patchGroundMaterial } from './material.js';
import { GROUND, maskSizeFor } from './config.js';
import { tileWidthM } from './grid.js';
import { worldScheduler } from '../world/world-pump.js';
import { worldPreset } from '../world/preset.js';

export const groundMaskStats = { requested: 0, attached: 0, failed: 0, dropped: 0, bytes: 0, resident: 0, lastError: null };

let active = null;
let serial = 0;

function anisotropy() {
  return worldPreset()?.ground?.anisotropy ?? 16;
}

function maskSize(z) {
  const row = worldPreset()?.ground;
  if (!row) return maskSizeFor(z);
  return z >= GROUND.grid.nearZ ? row.maskNear : row.maskFar;
}

/** Ask for the tile's mask and attach it when it arrives (once per material). */
function attachMask(material, model) {
  const g = model?.geometry?.userData?.owGround;
  const u = groundTileUniforms(material);
  if (!g || !u || u.requested) return;
  const s = worldScheduler();
  if (!s) return;
  u.requested = true;
  const { z, x, y } = g;
  const key = `ground/mask/${z}/${x}/${y}`;
  const priority = tileWidthM(z, y) * 1.25; // just behind the tile's own grid
  let disposed = false;
  let tex = null;
  material.addEventListener('dispose', () => {
    disposed = true;
    if (tex) {
      tex.dispose();
      groundMaskStats.resident--;
    }
  });
  groundMaskStats.requested++;
  s.request(
    key,
    'ground-mask',
    {
      z, x, y, size: maskSize(z),
      vector: { tileJson: GROUND.mask.tileJson, cacheName: GROUND.mask.cacheName, timeoutMs: 20000 },
      dem: { url: GROUND.dem.url, cacheName: GROUND.dem.cacheName, timeoutMs: GROUND.dem.timeoutMs },
    },
    { priority, meta: { stream: 'ground', z, x, y } },
  ).then((res) => {
    if (disposed || !res?.rgba) return;
    const bytes = res.rgba.byteLength;
    s.post(`${key}#${++serial}`, {
      kind: 'ground-mask-attach',
      priority,
      estMs: 0.1,
      bytes,
      meta: { stream: 'ground', z, x, y },
      run: (budget) => {
        if (disposed) return;
        tex = new DataTexture(res.rgba, res.size, res.size, RGBAFormat, UnsignedByteType);
        tex.magFilter = LinearFilter;
        tex.minFilter = LinearFilter;
        tex.generateMipmaps = false;
        tex.flipY = false;
        tex.needsUpdate = true;
        u.mask.value = tex;
        u.maskOn.value = 1;
        budget.spend(bytes);
        groundMaskStats.attached++;
        groundMaskStats.resident++;
        groundMaskStats.bytes += bytes;
      },
    });
  }).catch((e) => {
    u.requested = false; // the next tile-loaded for this material asks again
    groundMaskStats.failed++;
    groundMaskStats.lastError = String(e?.message ?? e);
  });
}

/** The implementation object (exported for the prewarm twin and the gates). */
export const groundImpl = {
  applyGroundMaterial(material, model) {
    if (!patchGroundMaterial(material)) return false;
    // The photo is sampled at the preset's anisotropy (FlyScene's tile hook
    // reads this before its tier default).
    material.userData.owGroundAnisotropy = anisotropy();
    if (model) attachMask(material, model);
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
