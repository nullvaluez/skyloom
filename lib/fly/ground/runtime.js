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
 *
 * Once per install: the detail pack (public/materials/ow-ground-detail-v1) is
 * decoded in the world worker ('ground-detail') at the preset's detail size and
 * becomes two shared texture arrays (ratio colour, normal + height).
 */
import {
  DataArrayTexture,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  RGBAFormat,
  RGFormat,
  UnsignedByteType,
} from 'three';
import { installGround } from './index.js';
import { registerShadowCasters } from '../light/index.js';
import { groundTileUniforms, groundUniforms, patchGroundMaterial, setGroundDetailLayers, setGroundTile } from './material.js';
import detailManifest from '../../../public/materials/ow-ground-detail-v1/manifest.json' with { type: 'json' };
import { GROUND, maskSizeFor } from './config.js';
import { tileWidthM } from './grid.js';
import { worldScheduler } from '../world/world-pump.js';
import { worldPreset } from '../world/preset.js';

export const groundMaskStats = { requested: 0, attached: 0, failed: 0, dropped: 0, bytes: 0, resident: 0, normalMaps: 0, casters: 0, coast: {}, coastMoved: 0, lastError: null };
export const groundDetailStats = { state: 'idle', size: 0, layers: 0, bytes: 0, lastError: null };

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

/**
 * The tile as a terrain shadow caster (the light stream's registry; far cascade).
 * With OW_LIGHT off the registry only sets castShadow, which three-tile re-stamps
 * from its root every frame, so the previous shadow rig sees no change.
 */
function registerTileCaster(material, u, model, g) {
  if (u.caster) {
    u.caster.update([model]);
    return;
  }
  u.caster = registerShadowCasters(`ground/${g.z}/${g.x}/${g.y}`, [model], { maxCascade: GROUND.shadow.maxCascade });
  groundMaskStats.casters++;
  material.addEventListener('dispose', () => {
    u.caster?.dispose();
    u.caster = null;
    groundMaskStats.casters--;
  });
}

/** The tile's shading normal map (from the grid job) as a texture on its material. */
function attachNormalMap(material, u, nm) {
  if (u.nmap.value) {
    u.nmap.value.dispose();
    u.nmap.value = null;
    u.nmapOn.value = 0;
    groundMaskStats.normalMaps--;
  }
  if (!nm?.data) return;
  const n = nm.res + 1;
  const t = new DataTexture(nm.data, n, n, RGFormat, UnsignedByteType);
  t.unpackAlignment = 1;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.flipY = false;
  t.needsUpdate = true;
  u.nmap.value = t;
  u.nmapOn.value = 1;
  groundMaskStats.normalMaps++;
  if (!u.nmapDispose) {
    u.nmapDispose = true;
    material.addEventListener('dispose', () => {
      if (u.nmap.value) {
        u.nmap.value.dispose();
        u.nmap.value = null;
        groundMaskStats.normalMaps--;
      }
    });
  }
}

/** Ask for the tile's mask and attach it when it arrives (once per material). */
function attachMask(material, model) {
  const g = model?.geometry?.userData?.owGround;
  const u = groundTileUniforms(material);
  if (!g || !u) return;
  if (u.framed !== model.geometry) {
    setGroundTile(material, g.z, g.x, g.y);
    u.framed = model.geometry;
    attachNormalMap(material, u, g.nmap);
    registerTileCaster(material, u, model, g);
  }
  if (u.requested) return;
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
      photo: GROUND.mask.photo,
    },
    { priority, meta: { stream: 'ground', z, x, y } },
  ).then((res) => {
    if (disposed || !res?.rgba) return;
    const coast = res.stats?.coast;
    if (coast && coast !== 'off') {
      groundMaskStats.coast[coast] = (groundMaskStats.coast[coast] || 0) + 1;
      groundMaskStats.coastMoved += res.stats.coastMoved || 0;
    }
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
    return canopyBand();
  },
};

// ── Detail pack ─────────────────────────────────────────────────────────────
let detail = null; // { size, alb, nrm } once built (kept across remounts: it is static content)

function detailSize() {
  return worldPreset()?.ground?.detailSize ?? 512;
}

function arrayTexture(rgba, size, count) {
  const t = new DataArrayTexture(rgba, size, size, count);
  t.format = RGBAFormat;
  t.type = UnsignedByteType;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.flipY = false;
  t.needsUpdate = true;
  return t;
}

function bindDetail() {
  groundUniforms.uGroundAlb.value = detail.alb;
  groundUniforms.uGroundNrm.value = detail.nrm;
  groundUniforms.uGroundDetailOn.value = 1;
}

function loadDetail() {
  setGroundDetailLayers(detailManifest.layers);
  if (detail) {
    bindDetail();
    return;
  }
  const s = worldScheduler();
  if (!s || groundDetailStats.state === 'loading') return;
  const size = detailSize();
  const layers = [...detailManifest.layers].sort((a, b) => a.layer - b.layer);
  const base = GROUND.detail.base;
  groundDetailStats.state = 'loading';
  const job = (name, files) =>
    // Behind the first near terrain (priority is metres from the camera).
    s.request(`ground/detail/${name}/${size}`, 'ground-detail', { base, size, files }, { priority: 1500, meta: { stream: 'ground' } });
  Promise.all([job('alb', layers.map((l) => l.files.albedoRatio)), job('nrm', layers.map((l) => l.files.normalHeight))])
    .then(([a, n]) => {
      if (!a?.rgba || !n?.rgba) throw new Error('detail pack: empty result');
      const bytes = a.rgba.byteLength + n.rgba.byteLength;
      s.post(`ground/detail/attach#${++serial}`, {
        kind: 'ground-detail-attach',
        priority: 0,
        estMs: 0.2,
        bytes,
        meta: { stream: 'ground' },
        run: (budget) => {
          detail = { size, alb: arrayTexture(a.rgba, size, a.count), nrm: arrayTexture(n.rgba, size, n.count) };
          if (active) bindDetail();
          budget.spend(bytes);
          Object.assign(groundDetailStats, { state: 'ready', size, layers: a.count, bytes: Math.round((bytes * 4) / 3) });
        },
      });
    })
    .catch((e) => {
      groundDetailStats.state = 'failed';
      groundDetailStats.lastError = String(e?.message ?? e);
    });
}

/** Per frame (the mount's frame hook): the water's wave clock. */
export function groundFrame(seconds) {
  // Wraps after about 1.7 h (a phase jump once then; fp32 keeps the phase to a few mrad).
  groundUniforms.uGroundWave.value.x = (seconds * GROUND.water.waves.speed) % 6283.185;
  // The scheduler can come up after the mount: ask once it is there.
  if (active && !detail && groundDetailStats.state === 'idle') loadDetail();
}

/** The canopy surface's fade-in band [start, end] (true metres): the preset's tree reach. */
function canopyBand() {
  const M = GROUND.material;
  const far = worldPreset()?.forest?.treeFarM ?? M.canopyTreeFarM;
  return [M.canopyStartK * far, far];
}

/** Install the ground (idempotent). Returns an uninstall function. */
export function startGround() {
  const token = {};
  active = token;
  const band = canopyBand();
  groundUniforms.uGroundCanopy.value.x = band[0];
  groundUniforms.uGroundCanopy.value.y = band[1];
  installGround(groundImpl);
  loadDetail();
  return () => {
    if (active !== token) return;
    active = null;
    installGround(null);
    groundUniforms.uGroundDetailOn.value = 0;
  };
}
