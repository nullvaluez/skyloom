/**
 * GATE TO GATE — the camera director (runtime.director; CAMERA_DIRECTOR, W2 F).
 *
 * FlyScene asks the director for the camera only through lib/fly/camera-mode.js
 * (cameraOwner), after the lounge, photo and title cameras and before the
 * cinema and chase cameras, and only while CAMERA_DIRECTOR is on.
 *
 * Contract: { wants(state, ops), update(dt, view, camera, ctx), cycle(),
 *   setHome(shot), cut({reason, to, holdSec}), beat(name, opts),
 *   playIntro({kind, standIndex, fromPose}), cancelBeats(), previewPose,
 *   shot, stats: {shot, blending, beats, cuts, nearSyncs} }
 * Shot ids are camera-shots.js SHOTS. The director emits 'touchdown-photo'
 * when a touchdown beat frames the aircraft (OPS_DEBRIEF's auto photo).
 *
 * An arrival runs the ordinary chase rig beneath a diminishing camera offset.
 *
 * FINISH_FLIGHT: shots, films, replays and rewinds are finish/flight/service.js `film`; it goes first.
 */
import { previewPose } from './camera-shots';
import { CLOUD_ARRIVAL_ON, CLOUD_ARRIVAL_ACTIVE } from './launch-pass.js';
import { readReducedMotion } from './immersive.js';
import { pilotSeatSelected } from './pilot-seat.js';

export function createCameraDirector(runtime) {
  const listeners = new Set();
  let elapsed = null;
  const film = () => runtime?.finishFlight?.film;
  let filming = false;
  return {
    shot: 'chase',
    stats: { shot: 'chase', blending: false, beats: 0, cuts: 0, nearSyncs: 0 },
    arrival() {
      if (!CLOUD_ARRIVAL_ON || readReducedMotion()) return;
      elapsed = 0;
      this.shot = this.stats.shot = 'establish';
      this.stats.beats++;
    },
    wants(state) {
      filming = !!film()?.wants(state);
      if (filming) this.cancelBeats();
      if (filming || elapsed == null) return filming;
      // Both seats use cameraMode 'chase'. Keep the selected cockpit across
      // a warp, and cancel the shot so leaving the seat cannot replay it.
      if (state.screen !== 'flight' || state.cameraMode !== 'chase' || pilotSeatSelected(state) || readReducedMotion()) this.cancelBeats();
      return elapsed != null;
    },
    update(dt, view, camera, { cmd, k, chase }) {
      if (filming) film().update(dt, view, camera, { cmd, k });
      if (elapsed == null) return;
      chase.update(dt, view, camera, cmd.freeLook, k);
      elapsed += Math.min(.1, dt);
      const t = Math.min(1, elapsed / CLOUD_ARRIVAL_ACTIVE.shotSec);
      const remaining = 1 - t * t * (3 - 2 * t);
      camera.position.x -= Math.sin(view.heading) * 150 * remaining * k;
      camera.position.z += Math.cos(view.heading) * 150 * remaining * k;
      camera.position.y += 75 * remaining;
      camera.rotateX(-0.24 * remaining);
      camera.fov += 8 * remaining;
      camera.updateProjectionMatrix();
      if (t === 1) this.cancelBeats();
    },
    cycle() {},
    setHome() {},
    cut() {},
    beat(name, opts) { film()?.beat(name, opts); },
    playIntro() {},
    cancelBeats() {
      elapsed = null;
      this.shot = this.stats.shot = 'chase';
    },
    previewPose,
    /** 'touchdown-photo' and future director events. Returns the release function. */
    on(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    dispose() {
      listeners.clear();
    },
  };
}
