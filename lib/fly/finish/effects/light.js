import { Quaternion, Vector3 } from 'three';
import { frameData } from '../image/frame-block.js';
import { picture } from '../image/skylight.js';
import { smooth } from '../flight/core.js';

/** What has its own light is as bright after exposure as this says: it shines at night and is still seen at noon. gain: exposure of the buffer drawn into. */
export const fireGain = (gain) => gain * picture.exposure ** -0.65;

/** Metal that glows: orange in the light of the burner, deep red as soon as it is out, black two seconds later. heat 0..1: hero-rig.js. */
export function hotMetal(colour, heat) {
  const k = Math.min(1, fireGain(1));
  colour.setRGB(3.2 * k * heat ** 4, 0.95 * k * heat ** 6, 0.3 * k * heat ** 9);
}

/**
 * The light of the hour for everything that floats round one aircraft, in its body frame. White droplets have no
 * colour of their own: a cloud seen against the sun glows, seen with it it is white, and its depth is sky blue.
 */
export const AIR_LIGHT = {
  uSunBody: { value: new Vector3(0, 1, 0) }, uSunLight: { value: new Vector3(1, 1, 1) },
  uUpBody: { value: new Vector3(0, 1, 0) }, uSkyLight: { value: new Vector3() }, uGroundLight: { value: new Vector3() },
  uFireAt: { value: new Vector3() }, uFireLight: { value: 0 },
};

export const AIR_LIGHT_GLSL = /* glsl */ `
uniform vec3 uSunBody, uSunLight, uUpBody, uSkyLight, uGroundLight;
float airPhase; // of this ray, 1 = the same in all directions
float hg(float mu, float g){ return (1. - g * g) / pow(1. + g * g - 2. * g * mu, 1.5); }
void airRay(vec3 d){ float mu = dot(d, uSunBody); airPhase = min(.42 * hg(mu, .78) + .58 * hg(mu, .12), 9.); }
// deep = optical depth toward the sun, open 0..1 = how much of the sky it sees: 0 in a crease, 1 on a crown.
vec3 airLight(float deep, float open){
  float direct = airPhase * exp(-1.4 * deep) * .042 + .190 * exp(-.9 * deep) + .060 * exp(-.12 * deep);
  vec3 dome = mix(uGroundLight, uSkyLight, clamp(.68 + .5 * uUpBody.y * (open * 2. - 1.), 0., 1.));
  return uSunLight * direct + dome * mix(.55, 1.05, open);
}`;

const q = new Quaternion();
const dome = [0, 0, 0]; // radiance from above, from below
const floor = [0, 0, 0];
const lamp = [0, 0, 0];
let day = true;
const luma = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
function hour({ light }) {
  day = light.sun[0] + light.sun[1] + light.sun[2] >= light.moon[0] + light.moon[1] + light.moon[2];
  // Light that has gone from drop to drop many times loses part of its colour: gold, not sand.
  const beam = day ? light.sun : light.moon;
  const white = 0.32 * Math.max(...beam);
  // The picture opens its eye for the land at night. Drops under the moon do not get brighter by that, no more than the clouds round them.
  const k = 1 + (Math.min(1, fireGain(1)) - 1) * smooth(0, -1.6, Math.log10(Math.max(1e-3, daylight({ light }))));
  for (let i = 0; i < 3; i++) lamp[i] = k * (0.68 * beam[i] + white);
  // In the shade a cloud has the light of everything else there: IMAGE's one sky above and one ground below (skylight.js).
  const { amb } = frameData;
  const own = amb[1] > 0;
  // With its switch off: as bright as the sky all round, most of it in the colour of the zenith.
  const blue = own ? 0 : luma(light.sky) / Math.max(1e-6, luma(light.zenith));
  for (let i = 0; i < 3; i++) {
    dome[i] = (k * (own ? 1.15 * amb[i] : 0.38 * light.sky[i] + 0.62 * light.zenith[i] * blue)) / Math.PI;
    floor[i] = (k * (own ? amb[4 + i] : light.ground[i])) / Math.PI;
  }
}

/** s: runtime.flightState, sky: runtime.sky, gain: exposure of the buffer it is drawn into. */
export function updateAirLight(s, sky, gain) {
  const { light, air } = sky;
  hour(sky);
  q.copy(s.q).invert();
  AIR_LIGHT.uSunBody.value.fromArray(day ? light.sunDir : light.moonDir).applyQuaternion(q);
  AIR_LIGHT.uSunLight.value.fromArray(lamp).multiplyScalar(air.sunEye * gain);
  AIR_LIGHT.uUpBody.value.set(0, 1, 0).applyQuaternion(q);
  AIR_LIGHT.uSkyLight.value.fromArray(dome).multiplyScalar(gain);
  AIR_LIGHT.uGroundLight.value.fromArray(floor).multiplyScalar(gain);
}

/** How light it is outside: sun and sky on level ground, in the units of the sun. */
export const daylight = ({ light }) => luma(light.sun) * Math.max(0.15, light.sunDir[1]) + luma(light.moon) * Math.max(0, light.moonDir[1]) + luma(light.sky);

const ABOVE = [5.6, 5.5, 5.3]; // the sun outside the air, in the units of the sky's light
/** The same in the true frame, for what the aircraft leaves behind, and the light eleven kilometres up, where the sun sets later. */
export function updateWorldLight(u, sky, gain) {
  const { light, air } = sky;
  hour(sky);
  u.uSunDir.value.fromArray(day ? light.sunDir : light.moonDir);
  u.uSunLight.value.fromArray(lamp).multiplyScalar(air.sunEye * gain);
  u.uSkyLight.value.fromArray(dome).multiplyScalar(gain);
  u.uGroundLight.value.fromArray(floor).multiplyScalar(gain);
  const sun = light.sunDir[1] > -0.085; // 4.9 degrees below the horizon it has set up there too
  u.uHighDir.value.fromArray(sun ? light.sunDir : light.moonDir);
  if (sun) u.uHighLight.value.fromArray(ABOVE).multiplyScalar(gain);
  else u.uHighLight.value.set(0, 0, 0);
  u.uHighMoon.value.fromArray(light.moon).multiplyScalar(gain);
}
