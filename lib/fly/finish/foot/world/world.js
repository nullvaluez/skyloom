import { Vector3 } from 'three';
import { FINISH_FOOT_CFG } from '../../../finish-line.js';
import { LAND_UNIFORMS } from '../../land/canvas.js';
import { onFoot } from '../../image/occlusion.js';
import { frameData } from '../../image/frame-block.js';
import { picture } from '../../image/skylight.js';
import { graphicsReviewOn } from '../../../satellite-visuals.js';
import { getTrueScaleK } from '../../../true-scale.js';
import { asPicture, linked } from '../../pace/when-linked.js';
import { lag, smooth } from '../calc.js';
import { toNative } from '../../image/api.js';
import { createAir } from './air.js';
import { comesDown } from './arrive.js';
import { createBirds } from './birds.js';
import { createNearCars } from './cars.js';
import { createFolk } from './folk.js';
import { nearLamps } from './lamps.js';
import { createLitter } from './litter.js';
import { createNearLight } from './near-light.js';
import { createPlace } from './place.js';
import { createSees } from './sees.js';
import { createPlaceSound } from './sound.js';
import { SWAY } from './sway.js';
import { createWind, stepWind, swayOf } from './wind.js';

/**
 * Down there it is another world than in the air (FINISH_FOOT.world): light, eye, air, wind, life and sound of the place round whoever has left his
 * aircraft, all of it by one number, runtime.foot.down (down.js). Loaded when the door opens, linked while he hangs under the cloth; in the seat
 * nothing of it is asked or drawn.
 */
const ROUND_M = 18; // round him people and cars throw shadows of their own shape, in one map (light/sun-rig.js, wing)
/** On the ground the sun is stronger against the sky than from the air, golden beside blue: what a street in a low sun looks like on every photograph (F/world/SEEN.md). Under a grey sky nothing of it. */
const CLEAR = { sunny: 1.25, sky: 0.8, warm: 0.25, cool: 0.03 };
const LUM = (c, i = 0) => 0.2126 * c[i] + 0.7152 * c[i + 1] + 0.0722 * c[i + 2];

export function createWorld({ gl, runtime, scene }) {
  const { foot } = runtime, light = createNearLight(gl), sees = createSees(gl), around = createPlace({ runtime, foot }), wind = createWind(), air = createAir(), cars = createNearCars({ gl, runtime, scene }), folk = createFolk({ gl, runtime, scene, foot }), birds = createBirds({ gl, runtime, scene, foot }), litter = createLitter({ gl, runtime, scene, foot }), leave = air.meshes.map((m) => toNative(m)), heard = FINISH_FOOT_CFG.sound === true ? createPlaceSound({ runtime, foot }) : null, review = graphicsReviewOn();
  const ear = { x: 0, y: 0, z: 0, yaw: 0, ground: 0 }, round = { center: new Vector3(), radius: 0, meshes: [], flat: 2.4 }, there = { x: 0, z: 0, yaw: 0 }, lamps = []; let ready = false, roof = 0, jingled = 0, barks = 0;
  const lost = () => { ready = false; light.lost(); };
  gl.domElement.addEventListener('webglcontextrestored', lost);
  const rest = () => { onFoot.light = null; picture.foot = null; foot.wind = null; SWAY.value.w = 0; air.rest(); cars.rest(); folk.rest(); birds.rest(); litter.rest(); foot.people = null; };

  const steps = [...light.ahead, () => linked(gl, sees.quad.scene, sees.quad.camera, asPicture()), ...cars.ahead, ...folk.ahead, ...birds.ahead, ...litter.ahead]; let links = -1; // which of them links now
  const world = {
    /**
     * Once a picture while he still sits: links what the ground will draw, one program after the other, so that at the first J the card has nothing to do.
     * Draws nothing; fetches the cars and the people and makes their meshes. True when all of them have linked; what has not by J links then, all at once.
     */
    ahead(camera) {
      if (links >= 0) { if (steps[links](camera) === false) return false; links = -1; } let all = true;
      for (let i = 0; i < steps.length; i++) { const now = steps[i](camera); if (now === false) { links = i; return false; } if (now !== true) all = false; } // null: its file is still on its way, the next may go on
      return all;
    },
    light, sees, wind, heard, folk, birds, place: around.place,
    update(camera, dt, now) {
      const e = runtime.cinemaEnvironment, seen = review ? globalThis.__flyFootWorld : null; // a review compares: { off, tune }
      const down = seen?.off || !e ? 0 : foot?.down ?? 0;
      if (foot?.on && !ready) { const a = light.ready(), b = linked(gl, sees.quad.scene, sees.quad.camera, asPicture()); ready = a && b; }
      if (foot?.on) heard?.bring();
      cars.update(down, camera, around.place, dt);
      if (!(down > 0)) { if (foot.wind) { around.forget(); heard?.update(ear, around.place, 0, now, dt); } rest(); return; }
      const { place } = around; stepWind(wind, { x: runtime.sky?.windX ?? 0, z: runtime.sky?.windZ ?? 0 }, Math.max(0.8 * place.town, 0.9 * place.wood, place.dense) * (1 - place.roof), now, dt); around.update(dt, wind);
      foot.wind = wind.flat; SWAY.value.set(wind.dir.x, wind.dir.z, swayOf(wind.speed), down);
      Object.assign(ear, { x: foot.eye.x, y: foot.eye.y, z: foot.eye.z, yaw: foot.yaw + foot.look.yaw, ground: foot.pos.y }); heard?.update(ear, place, down, now, dt);
      air.update({ eye: ear, yaw: ear.yaw, pitch: foot.look.pitch, vel: foot.vel, runs: smooth(2, 3.6, foot.mode === 'walk' ? Math.hypot(foot.vel.x, foot.vel.z) : 0), down, place, wind, k: getTrueScaleK(), dt, linePx: gl.domElement.height, fov: camera.fov });
      const awaits = comesDown(foot, there), lands = foot.events?.some((o) => o.type === 'touch') ?? false;
      folk.update({ camera, place, down, now, dt, cut: !!seen?.snap, comes: awaits });
      { const k = getTrueScaleK(); round.meshes.length = 0; for (const m of [folk.mesh, cars.mesh?.visible ? cars.mesh : null]) if (m) round.meshes.push(m); round.center.set(foot.pos.x, foot.pos.y + 0.8, foot.pos.z); round.radius = ROUND_M * k; foot.people = round.meshes.length ? round : null; }
      const dog = folk.nearest('dog'); if (dog && dog.far < 14 && (jingled -= dt) < 0) { jingled = 1.5; heard?.say('jingle', ear, now, place, { o: dog }); }
      if (lands) { barks = 1.1; heard?.arrived(); } if (barks > 0 && (barks -= dt) <= 0 && place.town > 0.25 && place.dense < 0.6) heard?.say('dog', ear, now, place, { o: dog && dog.far < 60 ? dog : null });
      birds.update({ camera, place, down, dt, cut: !!seen?.snap, awaits, lands, others: folk.nearest(), says: (what, o, big) => heard?.say(big ? 'bigwings' : what, ear, now, place, { o }) });
      litter.update({ camera, place, wind, down, dt, lands });
      if (!ready) { onFoot.light = null; picture.foot = null; return; }
      const { sunE, amb } = frameData, sun = LUM(sunE), sky = LUM(amb);
      roof = seen?.snap ? +(foot.surface === 'roof') : lag(roof, foot.surface === 'roof' ? 1 : 0, 2, dt);
      Object.assign(light.tune, { down, floors: roof, brightest: Math.max(0.6, (1.15 * (sun + sky)) / Math.PI), sun: 0.85 * smooth(0.15, 0.9, sun), day: smooth(0.15, 0.9, sun), clear: smooth(0.8, 4, sun / Math.max(sky, 1e-4)) * smooth(0.15, 0.9, sun), ...CLEAR, lamps: nearLamps(runtime.porches, foot.eye, getTrueScaleK(), lamps), glow: 2.2 * Math.PI * LAND_UNIFORMS.uLandLamp.value.x, ...seen?.tune }); // a street lamp's pool has some twenty lux, a bulb at a door fifty a metre off
      sees.down = down; sees.dark = e.night ?? 0;
      onFoot.light = light; picture.foot = sees;
    },
    dispose() { gl.domElement.removeEventListener('webglcontextrestored', lost); rest(); light.dispose(); sees.dispose(); for (const off of leave) off?.(); air.dispose(); cars.dispose(); folk.dispose(); birds.dispose(); litter.dispose(); heard?.dispose(); if (globalThis.__flyWorld === world) delete globalThis.__flyWorld; },
  };
  if (review) globalThis.__flyWorld = world;
  return world;
}
