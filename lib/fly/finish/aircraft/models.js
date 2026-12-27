import { AIRLINER_IDS } from './airliners.js';
import facts from './facts.js';

/** Which aircraft have a new model. Imports nothing but numbers: the runway profile and node checks read it. */
const MODELS = { fighter: 'vector', f35: 'f35', 'warbird-prop': 'mustang', cargo: 'leviathan', military: 'talon', airliner: 'stratoliner', concorde: 'concorde', c17: 'c17', prop: 'skylark', 'warbird-jet': 'dart', bizjet: 'meridian', 'flying-wing': 'umbra', glider: 'whisper', bane: 'bane', shrike: 'shrike', ...Object.fromEntries(AIRLINER_IDS.map((id) => [id, id])) };
export const heroSlug = (id) => MODELS[id] ?? null;
export const heroId = (slug) => Object.keys(MODELS).find((id) => MODELS[id] === slug);
export const heroFacts = (id) => facts[MODELS[id]] ?? null;

/** Where the glass of the position lamps stands in each model, m: the right one (the left mirrors it) and the one at the tail; radius of the tail's. Measured on the meshes. The wing tips in facts.js are where vapour begins, up to 2.7 m aft of the glass. */
export const LAMP_GLASS = {
  bane: [[25.79, .57, 10.22], [0, .031, 12.83], .035],
  shrike: [[7.586, -.03, 2.96], [0, .12, 10.415], .037],
  vector: [[6.93, -0.02, 3.2], [0, -0.01, 9.17], 0.035],
  talon: [[6.73, -0.02, 3.99], [0, 0.1, 8.07], 0.03],
  dart: [[4.2, -0.16, 3.72], [0, 0.6, 5.28], 0.02],
  mustang: [[5.56, -0.1, -1.23], [0, 0.45, 5.36], 0.018],
  skylark: [[5.38, 1.26, -0.98], [0, 0.27, 4.9], 0.025],
  whisper: [[8.83, 0.94, -0.18], [0, 1.28, 5.15], 0.015],
  meridian: [[8.91, -0.41, 1.87], [0, 4.1, 9.34], 0.03],
  stratoliner: [[29.3, 1.9, 10.76], [0, 2.27, 27.34], 0.055],
  leviathan: [[31.41, 0.89, 10.28], [0, 2.47, 33.02], 0.055],
  umbra: [[21.67, 0.23, 4.98], [0, 0.14, 7], 0.05],
  f35: [[5.28, 0.02, 1.05], [0, 0.55, 5.19], 0.03],
  c17: [[24.9, 2.16, 3], [0, 11.74, 25.23], 0.055],
  concorde: [[12.2, -1.72, 16.83], [0, 0.92, 30.79], 0.035],
  ...Object.fromEntries(AIRLINER_IDS.filter((id) => facts[id]).map((id) => [id, [facts[id].lights.nav, facts[id].lights.tail, 0.05]])),
};
export const lampGlass = (id) => LAMP_GLASS[MODELS[id]] ?? null;

/** Wheels and clearance of the new model for the runway profile (operations-profiles.js), or null to keep the old row. */
export function heroGear(id) {
  const f = heroFacts(id);
  if (!f) return null;
  const { points, radius, noseRadius } = f.gear;
  return { clearance: f.clearanceM, wheelRadius: radius, noseWheelRadius: noseRadius, gearPoints: points, gearMounts: points.map(([x, , z]) => [x, -0.7, z]) };
}
