import { MathUtils } from 'three';
import { GROUND_GLSL } from '../../wild/forest-ground.js';
import { getTrueScaleK } from '../../true-scale.js';
import { frameData } from '../image/frame-block.js';
import { flyView } from '../image/view.js';
import { HIGHEST_M, createField } from './field.js';
import { SHINE } from '../city/shine.js';
import { STREET_LAMPS } from './lamps.js';
import { createLightPass } from './light-pass.js';
import { placeLight } from './place.js';

const LAMPS = /* glsl */ `${STREET_LAMPS.glsl}${SHINE.glsl}
float glowAt(vec3 p,float over){return over<7.?1.6:1.;}
`;
/** The land under a probe: one look, in the finest of NATURE's maps that holds the place. */
const QUICK = /* glsl */ `
uniform highp sampler2DArray uWfHeights;uniform vec4 uWfNowAt[3];
float flyGround(vec2 p){
  for(int i=0;i<uLoops.z;i++){vec4 at=uWfNowAt[i];vec2 uv=vec2(p.x-at.x,at.y-p.y)*at.z+.5;if(at.w<0.||min(uv.x,uv.y)<.01||max(uv.x,uv.y)>.99)continue;return textureLod(uWfHeights,vec3(uv,at.w),0.).r;}
  return -1e5;
}
`;
const WINDOWS = [0.85, 0.66, 0.45]; // what the walls of a lit quarter send into the street, as irradiance: a quarter of them is lit window, at the lamps' own strength

const SOON = 0.07, NIGHT = [0.02, 0.2]; // sine of the sun's height from which on it is got ready; the share of the night over which it comes in

/**
 * Probes and the pass, for the light of places after dark: then lamps and windows light what stands round them and nothing else does.
 * By day the materials' own guess of a street serves, and all of this rests. tall: the heights of the town (heights.js).
 */
export function createPlaceRig(gl, runtime, tall) {
  let ground = null, field = null, pass = null, grown = 0, begun = false;

  function build() {
    ground = runtime.groundMaps;
    field?.dispose(); pass?.dispose();
    const { uWfHeights, uWfNowAt } = ground.uniforms, lamps = { glsl: LAMPS, uniforms: { ...STREET_LAMPS.uniforms, ...SHINE.uniforms } };
    field = createField(gl, { ground: { quick: QUICK, uniforms: { uWfHeights, uWfNowAt } }, lamps });
    pass = createLightPass(gl, field, { ground: { glsl: GROUND_GLSL, uniforms: ground.uniforms }, lamps });
    begun = false;
  }
  /** Dusk falls in the middle of a flight: the programs link beside the frames, and nothing is drawn with one that has not. */
  function linked() {
    const quads = [...field.quads, pass.quad];
    if (!begun) { const was = gl.getRenderTarget(); gl.setRenderTarget(pass.target); for (const q of quads) gl.compile(q.scene, q.camera); gl.setRenderTarget(was); begun = true; }
    return quads.every((q) => gl.properties.get(q.fullscreenMaterial).currentProgram?.isReady());
  }

  const rig = {
    get field() { return field; }, get pass() { return pass; }, on: true,
    /** Does it ask for the heights? */
    asks: false,
    /** Is there nothing to wait for? */
    whole: true,
    get target() { return pass?.target; },
    /** From the occlusion pass. False: nothing is known of this place, light stays as it is in the open. */
    render(ctx) {
      const { placeAt } = frameData, e = runtime.cinemaEnvironment, now = performance.now();
      placeAt[3] = 0; rig.asks = false; rig.whole = true;
      if (!rig.on || !e || !runtime.origin || !runtime.groundMaps || e.sunDir[1] > SOON) { field?.rest(); return false; }
      if (runtime.groundMaps !== ground) build();
      const share = MathUtils.smoothstep(e.night, ...NIGHT), ready = linked();
      if (!share) { field.rest(); return false; }
      const above = runtime.cinemaGeography?.aglM ?? 0;
      rig.asks = !(rig.whole = above > HIGHEST_M);
      if (!ready || !ground.ready || !tall.whole) return false;
      if (runtime.worldLoading || flyView.cut) grown = now + 1500;
      field.uniforms.uGlow.value.fromArray(WINDOWS).multiplyScalar(e.night * (e.cityBounce ?? 0));
      if (!field.update({ anchor: runtime.origin.anchor, k: getTrueScaleK(), above, looks: now < grown ? 4 : 1, dt: flyView.dt })) return false;
      rig.whole = field.grids.every((g) => g.strength === 1);
      placeAt.set(field.read.uFieldMid.value[1].toArray()); placeAt[3] *= share;
      pass.uniforms.uShare.value = share;
      pass.render(ctx);
      return true;
    },
    dispose() { if (placeLight.current === rig) placeLight.current = null; frameData.placeAt[3] = 0; field?.dispose(); pass?.dispose(); },
  };
  placeLight.current = rig;
  return rig;
}
