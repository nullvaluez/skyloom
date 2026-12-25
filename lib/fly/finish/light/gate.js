import { FINISH_IMAGE_ON, FINISH_LIGHT_CFG, FINISH_LIGHT_ON } from '../../finish-line.js';
import { HEIGHT_UNIT, JET_UNIT, SUN_CALL, SUN_ROUND, SUN_ROUND_CALL, SUN_STEPS, SUN_UNIT, TREE_UNIT, sunGlsl } from './sun-glsl.js';
import { townGlsl } from './town-glass.js';

/** The sun maps need IMAGE's gate and frame block. Fixed for the page. */
export const SUN_MAPS_ON = FINISH_IMAGE_ON && FINISH_LIGHT_ON && FINISH_LIGHT_CFG.sun !== false;

/** The light pass: sky, bounce and shade of the place each pixel stands in (light-pass.js). */
export const PLACE_LIGHT_ON = SUN_MAPS_ON && FINISH_LIGHT_CFG.place === true;

/** Panes that mirror the real town (town-glass.js). */
export const TOWN_GLASS_ON = SUN_MAPS_ON && FINISH_LIGHT_CFG.glass === true;

/** In those panes also the player's aircraft, and every mirrored house with a facade of its own (mirror-jet.js). */
export const OWN_GLASS_ON = TOWN_GLASS_ON && FINISH_LIGHT_CFG.own === true;

/** The dark line at the foot of things (image/occlusion.js, uContact). */
export const CONTACT_ON = SUN_MAPS_ON && FINISH_LIGHT_CFG.contact === true;

/** Wet streets mirror the town (wet.js). */
export const WET_STREETS_ON = SUN_MAPS_ON && FINISH_LIGHT_CFG.wet === true;

const LIGHT = 'getDirectionalLightInfo( directionalLight, directLight );', PLACE = 'vec3 geometryPosition = - vViewPosition;', DECLARED = 'uniform bool receiveShadow;';
// A leaf also takes light from behind, by its own lines after the loop.
const BEHIND = 'material.diffuseContribution * directionalLights[0].color';
// The ground and the homes on it lie in the shade of far trees (tree-shade.js). Others ask for it with `defines: { FLY_UNDER_TREES: '' }`; what flies must not.
const UNDER = /uEarthClasses|vHomeUp/;
const HULL = /#define FLY_MOVER (?!0)/, ROUND = SUN_CALL.replace('directLight.color *= flySunLit;', SUN_ROUND_CALL); // the player's aircraft and the traffic (image/movers.js)
let reversed = true, glsl = sunGlsl(), town = null;

/** From image/shader-gate.js: the final text of a fragment shader of the main canvas. */
export function gateSun(text) {
  if (!SUN_MAPS_ON || !text.includes(LIGHT)) return text;
  const behind = `${text.includes(BEHIND) ? '#define FLY_SUN_THROUGH\n' : ''}${UNDER.test(text) ? '#define FLY_UNDER_TREES\n' : ''}`;
  return text
    .replace(DECLARED, () => `${behind}${glsl}${HULL.test(text) ? SUN_ROUND : ''}${text.includes('flyTownHit(') ? (town ??= townGlsl(reversed)) : ''}${DECLARED}`)
    .replace(PLACE, `${PLACE}\n${SUN_STEPS}`)
    .replaceAll(LIGHT, `${LIGHT}${HULL.test(text) ? ROUND : SUN_CALL}`)
    .replace(BEHIND, `${BEHIND} * flySunLit`);
}

/** Before the first material compiles. Every program that reads the maps learns their units when it is first used. */
export function installSunSampler(renderer) {
  if (!SUN_MAPS_ON) return;
  const ctx = renderer.getContext(), select = ctx.useProgram.bind(ctx), known = new WeakSet();
  reversed = renderer.state.buffers.depth.getReversed(); glsl = sunGlsl({ reversed }); town = null;
  ctx.useProgram = (program) => {
    select(program);
    if (!program || known.has(program)) return;
    known.add(program);
    for (const [name, unit] of [['flySunMap', SUN_UNIT], ['flySunDepth', SUN_UNIT + 1], ['flyHeights', HEIGHT_UNIT], ['flyJet', JET_UNIT], ['flyTreeMap', TREE_UNIT]]) { const at = ctx.getUniformLocation(program, name); if (at) ctx.uniform1i(at, unit); }
  };
}
