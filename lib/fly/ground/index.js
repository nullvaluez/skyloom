/**
 * ONE WORLD GROUND (FLY_ONE_WORLD.md, "Contracts"): what the ground stream
 * gives the city and forest streams. This file is the stable surface; the
 * ground stream implements it in lib/fly/ground/*.
 *
 * Ground classes (the low nibble of the per-tile mask's B channel). The same
 * numbers on the GPU, in the worker and here.
 */
export const GROUND_CLASS = Object.freeze({
  photo: 0, wood: 1, scrub: 2, grass: 3, farm: 4, wet: 5, bare: 6, rock: 7, paved: 8, pitch: 9, developed: 10, snow: 11,
});

/**
 * Worker-side samplers (pure modules, importable from lib/fly/world/handlers/*):
 *
 *   lib/fly/ground/height.js   createHeightSampler() -> { tile(z, x, y): Promise<{ heightAt(u, v): metres }> }
 *       The same DEM source and interpolation as the drawn ground grid, so a
 *       building or a tree placed in a worker sits on the drawn ground.
 *   lib/fly/ground/mask.js     the per-tile RGBA8 mask builder and
 *                              groundClassAt(mask, u, v) -> GROUND_CLASS value
 *
 * Main thread:
 *   applyGroundMaterial(material, model)  the terrain tile material hook (below)
 *   groundCanopyBand()  the distance band (metres) over which the ground's own
 *                       canopy surface fades in; the forest dissolves its trees
 *                       over the same band.
 */
let impl = null;

/** The ground stream installs its main-thread implementation here. */
export function installGround(next) {
  impl = next;
}

/**
 * The terrain tile material hook (FlyScene's engine.onTileMaterial). The ground
 * stream takes the tile's MeshStandardMaterial and installs the ONE ground
 * material on it. Returns true when it did; false means the caller installs the
 * previous terrain chain. Always false while OW_GROUND is off.
 */
export function applyGroundMaterial(material, model) {
  return impl?.applyGroundMaterial ? impl.applyGroundMaterial(material, model) === true : false;
}

/** [start, end] metres from the camera, or null while the ground stream is off. */
export function groundCanopyBand() {
  return impl?.groundCanopyBand ? impl.groundCanopyBand() : null;
}
