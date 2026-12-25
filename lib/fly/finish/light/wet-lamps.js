import { CustomBlending, DoubleSide, InstancedBufferGeometry, Mesh, OneFactor, Scene, ShaderMaterial, Vector4, ZeroFactor } from 'three';
import { TAG_GLSL } from '../image/chunk.js';
import { LAMP, SIGNAL } from '../land/traffic-lanes.js';
import { WET_GROUND, WET_UNIFORMS } from './wet-ground.js';

/**
 * The lamps of a wet street stand in it upside down: street lamps, signals,
 * head and tail lights, each drawn out toward the eye as far as the film on the
 * stones does it. LAND knows where they all are (land/traffic.js, its
 * `land-street-lights`): a strip of road is laid from the foot of each toward
 * the eye, and every pixel of it asks how much of that lamp the ground there
 * sends back. The two lamps at an end of a car share a strip.
 */
const swap = (text, from, to) => { if (text.split(from).length !== 2) throw new Error(`wet-lamps: LAND changed its lights (${from.slice(0, 40)})`); return text.replace(from, () => to); };

/** LAND's own text says where a lamp is and how bright; the end of it, a point of light, becomes the strip. */
export function stripVertex(lights) {
  const end = lights.indexOf('// A lamp stays a spark'); if (end < 0) throw new Error('wet-lamps: LAND changed its lights');
  let text = swap(lights.slice(0, end), 'varying vec3 vLight;', 'uniform vec4 uWetPower; flat varying vec4 vLamp, vPair; flat varying vec3 vLight;');
  text = swap(text, 'carRead(gl_VertexID >> 1); int side = gl_VertexID & 1;', 'const int side = 0; carRead(gl_InstanceID);');
  return `${swap(text, 'smoothstep(110., 250., far_) * ', '')}
  float k = uTime.w, high = at.y - .04, apart = at.x; if (high > 12.) return; // a crane's floodlights light its yard
  vec3 foot = carPut(vec3(0., .04, at.z)), eye = (cameraPosition - foot) / vec3(k, 1., k); float away = length(eye.xz), rise = atan(max(eye.y, .5) + high, away), pixel = flyPx(length(eye)) / flyRenderPx();
  vec2 way = eye.xz / max(away, .001), corner = vec2(gl_VertexID == 1 || gl_VertexID == 2 || gl_VertexID == 5 ? 1. : -1., gl_VertexID == 1 || gl_VertexID > 3 ? 1. : 0.);
  float near_ = high / tan(rise + .34), end_ = min(high / tan(max(rise - .34, .22 * rise)), min(.9 * away, 110.)), along = mix(near_, end_, corner.y) + (corner.y * 2. - 1.) * apart, size = max(wide, 2. * pixel);
  vec2 spot = way * along + vec2(-way.y, way.x) * corner.x * (.16 * (high + length(vec2(high, along)) * sin(rise)) + size + apart);
  vLight = light * carSize * (carKind == ${LAMP} ? uWetPower.x : carKind == ${SIGNAL} ? uWetPower.w : light.g > light.r * .5 ? uWetPower.y : uWetPower.z);
  vLamp = vec4(vec3(0., high, 0.) - eye, size); vPair = vec4(carTurn(vec3(apart, 0., 0.)), apart); gl_Position = projectionMatrix * viewMatrix * vec4(foot.x + spot.x * k, foot.y, foot.z + spot.y * k, 1.);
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

/** lights: LAND's `land-street-lights`. mirror: the uniforms of the town's own mirror (wet.js), which knows depth, tag and lens. */
export function createWetLamps(lights, mirror) {
  const uniforms = { ...lights.material.uniforms, ...WET_UNIFORMS, uWetPower: { value: new Vector4(26, 0.8, 0.4, 1.5) } }; // how bright, against LAND's sparks: street lamps, headlights, tail lamps, signals
  for (const k of ['uDepth', 'uTag', 'uProj', 'uZ', 'uToScene']) uniforms[k] = mirror[k];
  const geometry = new InstancedBufferGeometry(); geometry.setDrawRange(0, 6); geometry.instanceCount = 0;
  const mesh = new Mesh(geometry, new ShaderMaterial({
    name: 'wet-lamps', uniforms, vertexShader: stripVertex(lights.material.vertexShader), fragmentShader: FRAGMENT, transparent: true, side: DoubleSide, depthTest: false, depthWrite: false, toneMapped: false,
    blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
  })), scene = new Scene();
  mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; scene.matrixWorldAutoUpdate = false; scene.add(mesh);
  return {
    programs: [{ scene, material: mesh.material }], uniforms,
    /** Onto the bound target. */
    render(gl, camera) { geometry.instanceCount = lights.geometry.drawRange.count >> 1; if (geometry.instanceCount) gl.render(scene, camera); },
    dispose() { geometry.dispose(); mesh.material.dispose(); },
  };
}
