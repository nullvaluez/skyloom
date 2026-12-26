import { CustomBlending, DoubleSide, InstancedBufferGeometry, Mesh, OneFactor, Scene, ShaderMaterial, Vector4, ZeroFactor } from 'three';
import { TAG_GLSL } from '../image/chunk.js';
import { LAMP, SIGNAL } from '../land/traffic-lanes.js';
import { WET_GROUND, WET_UNIFORMS } from './wet-ground.js';

/**
 * The lamps of a wet street stand in it upside down: street lamps, signals,
 * head and tail lights, each drawn out toward the eye as far as the film on the
 * stones does it. Who draws the lamps knows where they all are: LAND's
 * `land-street-lights` in the towns, HOMES' `homes-lamps` in the suburbs. A strip
 * of road is laid from the foot of each toward the eye, and every pixel of it asks
 * how much of that lamp the ground there sends back.
 */
const STRIP = /* glsl */ `
flat varying vec4 vLamp, vPair; flat varying vec3 vLight;
/** foot: under the lamp, on the road (scene); high: the lamp above it; apart: half the way between the two lamps at one end of a car, which share a strip; k: scene units a metre. */
void wetStrip(vec3 foot, float high, float wide, float apart, float k) {
  vec3 eye = (cameraPosition - foot) / vec3(k, 1., k); float away = length(eye.xz), rise = atan(max(eye.y, .5) + high, away), size = max(wide, 2. * flyPx(length(eye)) / flyRenderPx());
  vec2 way = eye.xz / max(away, .001), corner = vec2(gl_VertexID == 1 || gl_VertexID == 2 || gl_VertexID == 5 ? 1. : -1., gl_VertexID == 1 || gl_VertexID > 3 ? 1. : 0.);
  float along = mix(high / tan(rise + .34) - apart, min(high / tan(max(rise - .34, .22 * rise)), min(.9 * away, 110.)) + apart, corner.y);
  vec2 spot = way * along + vec2(-way.y, way.x) * corner.x * (.16 * (high + length(vec2(high, along)) * sin(rise)) + size + apart);
  vLamp = vec4(vec3(0., high, 0.) - eye, size); gl_Position = projectionMatrix * viewMatrix * vec4(foot.x + spot.x * k, foot.y, foot.z + spot.y * k, 1.);
}
`;
const swap = (text, from, to) => { if (text.split(from).length !== 2) throw new Error(`wet-lamps: the lamps have changed (${from.slice(0, 50)})`); return text.replace(from, () => to); };
const upTo = (text, end) => { const i = text.indexOf(end); if (i < 0) throw new Error(`wet-lamps: the lamps have changed (${end})`); return text.slice(0, i); };

/** LAND's own text says where a lamp is and how bright; the end of it, a point of light, becomes the strip. */
export function streetVertex(lights) {
  let text = swap(upTo(lights, '// A lamp stays a spark'), 'varying vec3 vLight; void main() {', `uniform vec4 uWetPower;${STRIP}void main() {`);
  text = swap(text, 'carRead(gl_VertexID >> 1); int side = gl_VertexID & 1;', 'vLamp = vPair = vec4(0.); const int side = 0; carRead(gl_InstanceID);');
  return `${swap(text, 'smoothstep(110., 250., far_) * ', '')}
  if (at.y > 12.) return; // a crane's floodlights light its yard
  vLight = light * carSize * (carKind == ${LAMP} ? uWetPower.x : carKind == ${SIGNAL} ? uWetPower.w : light.g > light.r * .5 ? uWetPower.y : uWetPower.z);
  vPair = vec4(carTurn(vec3(at.x, 0., 0.)), at.x); wetStrip(carPut(vec3(0., .04, at.z)), at.y - .04, wide, at.x, uTime.w);
}`;
}
/** The same with HOMES' text. */
export function suburbVertex(lights) {
  const text = swap(upTo(lights, 'vec3 right = normalize(cross(vec3(0., 1., 0.), eye))'), 'varying vec2 vAt; varying vec4 vLight; // light, and the share of the quad its head fills', `uniform vec4 uWetPower;${STRIP}`);
  return `${swap(text, 'vAt = vec2(0.); vLight = vec4(0.);', 'vLight = vec3(0.); vLamp = vPair = vec4(0.);')}
  float white = kind > 1 ? .8 : seed < .16 ? .85 : 0.;
  vLight = mix(uLampTint, vec3(1., .88, .70), white) * (kind == 0 ? 5.5 : kind == 1 ? 8. : kind == 2 ? 11. : 14.) * uHomeNight.x * T.w * uWetPower.x * .25;
  wetStrip(at - vec3(0., high - .05, 0.), high, wide, 0., uHomeK);
}`;
}

const FRAGMENT = /* glsl */ `
${TAG_GLSL}
${WET_GROUND}
uniform highp sampler2D uDepth, uTag; uniform vec4 uProj, uZ; uniform highp mat4 uToScene;
flat varying vec4 vLamp, vPair; flat varying vec3 vLight;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy); if (flyWetShare(texelFetch(uTag, p, 0).a) < 0.) discard;
  float z = uZ.y / (texelFetch(uDepth, p, 0).r + uZ.x), k = uZ.z; vec3 at = (uToScene * vec4((gl_FragCoord.xy / flyF.res.xy * 2. - 1. + uProj.zw) * uProj.xy * z, -z, 0.)).xyz / vec3(k, 1., k); // from the eye, true metres
  vec3 lamp = vLamp.xyz - at; if (lamp.y < .2) discard; // a roof is not the street below it
  float far_ = length(at); vec3 ground = wetGround(at.xz + (flyF.eye.xz + flyF.anchor.xy) / k, far_ * far_ / (uZ.w * max(-at.y, .02 * far_)));
  float power = wetLamp(lamp + vPair.xyz, -at, vLamp.w, ground); if (vPair.w > 0.) power += wetLamp(lamp - vPair.xyz, -at, vLamp.w, ground);
  gl_FragColor = vec4(min(vLight * power, vec3(1.2)), 0.);
}`;

/** The strips of one crowd of lamps. mirror: the uniforms of the town's own mirror (wet.js), which knows depth, tag and lens. count(): how many there are now. */
function crowd(name, material, vertexShader, mirror, power, count, instances = () => {}) {
  const uniforms = { ...material.uniforms, ...WET_UNIFORMS, uWetPower: power }, geometry = new InstancedBufferGeometry(); geometry.setDrawRange(0, 6); geometry.instanceCount = 0;
  for (const k of ['uDepth', 'uTag', 'uProj', 'uZ', 'uToScene']) uniforms[k] = mirror[k];
  const mesh = new Mesh(geometry, new ShaderMaterial({
    name, uniforms, vertexShader, fragmentShader: FRAGMENT, transparent: true, side: DoubleSide, forceSinglePass: true, depthTest: false, depthWrite: false, toneMapped: false,
    blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
  })), scene = new Scene();
  mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; scene.matrixWorldAutoUpdate = false; scene.add(mesh);
  return {
    programs: [{ scene, material: mesh.material }],
    /** Onto the bound target. */
    render(gl, camera) { geometry.instanceCount = count(); if (geometry.instanceCount) { instances(geometry); gl.render(scene, camera); } },
    dispose() { geometry.dispose(); mesh.material.dispose(); },
  };
}

const POWER = { value: new Vector4(26, 0.8, 0.4, 1.5) }; // how bright, against the sparks one sees: street lamps, headlights, tail lamps, signals
/** lights: LAND's `land-street-lights`. */
export const streetLamps = (lights, mirror) => crowd('wet-lamps', lights.material, streetVertex(lights.material.vertexShader), mirror, POWER, () => lights.geometry.drawRange.count >> 1);
/** lights: HOMES' `homes-lamps`: a level of theirs, { mesh, all }. */
export const suburbLamps = ({ mesh }, mirror) => crowd('wet-suburb-lamps', mesh.material, suburbVertex(mesh.material.vertexShader), mirror, POWER, () => (mesh.visible ? mesh.geometry.instanceCount : 0), (g) => { const { aLamp } = mesh.geometry.attributes; if (g.attributes.aLamp !== aLamp) g.setAttribute('aLamp', aLamp); });
