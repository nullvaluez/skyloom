import facts from './facts.js';

/** Which aircraft have a new model. Imports nothing but numbers: the runway profile and node checks read it. */
const MODELS = { fighter: 'vector', f35: 'f35', 'warbird-prop': 'mustang', cargo: 'leviathan', military: 'talon', airliner: 'stratoliner', concorde: 'concorde', c17: 'c17', prop: 'skylark', 'warbird-jet': 'dart', bizjet: 'meridian', 'flying-wing': 'umbra', glider: 'whisper' };
export const heroSlug = (id) => MODELS[id] ?? null;
export const heroId = (slug) => Object.keys(MODELS).find((id) => MODELS[id] === slug);
export const heroFacts = (id) => facts[MODELS[id]] ?? null;

/** Wheels and clearance of the new model for the runway profile (operations-profiles.js), or null to keep the old row. */
export function heroGear(id) {
  const f = heroFacts(id);
  if (!f) return null;
  const { points, radius, noseRadius } = f.gear;
  return { clearance: f.clearanceM, wheelRadius: radius, noseWheelRadius: noseRadius, gearPoints: points, gearMounts: points.map(([x, , z]) => [x, -0.7, z]) };
}
