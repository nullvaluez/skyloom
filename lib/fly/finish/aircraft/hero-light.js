import { dryness } from '../effects/air.js';
import { BOUNCE, BOUNCE_HEAD, bounce } from './hero-material.js';

/**
 * The shaded side of an aircraft in the air sees half a sky and a lit ground.
 * Until IMAGE's ambient light answers for it (FLY_IMAGE), this sets a floor
 * from runtime.sky, never darker than .17 of the sun, and adds it to the
 * materials of the aircraft that still fly their old model.
 */
const SAND = [1.5, 1.1, 0.45]; // how much more than IMAGE's one ground (image/skylight.js) sand throws back
const SNOW = [0, 0, 0]; // snow the same for now: [1.7, 1.8, 1.8] made a belly as white as the snow in the sun, nobody has seen less
/** latDeg, lonDeg: where it flies; snow: 0..1, how white the land is there; water: the sea below is as dark as anywhere. */
export function updateBounce(light, latDeg, lonDeg, snow, dt, water) {
  const more = BOUNCE.uLand.value;
  const dry = (1 - dryness(latDeg, lonDeg)) / 0.68;
  for (let i = 0; i < 3; i++) {
    const to = water ? 0 : dry * SAND[i] * (1 - snow) + snow * SNOW[i];
    more.setComponent(i, more.getComponent(i) + (to - more.getComponent(i)) * (1 - Math.exp(-dt / 2)));
  }
  const { sun, sky, ground, moon } = light;
  const key = (sun[0] + sun[1] + sun[2] + moon[0] + moon[1] + moon[2]) / 3;
  // [uniform, light from there, share of the sun it never falls below, city glow at night]
  for (const [{ value: v }, from, share, glow] of [[BOUNCE.uBounceUp, sky, 0.2, 0.008], [BOUNCE.uBounceDown, ground, 0.15, 0.014]]) {
    const mean = (from[0] + from[1] + from[2]) / 3 || 1;
    const level = Math.max(mean, share * key) + glow;
    // Half its colour: a white hull under a violet evening sky stays white.
    v.set(from[0] / mean + 1, from[1] / mean + 1, from[2] / mean + 1).multiplyScalar(level / 2);
  }
}

export function addBounce(root) {
  root.traverse((o) => {
    for (const m of o.isMesh ? [o.material].flat() : []) {
      if (!m?.isMeshStandardMaterial || m.transparent || m.userData.bounce) continue;
      m.userData.bounce = true;
      const before = m.onBeforeCompile;
      const key = m.customProgramCacheKey();
      m.onBeforeCompile = (shader, renderer) => {
        before.call(m, shader, renderer);
        Object.assign(shader.uniforms, BOUNCE);
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>${BOUNCE_HEAD}`)
          .replace('#include <aomap_fragment>', `${bounce('1.')}\n#include <aomap_fragment>`);
      };
      m.customProgramCacheKey = () => `${key}|bounce`;
      m.needsUpdate = true;
    }
  });
}
