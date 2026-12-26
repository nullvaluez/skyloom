import { LAND_UNIFORMS } from './canvas.js';

/** An ordinary bridge (WpBridgeLayer) wears the asphalt of the streets that lead to it, and their lamps: pools along both parapets, 34 m apart. */
export function deckRoad(material) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey;
  material.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer);
    shader.uniforms.uLandLamp = LAND_UNIFORMS.uLandLamp; shader.uniforms.uLampWave = LAND_UNIFORMS.uLampWave;
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uLandLamp, uLampWave;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nbool deckTop = vDeck.z > .5 && vDeck.z < 1.5; if (deckTop) diffuseColor.rgb *= .62;')
      .replace('#include <opaque_fragment>', `if (deckTop) { float along = mod(vDeck.y, 34.) - 17., across = min(vDeck.x, 1. - vDeck.x); outgoingLight += diffuseColor.rgb * uLandLamp * uLampWave.x * (.12 + 1.5 * exp(-along * along / 55. - across * across * 16.)); }\n#include <opaque_fragment>`);
  };
  material.customProgramCacheKey = function () { return `${key.call(this)}|land-deck-2`; };
}
