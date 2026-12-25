import { Vector3 } from 'three';
import { mercatorScale } from '../../coords.js';
import { nearbyBuildingSurfaces } from '../../building-contact.js';
import { FLEET_FAMILIES, familyForCategory, familyForCode } from '../../fleet-types.js';
import { readReducedMotion } from '../../immersive.js';
import { flightSettings } from '../flight/settings.js';
import { clamp, lag, mix, smooth } from '../flight/core.js';
import { Blast } from './blast.js';
import { cloudLift, cloudOver, stormAir } from './clouds.js';
import { Gusts, groundTurbulence } from './gusts.js';
import { SCALES, shelter, slopeOfAir } from './relief-flow.js';
import { Ride } from './ride.js';
import { across, convection, hash, updraft } from './thermals.js';
import { Wakes } from './wakes.js';

const CELL = 760; // scene units between thermals
const SURFACE = 0.4; // m/s: what fields, woods and roofs stir up close above them on the stillest day. Only who is fast enough finds it hard
const TURN = 20 * (Math.PI / 180); // the wind backs toward the ground (Ekman), over 600 m
const right = new Vector3();
const up = new Vector3();
const vortex = new Vector3();
const bin = { mean: 0, radius: 0, peak: 0 };

/** Wind at height h over the wind at 10 m: the power law of the ground layer, then growth toward the jet of the middle latitudes. */
export function windFactor(h, exponent) {
  const low = (clamp(h, 2, 600) / 10) ** exponent;
  return low * (1 + 1.7 * smooth(600, 10500, h) - 0.5 * smooth(11500, 16000, h));
}

/**
 * runtime.airMass: the air the aircraft flies in. frame() asks the world a few questions in turn, step() makes the wind
 * of this 120th of a second out of the answers and writes core.wind and core.twist. Nothing is random: the same flight
 * through the same weather meets the same air.
 *
 * at: what the aircraft feels now, for sound, camera and HUD. calm = true switches it all off (timed runs).
 */
export function createAirMass({ runtime, engine }) {
  const gusts = new Gusts(20261224);
  const wakes = new Wakes();
  const ride = new Ride();
  const loose = { sigma: 0, length: 200, rise: 0, share: 0, thumps: 0 }; // the air as an aircraft in a loose hand feels it (ride.js)
  const blast = new Blast();
  const buildings = nearbyBuildingSurfaces(runtime);
  const down = new Float64Array(SCALES.length);
  const upwind = new Float64Array(SCALES.length);
  const law = { sigma: 0, L: 100, flat: { sigma: 1, length: 1 } };
  const lee = { size: 0 };
  const cells = new Map(); // thermals: is there a cloud over this column, and until when is that known
  const point = { x: 0, y: 0, z: 0 };
  const sources = new Float64Array(16); // strength and size of each kind of turbulence, m/s and m
  const storm = { lift: 0, x: 0, z: 0, sigma: 0 };
  const mean = new Vector3(); // smoothed wind of the place, without gusts
  const target = new Vector3();
  const start = { x: 0, y: 0, z: 0 };
  let shaken = false; // in the vortex or the jet of another
  let turn = 0;
  let asked = 0; // ground questions so far
  let hilly = true;
  let clock = 0;
  let sigma = 0;
  let length = 200;
  let lift = 0;
  let tilt = 0; // rad/s: how much more it rises under the right wing, by the metre
  let towerShade = 0;
  let towerSize = 30;
  let rise = 1; // share of the up and down there is room for above the ground
  let known = false;

  const heightAt = (x, z) => {
    point.x = x;
    point.z = z;
    const geo = engine.worldToGeo(point);
    return engine.getElevationAt(geo.x, geo.y);
  };

  const air = {
    calm: false,
    wakes,
    ride,
    at: {
      wind: mean, gust: new Vector3(), // m/s, true frame
      lift: 0, ridge: 0, lee: 0, thermal: 0, rain: 0, wake: 0, // m/s; lee 0..1; wake = strongest wind of a vortex or a jet on the wing
      sigma: 0, turb: 0, // m/s; 0..1 of what this airframe feels as rough
    },
    /** Wind of the place at a height, m/s, blowing toward: for smoke, trails, flags. */
    wind(out, h) {
      const s = runtime.sky ?? {};
      const wx = runtime.weather?.wx;
      const x = s.windX || wx?.windX || 0;
      const z = s.windZ || wx?.windZ || 0;
      const k = air.calm ? 0 : windFactor(h, 0.15);
      const a = TURN * smooth(20, 600, h);
      // Aloft it blows clockwise of the ground wind on the northern half, the other way on the southern.
      const sin = Math.sin(a) * (runtime.flight?.latDeg < 0 ? -1 : 1);
      const cos = Math.cos(a);
      return out.set((x * cos - z * sin) * k, 0, (x * sin + z * cos) * k);
    },
    reset() {
      known = false;
      gusts.reset();
      wakes.reset();
      ride.reset();
    },

    /** Once a frame, before the steps. agl: height over the ground, ground.js; tick: counts the frames, on the odd ones the land may be asked here. */
    frame(dt, flight, core, agl, tick) {
      clock += dt;
      const { at } = air;
      const { pos } = flight;
      const k = mercatorScale(flight.latDeg);
      const { sky } = runtime;
      const cover = sky?.cover ?? 0.3;
      const water = runtime.flightState?.overWater === true;
      start.x = core.pos.x;
      start.y = core.pos.y;
      start.z = core.pos.z;

      air.wind(target, Math.max(2, agl));
      const speed = target.length();
      const wx = speed > 0.1 ? target.x / speed : 1;
      const wz = speed > 0.1 ? target.z / speed : 0;

      // ---- the shape of the land along the wind ----
      let ridge = 0;
      let deep = 0;
      if (speed > 1 && agl < 2600) {
        // One question at a time round the eight points; over flat land, where the answer is always the same, more seldom.
        const every = hilly ? 2 : 6;
        if (!known || tick % every === 1) {
          const i = asked % SCALES.length;
          const ahead = (asked >> 2) & 1;
          const d = (ahead ? 1 : -1) * SCALES[i] * k;
          // Where the aircraft will be when the round is complete.
          const later = 4 * every * dt * k;
          const e = heightAt(pos.x + core.vel.x * later + wx * d, pos.z + core.vel.z * later + wz * d);
          if (e != null) (ahead ? down : upwind)[i] = e;
          if (++asked % 8 === 0) hilly = Math.max(...upwind, ...down) - Math.min(...upwind, ...down) > 25;
        }
        const x = pos.x;
        const z = pos.z;
        if (!known) {
          for (let j = 0; j < SCALES.length; j++) {
            upwind[j] = heightAt(x - wx * SCALES[j] * k, z - wz * SCALES[j] * k) ?? flight.groundElev;
            down[j] = heightAt(x + wx * SCALES[j] * k, z + wz * SCALES[j] * k) ?? flight.groundElev;
          }
        }
        deep = shelter(upwind, pos.y - agl, pos.y, lee);
        ridge = speed * slopeOfAir(upwind, down, agl) * (1 - 1.35 * deep);
      }
      // ---- what stands upwind of it in a city ----
      if (turn % 6 === 3) {
        towerShade = 0;
        if (agl < 420 && speed > 1.5 && !(runtime.flightState?.near > 260)) {
          for (const c of buildings.queryColumns(pos.x - wx * 80 * k, pos.z - wz * 80 * k, 95 * k, 48, false, pos.y - 12)) {
            const dx = (pos.x - c.x) / k;
            const dz = (pos.z - c.z) / k;
            const behind = dx * wx + dz * wz;
            const aside = Math.abs(dx * wz - dz * wx);
            const r = c.r / k;
            if (behind < -r) continue;
            const shade = smooth(1.5 * r + 0.15 * behind, 0.4 * r, aside) * smooth(9 * r, 1.5 * r, behind) * smooth(-10, 8, c.topY - pos.y);
            if (shade > towerShade) { towerShade = shade; towerSize = clamp(2 * r, 12, 90); }
          }
        }
      }
      turn++;

      // ---- sun on the ground, and rain ----
      const zi = clamp((sky?.cloudBaseM ?? 1500) - (pos.y - agl), 500, 3200);
      const w = convection(runtime.sun?.sinEl ?? sky?.light?.sunDir[1] ?? 0, cover) * (1 - 0.6 * smooth(9, 18, Math.hypot(sky?.windX ?? 0, sky?.windZ ?? 0)));
      const s = agl / zi;
      const field = sky?.field?.map ? sky.field : null;
      let thermal = 0;
      tilt = 0;
      if (w > 0.1) {
        thermal = rising(pos, 0, w, agl, s, zi, k, wx * speed, wz * speed, field, water);
        // The wing that is nearer to the middle of a thermal is lifted: that is how one finds it.
        const half = 0.35 * core.F.b;
        if (thermal > 0.2) tilt = (rising(pos, half, w, agl, s, zi, k, wx * speed, wz * speed, field, water) - rising(pos, -half, w, agl, s, zi, k, wx * speed, wz * speed, field, water)) / (2 * half);
      }
      storm.lift = storm.x = storm.z = storm.sigma = 0;
      if (field?.layer.storms && !air.calm) {
        stormAir(field, field.air[0] + (pos.x - field.at[0]) / field.k, field.air[1] + (pos.z - field.at[1]) / field.k, pos.y - field.base, agl, storm);
        target.x += storm.x;
        target.z += storm.z;
      }
      const rain = Math.max(sky?.air?.rain ?? 0, 0.6 * (sky?.air?.snow ?? 0));
      // SKY's newer rain falls only under the cloud that sheds it; the older one everywhere, and comes down here in shafts.
      const shaft = rain ? -3.2 * rain * (field?.falls ? 1 : smooth(0.35, 0.8, patch(pos.x / k, pos.z / k, 2100))) * smooth(0, 220, agl) : 0;

      // ---- how rough it is: every source with its own strength and size ----
      rise = smooth(0, 0.6 * core.F.b, agl - core.wheels.clearance);
      groundTurbulence(agl, windFactor(6.1, 0.15) * Math.hypot(sky?.windX ?? 0, sky?.windZ ?? 0), law);
      if (air.calm) law.sigma = 0;
      sources[0] = Math.hypot(law.sigma, SURFACE * smooth(150, 25, agl) * smooth(110, 230, core.speed) * (water ? 0.35 : 1));
      sources[1] = law.L;
      sources[2] = Math.min(3, 0.2 * speed * deep); // rotor: an event, not a wreck
      sources[3] = clamp(0.35 * lee.size, 25, 150);
      sources[4] = 0.24 * speed * towerShade;
      sources[5] = 0.6 * towerSize;
      sources[6] = s < 1.15 && !water ? 0.34 * w * Math.cbrt(s) * Math.abs(1 - 0.8 * s) : 0; // Lenschow 1980, a quarter of it: the columns above carry the rest, and still air stays silky
      sources[7] = 0.12 * zi;
      sources[8] = 2.2 * (sky?.air?.inCloud ?? 0);
      sources[9] = 180;
      sources[10] = 1.3 * rain;
      sources[11] = 160;
      sources[12] = storm.sigma;
      sources[13] = 140;
      sources[14] = 0.12 * blast.u;
      sources[15] = blast.wide;
      let sum = 1e-6;
      let weighted = 200e-6;
      for (let i = 0; i < sources.length; i += 2) {
        sum += sources[i] ** 2;
        weighted += sources[i] ** 2 * sources[i + 1];
      }
      const setting = flightSettings().turbulence / 0.6;
      // It comes in patches, some kilometres long.
      const patchy = 0.72 + 0.56 * patch(pos.x / k, pos.z / k, 1300);
      const to = air.calm ? 0 : Math.sqrt(sum) * setting * patchy;
      sigma = known ? lag(sigma, to, to > sigma ? 5 : 1.6, dt) : to;
      length = known ? lag(length, clamp(weighted / sum, 6, 530), 2, dt) : clamp(weighted / sum, 6, 530);

      if (deep) target.multiplyScalar(1 - 1.25 * deep);
      if (towerShade) target.multiplyScalar(1 - 0.6 * towerShade);
      if (air.calm) { target.set(0, 0, 0); ridge = thermal = 0; }
      at.ridge = ridge;
      at.lee = deep;
      at.thermal = thermal;
      at.rain = shaft;
      at.sigma = sigma;
      at.lift = ridge + thermal + (air.calm ? 0 : shaft + storm.lift);
      if (!known) { mean.copy(target); lift = at.lift; }
      known = true;

      if (!air.calm && runtime.traffic?.items) {
        const rho = 1.225 * Math.exp(-pos.y / 9000);
        wakes.frame(dt, flight, core, runtime.traffic.items, spanOf, rho, clamp(sigma / 1.8, 0, 1), mean);
        blast.frame(flight, runtime.traffic.items, spanOf, k, rho);
      }
      if (at.wake > 5 && !shaken) runtime.finishFlight?.event?.({ type: 'wake', force: clamp(at.wake / 15, 0, 1), side: Math.sign(core.twist) });
      shaken = at.wake > (shaken ? 2 : 5);
      // What this airframe makes of it: load changes per m/s of gust.
      const perMetre = (1.225 * Math.max(30, core.eas) * core.F.cla * core.F.S) / (2 * core.F.m * 9.80665);
      at.turb = clamp((sigma * perMetre) / 0.5, 0, 1);

      // ---- the same air for a hand that holds the aircraft loosely ----
      // Under the clouds of a sunny day the air goes up and down with two thirds of the convective speed (Lenschow 1980,
      // all of it this time); over the sea only where it builds clouds; above that layer it is as smooth as glass.
      const share = Math.min(1, s);
      const warm = 1.34 * w * Math.cbrt(share) * Math.abs(1 - 0.8 * share) * (1 - smooth(0.98, 1.22, s)) * (water ? (field && cover > 0.02 ? 0.5 : 0.15) : 1);
      // It comes in stretches of two or three kilometres: lively, calm, lively.
      const swell = 0.5 + patch(pos.x / k + 5e3, pos.z / k, 2300);
      const above = smooth(0.98, 1.22, s) * (1 - Math.min(1, (sky?.air?.inCloud ?? 0) + storm.sigma + 2 * deep));
      loose.sigma = lag(loose.sigma, Math.min(1.9, Math.hypot(warm * swell, sigma * (1 - 0.9 * above))), 1.2, dt);
      loose.length = clamp(0.24 * zi, 140, 420);
      loose.rise = at.lift;
      loose.thumps = smooth(0.2, 0.7, loose.sigma);
      loose.share = air.calm ? 0 : Math.min(1.25, setting) * smooth(0.35 * core.F.b, 2 * core.F.b, agl) * (core.gear > 0.5 ? 0.7 : 1) * (readReducedMotion() ? 0.5 : 1);
    },

    /** Every 120 Hz step, before the core's own. */
    step(core, dt) {
      const { at } = air;
      const { F } = core;
      const V = Math.max(12, core.speed);
      mean.lerp(target, 1 - Math.exp(-2.5 * dt));
      lift = lag(lift, at.lift, 5, dt);
      right.set(1, 0, 0).applyQuaternion(core.q);
      up.set(0, 1, 0).applyQuaternion(core.q);
      let twist = 0;
      gusts.step(dt, V, sigma, length, law.flat, F.b);
      // A wing answers late to a gust shorter than itself (Kuessner): a big one swims where a small one is hit.
      const answer = (0.45 * V * F.b) / F.S;
      const { heading } = core;
      const c = Math.cos(heading);
      const s = Math.sin(heading);
      at.gust.x = lag(at.gust.x, gusts.u * s + gusts.v * c, answer, dt);
      at.gust.y = lag(at.gust.y, gusts.w * rise, answer, dt);
      at.gust.z = lag(at.gust.z, -gusts.u * c + gusts.v * s, answer, dt);
      twist = gusts.p;
      core.wind.copy(mean).add(at.gust);
      core.wind.y += lift;
      if (!air.calm) {
        // Gusts reach the wing softened (core.js takes .4 of them); a vortex or a thermal carries it round as fast as it turns.
        const share = Math.min(1.2, flightSettings().turbulence / 0.6);
        twist = twist * share - tilt / 0.4 + (share / 0.4) * wakes.on(vortex, core.pos.y, core.pos.x - start.x, core.pos.z - start.z, right, up, F.b);
        core.wind.addScaledVector(vortex, share);
        blast.blow(core.wind, core.pos.x - start.x, core.pos.y - start.y, core.pos.z - start.z, share);
        at.wake = Math.max(wakes.force * share, blast.u);
      } else at.wake = 0;
      core.twist = twist;
      const hand = runtime.flight?.dynamics?.cmd;
      ride.step(dt, core, loose, !!hand && Math.max(Math.abs(hand.turn || 0), Math.abs(hand.pitch || 0), Math.abs(hand.roll || 0)) > 0.2);
    },
  };

  /** How fast the air rises with the sun, m/s, d metres to the right of the aircraft: under and in the clouds that are drawn, and in the blue. */
  function rising(pos, d, w, agl, s, zi, k, wx, wz, field, water) {
    const x = pos.x + right.x * d * k;
    const z = pos.z + right.z * d * k;
    const blue = water || s > 1.1 ? 0 : column(x, z, agl, s, zi, k, wx, wz);
    if (!field) return w * blue;
    const h = pos.y - field.base;
    if (h > field.layer.top) return 0;
    // As field.airOf, without its array.
    return w * (blue + (water ? 0.6 : 1) * cloudLift(field, field.air[0] + (x - field.at[0]) / field.k, field.air[1] + (z - field.at[1]) / field.k, s, h));
  }
  /** Lift of the thermals round a point over w*: the four cells next to it, each a column that leans with the wind. */
  function column(px, pz, agl, s, zi, k, wx, wz) {
    updraft(s, zi, bin);
    if (bin.mean <= 0) return -0.06;
    // The column has drifted downwind by the time it is this high; its foot stands still.
    const drift = clamp(agl / 1.6, 0, 900);
    const fx = px - ((wx * drift) / Math.max(6, Math.hypot(wx, wz))) * 0.6 * k;
    const fz = pz - ((wz * drift) / Math.max(6, Math.hypot(wx, wz))) * 0.6 * k;
    const cx = fx / CELL - 0.5;
    const cz = fz / CELL - 0.5;
    let sum = -0.08;
    for (let i = 0; i < 4; i++) {
      const ix = Math.floor(cx) + (i & 1);
      const iz = Math.floor(cz) + (i >> 1);
      const x = (ix + 0.2 + 0.6 * hash(ix, iz, 1)) * CELL;
      const z = (iz + 0.2 + 0.6 * hash(ix, iz, 2)) * CELL;
      const strong = 0.45 + 0.75 * hash(ix, iz, 3);
      const r = Math.hypot(fx - x, fz - z) / k / (bin.radius * (0.8 + 0.5 * hash(ix, iz, 4)));
      if (r > 2.6) continue;
      sum += bin.peak * strong * across(r) * under(ix, iz, x, z);
    }
    return sum;
  }
  /** 1 under a cloud that is drawn, a third in the blue between clouds; on a day without any the blue has them all. Asked once every few seconds a column. */
  function under(ix, iz, x, z) {
    const field = runtime.sky?.field;
    if (!field?.map) return 0.7;
    const key = ix * 100003 + iz;
    let c = cells.get(key);
    if (!c) {
      if (cells.size > 64) cells.clear();
      cells.set(key, (c = { until: 0, cloud: 0.4 }));
    }
    if (clock > c.until) {
      c.until = clock + 4;
      c.cloud = mix(0.85, 0.35, smooth(0.03, 0.12, runtime.sky.cover ?? 1)) + 0.75 * smooth(-60, 200, cloudOver(field, field.air[0] + (x - field.at[0]) / field.k, field.air[1] + (z - field.at[1]) / field.k, 0));
    }
    return c.cloud;
  }
  return air;
}

/** Smooth noise 0..1 over the ground, one bump every `size` metres. */
function patch(x, z, size) {
  const u = x / size;
  const v = z / size;
  const ix = Math.floor(u);
  const iz = Math.floor(v);
  const fx = u - ix;
  const fz = v - iz;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  return mix(mix(hash(ix, iz, 7), hash(ix + 1, iz, 7), sx), mix(hash(ix, iz + 1, 7), hash(ix + 1, iz + 1, 7), sx), sz);
}

/** Wing span of a live aircraft, m, by its type, else by its class; what we cannot place flies like an A320. */
function spanOf({ meta }) {
  const i = familyForCode(meta?.t) ?? familyForCategory(meta?.category);
  return i == null ? 34 : FLEET_FAMILIES[i].span;
}
