/** The air a pilot sees is the air he feels: under SKY's own cloud map a sailplane that flies to the dark bases stays up, one that does not comes down; and a thunderstorm lifts, falls and runs out behind a front. */
import { D, check, imp, world } from './_physics-world.mjs';

const { packCloudMap } = await imp('finish/sky/cloud-map.js');
const { coverOffset, insideCloud } = await imp('finish/sky/field.js');
const { stormAir } = await imp('finish/physics/clouds.js');
const { cpu } = packCloudMap();
const K = 1 / Math.cos(40 / D);
const BASE = 1250;

/** A fair day: SKY's clouds over flat land, drifting with the wind. */
function day(wind = 5, cover = 0.22) {
  const tall = 1500;
  const field = { map: cpu, base: BASE, air: [0, 0], at: [0, 0], k: K, falls: () => [0, 0, 0, 0],
    layer: { tall, cumulus: coverOffset(cpu.offsets.cumulus, cover), cells: 0, cellsTall: 0, leanX: 0.02 * wind, leanZ: 0, top: tall * 1.12 + 140, storms: null } };
  const s = world('glider', { terrain: () => 100, sun: Math.sin(38 / D), sky: { field, cover, windX: wind, windZ: 0, cloudBaseM: BASE } });
  s.flight.pos.set(3e6, 900, -4.9e6);
  Object.assign(s.flight, { heading: 0, pitch: 0, bank: 0, speed: 32 });
  field.at = [3e6, -4.9e6];
  s.drift = (dt) => { const { x, z } = s.flight.pos; field.air[0] += (x - field.at[0]) / K - wind * 1.6 * dt; field.air[1] += (z - field.at[1]) / K; field.at[0] = x; field.at[1] = z; };
  s.over = (way, far) => insideCloud(cpu, field.layer, field.air[0] + Math.sin(way) * far, 200, field.air[1] - Math.cos(way) * far);
  return s;
}
/** Minutes until it is down. reads: he looks for the next cloud, circles where it lifts and goes on below its base. */
function fly(reads, minutes, wind) {
  const s = day(wind);
  const { flight: f, core } = s;
  let circling = false;
  let aim = 0;
  let side = 1;
  let look = 0;
  let since = 0;
  let from = 0;
  let mean = 0;
  for (let i = 0; i < 3600 * minutes; i++) {
    s.drift(1 / 60);
    const h = f.pos.y;
    const vario = core.vel.y;
    mean += (vario - mean) / 360;
    let cmd = { speedPreset: h < 350 ? 'slow' : 'cruise' };
    if (reads && !circling) {
      if (s.t > look) {
        look = s.t + 5;
        let top = -9;
        for (let a = -32; a < 32; a++) for (const d of [250, 500, 800, 1200, 1700, 2300, 3000, 4000]) {
          const way = (a / 32) * Math.PI;
          const good = Math.min(1, (s.over(way, d) + 40) / 260);
          const v = good - d / (h > 700 ? 6500 : 3500) - 0.1 * Math.abs(Math.atan2(Math.sin(way - core.heading), Math.cos(way - core.heading)));
          if (good > 0.35 && v > top) { top = v; aim = way; }
        }
      }
      const error = Math.atan2(Math.sin(aim - core.heading), Math.cos(aim - core.heading));
      cmd.turn = Math.max(-0.7, Math.min(0.7, 2 * error));
      if (vario > 0.9 && s.t > since + 6 && h < BASE - 60) { circling = true; side = error >= 0 ? 1 : -1; from = h; since = s.t; }
    } else if (reads) {
      cmd = { speedPreset: 'slow', turn: side * (vario < mean - 0.15 ? 1 : 0.62) };
      if (h > BASE - 40 || (s.t > since + 40 && (h - from) / (s.t - since) < 0.2)) { circling = false; since = s.t; look = 0; }
    }
    s.frame(cmd);
    if (core.agl < 60) return s.t / 60;
  }
  return Infinity;
}
{
  const up = [2, 5].map((wind) => fly(true, 60, wind));
  check('an hour in the Whisper by reading the clouds, in 4 and 10 kt of wind: still up', up.every((m) => m === Infinity), up.map((m) => (m === Infinity ? 'up' : `${m.toFixed(0)} min`)).join(', '));
  const down = fly(false, 60, 5);
  check('straight on without a look at them: down within 40 minutes', down > 8 && down < 40, `${down.toFixed(0)} min`);
}
{
  const cell = { x: 0, z: 0, radius: 3000, top: 11000, grown: 1 };
  const field = { layer: { leanX: 0, leanZ: 0, storms: [cell] } };
  const at = (x, h, agl) => stormAir(field, x, 0, h, agl, { lift: 0, x: 0, z: 0, sigma: 0 });
  const tower = at(0, 4000, 5250);
  const shaft = at(0, -700, 550);
  const front = at(5850, -950, 300);
  const out = at(4000, -1100, 150);
  const far = at(15000, 2000, 3250);
  check('a storm: over 10 m/s up in the tower, over 5 down in the rain, a front of gusts and wind behind it, nothing five radii off',
    tower.lift > 10 && shaft.lift < -5 && front.lift > 3 && front.sigma > 1.5 && out.x > 8 && far.lift === 0 && far.x === 0,
    `${tower.lift.toFixed(0)} up, ${shaft.lift.toFixed(0)} in the rain, ${out.x.toFixed(0)} m/s of outflow`);
}
