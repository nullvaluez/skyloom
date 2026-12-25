import { Vector3 } from 'three';
import { skyToCabin } from './attitude.js';

/**
 * The light in the cabin, in cabin axes. The interior carries how much sky, bounced sun and lamp light reaches
 * each vertex; these numbers are what arrives from outside this frame. Everything is continuous, nothing is swapped.
 */
export const createCabinLight = () => ({
  keyDir: new Vector3(0, 1, 0), key: new Vector3(), // direction to sun or moon; irradiance after clouds
  L0: new Vector3(), Lx: new Vector3(), Ly: new Vector3(), Lz: new Vector3(), // sky radiance = L0 + (Lx, Ly, Lz) . direction
  zenith: new Vector3(), horizon: new Vector3(), ground: new Vector3(), up: new Vector3(0, 1, 0),
  night: 0, // 0 day .. 1 lamps on
  lift: 1, // how far the eye opens the shade
});

const SHADE = 2.5; // radiance of open shade after exposure: the panel stands a stop below the ground outside, never in a hole
const NIGHT_LIFT = 4.5;
const STRIKE = 1.4; // irradiance of a full flash
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const dir = new Vector3();
const side = new Vector3();
const set3 = (v, c, k = 1) => v.set(c[0] * k, c[1] * k, c[2] * k);

/**
 * The eye adapts to the cabin: open shade is lifted to about the same brightness from noon to sunset, and half its
 * colour is taken out. Through a canopy one sees mostly the band above and below the horizon, so that band weighs
 * almost as much as sky and ground: it is what turns the shade warm in the evening. Returns the irradiance on a
 * surface facing up and one facing down, before the lift. exposure: what the picture multiplies by at the end.
 */
const BAND = 0.45;
export function openShade(sky, exposure) {
  const { light, air } = sky;
  const calm = (c) => c.map((x) => (x + lum(c)) / 2);
  const [up, down] = [light.sky, light.ground].map((c) => calm(c.map((x, i) => x * (1 - BAND) + Math.PI * BAND * light.horizon[i])));
  const night = 1 - smooth(0.03, 0.35, lum(light.horizon) + 0.06 * lum(light.sun) * air.sunEye);
  const day = Math.min(16, Math.max(1.5, SHADE / Math.max(1e-4, ((lum(up) + lum(down)) / (2 * Math.PI)) * exposure)));
  return { up, down, night, lift: day + (NIGHT_LIFT - day) * night };
}

/** Everything that arrives from outside, in cabin axes. The sun patch is never lifted. */
export function cabinLight(out, sky, body, exposure = 1) {
  const { light, air } = sky;
  const day = lum(light.sun) >= lum(light.moon);
  set3(out.key, day ? light.sun : light.moon, air.sunEye);
  skyToCabin(out.keyDir, dir.fromArray(day ? light.sunDir : light.moonDir), body).normalize();
  skyToCabin(out.up, dir.set(0, 1, 0), body);
  const { up, down, night, lift } = openShade(sky, exposure);
  out.night = night;
  out.lift = lift;
  const axes = [out.Lx, out.Ly, out.Lz];
  const upAxis = [out.up.x, out.up.y, out.up.z];
  // The band is brighter on the sun's side.
  if (day) side.copy(out.keyDir).addScaledVector(out.up, -out.keyDir.dot(out.up)).multiplyScalar(0.4 * BAND * (1 - night));
  else side.set(0, 0, 0);
  const { flash } = air;
  if (flash.power > 0) skyToCabin(dir, dir.fromArray(flash.dir), body);
  for (let c = 0; c < 3; c++) {
    const k = 'xyz'[c];
    // An open surface facing up receives sky, facing down ground: solve for the even part and the slope.
    const even = (up[c] + down[c]) / (2 * Math.PI);
    const slope = (3 * (up[c] - down[c])) / (4 * Math.PI);
    const bolt = flash.power * flash.color[c] * 1.6;
    out.L0[k] = lift * even + bolt / 4;
    for (let i = 0; i < 3; i++) axes[i][k] = lift * (slope * upAxis[i] + side.getComponent(i) * light.horizon[c]) + (bolt > 0 ? bolt * 0.75 * dir.getComponent(i) : 0);
  }
  // At night a strike close by outshines the moon: for its moment it is the key, and throws the frames across the panel.
  const strike = flash.power * lum(flash.color) * STRIKE;
  if (strike > lum([out.key.x, out.key.y, out.key.z])) { set3(out.key, flash.color, flash.power * STRIKE); out.keyDir.copy(dir).normalize(); }
  set3(out.zenith, light.zenith);
  set3(out.horizon, light.horizon);
  set3(out.ground, light.ground, 1 / Math.PI);
  return out;
}
