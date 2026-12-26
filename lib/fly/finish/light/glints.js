import { CustomBlending, OneFactor, ShaderMaterial, Vector3, Vector4, ZeroFactor } from 'three';
import { getBend } from '../../toy-world/world-bend.js';
import { GROUND_GLSL } from '../../wild/forest-ground.js';
import { CLOUD_SHADE_GLSL } from '../sky/cloud-glsl.js';
import { CAR_GLSL } from '../land/traffic-shaders.js';
import { VEHICLES } from '../land/vehicle-models.js';
import { FINISH_LIGHT_CFG } from '../../finish-line.js';

/**
 * Flashes of the sun in the glass of cars. A pane is a mirror a metre wide with a lean of its own, and what it throws is the
 * sun itself, a beam hardly wider than the sun's own disc: when sun, glass and eye line up it blinds for two or three tenths
 * of a second, and is gone a hundred metres on. That is what makes a road glitter under somebody who flies, and stand still
 * under a picture. Round the homes stand more of them: cars in the drive, a panel on the roof, the windows. Two draws of
 * points, all of it in the vertex shader, laid on the rebuilt picture (toNative): the rebuild would take a light that lasts
 * ten pictures for noise. Each is a small star: a core in white, a short glow, four thin rays that lie as they like.
 */
const SPARKS = FINISH_LIGHT_CFG.sparks !== false;
/** kinds: which of a home's mirrors are cars in the drive (0), things on the roof (1), windows (2). beam: how far the angle may be off (radians): for a car's bent glass (across, up), for a flat pane. up: how a car's glass leans. size, core, glow, rays: the star. */
const S = SPARKS
  ? { kinds: 'each < 6 ? 0 : each < 9 ? 1 : 2', car: 'vec2(.013, .0068)', pane: 'vec2(.0068)', least: '.12', bent: '.018', flat: '.0085', lean: '.0068', doors: 'mix(.13, .46, a)', size: '2.6 + 2.6 * log2(1. + .16 * light.g)' }
  : { kinds: 'each < 3 ? 0 : each - 2', car: 'vec2(.040, .012)', pane: 'vec2(.011)', least: '.22', bent: '.055', flat: '.016', lean: '.012', doors: 'mix(.20, .44, a)', size: '3.5 + 2.4 * log2(1. + light.g)' };
const REACH_M = 6500, CARS = 7; // how far they are seen; the kinds that have such glass come first (vehicle-models.js)
/** What shines on a car: glass before, behind, left and right, and the round paint of its body, which shows the sun from everywhere, small and still. */
export const CAR_PANES = SPARKS ? 5 : 4;
/** How far homes are looked through for mirrors (m), and how many there are to each. */
export const GLINT_HOMES_M = 5200, HOME_MIRRORS = SPARKS ? 12 : 5;
const STAR = /* glsl */ `
varying vec3 vLight, vStar; // its light; half its size (px), how its rays lie
// light: what the core shows; dice: how the rays lie. The farther it reaches past white, the larger the star.
void starAt(vec4 clip, vec3 light, float dice) {
  float scale = flyF.res.w / 1440., big = (${S.size}) * scale; gl_Position = clip; gl_PointSize = 2. * big + 1.; vLight = light; vStar = vec3(big / scale, cos(6.2831853 * dice), sin(6.2831853 * dice));
}
`;
const HOMES = (page) => /* glsl */ `precision highp sampler3D; precision highp usampler2D;
uniform highp usampler2D uFarRows; uniform float uFarSpan; uniform vec3 uHomeEye; uniform float uHomeK; uniform vec4 uGlint, uGlintBend, uSkyLean;
attribute vec4 aPage;
${GROUND_GLSL}
#include <fly_image>
${CLOUD_SHADE_GLSL}
${STAR}
void main() {
  gl_Position = vec4(2., 2., 2., 1.); vLight = vStar = vec3(0.); gl_PointSize = 1.; if (uGlint.x <= 0.) return;
  int i = int(aPage.z + .5) + gl_InstanceID % ${page}, each = gl_VertexID % ${HOME_MIRRORS}, kind = ${S.kinds}; uvec4 R = texelFetch(uFarRows, ivec2(i & 1023, i >> 10), 0); if ((R.y >> 30 & 1u) == 0u) return;
  vec2 p = aPage.xy + vec2(R.x & 65535u, R.x >> 16) / 65536. * uFarSpan; float flat_ = distance(p, uHomeEye.xz) / uHomeK; if (flat_ > ${GLINT_HOMES_M.toFixed(1)}) return;
  float dice = float(R.w >> 4 & 4095u) / 4096., n1 = fract(dice * (31.7 + 13.1 * float(each)) + .13), n2 = fract(dice * (117.3 + 29.7 * float(each))), n3 = fract(dice * (257.9 + 7.7 * float(each))), n4 = fract(dice * (71.3 + 3.9 * float(each)));
  // The beam is hardly wider than the sun's own disc: at 190 m/s a flash lasts a fifth of a second. How it leans, and which way it looks: along the house's own axes, give or take a few degrees. Half the drives stand empty.
  if (kind == 0 && n4 > .5) return;
  float up = kind == 0 ? mix(${S.least}, .90, n1) : kind == 1 ? mix(.74, .985, n1) : mix(-.02, .05, n1), a = float(R.y & 511u) / 512. * 6.2831853 + floor(n2 * 4.) * 1.5707963 + (n3 - .5) * .30;
  vec2 way = vec2(sin(a), cos(a)), wide = kind == 0 ? ${S.car} : ${S.pane}; vec3 n = vec3(way.x * sqrt(1. - up * up), up, way.y * sqrt(1. - up * up)), side = vec3(-way.y, 0., way.x), lean = cross(side, n);
  // The ground asks several textures; a look at the angle first spares nearly all of them that.
  vec3 to = vec3((uHomeEye.x - p.x) / uHomeK, uGlint.z, (uHomeEye.z - p.y) / uHomeK), h = normalize(normalize(to) + flyF.sunDir.xyz); vec2 off = vec2(dot(h, side), dot(h, lean)) / (wide * 2.5 + .02); if (dot(h, n) <= 0. || dot(off, off) > 4.) return;
  float y = wfHeight(p, flat_ * uHomeK); if (y < -9e3) return; float bend = distance(p, uGlintBend.xy); y += (kind == 0 ? 1.3 : kind == 1 ? 6. : 3.6) - bend * bend * uGlintBend.z;
  to.y = uHomeEye.y - y; float far_ = length(to); h = normalize(to / far_ + flyF.sunDir.xyz); off = vec2(dot(h, side), dot(h, lean)) / wide; float shine = exp(-dot(off, off)); if (shine < .02) return;
  vec3 rel = vec3(-to.x, uGlint.y - to.y, -to.z); rel += flyF.sunDir.xyz * max(0., (160. - rel.y) / max(flyF.sunDir.y, .05)); shine *= exp(-.5 * skyShade(rel).x) * mix(.12, 1., n3 * n3);
  float dist = far_ / 1500.; vec3 at = vec3(p.x + way.x * (kind == 0 ? 11. : 5.) * uHomeK, y, p.y + way.y * (kind == 0 ? 11. : 5.) * uHomeK), eye = normalize(to) * (5. + .004 * far_); at += vec3(eye.x * uHomeK, eye.y, eye.z * uHomeK);
  starAt(projectionMatrix * viewMatrix * vec4(at, 1.), flyF.sunE.rgb * 20. * shine * uGlint.x / (1. + dist * dist) * smoothstep(120., 320., far_), n2);
}`;
const VERTEX = /* glsl */ `precision highp sampler3D;
${CAR_GLSL}
#include <fly_image>
uniform vec3 uSun; uniform vec4 uSkyLean, uGlint; // how much of the flashes shows, the eye above the cloud base and above the ground (m), -
${CLOUD_SHADE_GLSL}
${STAR}
void main() {
  gl_Position = vec4(2., 2., 2., 1.); vLight = vStar = vec3(0.); gl_PointSize = 1.; if (uGlint.x <= 0.) return;
  carRead(gl_VertexID / ${CAR_PANES}); if (carAt.w <= 0. || carKind >= ${Math.min(CARS, VEHICLES.length)}) return;
  vec3 to = uEye.xyz - carAt.xyz; to.xz /= uTime.w; float far_ = length(to); if (far_ > ${REACH_M.toFixed(1)}) return;
  int pane = gl_VertexID % ${CAR_PANES}; float a = fract(carDice * (17.31 + 5.3 * float(pane))), b = fract(carDice * (91.73 + 3.1 * float(pane))), up = pane == 0 ? mix(.70, .92, a) : pane == 1 ? mix(.28, .82, a) : ${S.doors}, turn = (b - .5) * .10;
  vec2 way = pane == 0 ? carWay.xy : pane == 1 ? -carWay.xy : pane == 2 ? vec2(-carWay.y, carWay.x) : vec2(carWay.y, -carWay.x); way = vec2(way.x * cos(turn) - way.y * sin(turn), way.x * sin(turn) + way.y * cos(turn)); // (scene x, z)
  vec3 n = vec3(way.x * sqrt(1. - up * up), up, way.y * sqrt(1. - up * up)), side = vec3(-way.y, 0., way.x), lean = cross(side, n), h = normalize(to / far_ + uSun);
  // The glass before and behind is bent round the car and hardly bent from top to bottom; that of the doors is flat.
  vec2 off = vec2(dot(h, side) / (pane < 2 ? ${S.bent} : ${S.flat}), dot(h, lean) / ${S.lean}); float shine = pane == 4 ? smoothstep(.35, 1., a) : dot(h, n) > 0. ? exp(-dot(off, off)) : 0.; if (shine < .02) return;
  vec3 rel = vec3(-to.x, uGlint.y - to.y, -to.z); rel += uSun * max(0., (160. - rel.y) / max(uSun.y, .05)); shine *= exp(-.5 * skyShade(rel).x) * (pane == 4 ? 1. : mix(.12, 1., b * b)); // none in the shadow of a cloud
  float dist = far_ / 1500.; vec3 at = carPut(vec3(0., CAR_HIGH[carKind] * .8, 0.) + vec3(pane < 2 ? 0. : pane == 2 ? -.5 : .5, 0., pane == 0 ? -.12 : pane == 1 ? .3 : pane == 4 ? (a - .5) * .7 : 0.) * vec3(CAR_WIDE[carKind], 1., CAR_LONG[carKind])), eye = to / far_ * (4. + .004 * far_); at += vec3(eye.x * uTime.w, eye.y, eye.z * uTime.w);
  starAt(projectionMatrix * viewMatrix * vec4(at, 1.), flyF.sunE.rgb * (pane == 4 ? min(5.6e4 / (far_ * far_), 1.6) : 24. / (1. + dist * dist)) * shine * uGlint.x * carSize * smoothstep(90., 260., far_), a);
}`;
const FRAGMENT = /* glsl */ `varying vec3 vLight, vStar;
void main() {
  vec2 p = (gl_PointCoord * 2. - 1.) * vStar.x, q = abs(vec2(p.x * vStar.y - p.y * vStar.z, p.x * vStar.z + p.y * vStar.y)); float d = dot(p, p), rim = max(0., 1. - sqrt(d) / vStar.x);
  ${SPARKS ? `float rays = exp(-2.4 * q.y * q.y - .42 * q.x) + exp(-2.4 * q.x * q.x - .42 * q.y), core = exp(-2.4 * d); gl_FragColor = vec4(mix(vLight, vec3(vLight.g), .7 * core) * (core + (.0045 / (1. + .30 * d) + .014 * rays) * rim * rim), 0.);` : `float rays = exp(-1.8 * q.y * q.y - .30 * q.x) + exp(-1.8 * q.x * q.x - .30 * q.y); gl_FragColor = vec4(vLight * (exp(-.62 * d) + (.030 / (1. + .30 * d) + .045 * rays) * rim * rim), 0.);`}
}`;

/** cars: the traffic's own uniforms (land/traffic.js). */
export const createCarGlints = (cars) => glints('land-car-glints', cars, VERTEX);
/** homes: the uniforms all homes share (homes/far-homes.js); page: homes in one. */
export const createHomeGlints = (homes, page) => glints('homes-glints', homes, HOMES(page));

function glints(name, others, vertexShader) {
  const own = { uGlint: { value: new Vector4() }, uGlintBend: { value: new Vector4() }, uSkyShade: { value: null }, uSkyShadeAt: { value: new Vector4() }, uSkyLean: { value: new Vector4(0, 0, 1, 0) } };
  const material = new ShaderMaterial({ name, uniforms: { ...others, ...own }, vertexShader, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor });
  return {
    material,
    /** sky: runtime.sky.field once its clouds are drawn; sunUp: sine of the sun's height; above: the eye over the ground (m). True when there is something to draw. */
    update(sky, sunUp, night, above = 0) {
      const bend = getBend(); own.uGlintBend.value.set(bend.cx, bend.cz, bend.k, 0);
      const u = sky?.pass?.uniforms, show = u?.uSkyShade.value ? Math.min(1, Math.max(0, (sunUp - 0.02) / 0.06)) * (1 - night) * (1 - 0.9 * (sky.deck ?? 0)) : 0;
      own.uGlint.value.set(show, u ? u.uSkyCurve.value.w : 0, above, 0);
      if (show > 0) { own.uSkyShade.value = u.uSkyShade.value; own.uSkyShadeAt.value.copy(u.uSkyShadeAt.value); own.uSkyLean.value.copy(u.uSkyLean.value); }
      return show > 0;
    },
  };
}
