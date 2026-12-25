import { Matrix4, Vector3 } from 'three';

/**
 * The hall's light this frame, from the hour outside, the doors and the lamps. Radiances, as the bake counts them: what
 * an opening shows on average. `level` is how bright a wall in the room is, `uGain` how much the eye adds to that.
 */
const LUM = [0.2126, 0.7152, 0.0722];
const lum = (v) => v.x * LUM[0] + v.y * LUM[1] + v.z * LUM[2];
const LAMP = [1, 0.62, 0.3]; // 2900 K
const WANT = 0.32; // the light a wall should seem to have
// What the mean of the walls gets of each: lamps, a door, the glazing (bake-hangar.py prints it).
const SHARE = { S: [0.4735, 0.0459, 0.2387], L: [0.5389, 0.0503, 0.2321] };
const turn = new Matrix4(), dir = new Vector3(), sum = new Vector3();

export function hallLight(u, stage, sky, size, exposure, dt) {
  const { light, air } = sky;
  const [h, z, g] = [light.horizon, light.zenith, light.ground];
  const mix = (v, a, b, c) => v.set(h[0] * a + z[0] * b + g[0] * c, h[1] * a + z[1] * b + g[1] * c, h[2] * a + z[2] * b + g[2] * c);
  mix(u.uRearSky.value, 0.52, 0.12, 0.12);
  u.uFrontSky.value.copy(u.uRearSky.value);
  mix(u.uSkyDome.value, 0.42, 0.42, 0.03);
  // Sun, or the moon after it.
  const day = light.sunDir[1] > -0.02;
  const from = day ? light.sunDir : light.moonDir;
  dir.set(...from).applyMatrix4(turn.makeRotationY(stage.heading));
  u.uSunDir.value.copy(dir);
  u.uSun.value.fromArray(day ? light.sun : light.moon).multiplyScalar(from[1] > -0.02 ? stage.sun : 0); // the clouds' shadow on it is laid by SKY, on the finished picture
  // What its patches on the floor and the walls give back to the room.
  const into = Math.max(0, dir.z) * stage.doorRear + Math.max(0, -dir.z) * stage.doorFront;
  u.uSunBounce.value.copy(u.uSun.value).multiplyScalar(air.sunEye * (0.05 * into + 0.035 * Math.abs(dir.x) + 0.03 * Math.max(0, dir.y)));

  const [lamps, door, dome] = SHARE[size];
  const outside = lum(u.uRearSky.value) * door * (stage.doorRear + stage.doorFront + 0.3) + lum(u.uSkyDome.value) * dome + lum(u.uSunBounce.value) * (dome + 2 * door);
  // By day the lamps are there to be seen, at night they are the room's light.
  const lit = Math.max(0.14 * outside, 0.09 - 0.6 * outside);
  u.uLamp.value.fromArray(LAMP).multiplyScalar((lit * stage.lamps) / lamps / lum(dir.fromArray(LAMP)));
  const level = outside + lamps * lum(u.uLamp.value);
  // The eye adds light, and takes half of its colour for white.
  const want = Math.min(4, Math.max(0.6, WANT / Math.max(level, 0.02) / exposure));
  sum.copy(u.uSkyDome.value).multiplyScalar(dome).addScaledVector(u.uRearSky.value, door).addScaledVector(u.uSunBounce.value, dome).addScaledVector(u.uLamp.value, lamps);
  const mean = lum(sum) || 1;
  sum.set(want * (mean / sum.x) ** 0.5, want * (mean / sum.y) ** 0.5, want * (mean / sum.z) ** 0.5);
  u.uGain.value.lerp(sum, dt > 0.5 ? 1 : 1 - Math.exp(-dt / 0.35));
  return level;
}
