import { AddEquation, CustomBlending, OneFactor, OneMinusSrcAlphaFactor } from 'three';
import { addStage } from '../image/api.js';
import { Quad } from '../image/quad.js';
import { GLASS } from './glasses.js';

/** Over the finished picture and under the words. p: from the middle, in heights of the picture. The eyepieces come from wider and from below as the hands bring them up; where both are, one sees one picture. */
const LOOK = /* glsl */ `uniform float uUp, uWide; uniform vec2 uFigure;
void main() {
  float up = 1. - pow(1. - uUp, 3.), R = uFigure.x * (1.5 - .5 * up), apart = R * uFigure.y; vec2 p = vec2((vUv.x - .5) * uWide, vUv.y - .5 + .16 * (1. - up));
  float d = min(length(p - vec2(apart, 0.)), length(p + vec2(apart, 0.))), far = length(p / vec2(R + apart, R * 1.06));
  float dark = up * smoothstep(.93 * R, R, d), falls = up * (.10 * smoothstep(.35, .80, far) + .42 * smoothstep(.72, 1.04, far)); // the edge of the glass, and the light that is lost towards it
  float ring = up * .055 * exp(-pow((d - .965 * R) / (.0032), 2.)) + up * .018 * smoothstep(.80 * R, .96 * R, d) * (1. - smoothstep(.96 * R, R, d)); // what the coating throws back
  float a = 1. - (1. - .988 * dark) * (1. - falls); oColor = vec4(vec3(.0025, .0045, .010) * dark + vec3(.42, .66, 1.) * ring * (1. - dark), a);
}`;
export function createGlassesStage({ gl, runtime }) {
  const quad = new Quad('foot-glasses', LOOK, { uUp: { value: 0 }, uWide: { value: 1.8 }, uFigure: { value: [...GLASS.figure] } }, { transparent: true, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor });
  const undo = addStage({ name: 'foot glasses', order: 892, run({ target }) { const { foot, camera } = runtime, up = foot?.on ? foot.glasses?.up ?? 0 : 0; if (!(up > 0)) return; quad.uniforms.uUp.value = up; quad.uniforms.uWide.value = camera?.aspect ?? 16 / 9; quad.render(gl, target); } });
  return { quad, dispose() { undo(); quad.dispose(); } };
}
