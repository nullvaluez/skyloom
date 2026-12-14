/**
 * LOOK PASS A (ATMOS) gate: lib/fly/look-atmos.js, FLY_LOOK_PASS.md.
 *
 * Node only (no GPU). Asserts the seam contracts the look rests on:
 *  (1) flag off: the aerial text is returned byte for byte, the mist floor is
 *      0 and the per-frame update switches the layer off;
 *  (2) flag on: the boundary-layer edit lands exactly once, before the world
 *      fade, with its declarations once before mainImage, and a text without
 *      the physical anchor (PHYS_SKY off, Classic) is returned unchanged;
 *  (3) on the mobile shader path (allowed = false) the layer and mist floor are off;
 *  (4) the shipped AerialPerspective wiring picks the layer text only in the
 *      Enhanced branch and keeps the clarity text as its fallback.
 * Run: node scripts/verify-look-atmos.mjs
 */
import { register } from 'node:module';
import fs from 'node:fs';

register('./_node-resolve.mjs', import.meta.url);
const LA = await import('../lib/fly/look-atmos.js');

let pass = 0;
let fail = 0;
const check = (name, ok, note = '') => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${note ? `  — ${note}` : ''}`);
};

const AT = '      if(uR25Mode.x>.5)lit=mix(lit,haze,smoothstep(uR25WorldFade.x,uR25WorldFade.y,dXZ));\n';
const SRC = `uniform float uX;\nvoid mainImage(const in vec4 inputColor,const in vec2 uv,const in float depth,out vec4 outputColor){\n${AT}}\n`;

check('(1a) flag off: the aerial text is the input, byte for byte', LA.lookAtmosAerialShader(SRC, false) === SRC);
const on = LA.lookAtmosAerialShader(SRC, true);
const count = (s, t) => s.split(t).length - 1;
check('(2a) flag on: the layer call lands once, before the world fade', count(on, 'lit=lookAtmos(lit,metricRay,trueY,haze,dXZ);') === 1 && on.indexOf('lookAtmos(lit,') < on.indexOf(AT));
check('(2b) flag on: declarations once, before mainImage', count(on, 'vec3 lookAtmos(') === 1 && on.indexOf('vec3 lookAtmos(') < on.indexOf('void mainImage('));
check('(2c) a text without the physical anchor is returned unchanged', LA.lookAtmosAerialShader('void mainImage(){}', true) === 'void mainImage(){}');
let threw = false;
try { LA.lookAtmosAerialShader(SRC + SRC, true); } catch { threw = true; }
check('(2d) a repeated anchor throws instead of editing silently', threw);

const env = { day: 1, golden: 0, overcast: 0 };
LA.updateLookAtmos(env, false);
check('(3a) the disabled layer has w = 0', LA.LOOK_ATMOS_UNIFORMS.uLookAtmosA.value.w === 0);
check('(3b) the disabled layer contributes no mist floor', [-20, -3, 0, 7, 20, 45].every((el) => LA.lookMistFloor(el, false) === 0 && LA.lookMistFloor(el, true) === 0));
LA.updateLookAtmos(env, true);
const A = LA.LOOK_ATMOS_UNIFORMS.uLookAtmosA.value;
if (LA.LOOK_ATMOS_ON) {
  check('(3c) flag on, desktop: the layer is on with a finite positive density', A.w === 1 && A.x > 0 && Number.isFinite(A.x));
  const E = LA.LOOK_ATMOS_UNIFORMS.uLookAtmosE.value;
  check('(3d) flag on: the opacity cap is in (0, 1] and the noon tint is white', E.x > 0 && E.x <= 1 && E.y === 1 && E.z === 1 && E.w === 1);
  const mist = [-20, -10, -3, 0, 3, 7, 12, 20, 45].map((el) => LA.lookMistFloor(el, false));
  check('(3e) flag on: the evening mist floor is bounded [0, 1.5] and present at golden hour', mist.every((v) => v >= 0 && v <= 1.5) && LA.lookMistFloor(7, false) > 0.2, mist.map((v) => v.toFixed(2)).join(' '));
} else {
  check('(3c) flag off: the layer stays off even on desktop', A.w === 0);
}

const ap = fs.readFileSync(new URL('../components/fly/AerialPerspective.jsx', import.meta.url), 'utf8');
check('(4a) wiring: Enhanced desktop uses the layer, photo keeps its own air, clarity remains the fallback',
  ap.includes('photo ? enhancedFragmentShaderLiving : look ? enhancedFragmentShaderLook : r25 ? enhancedFragmentShaderClarity : fragmentShader')
  && ap.includes('const photo = r25 && PHYS_SKY_TEXT_ACTIVE && PHOTO_LIGHT_ON && cinemaOn();')
  && ap.includes('const look = r25 && !photo && LOOK_TEXT_ON && !isMobileGraphicsClass();')
  && ap.includes('const enhancedFragmentShaderLook = lookAtmosAerialShader(enhancedFragmentShaderClarity);'));
check('(4b) wiring: the layer uniforms bind only with the layer text', ap.includes('if(look&&LOOK_ATMOS_ON)for(const[name,holder]of Object.entries(LOOK_ATMOS_UNIFORMS))'));

// (5) the ground mist shape: flag off or off-device = GROUND_MIST's own law.
LA.updateLookAtmos(env, false);
check('(5a) the disabled layer keeps the base mist shape (1, 0)', LA.LOOK_MIST_SHAPE.value.x === 1 && LA.LOOK_MIST_SHAPE.value.y === 0);
LA.updateLookAtmos({ day: 0, golden: 0, overcast: 0 }, true);
check('(5b) at night the mist shape is the old law (1, 0)', LA.LOOK_MIST_SHAPE.value.x === 1 && LA.LOOK_MIST_SHAPE.value.y === 0);
const GM = await import('../lib/fly/ground-mist.js');
check('(5c) the mist text carries the shape only with the flag on',
  LA.LOOK_ATMOS_ON ? GM.GROUND_MIST_GLSL.includes('uniform vec3 uGMLook;') && 'uGMLook' in GM.GROUND_MIST_UNIFORMS
    : !GM.GROUND_MIST_GLSL.includes('uGMLook') && !('uGMLook' in GM.GROUND_MIST_UNIFORMS));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
