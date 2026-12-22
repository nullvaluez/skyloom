import { cinemaProfile } from '../cinema-policy';
import { WILD_UNIFORMS, wildWeight } from '../wild-earth';

/** Shared by every terrain tile. uWildTerrain is 1 on the High and Ultra effect rungs, 0 below. */
export const WILD_SURFACE_UNIFORMS = {
  uWildCanopy: WILD_UNIFORMS.uWildCanopy,
  uWildTerrain: { value: 0 },
};

export function updateWildSurface() {
  WILD_SURFACE_UNIFORMS.uWildTerrain.value = wildWeight(cinemaProfile());
}
