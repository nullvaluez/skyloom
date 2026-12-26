import { citySky } from '../../city-night.js';
import { arrivalCovered } from '../../cloud-arrival.js';
import { mercatorScale } from '../../coords.js';
import { useFlyStore } from '../../../../stores/fly-store';
import { updateAir } from './air.js';
import { cloudHere } from './field.js';
import { HighGround } from './high-ground.js';
import { SkyField } from './sky-field.js';
import { SKY_UNIFORMS } from './uniforms.js';

/**
 * runtime.sky: the weather and the light, for every other area; read only outside SKY.
 * Directions are unit vectors in the true frame (x east, y up, z south), light is scene-linear.
 * `field` is SKY's own: the clouds as the shaders draw them.
 */
export function createSkyState() {
  const listeners = new Set();
  const field = new SkyField(), high = new HighGround();
  return {
    field,
    high,
    air: { // at the aircraft, every frame
      inCloud: 0, // 0..1
      sunEye: 1, // 0..1, direct sun left after the clouds, at the camera
      moisture: 0, // 0..1, water on skin and glass
      turb: 0, updraftMps: 0, // 0..1; m/s, positive up: under and inside cumulus by day
      rain: 0, snow: 0, // 0..1
      tempC: 15, humid: 0.5, // at the aircraft's height; relative humidity 0..1, 1 inside cloud
      flash: { power: 0, dir: [0, 1, 0], color: [0.75, 0.85, 1] }, // lightning, 0..1
    },
    light: {
      sunDir: [0, 1, 0], sun: [5.58, 5.4, 5.1], // irradiance before cloud shadow; multiply by air.sunEye
      moonDir: [0, 1, 0], moon: [0, 0, 0],
      sky: [1.3, 1.6, 2.1], ground: [0.6, 0.6, 0.55], // irradiance on a surface facing up, facing down
      zenith: [0.2, 0.4, 0.9], horizon: [0.8, 0.9, 1], // radiance
    },
    wetness: 0, // 0..1, the ground
    windX: 0, windZ: 0, // m/s at 10 m, blowing toward east, toward south
    cloudBaseM: 1500, cloudTopM: 3500, cover: 0.3, // above the sea; 0..1
    covered: true, // a curtain is down: nobody sees the sky change, so it obeys at once
    cloudAt(x, y, z) { // absolute scene coordinates -> 0..1
      if (!field.map) return 0;
      const [ax, az] = field.airOf(x, z);
      return cloudHere(field.map, field.layer, ax, y - field.base, az);
    },
    /** A timed line is flown in sight: no cloud base under this height (m above the sea) until null. cut: the picture breaks anyway, so at once. */
    openTo(heightM, cut = false) {
      field.open = heightM ?? -Infinity;
      if (cut) field.base = Math.max(field.base, field.open);
    },
    onLightning(fn) { listeners.add(fn); return () => listeners.delete(fn); }, // { distanceM, bearingRad (from north), power, ground: it struck the land }
    emitLightning(e) { for (const fn of listeners) fn(e); },
  };
}

export function updateSky(s, runtime, dt) {
  const e = runtime.cinemaEnvironment, flight = runtime.flight;
  if (!e || !flight) return;
  const wx = runtime.weather?.wx, { field, air, light } = s, pos = flight.pos, store = useFlyStore.getState();
  const covered = s.covered = arrivalCovered(runtime) || (globalThis.window?.__flyBoot?.pct ?? 100) < 100 || !!(runtime.staging && !runtime.staging.ready && !runtime.staging.launched);
  const k = mercatorScale(flight.latDeg ?? 0), high = s.high.update(runtime.engine, pos, k, store.warpEpoch, dt), { floor, settled } = s.high;
  const held = store.phase === 'paused' || store.cameraMode === 'photo', ground = Number.isFinite(floor) ? floor : runtime.cinemaCloudDatum?.groundM ?? 0;
  const strike = (b) => {
    const [x, z] = field.air, dx = b.at[0] - x, dz = b.at[2] - z, far = Math.hypot(dx, dz);
    s.emitLightning({ distanceM: Math.hypot(far, b.at[1] - (pos.y - field.base)), bearingRad: Math.atan2(dx, -dz), power: 1, ground: b.ground });
  };
  // The title looks at what the place is known for (screens/stage-shots.js), a flight along its heading: there the clouds are composed.
  const shown = store.screen === 'title' ? runtime.staging?.dest ?? store.spawn?.dest : null, faceDeg = shown?.title?.faceDeg ?? shown?.headingDeg, heading = Number.isFinite(faceDeg) ? (faceDeg * Math.PI) / 180 : flight.heading;
  field.update({ strike, e, wx, sun: runtime.sun, pos, k, heading, lat: flight.latDeg ?? 0, city: citySky.strength, warp: store.warpEpoch, ground, settled, high, peak: s.high.peak, curated: runtime.adventureEnvironment?.mode === 'curated', covered }, held ? 0 : dt);
  if (field.alps > 0) field.land.update(runtime.engine, pos.x, pos.z, k, covered, dt);
  field.below.update(runtime.engine, pos.x, pos.z, k, runtime.season?.snow ?? 0, covered, dt);

  updateAir(air, field, wx, pos, ground, dt);
  const { bolt } = field.storms, to = [bolt.at[0] - field.air[0], bolt.at[1] - (pos.y - field.base), bolt.at[2] - field.air[1]], far = Math.hypot(...to);
  air.flash.power = bolt.power / (1 + (far / 7000) ** 2);
  for (let i = 0; i < 3; i++) air.flash.dir[i] = far > 1 ? to[i] / far : i === 1 ? 1 : 0;
  // Rain wets the ground within a minute, sun and wind take five to dry it; and what fell in the last hours still lies.
  const wet = Math.max(field.rain, wx?.wetT ?? 0), dries = wet > s.wetness ? 40 : 300;
  s.wetness = covered ? wet : Math.min(1, Math.max(0, s.wetness + (wet - s.wetness) * (1 - Math.exp(-dt / dries)))); // behind a curtain at once: one arrives in streets that are wet already
  SKY_UNIFORMS.uSkyWet.value = s.wetness;
  s.windX = wx?.windX ?? 5;
  s.windZ = wx?.windZ ?? 0;
  s.cover = field.cover + field.deck * (1 - field.cover);
  s.cloudBaseM = field.base;
  s.cloudTopM = field.base + field.layer.top;
  Object.assign(e, { cloudBase: field.base, cloudThickness: field.layer.top, cloudCoverage: s.cover }); // for the vapour on the wings
  for (let i = 0; i < 3; i++) {
    light.sunDir[i] = e.sunDir[i];
    light.moonDir[i] = e.moonDir[i];
    light.sun[i] = e.keyColor[i] * (e.sun ?? 1) * (1 - e.night);
    light.moon[i] = e.keyColor[i] * (e.sun ?? 1) * e.night;
    light.zenith[i] = e.zenith[i];
    light.horizon[i] = e.horizon[i];
    light.sky[i] = Math.PI * field.dome[i];
    light.ground[i] = Math.PI * field.groundLight[i];
    // Inside a cloud its own light stands on all sides, for the cabin and all that is lit by these.
    const L = field.inner[i], w = air.inCloud;
    light.zenith[i] += (1.14 * L - light.zenith[i]) * w;
    light.horizon[i] += (0.9 * L - light.horizon[i]) * w;
    light.sky[i] += (Math.PI * L - light.sky[i]) * w;
    light.ground[i] += (0.7 * Math.PI * L - light.ground[i]) * w;
  }
}
