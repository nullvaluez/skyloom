/** WILD EARTH B (FOREST): the low scrub near the aircraft (SatGroundDetailLayer), in the forest's own foliage. */
import { DoubleSide } from 'three';
import { createGroundScrubMaterial } from '../near-ground-detail.js';
import { SHRUB } from './forest-species.js';
import { buildTreeModel } from './forest-models.js';

/** The spray atlas, once WildForestLayer has loaded it (forest-material.js reads the same two textures). */
export const FOLIAGE = { uWfColor: { value: null }, uWfMask: { value: null } };

/** The layer's frame: base at 0, top at 1, one unit wide. */
export function buildScrubCards() {
  const g = buildTreeModel(SHRUB, 1); g.scale(.42, 1, .42); g.computeBoundingSphere(); return g;
}
export function createScrubMaterial(bend, depth = false) {
  const m = createGroundScrubMaterial(bend, depth); m.vertexColors = false; m.side = DoubleSide;
  const before = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer); Object.assign(shader.uniforms, FOLIAGE);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aCard; varying vec3 vWfLeaf;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvWfLeaf = vec3(uv, aCard.y);');
    // Before the sprays have loaded the mask reads zero and nothing is drawn.
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uWfColor, uWfMask; varying vec3 vWfLeaf;')
      .replace('#include <alphatest_fragment>', `if (texture2D(uWfMask, vWfLeaf.xy).r < .42) discard;${depth ? '' : '\ndiffuseColor.rgb *= texture2D(uWfColor, vWfLeaf.xy).rgb * 2. * vWfLeaf.z;'}`);
  };
  m.customProgramCacheKey = () => `${key}|wild-scrub-1`;
  return m;
}
