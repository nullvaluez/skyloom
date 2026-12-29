import { BufferAttribute, BufferGeometry, Mesh, ShaderMaterial, Sphere, Vector3, Vector4 } from 'three';
import { CINEMA_UNIFORMS } from '../../../cinema-frame.js';
import { EARTH_UNIFORMS } from '../../../earth-surface-material.js';
import { shareBendUniforms } from '../../../toy-world/world-bend.js';
import { LAYER, SEA_UNIFORMS } from '../../land/sea-field.js';
import { WAKE } from '../../land/wake-shader.js';
import { SKY_UNIFORMS } from '../../sky/uniforms.js';

/** At the water: how long and wide the hull is there, m, and how far one sees where it has been. */
const LONG = 312, BEAM = 40.8, BEHIND = 2600, ROWS = 48;

/**
 * What a ship of 80,000 tonnes does more than a ferry: four screws boil the water white, in billows that grow old far
 * behind her, with a bright line at either side; the bubbles below leave a pale green lane; the stem throws up a wave.
 */
const HEAVY = [
  ['life = U * 15.;', 'life = U * 34.;'],
  ['(.7 + .035 * bow), hull =', '(2.4 + .06 * bow), hull ='],
  ['float lace = mix(.62, mix(n.b, m.b, .55), 1. - smoothstep(.4, 2.5, pixel)), foam = clamp((churn + edge) * (.45 + .9 * lace) + (hull + crest) * (.35 + .8 * lace), 0., 1.);\n  foam = smoothstep(.06, .85, foam) * .92;', `
  float fine = 1. - smoothstep(.4, 2.5, pixel), lace = mix(.62, mix(n.b, m.b, .55), fine), old = smoothstep(.25 * life, 1.6 * life, s);
  vec4 wide_ = textureGrad(uSeaField, vec3(q.x / 170., q.y / 52., ${LAYER.noise}.), vec2(dot(dx, ahead) / 170., dot(dx, side) / 52.), vec2(dot(dy, ahead) / 170., dot(dy, side) / 52.));
  float billow = clamp(.5 + 1.1 * (wide_.r - .5) + .9 * (n.r - .5) + .7 * fine * (m.r - .5), 0., 1.), rail = (a - strip * .8) / (strip * .17);
  float foam = clamp(churn * mix(.30 + .55 * billow + .55 * lace, (.35 + 1.5 * lace) * (.35 + .9 * billow), old) + inside_ * .5 * exp(-rail * rail - s / (1.7 * life)) * (.3 + lace) + (1.15 * hull + crest) * (.4 + .8 * lace), 0., 1.);
  foam = smoothstep(.05, .95, foam) * .94;`],
  ['(.7 + .5 * n.r)', '(.75 + .4 * wide_.r)'],
  ['gl_FragColor = vec4(c, weight);', 'c *= mix(vec3(1.), vec3(1.35, 1.6, 1.28), .55 * clamp(track, 0., 1.) * (1. - foam)); gl_FragColor = vec4(c, weight);'],
];
/** The ship's wake. */
export const shipWake = () => sailingWake({ name: 'ship-wake', long: LONG, beam: BEAM, behind: BEHIND, more: HEAVY });
/** LAND's water shaded once more with the waves and the foam of a ship (land/wake-shader.js), here behind one that sails straight. long, beam: of the hull at the water, behind: how far one sees where it has been, m; more: what its shader says otherwise. */
export function sailingWake({ name, long, beam, behind, more = [] }) {
  const p = new Float32Array((ROWS + 1) * 3 * 3), index = [];
  for (let r = 0; r <= ROWS; r++) for (let c = 0; c < 3; c++) { p.set([c - 1, 0, (r / ROWS) ** 1.7], (r * 3 + c) * 3); if (r < ROWS && c < 2) { const i = r * 3 + c; index.push(i, i + 1, i + 3, i + 1, i + 4, i + 3); } }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(p, 3)); g.setIndex(index); g.boundingSphere = new Sphere(new Vector3(), behind + 400);
  const own = { uShipway: { value: new Vector4(0, -1, 1, 1) }, uHull: { value: new Vector4(10, beam, long, behind) } }; // course x z (scene), scene units a metre, how much of it one sees; speed, beam, length, reach
  const m = new ShaderMaterial({
    name, fragmentShader: more.reduce((text, [from, to]) => text.replace(from, () => to), WAKE.fragmentShader), // what LAND has rewritten meanwhile stays LAND's
    transparent: true, depthWrite: false, side: 2, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    uniforms: { ...own, ...CINEMA_UNIFORMS, ...SKY_UNIFORMS, ...SEA_UNIFORMS, ...shareBendUniforms({}), uEarthPattern: EARTH_UNIFORMS.uEarthPattern, uEarthMaterialPhase: EARTH_UNIFORMS.uEarthMaterialPhase, uNight: { value: 0 } },
    vertexShader: /* glsl */ `
uniform vec2 uBendCenter; uniform float uBendK; uniform vec4 uShipway, uHull; varying vec4 vWake, vShip; varying vec2 vCourse, vAt; varying float vWater;
void main() {
  float bow = position.z * (uHull.w + uHull.z), side = position.x * (.46 * bow + 1.6 * uHull.y + 10.); vec2 way = uShipway.xy;
  vShip = uHull; vWake = vec4(bow - uHull.z, side, uShipway.w, 999.); vCourse = way; vWater = modelMatrix[3].y;
  vec2 at = (way * (.5 * uHull.z - bow) + vec2(-way.y, way.x) * side) * uShipway.z;
  vec4 p = modelMatrix * vec4(at.x, .4, at.y, 1.); vAt = p.xz; float d = distance(p.xz, uBendCenter); p.y -= d * d * uBendK; gl_Position = projectionMatrix * viewMatrix * p;
}`,
  });
  const mesh = new Mesh(g, m);
  mesh.name = name; mesh.renderOrder = -2; mesh.frustumCulled = false;
  return {
    mesh,
    /** deck: the ship { pos, ahead, speed, level: of its water }; k: scene units a metre; seen 0..1. */
    update(deck, k, seen, night) {
      mesh.position.set(deck.pos.x, deck.level ?? 0, deck.pos.z);
      own.uShipway.value.set(deck.ahead.x, deck.ahead.z, k, seen); own.uHull.value.x = Math.max(3, deck.speed); m.uniforms.uNight.value = night;
      mesh.visible = seen > 0.01 && !!SEA_UNIFORMS.uSeaField.value;
    },
    dispose() { g.dispose(); m.dispose(); },
  };
}

