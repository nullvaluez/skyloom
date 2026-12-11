/**
 * ONE WORLD GROUND: the one ground material (main thread).
 *
 * The terrain tile's MeshStandardMaterial (three-tile's TileMaterial: the
 * satellite photo as `map`) gets the world bend and ONE onBeforeCompile. The
 * patch writes only the standard inputs (diffuseColor, normal, roughnessFactor,
 * metalnessFactor, totalEmissiveRadiance); three's lighting chunks and
 * everything after them (lights, outgoing light, fog, tone mapping, colour
 * space) stay exactly as three ships them. No light, ambient, haze, exposure or
 * baked shading of its own: the relief reads because the grid's vertex normals
 * are the DEM's real slope and three's scene lights (or the light core) light
 * them. The shader text is material-glsl.js (node gate:
 * scripts/verify-ow-ground-shader.mjs).
 *
 * Colour: the photo x the regional colour ratio (the shared z11 reference atlas
 * that lib/fly/r25-ground.js keeps on the camera; read here, never written),
 * then near the camera the class-chosen scanned detail as a ratio of mean 1
 * (the detail pack, public/materials/ow-ground-detail-v1), hex-tiled. Steep
 * faces fade the stretched photo to its local mean and take projected rock.
 *
 * Per tile (per-material uniform holders, one shared program):
 *   uGroundMask    the tile's RGBA8 mask (lib/fly/ground/mask.js); a 1x1 "dry,
 *                  photo class" texel until the worker's mask arrives
 *   uGroundMaskOn  0 -> 1 when the mask is attached
 *   uGroundTile / uGroundOrigin / uGroundRefXf  the tile's metric frame, hex
 *                  anchor and colour-reference transform (setGroundTile)
 *   uGroundNmap / uGroundNmapOn  the tile's shading normal map (z >= 15), the DEM at
 *                  the tile's own level: the lighting normal where it exists
 *
 * Program key: GROUND.material.key (+ '-lod' when the LOD crossfade slot is
 * attached), registered in lib/fly/toy-world/world-bend.js; the prewarm twin is
 * built by the same function (lib/fly/prewarm.js addTerrainWarmMeshes).
 */
import { DataTexture, RGBAFormat, UnsignedByteType, Vector2, Vector3, Vector4 } from 'three';
import { applyBend, r25Uniforms } from '../toy-world/world-bend.js';
import { attachLodFade } from '../lod-crossfade.js';
import { R25_GROUND } from '../fly-constants.js';
import { SCENERY_COLOR_ON } from '../world-clarity.js';
import { GROUND } from './config.js';
import { DETAIL_LAYERS, editGroundShader, groundProgramKey } from './material-glsl.js';
import { groundTileFrame } from './frame.js';

export { editGroundShader, groundProgramKey };

/** The per-material uniform holders of a ground material (null if it is not one). */
export function groundTileUniforms(material) {
  return material?.userData?.__owGroundU ?? null;
}

export const groundMaterialStats = { patched: 0, framed: 0 };

/** The mask every tile reads until its own arrives: no water, photo class. */
let defaultMask = null;
function emptyMask() {
  if (!defaultMask) {
    defaultMask = new DataTexture(new Uint8Array([0, 63, 0, 0]), 1, 1, RGBAFormat, UnsignedByteType);
    defaultMask.needsUpdate = true;
  }
  return defaultMask;
}

const W = GROUND.water;
const WV = W.waves;
const M = GROUND.material;

/** Shared uniforms (one holder for every ground material). */
export const groundUniforms = {
  uGroundWater: { value: new Vector4(W.roughness, WV.shoreM, W.depthSlope, W.depthMaxM) },
  uGroundSigma: { value: new Vector3(...W.sigma.map((s, i) => s + W.sigmaTurb[i] * W.turbidity)) },
  uGroundDeepSea: { value: new Vector3(...W.deepSea) },
  uGroundDeepLake: { value: new Vector3(...W.deepLake) },
  uGroundWave: { value: new Vector4(0, WV.lake, WV.river, 0) },
  uGroundWaveFade: { value: new Vector2(WV.fadePx[0], WV.fadePx[1]) },
  uGroundShoreStep: { value: GROUND.mask.shoreStepM },
  uGroundAlb: { value: null },
  uGroundNrm: { value: null },
  uGroundDetailOn: { value: 0 },
  uGroundLayer: { value: Array.from({ length: DETAIL_LAYERS }, () => new Vector4(1, 0, 0, 64)) },
  uGroundLayerMean: { value: Array.from({ length: DETAIL_LAYERS }, () => new Vector3(1, 1, 1)) },
  uGroundBands: { value: new Vector4(M.nearFullM, M.nearEndM, M.detailFullM, M.detailEndM) },
  uGroundSteep: { value: new Vector4(M.steepGrey[0], M.steepGrey[1], M.steepRock[0], M.steepRock[1]) },
  uGroundSteepK: { value: new Vector4(M.steepGreyK, M.steepFlattenK, M.rockFarM, 0) },
  // The canopy surface: x, y fade-in band (true m; runtime sets it from the preset's tree
  // reach), z, w fade-out band; uGroundCanopyK x relief metres per luminance, y slope limit.
  uGroundCanopy: { value: new Vector4(M.canopyStartK * M.canopyTreeFarM, M.canopyTreeFarM, M.canopyFarM[0], M.canopyFarM[1]) },
  uGroundCanopyK: { value: new Vector2(M.canopyReliefM, M.canopyMaxSlope) },
  // The regional colour reference: the SAME uniform objects lib/fly/r25-ground.js drives.
  uGroundRef: r25Uniforms.uR25Ref,
  uGroundRefWin: r25Uniforms.uR25RefWin,
  uGroundRefGain: r25Uniforms.uR25RefGain,
  uGroundRefLimits: r25Uniforms.uR25RefLimits,
  ...(SCENERY_COLOR_ON ? { uGroundRefBorn: r25Uniforms.uSceneryBorn, uGroundRefTime: r25Uniforms.uSceneryTime } : {}),
};

const shaderOpts = {
  scenery: SCENERY_COLOR_ON,
  refN: r25Uniforms.uSceneryBorn.value.length,
  refZoom: R25_GROUND.colorRef.zoom,
  refSlotPx: R25_GROUND.colorRef.slotPx,
};

/** The detail pack's per-layer numbers (from its manifest) into the shared uniforms. */
export function setGroundDetailLayers(layers) {
  for (const l of layers) {
    if (l.layer < 0 || l.layer >= DETAIL_LAYERS) continue;
    const a = groundUniforms.uGroundLayer.value[l.layer];
    a.set(1 / l.sizeM, l.contrast * M.ratioScale, l.chroma, GROUND.detail.anchorM / l.sizeM);
    const m = l.ratioMean;
    groundUniforms.uGroundLayerMean.value[l.layer].set(1 / Math.max(m[0], 1e-3), 1 / Math.max(m[1], 1e-3), 1 / Math.max(m[2], 1e-3));
  }
}

/** The tile's metric frame, hex anchor and colour-reference transform (frame.js). */
export function setGroundTile(material, z, x, y) {
  const u = groundTileUniforms(material);
  if (!u) return;
  const f = groundTileFrame(z, x, y, R25_GROUND.colorRef.zoom);
  u.tile.value.fromArray(f.tile);
  u.origin.value.fromArray(f.origin);
  u.refXf.value.fromArray(f.refXf);
  u.waveO.value.fromArray(f.wave);
  groundMaterialStats.framed++;
}

/**
 * Install the ground material on a terrain tile material. Idempotent (the tile
 * material hook fires on every tile-loaded for every resident mesh).
 * Returns true when the material is (now) the ground material.
 */
export function patchGroundMaterial(material) {
  if (!material || !material.isMeshStandardMaterial) return false;
  const ud = material.userData;
  if (ud.__owGround) return true;
  ud.__owGround = true;
  groundMaterialStats.patched++;
  material.roughness = M.roughness;
  material.metalness = 0;
  material.flatShading = false;
  const u = (ud.__owGroundU = {
    mask: { value: emptyMask() },
    maskOn: { value: 0 },
    tile: { value: new Vector4(0, 1, M.meanFootprintM, 0) },
    origin: { value: new Vector4(0, 0, 0, 0) },
    refXf: { value: new Vector4(0, 0, 0, 0) },
    waveO: { value: new Vector2(0, 0) },
    nmap: { value: null },
    nmapOn: { value: 0 },
  });
  applyBend(material);
  const lod = attachLodFade(material);
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    prev?.(shader, renderer);
    if (lod) {
      shader.uniforms.uLodFadeMix = lod.mix;
      shader.uniforms.uLodFadeUV = lod.uv;
      shader.uniforms.uLodFadeMap = lod.map;
    }
    shader.uniforms.uGroundMask = u.mask;
    shader.uniforms.uGroundMaskOn = u.maskOn;
    shader.uniforms.uGroundTile = u.tile;
    shader.uniforms.uGroundOrigin = u.origin;
    shader.uniforms.uGroundRefXf = u.refXf;
    shader.uniforms.uGroundWaveO = u.waveO;
    shader.uniforms.uGroundNmap = u.nmap;
    shader.uniforms.uGroundNmapOn = u.nmapOn;
    for (const k in groundUniforms) shader.uniforms[k] = groundUniforms[k];
    editGroundShader(shader, lod, shaderOpts);
  };
  const key = groundProgramKey(lod);
  material.customProgramCacheKey = () => key;
  material.needsUpdate = true;
  return true;
}
