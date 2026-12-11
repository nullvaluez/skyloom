/**
 * ONE WORLD (FLY_ONE_WORLD.md, "Budgets"): the ONE preset table.
 *
 * A preset is a short row of numbers that every ONE WORLD system reads. No
 * stream keeps a private per-tier cap. Each stream owns its own section of the
 * row and edits only that section; the frame targets at the bottom are the
 * whole frame's and belong to the orchestrator.
 *
 * The row is chosen once per page from the latched tier (lib/fly/one-world.js).
 * Medium, Low and phones have no row: ONE WORLD does not run there.
 *
 * Every time and frame-rate number here is a TARGET for the owner's RTX 5080 at
 * 2560x1440. Nothing in the cloud container can measure one.
 */
import { oneWorldTier } from '../one-world.js';

const MiB = 1024 * 1024;

export const WORLD_PRESET = Object.freeze({
  high: Object.freeze({
    name: 'high',
    // pipeline (lib/fly/world/)
    pipeline: Object.freeze({ workersMax: 4, queueCap: 64, pumpMs: 1.5, curtainPumpMs: 8, uploadBytes: 4 * MiB }),
    // light (lib/fly/light/)
    light: Object.freeze({ renderScale: 1, shadowAtlas: 4096, cascadeHalfM: Object.freeze([260, 1500, 8500]), cloudScale: 0.5, cloudSteps: 48, cloudReachM: 60000, taa: true }),
    // ground (lib/fly/ground/)
    ground: Object.freeze({ gridNear: 64, gridFar: 32, detailSize: 512, anisotropy: 16, maskNear: 256, maskFar: 64, maxTriangles: 0.9e6 }),
    // city (lib/fly/city/)
    city: Object.freeze({ reachK: 1.0, cityK: 1.0, tallReachM: 15000, fineM: 680, tiles: 48, maxTriangles: 3.0e6, maxDraws: 60, interior: false }),
    // forest (lib/fly/forest/)
    forest: Object.freeze({ treeFarM: 2000, nearM: 150, nearTrees: 800, impostors: 60000, cellPx: 64, residentTrees: 200000 }),
    // whole-frame targets (owner-measured)
    frame: Object.freeze({ fps: 60, mainThreadMs: 8, gpuMs: 12, draws: 260, triangles: 4.0e6, shadowTriangles: 1.0e6 }),
  }),
  ultra: Object.freeze({
    name: 'ultra',
    pipeline: Object.freeze({ workersMax: 6, queueCap: 64, pumpMs: 2, curtainPumpMs: 8, uploadBytes: 8 * MiB }),
    light: Object.freeze({ renderScale: 1, shadowAtlas: 8192, cascadeHalfM: Object.freeze([260, 1500, 8500]), cloudScale: 0.5, cloudSteps: 64, cloudReachM: 60000, taa: true }),
    // detailSize 512 on Ultra too: the pack is raw RGBA8 in two 11-layer arrays
    // (512: 29 MiB with mips; 1024 would be 117 MiB). 1024 waits for a compressed pack.
    ground: Object.freeze({ gridNear: 64, gridFar: 32, detailSize: 512, anisotropy: 16, maskNear: 256, maskFar: 64, maxTriangles: 1.6e6 }),
    city: Object.freeze({ reachK: 1.3, cityK: 1.4, tallReachM: 20000, fineM: 950, tiles: 64, maxTriangles: 4.5e6, maxDraws: 80, interior: true }),
    forest: Object.freeze({ treeFarM: 2800, nearM: 200, nearTrees: 1500, impostors: 120000, cellPx: 96, residentTrees: 400000 }),
    frame: Object.freeze({ fps: 60, mainThreadMs: 8, gpuMs: 14, draws: 300, triangles: 6.0e6, shadowTriangles: 1.5e6 }),
  }),
});

/** The latched preset row, or null where ONE WORLD does not run. */
export function worldPreset() {
  const tier = oneWorldTier();
  return tier ? WORLD_PRESET[tier] : null;
}
