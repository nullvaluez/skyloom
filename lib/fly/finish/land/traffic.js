import {
  BufferAttribute, BufferGeometry, Color, CustomBlending, DataArrayTexture, DataTexture, DoubleSide, FloatType, GLSL3, Group, HalfFloatType, InstancedBufferGeometry, Matrix4, Mesh, MeshLambertMaterial, MeshStandardMaterial,
  NearestFilter, OneFactor, OrthographicCamera, Points, RawShaderMaterial, RedFormat, RedIntegerFormat, RGBAFormat, RGBAIntegerFormat, Scene, ShaderMaterial, ShortType, SrcColorFactor, UnsignedShortType, Vector2, Vector3, Vector4,
  WebGLRenderTarget, ZeroFactor,
} from 'three';
import { FOOT_GROUND_ON, FOOT_WORLD_ON } from '../../finish-line.js';
import { NEAR_UNIFORMS } from '../foot/ground/near-uniforms.js';
import { FOOT_CARS, FOOT_OUT } from '../foot/world/sway.js';
import { linked } from '../pace/when-linked.js';
import { toNative } from '../image/api.js';
import { CAR_PANES, createCarGlints } from '../light/glints.js';
import { LAND_UNIFORMS } from './canvas.js';
import { DeckHeights } from './decks.js';
import { TILE_UNITS } from './kit-format.js';
import { LAMP_WAVE, LAMP_WAVE_GLSL, WAVE_ON } from './lamp-wave.js';
import { CYCLE, FRAMES, LAMP, ROW, SIGNAL, STRIDE } from './traffic-lanes.js';
import { BAND, BESIDE, CAR_GLSL, COUNT, FULLSCREEN, GATHER, LAMP_GLSL, LIGHT_M, LINE, LIST_W, LISTS, NEAR_SEATS, ROWS, SEATS, SLOTS, STATE, STILL, TILES } from './traffic-shaders.js';
import { LOT_GLSL, PAINT_GLSL, vehicleTexture } from './vehicle-models.js';

/**
 * Everything that drives, waits, hangs or stands along the streets. A tile's
 * films, ways and still things are uploaded once; three small passes a frame
 * then find out where each of up to a quarter of a million things is and which
 * of them the camera sees, and five draws show them. The main thread writes a
 * handful of uniforms.
 */
const MOVING = 384, STANDING = 288, LINES = MOVING + STANDING; // lines of LINE places each: films first, then what stands still
const EQUATOR = 2 * Math.PI * 6378137, SPAN = EQUATOR / 2 ** 14, WAYS = 128, LINES_A_FRAME = 6;
/** Light added to what is there; the scene's alpha, which is no opacity, stays (image/chunk.js). */
const ADD = { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor };
const _none = new Color(0, 0, 0), _empty = new Float32Array([-1, 0, 0, 0]);

const pass = (material) => { const s = new Scene(), m = new Mesh(new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), material); m.frustumCulled = false; s.matrixWorldAutoUpdate = false; s.add(m); return s; };
const target = (w, h, format, type) => new WebGLRenderTarget(w, h, { format, type, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false, generateMipmaps: false });

/** Both levels of a hand-over are there within its band, each with its share of the dots. */
const handOver = (metres) => `smoothstep(${(metres * (1 - BAND * 0.9)).toFixed(1)}, ${(metres * (1 + BAND * 0.9)).toFixed(1)}, vCar.y)`;
const SHADE_M = 1500;
/**
 * FOOT: under a car one stands beside no sky gets in, it is black there, a little lighter at the sills, hard at the tyres; a trailer is so high that light gets in under it. Beyond the sills the picture's own
 * light goes on (foot/world/near-light.js). Where the map of his surroundings ends, 18 m from him (foot/world/world.js), a long shadow goes on as the one of a box.
 */
const BENEATH = `float mapped = 0.; if (vNear.x > 0.) {
  float foot = 9.; for (int i = 0; i < 6; i++) { int a = i >> 1; foot = min(foot, boxAt(vOn.xy - vec2((i & 1) == 0 ? 1. : -1., 1.) * vec2(a == 0 ? vTread.x : vTread.y, vNear[a + 1]), vec2(a == 0 ? vTread.z : vTread.w, .11))); }
  contact = mix(contact, max(under < 0. ? vUnder.y - (vUnder.y - .5) * exp(under / vUnder.x) : .5 * exp(-under / max(.05, vUnder.x - .17)), .97 * exp(-max(foot, 0.) / .035)), vNear.x);
  mapped = vNear.x * smoothstep(vUnder.z, vUnder.z - 3., vFar) * smoothstep(17.5, 15.5, length(vOn.xy - vFrom)); shadow *= 1. - mapped;
}`;

/** The body of a car: a point of its kind's row in the model texture, put where the car is. */
function hullMaterial(uniforms, level, model) {
  const { from, to, first } = LISTS[level];
  const m = new MeshStandardMaterial({ roughness: 0.4, metalness: 0 });
  m.defines.FLY_MOVES = ''; // the picture's rebuild follows each car by its own speed (image/chunk.js)
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, LAND_UNIFORMS, { uModel: { value: model } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${CAR_GLSL}${PAINT_GLSL}${LAMP_GLSL}
uniform vec4 uTaxi; uniform vec3 uBus, uBand, uTrain, uStripe; // the city's taxis (rgb, share), its buses and their band, its trains
${FOOT_WORLD_ON && level === 0 ? 'uniform float uFootCars; ' : ''}uniform highp sampler2D uModel; varying vec3 vPaint, vGlow; varying vec3 vCar; varying vec4 vLot; // vCar: roughness, how far out, unused; vLot: place in a block of containers and its dice, else w below 0
float lotHigh(vec2 at) { float r = fract(sin(dot(vec3(step(0., at), carDice), vec3(12.9898, 78.233, 311.7))) * 43758.5453); return 2.6 * (carDice < .2 ? 1. + step(.7, r) : r < .1 ? 1. : r < .32 ? 2. : r < .7 ? 3. : 4.); }`)
      .replace('#include <beginnormal_vertex>', /* glsl */ `
vec4 point_ = vec4(0.); bool here = carSeat(gl_InstanceID + ${first});
if (here) { point_ = texelFetch(uModel, ivec2(gl_VertexID, carKind), 0); here = point_.w > 0. || dot(point_.xyz, point_.xyz) > 0.; }
int code_ = int(point_.w), part = code_ & 15; vec2 oct = vec2(code_ >> 4 & 1023, code_ >> 14) / 1023. * 2. - 1.; float up_ = 1. - abs(oct.x) - abs(oct.y);
if (up_ < 0.) oct = (1. - abs(oct.yx)) * vec2(oct.x < 0. ? -1. : 1., oct.y < 0. ? -1. : 1.);
vec3 objectNormal = here ? normalize(carTurn(normalize(vec3(oct.x, up_, oct.y)))) : vec3(0., 1., 0.);`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nflyMoved(vec3(carWay.x * uTime.w, carWay.z, carWay.y * uTime.w) * (here ? carSpeed : 0.));')
      .replace('#include <begin_vertex>', /* glsl */ `
vec3 transformed = vec3(0., -1e6, 0.);
if (here) {
  // Never narrower than a good pixel: a car that falls between two samples would blink.
  float wide = CAR_WIDE[carKind], fat = max(1., 1.25 * flyPx(carFar) / flyRenderPx() / wide);
  if (carKind == 27) { point_.y = min(point_.y, ${level === 2 ? '.5 * (lotHigh(vec2(-1., point_.z)) + lotHigh(vec2(1., point_.z)))' : 'lotHigh(point_.xz)'}); fat = 1.; }
${FOOT_WORLD_ON && level === 0 ? '  if (carKind == 3 && point_.z > 1. && (part == 9 || part == 6)) point_.z -= sign(point_.z - 2.275) * .525 * min(1., uFootCars / 12.); // one axle behind, as the lorry one stands beside has it (foot/world/cars.js)\n' : ''}  transformed = carPut((point_.xyz * vec3(fat, 1., 1.) + vec3(0., .04, 0.)) * carSize);
}
vLot = carKind == 27 ? vec4(point_.xyz, carDice) : vec4(-1.);
float r = carDice, seed = fract(r * 37.7); bool cab = carKind == 0 && seed < uTaxi.w && carLamp < 6.5;
vec3 body = cab ? uTaxi.rgb : carKind == 4 ? uBand : carKind == 6 ? mix(carColour(r), vec3(.32, .03, .02), step(.7, seed)) : carKind < 8 ? carColour(r) : carKind < 11 ? (seed < .84 ? vec3(.62, .62, .60) : vec3(.020, .035, .085)) : carKind < 13 ? cargoColour(fract(r * 7.1)) : carKind == 13 ? craneColour(r) : carKind == 19 ? cargoColour(r * .7) : carKind == 25 ? coatColour(seed) : carKind == 26 ? parasolColour(seed) : uStripe;
vec3 box = carKind == 4 ? uBus : carKind == 2 ? (seed < .68 ? vec3(.62, .62, .60) : carColour(r)) : carKind < 11 || carKind == 13 ? boxColour(r) : carKind > 15 && carKind < 19 ? uTrain : carKind == 20 ? wagonColour(r) : carKind == 25 ? skinColour(fract(r * 5.3)) : carKind == 26 ? mix(parasolColour(seed), vec3(.50), step(.5, fract(r * 11.))) : cargoColour(r); bool cargo = carKind == 11 || carKind == 12 || carKind == 21;
vPaint = part == 0 ? body : part == 1 ? vec3(.020, .024, .028) : part == 2 ? vec3(.028) : part == 3 ? vec3(.62) : part == 4 ? (cargo ? cargoColour(fract(r * 3.7)) : vec3(.22, .014, .012)) : part == 5 ? box : part == 6 ? vec3(.30) : part == 7 ? (cargo ? cargoColour(fract(r * 13.3)) : vec3(.05)) : part == 8 ? vec3(.022, .026, .03) : part == 10 ? (carKind > 15 ? vec3(.16) : vec3(.46)) : vec3(.022);
if (cargo || (carKind > 18 && carKind < 24)) vPaint = mix(vPaint, vec3(.082, .070, .058), .22 + .40 * fract(r * 91.7)) * mix(.62, 1., smoothstep(.6, 2.8, point_.y)); // years of rust, dust and brake dirt
float night = carLamp > 6.5 ? 0. : uEye.w; vCar = vec3(part == 0 ? .34 : part == 1 || part == 8 ? .10 : part == 6 ? .35 : .7, carKind == 13 ? min(carFar, 600.) : carKind == 25 ? 500. : carKind == 27 ? min(carFar, 2000.) : carFar, ${FOOT_WORLD_ON && level === 0 ? `${BESIDE.kinds.map((n) => `carKind == ${n}`).join(' || ')} ? uFootCars : 0.` : '0.'}); // a crane is seen from miles away, people live on the second list alone
if (cargo) night = 0.; vGlow = part == 3 ? vec3(1., .90, .76) * 7. * night : part == 4 ? vec3(1., .035, .02) * (carLamp > 1.5 && carLamp < 2.5 ? 6. : 1.6) * max(night, carLamp > 1.5 && carLamp < 2.5 ? .35 : 0.) : part == 7 && !cargo ? vec3(1., .55, .16) * 2.2 * night : part == 8 ? vec3(1., .88, .66) * .75 * night${FOOT_WORLD_ON && level === 0 ? ' * mix(1., .17, uFootCars > 0. && carKind == 4 ? smoothstep(3.2 * uFootCars, 1.1 * uFootCars, carFar) : 0.)' : ''} : vec3(0.);
vGlow += vPaint * uLandLamp * lampAt(carAt.xz) * (.42 + .58 * max(objectNormal.y, 0.)); // the street lamps`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vPaint, vGlow; varying vec3 vCar; varying vec4 vLot;\n${LOT_GLSL}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${from ? `flyFadeIn(${handOver(from)});` : FOOT_WORLD_ON ? `if (vCar.z > 0.) flyFadeIn(smoothstep(vCar.z * ${(1 - BAND * 0.9).toFixed(3)}, vCar.z * ${(1 + BAND * 0.9).toFixed(3)}, vCar.y));` : ''} flyFadeOut(${handOver(to)});`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nvec3 lot_ = lotPaint(vLot); diffuseColor.rgb = vLot.w < 0. ? vPaint : lot_;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = vCar.x;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vGlow;');
    for (const s of ['vertexShader', 'fragmentShader']) if (!shader[s].includes('#include <fly_image>')) shader[s] = shader[s].replace('#include <common>', '#include <common>\n#include <fly_image>');
  };
  m.customProgramCacheKey = () => `land-cars-${level}-11`;
  return m;
}

/**
 * The shade of a car on the road, multiplied into what lies there: contact below
 * it, and the sun it takes away, which is nothing where a house already stands
 * in the sun. How much that is comes from the scene's own lights on a flat road.
 */
export function shadeMaterial(uniforms) {
  const m = new MeshLambertMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, blending: CustomBlending, blendSrc: ZeroFactor, blendDst: SrcColorFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n#include <fly_image>\n${CAR_GLSL}\nuniform vec3 uSun; varying vec4 vOn; varying vec4 vBox; varying float vFar;${FOOT_WORLD_ON ? ` uniform float uFootCars; varying vec4 vNear, vTread; varying vec3 vUnder; varying vec2 vFrom; ${['WHEELS', 'TREADS'].map((n) => `const vec4 ${n}[${BESIDE.kinds.length}] = vec4[](${BESIDE[n.toLowerCase()].map((w) => `vec4(${w.map((v) => v.toFixed(3)).join(', ')})`).join(', ')});`).join(' ')} const vec2 UNDER[${BESIDE.kinds.length}] = vec2[](${BESIDE.under.map((w) => `vec2(${w.map((v) => v.toFixed(2)).join(', ')})`).join(', ')});` : ''} // vOn: place in the car's frame, the way its shadow falls`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);')
      .replace('#include <begin_vertex>', /* glsl */ `
bool here = carSeat(gl_InstanceID); vec3 transformed = vec3(0., -1e6, 0.); vOn = vec4(0.); vBox = vec4(1.); vFar = 0.;${FOOT_WORLD_ON ? ` vNear = vTread = vec4(0.); vUnder = vec3(1.); vFrom = vec2(0.); int n = here ? ${BESIDE.kinds.map((k, i) => `carKind == ${k} ? ${i} : `).join('')}-1 : -1; float near_ = n >= 0 && uFootCars > 0. ? smoothstep(uFootCars, uFootCars * .85, carFar) : 0.;` : ''}
if (here && carFar < ${SHADE_M}. && carKind != 13 && carKind != 24 && carOnce(gl_InstanceID)) {
  vec2 d = carWay.xy, away = -uSun.xz / max(uSun.y, .12) * CAR_HIGH[carKind] * .92, fall = vec2(dot(away, vec2(-d.y, d.x)), -dot(away, d)); // right, back
  float most = ${FOOT_WORLD_ON ? 'mix(14., 34., near_)' : '14.'}; fall *= min(1., most / max(length(fall), .01));
  vec2 half_ = vec2(CAR_WIDE[carKind], CAR_LONG[carKind]) * .5, corner = vec2(gl_VertexID == 1 || gl_VertexID == 2 || gl_VertexID == 5 ? 1. : -1., gl_VertexID == 1 || gl_VertexID > 3 ? 1. : -1.);
  ${FOOT_WORLD_ON ? 'float edge_ = near_ > 0. ? max(.7, 2.8 * UNDER[n].x) : .7; ' : ''}vec2 lo = min(-half_, -half_ + fall) - ${FOOT_WORLD_ON ? 'edge_' : '.7'}, hi = max(half_, half_ + fall) + ${FOOT_WORLD_ON ? 'edge_' : '.7'}, at = mix(lo, hi, corner * .5 + .5);
  transformed = carPut(vec3(at.x, .05, at.y)); vOn = vec4(at, fall); vBox = vec4(half_ * carSize, carSize, 0.); vFar = carFar;${FOOT_WORLD_ON ? '\n  if (near_ > 0.) { vNear = vec4(near_, WHEELS[n].xyz); vTread = TREADS[n]; vUnder = vec3(UNDER[n], castsOf()); vec2 e = (uEye.xz - carAt.xz) / uTime.w; vFrom = vec2(dot(e, vec2(-d.y, d.x)), -dot(e, d)); }' : ''}
}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vOn, vBox; varying float vFar;' + (FOOT_WORLD_ON ? ' varying vec4 vNear, vTread; varying vec3 vUnder; varying vec2 vFrom;' : '') + '\nfloat boxAt(vec2 p, vec2 h) { vec2 q = abs(p) - h; return length(max(q, 0.)) + min(max(q.x, q.y), 0.); }')
      .replace('#include <opaque_fragment>', /* glsl */ `
float under = boxAt(vOn.xy, vBox.xy), t = clamp(dot(vOn.xy, vOn.zw) / max(dot(vOn.zw, vOn.zw), .01), 0., 1.), cast_ = boxAt(vOn.xy - vOn.zw * t, vBox.xy * mix(1., .86, t)), soft = max(.06 + .10 * t, fwidth(vOn.x) + fwidth(vOn.y));
float shadow = 1. - smoothstep(-soft, soft, cast_), contact = .80 * exp(-max(under + .12, 0.) / .30);${FOOT_WORLD_ON ? `\n${BENEATH}` : ''}
vec3 sky = reflectedLight.indirectDiffuse, sun = reflectedLight.directDiffuse; // on a white road
vec3 left_ = (sky * (1. - contact) + sun * (1. - shadow) * (1. - .6 * contact${FOOT_WORLD_ON ? ' * (1. - mapped)' : ''})) / max(sky + sun, vec3(1e-6));
float out_ = smoothstep(${SHADE_M}., ${SHADE_M * 0.7}., vFar) * step(.01, vBox.z);
outgoingLight = mix(vec3(1.), left_, out_); diffuseColor.a = 1.;
gl_FragColor = vec4(outgoingLight, 1.);`)
      .replace('#include <tonemapping_fragment>', '').replace('#include <colorspace_fragment>', '').replace('#include <fog_fragment>', '');
  };
  m.customProgramCacheKey = () => (FOOT_WORLD_ON ? 'land-car-shade-4' : 'land-car-shade-2');
  return m;
}

/** What the lamps of a car throw on the road: white ahead, red behind when it brakes. */
const beamMaterial = (uniforms) => new ShaderMaterial({
  name: 'land-car-beams', uniforms, ...ADD, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
  vertexShader: `${CAR_GLSL}\nvarying vec4 vBeam; varying vec2 vHow; void main() {
  gl_Position = vec4(2., 2., 2., 1.); vBeam = vec4(0.); vHow = vec2(0.); if (!carSeat(gl_InstanceID) || uEye.w <= 0. || carFar > 1500. || (carKind > 6 && carKind != 17 && carKind != 19) || carLamp > 6.5) return;
  if (!carOnce(gl_InstanceID)) return;
  vec2 c = vec2(gl_VertexID == 1 || gl_VertexID == 2 || gl_VertexID == 4 ? 1. : -1., gl_VertexID == 2 || gl_VertexID == 4 || gl_VertexID == 5 ? 1. : 0.);
  float long_ = CAR_LONG[carKind] * .5; float reach = carLamp > 2.5 ? 50. : 26.; vec2 at = vec2(c.x * (carLamp > 2.5 ? 8. : 6.5), mix(long_ + 7., -long_ - reach, c.y)); // right, back
  vBeam = vec4(at, long_, CAR_WIDE[carKind] * .34); vHow = vec2(uEye.w * smoothstep(1500., 900., carFar) * carSize, carLamp);
  gl_Position = projectionMatrix * viewMatrix * vec4(carPut(vec3(at.x, .10, at.y)), 1.);
}`,
  fragmentShader: /* glsl */ `varying vec4 vBeam; varying vec2 vHow; void main() {
  float ahead = -vBeam.y - vBeam.z, behind = vBeam.y - vBeam.z; vec3 light = vec3(0.);
  // Two lobes that melt into one, brightest a car's length ahead; far at speed, and in a queue only to the car in front.
  bool fast = vHow.y > 2.5, held_ = vHow.y > 1.5 && !fast; float held = fast ? .042 : held_ ? .5 : .085, open_ = fast ? .10 : .17, end_ = fast ? 50. : 26.;
  if (ahead > 0.) for (int i = 0; i < 2; i++) { float x = (vBeam.x - (i == 0 ? 1. : -1.) * vBeam.w) / (.50 + ahead * open_); light += vec3(1., .91, .78) * (fast ? .045 : .072) * exp(-x * x) * smoothstep(-.5, 3.5, ahead) * exp(-ahead * held) * smoothstep(end_, end_ * .65, ahead); }
  if (behind > 0.) light += vec3(1., .035, .018) * (held_ ? .12 : .03) * exp(-behind * .50) * exp(-vBeam.x * vBeam.x * .45) * smoothstep(-.2, .7, behind);
  gl_FragColor = vec4(light * vHow.x, 0.);
}` });

/** Lamps as one sees them: two at each end of a car, a signal, a street lamp. Never smaller than a pixel and a half; what is gained in size is lost in light. */
const lightMaterial = (uniforms) => new ShaderMaterial({
  name: 'land-street-lights', uniforms: { ...uniforms, uLandMix: LAND_UNIFORMS.uLandMix, uLampWave: LAMP_WAVE }, ...ADD,
  vertexShader: `${CAR_GLSL}\n#include <fly_image>\n${LAMP_WAVE_GLSL}\nuniform vec3 uLampTint; uniform vec4 uLandMix; varying vec3 vLight; void main() {
  gl_Position = vec4(2., 2., 2., 1.); vLight = vec3(0.); gl_PointSize = 1.; carRead(gl_VertexID >> 1); int side = gl_VertexID & 1;
  if (carAt.w <= 0.) return; float night = uEye.w; vec3 at, light; float wide = .2;
  vec3 to = uEye.xyz - vec3(carAt.x, carAt.y, carAt.z); to.xz /= uTime.w; float far_ = max(length(to), 1.), ahead = dot(to.xz, carWay.xy) / far_, up_ = to.y / far_;
  if (carKind == ${SIGNAL}) {
    if (side == 1 || far_ > 3200.) return; at = vec3(0., 5.4, 0.); wide = .32;
    light = (carLamp < .5 ? vec3(.05, 1., .42) : carLamp < 1.5 ? vec3(1., .55, .03) : vec3(1., .045, .02)) * mix(.8, 4.2, night) * smoothstep(-.05, .25, ahead) * smoothstep(3200., 2200., far_);
  } else if (carKind == ${LAMP}) {
    float ends = mix(4200., 2500., min(1., uLandMix.w * 1.25)); // there the points of the carpet take over (carpet.js)
    if (side == 1 || night <= 0. || far_ > ends) return; at = vec3(0., 8.6, 0.); wide = .34;
    light = uLampTint * .87 * carLamp * ${WAVE_ON ? '' : 'night * '}lampWave(carAt.xz) * mix(1., .45, up_) * smoothstep(ends, ends * .62, far_);
  } else if (carKind == 13) { // a crane's floodlights
    if (night <= 0.) return; at = side == 0 ? vec3(0., 44., -30.) : vec3(0., 44., 12.); wide = .5; light = vec3(1., .86, .62) * 9. * night * smoothstep(6800., 5000., far_);
  } else {
    if (night <= 0. || carLamp > 6.5 || (side == 1 && far_ > 1500.)) return;
    bool front = ahead > 0.; if (front ? carKind == 7 || (carKind > 15 && carKind != 17 && carKind != 19) : carKind > 15 && carKind != 18) return;
    float s = side == 0 ? 1. : -1., x = far_ > 1500. ? 0. : CAR_WIDE[carKind] * .36 * s; at = vec3(x, .72, CAR_LONG[carKind] * (front ? -.5 : .5));
    // A dipped beam is a glare from ahead and still a spark from above; tail lamps are seen from everywhere behind.
    light = front ? vec3(1., .90, .75) * (carLamp > 2.5 ? 17. : 12.) * mix(.18, 1., pow(clamp(ahead, 0., 1.), 1.6)) : vec3(1., .04, .018) * (carLamp > 2.5 ? 4. : carLamp > 1.5 ? 9. : carLamp > .5 ? 5.5 : 3.4) * smoothstep(-.02, .22, -ahead);
    light *= night * smoothstep(110., 250., far_) * smoothstep(${LIGHT_M}., ${LIGHT_M * 0.75}., far_);
  }
  // A lamp stays a spark for miles: it loses light with its size, not with the size's square, as a lens set for the night sees it.
  vLight = light * carSize * sqrt(flyPointGain(wide, far_, 1.8));
  gl_Position = projectionMatrix * viewMatrix * vec4(carPut(at), 1.); gl_PointSize = flyPointPx(wide, far_, 1.8) * 1.5;
}`,
  fragmentShader: 'varying vec3 vLight; void main() { vec2 p = gl_PointCoord * 2. - 1.; float d = max(0., 1. - dot(p, p)); gl_FragColor = vec4(vLight * 1.9 * d * d * d, 0.); }' }); // a hot core that fades: an even disc looks like confetti

export class Traffic {
  constructor() {
    // Room on the card without a copy in memory: three allocates it, _write fills it.
    const room = (texture, more) => { Object.assign(texture, { minFilter: NearestFilter, magFilter: NearestFilter, generateMipmaps: false }, more); texture.source.dataReady = false; texture.needsUpdate = true; return texture; };
    this.rows = room(new DataTexture(null, LINE * 2, LINES, RGBAFormat, FloatType));
    this.ways = room(new DataArrayTexture(null, WAYS, WAYS, TILES), { format: RGBAIntegerFormat, type: ShortType, internalFormat: 'RGBA16I' });
    this.track = room(new DataArrayTexture(null, 16 * STRIDE, 2048, (MOVING * LINE) / 32768), { format: RedIntegerFormat, type: UnsignedShortType, internalFormat: 'R16UI' });
    this.state = target(LINE * 2, LINES, RGBAFormat, FloatType); this.count = target(1, LINES, RGBAFormat, HalfFloatType); this.list = target(LIST_W, ROWS, RedFormat, FloatType);
    this.decks = new DeckHeights();
    this.uniforms = {
      uRows: { value: this.rows }, uWays: { value: this.ways }, uTrack: { value: this.track }, uCar: { value: this.state.texture }, uCount: { value: this.count.texture }, uList: { value: this.list.texture },
      uSlot: { value: Array.from({ length: SLOTS }, () => new Vector4()) }, uTime: { value: new Vector4(0, 0, 1, 1) }, uEye: { value: new Vector4() }, uSee: { value: new Matrix4() }, uBend: { value: new Vector3() }, uSun: { value: new Vector3(0, 1, 0) }, uCrowd: { value: new Vector2(1, 0) },
      uTaxi: { value: new Vector4() }, uBus: { value: new Vector3() }, uBand: { value: new Vector3() }, uTrain: { value: new Vector3() }, uStripe: { value: new Vector3() }, uLampTint: { value: new Vector3(1, 0.8, 0.55) },
      uWfHeights: { value: null }, uWfNowAt: { value: [] }, uWfWasAt: { value: [] }, uWfGround: { value: new Vector4() }, uWfReach: { value: new Vector3() }, ...this.decks.uniforms, ...(FOOT_GROUND_ON && NEAR_UNIFORMS), ...(FOOT_WORLD_ON && { uFootCars: FOOT_CARS, uFootOut: FOOT_OUT }),
    };
    const raw = (shader, extra) => new RawShaderMaterial({ glslVersion: GLSL3, uniforms: { ...this.uniforms, ...extra }, depthTest: false, depthWrite: false, ...shader });
    this.camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.find = pass(raw({ vertexShader: FULLSCREEN, fragmentShader: STATE })); this.sum = pass(raw({ vertexShader: FULLSCREEN, fragmentShader: COUNT }));
    this.gather = new Scene(); this.gather.matrixWorldAutoUpdate = false;
    this.seats = [...LISTS, ...(FOOT_WORLD_ON ? [BESIDE] : [])].map((l, i) => { const g = new BufferGeometry(); g.setDrawRange(0, 0); const p = new Points(g, raw(GATHER, { uWhich: { value: new Vector3(i, l.seats, l.first) } })); p.frustumCulled = false; this.gather.add(p); return g; });

    // Geometries without a corner of their own: the shaders fetch them by number.
    const crowd = (vertices, instances) => { const g = new InstancedBufferGeometry(); g.setDrawRange(0, vertices); g.instanceCount = instances; return g; };
    const models = LISTS.map((_, level) => vehicleTexture(level)); this.models = models.map((m) => m.texture);
    this.group = new Group(); this.group.name = 'land-traffic'; this.group.visible = false;
    this.lights = new Points(new BufferGeometry(), lightMaterial(this.uniforms)); this.lights.geometry.setDrawRange(0, 0);
    this.glints = createCarGlints(this.uniforms); this.flashes = new Points(new BufferGeometry(), this.glints.material); this.flashes.geometry.setDrawRange(0, 0); this.release = toNative(this.flashes);
    this.beams = new Mesh(crowd(6, SEATS), beamMaterial(this.uniforms));
    const draws = [
      ...LISTS.map((l, level) => [`land-cars-${level}`, new Mesh(crowd(models[level].count, l.seats), hullMaterial(this.uniforms, level, models[level].texture)), 0]),
      ['land-cars-shade', new Mesh(crowd(6, SEATS), shadeMaterial(this.uniforms)), -1], ['land-cars-beams', this.beams, -2], ['land-street-lights', this.lights, -3], ['land-car-glints', this.flashes, -3],
    ];
    for (const [name, o, order] of draws) { o.name = name; o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = order; o.receiveShadow = name !== 'land-cars-beams'; o.userData.paceRange = true; this.group.add(o); }

    this.free = [Array.from({ length: MOVING }, (_, i) => MOVING - 1 - i), Array.from({ length: STANDING }, (_, i) => LINES - 1 - i)]; // lines nobody uses, lowest last
    this.slots = Array.from({ length: SLOTS }, () => ({ key: '', at: '', corner: [0, 0], unit: 1, ease: 0, leaving: false, lines: [[], []] })); this.waiting = []; this.work = []; this.checked = -9; this.seconds = 0;
    this.stats = { tiles: 0, moving: 0, standing: 0, lines: 0, ms: 0 };
  }

  /** The city's taxis and buses, and the colour of its street lamps. */
  place(region, lamp) { const u = this.uniforms, [r, g, b] = region.taxi; u.uTaxi.value.set(r, g, b, region.taxis ?? 0.03); u.uBus.value.fromArray(region.bus ?? [0.55, 0.55, 0.54]); u.uBand.value.fromArray(region.band ?? [0.05, 0.12, 0.3]); u.uTrain.value.fromArray(region.train); u.uStripe.value.fromArray(region.stripe); u.uLampTint.value.fromArray(lamp); }

  /** Writes to a texture that three keeps no copy of. */
  _write(renderer, texture, draw) {
    const gl = renderer.getContext(); let t = renderer.properties.get(texture).__webglTexture;
    if (!t) { renderer.initTexture(texture); t = renderer.properties.get(texture).__webglTexture; }
    const kind = texture.isDataArrayTexture ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D;
    renderer.state.activeTexture(gl.TEXTURE0); renderer.state.bindTexture(kind, t);
    renderer.state.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); renderer.state.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); renderer.state.pixelStorei(gl.UNPACK_ALIGNMENT, 1); renderer.state.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
    draw(gl, kind);
  }

  /**
   * Cars of another area that stand still: HOMES' drives, AIRPORTS' car parks.
   * corner: map place (Mercator metres x z) of 0, 0; unit: map metres a number; cars: [x, z, heading x, heading z, KIND_OF, dice 0..1] each,
   * or all of them as rows of ROW numbers in one Float32Array (HOMES makes them in its worker).
   * They come in softly and stand to 900 m from the eye. Farther out the ground carries them: paint the same car
   * with carTop() (vehicle-models.js), and the hand-over does not show. Returns what takes them away again.
   */
  park(corner, unit, cars) {
    const still = cars.buffer ? cars : new Float32Array(cars.length * ROW); if (still !== cars) cars.forEach(([x, z, dx, dz, kind, dice], i) => still.set([x, z, dx, dz, kind + Math.min(0.999, dice)], i * ROW));
    const guest = { key: `guest/${(this.guests = (this.guests ?? 0) + 1)}`, corner, unit, traffic: { still, rows: new Float32Array(0) } }; this.waiting.push(guest);
    return () => { const i = this.waiting.indexOf(guest); if (i >= 0) this.waiting.splice(i, 1); for (const s of this.slots) if (s.key === guest.key) s.leaving = true; };
  }

  /** Plans the upload of a tile: first its ways, then its places line by line, a few a frame; it comes in when all are there. */
  _enter(slot, { key, corner, unit, traffic, at = key }) {
    const s = this.slots[slot], { still } = traffic, need = [Math.ceil(traffic.rows.length / ROW / LINE), Math.min(this.free[1].length, Math.ceil(still.length / ROW / LINE))];
    if (need[0] > this.free[0].length || (need[1] < 1 && still.length)) return false;
    Object.assign(s, { key, at, corner, unit, ease: 0, leaving: false, ready: false, moving: traffic.rows.length / ROW, standing: still.length / ROW }); s.lines = need.map((n, i) => this.free[i].splice(this.free[i].length - n, n).reverse());
    if (traffic.points) this.work.push((r) => this._write(r, this.ways, (gl, kind) => {
      const data = new Int16Array(WAYS * WAYS * 4), n = Math.min(traffic.points.length / 3, WAYS * WAYS);
      for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) data[i * 4 + j] = traffic.points[i * 3 + j];
      gl.texSubImage3D(kind, 0, 0, 0, slot, WAYS, WAYS, 1, gl.RGBA_INTEGER, gl.SHORT, data);
    }));
    [traffic.rows, still].forEach((rows, which) => s.lines[which].forEach((line, i) => this.work.push((r) => {
      const data = new Float32Array(LINE * 8).fill(-1), n = Math.min(LINE, rows.length / ROW - i * LINE);
      for (let j = 0; j < n; j++) {
        const o = (i * LINE + j) * ROW, t = j * 8;
        if (which) { for (let q = 0; q < 8; q++) data[t + q] = rows[o + q]; data[t + 6] = STILL + slot * 64; } // x z, heading; kind and dice, two values, flags
        else { data.set([rows[o], rows[o + 1], rows[o + 2], rows[o + 3], rows[o + 5] + Math.min(0.999, rows[o + 4]), rows[o + 6], rows[o + 7] + slot * 64, 0], t); }
      }
      this._write(r, this.rows, (gl, kind) => gl.texSubImage2D(kind, 0, 0, line, LINE * 2, 1, gl.RGBA, gl.FLOAT, data));
      if (!which) this._write(r, this.track, (gl, kind) => { const film = new Uint16Array(LINE * STRIDE); film.set(traffic.track.subarray(i * LINE * STRIDE, (i + 1) * LINE * STRIDE)); gl.texSubImage3D(kind, 0, 0, (line * 32) % 2048, line >> 6, 16 * STRIDE, 32, 1, gl.RED_INTEGER, gl.UNSIGNED_SHORT, film); });
    })));
    this.work.push(() => { s.ready = true; });
    return true;
  }

  _leave(i) { const s = this.slots[i], empty = new Float32Array(LINE * 8).fill(-1); for (const [w, lines] of s.lines.entries()) { this.free[w].push(...lines); this.free[w].sort((a, b) => b - a); for (const line of lines) this.work.unshift((r) => this._write(r, this.rows, (gl, kind) => gl.texSubImage2D(kind, 0, 0, line, LINE * 2, 1, gl.RGBA, gl.FLOAT, empty))); } Object.assign(s, { key: '', at: '', ease: 0, leaving: false, ready: false, moving: 0, standing: 0, lines: [[], []] }); }

  /**
   * ctx: { renderer, scene (the world, for its bridges), camera, kits, maps (runtime.groundMaps.uniforms), bend (world-bend's uniforms), anchor, x, z (map place of the eye), k, dt, now, busy 0..1, night 0..1, sun (direction), crowd [streets, beach] 0..1 }.
   */
  update({ renderer, scene, camera, kits, maps, bend, anchor, x, z, k, dt, now, busy, night, sun, sky, crowd = [busy, 0] }) {
    const u = this.uniforms, ready = [[this.find, this.state], [this.sum, this.count], [this.gather, this.list]].map(([scene, target]) => linked(renderer, scene, this.camera, target));
    this.group.visible = !!maps && !ready.includes(false); if (!this.group.visible) return;
    if (now - this.checked > (this.more ? 0.08 : 0.35) && !this.work.length) { // one tile at a time, the next one soon while some are missing
      this.checked = now;
      const want = kits.traffic(x, z).slice(0, TILES - 6), keys = new Set(want.map((t) => t.key)), places = new Set(want.map((t) => `${t.x}/${t.y}`)), tiles = this.slots.slice(0, TILES);
      const next = want.find((t) => !tiles.some((s) => s.key === t.key)), spare = tiles.findIndex((s) => !s.key), guest = this.slots.findIndex((s, i) => i >= TILES && !s.key);
      this.more = !!next && spare >= 0;
      if (this.more) this._enter(spare, { ...next, at: `${next.x}/${next.y}`, corner: [next.x * SPAN - EQUATOR / 2, next.y * SPAN - EQUATOR / 2], unit: SPAN / TILE_UNITS });
      else if (this.waiting.length && guest >= 0 && this._enter(guest, this.waiting[0])) this.waiting.shift();
      // The old picture of a tile stays until the new one stands.
      for (const s of tiles) if (s.key && !keys.has(s.key) && (!places.has(s.at) || tiles.some((q) => q !== s && q.at === s.at && q.ease > 0.5))) s.leaving = true;
      this.stats.tiles = this.slots.filter((s) => s.key).length; this.stats.moving = this.slots.reduce((n, s) => n + (s.moving ?? 0), 0); this.stats.standing = this.slots.reduce((n, s) => n + (s.standing ?? 0), 0); this.stats.lines = LINES - this.free[0].length - this.free[1].length;
    }
    for (let i = 0; i < LINES_A_FRAME && this.work.length; i++) this.work.shift()(renderer);
    this.slots.forEach((s, i) => {
      if (s.key && (s.ready || s.leaving)) s.ease = Math.min(1, Math.max(0, s.ease + (s.leaving ? -dt : dt) / 0.8));
      if (s.leaving && s.ease <= 0) this._leave(i);
      u.uSlot.value[i].set(s.corner[0] - anchor.x, s.corner[1] - anchor.z, s.unit, s.key ? s.ease * s.ease * (3 - 2 * s.ease) : 0);
    });

    this.decks.update({ renderer, scene, anchor, eye: camera.position, k, now });
    this.seconds = (this.seconds + dt) % (CYCLE * 512); const cycle = Math.floor(this.seconds / CYCLE);
    u.uTime.value.set(((this.seconds - cycle * CYCLE) * FRAMES) / CYCLE, cycle, busy, k); u.uEye.value.set(camera.position.x, camera.position.y, camera.position.z, night);
    u.uSee.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); u.uBend.value.set(bend.uBendCenter.value.x, bend.uBendCenter.value.y, bend.uBendK.value); u.uSun.value.copy(sun); u.uCrowd.value.fromArray(crowd);
    for (const n of ['uWfHeights', 'uWfNowAt', 'uWfWasAt', 'uWfGround', 'uWfReach']) u[n].value = maps[n].value;
    this.beams.visible = night > 0.01; this.flashes.visible = this.glints.update(sky, sun.y, night);

    // Lines above the highest in use hold nothing.
    let top = 0; for (const s of this.slots) for (const lines of s.lines) for (const line of lines) if (line >= top) top = line + 1;
    this.lights.geometry.setDrawRange(0, top * LINE * 2); this.flashes.geometry.setDrawRange(0, top * LINE * CAR_PANES); for (const g of this.seats) g.setDrawRange(0, top * LINE);
    const was = renderer.getRenderTarget(), auto = renderer.autoClear, alpha = renderer.getClearAlpha(); renderer.getClearColor(this._was ??= new Color());
    renderer.autoClear = false;
    for (const t of [this.state, this.count]) t.scissorTest = true, t.scissor.set(0, 0, t.width, Math.max(1, top)), t.viewport.set(0, 0, t.width, t.height);
    renderer.setRenderTarget(this.state); renderer.render(this.find, this.camera);
    renderer.setRenderTarget(this.count); renderer.render(this.sum, this.camera);
    renderer.setRenderTarget(this.list); renderer.setClearColor(_none, 0); renderer.getContext().clearBufferfv(renderer.getContext().COLOR, 0, _empty); renderer.render(this.gather, this.camera);
    renderer.setRenderTarget(was); renderer.setClearColor(this._was, alpha); renderer.autoClear = auto;
  }

  dispose() {
    this.decks.dispose(); this.release();
    for (const t of [this.rows, this.ways, this.track, this.state, this.count, this.list, ...this.models]) t.dispose();
    for (const o of [...this.group.children, ...this.find.children, ...this.sum.children, ...this.gather.children]) { o.geometry.dispose(); o.material.dispose(); }
  }
}
