import { Matrix4, Quaternion, Vector3 } from 'three';
import { photoCamera, renderStill } from '../image/still.js';
import { paper } from './paper.js';
import { keepPrint } from './album.js';
import { createGrit } from './grit.js';

const WIDE = 1800, HIGH = 1200, SAMPLES = 128; // px of the picture on the paper; moments of the open shutter
const RUN_UP = 0.4, MOST = 0.9; // s of flight before the moment, so that vapour and flame stand as they stood; s at most until the hillside is sharp
const F_STOP = 5.6;
const CLEAR = 0.6; // of the way to the aircraft
const LEAD = 0.018; // of the frame: more room before the nose than behind the tail

/**
 * The way from a pass to its print. The recording goes back to the moment, the camera stands where he stood, and the
 * shutter is really open: every sample of the picture is another instant of it, the lens swinging after the aircraft. So
 * the land runs into streaks, near and far as they should, and what the swing could not hold is soft.
 *   phase 'off' 'making' 'shown'   pass   url (the finished print)   behind (a small picture of what the player left)
 */
export function createDarkroom(runtime) {
  const listeners = new Set(), tell = () => listeners.forEach((fn) => fn());
  const at = new Vector3(), aim = new Vector3(), pos = new Vector3(), way = new Vector3(), up = new Vector3(0, 1, 0), m = new Matrix4(), turn = new Matrix4(), spin = new Quaternion(), axis = new Vector3();
  const grit = createGrit(runtime);
  let camera = null, near = 2.5, since = 0, step = '', run = 0;
  const set = (patch) => { Object.assign(room, patch); tell(); };

  /** The lens on the aircraft, `tau` seconds from the middle of the open shutter. */
  function point(pass, tau, rig, home) {
    const { eye, f, stand } = pass, mm = f.mm * (f.crop ?? 1), k = runtime.flightState.k, s = runtime.flightState, anchor = runtime.origin?.anchor ?? { x: 0, z: 0 };
    if (home) {
      axis.set(s.qr, -s.r, -s.p);
      const rate = axis.length();
      m.copy(home);
      if (rate > 1e-4) m.multiply(turn.makeRotationFromQuaternion(spin.setFromAxisAngle(axis.multiplyScalar(1 / rate), rate * tau)));
      m.elements[12] = home.elements[12] + s.vel.x * k * tau; m.elements[13] = home.elements[13] + s.vel.y * tau; m.elements[14] = home.elements[14] + s.vel.z * k * tau;
      rig.matrix.copy(m); rig.matrixWorldNeedsUpdate = true; rig.updateMatrixWorld(true);
    }
    at.set(eye.x - anchor.x, eye.y, eye.z - anchor.z);
    pos.set(s.pos.x - anchor.x, s.pos.y, s.pos.z - anchor.z);
    // What he cannot hold: his swing is a little late for one that comes too close or never holds still.
    const lag = tau * (1 - Math.min(0.6, (f.room + f.rest) / Math.max(0.01, f.streak)));
    way.set(s.vel.x * k, s.vel.y, s.vel.z * k);
    aim.copy(pos).addScaledVector(way, lag);
    const lead = (LEAD * 36 * f.dist) / mm / Math.max(30, s.vel.length());
    aim.addScaledVector(way, lead);
    camera.position.copy(at); camera.up.copy(up);
    camera.quaternion.setFromRotationMatrix(m.lookAt(at, aim, up));
    camera.rotateZ(stand.tilt ?? 0);
    const fov = (2 * Math.atan(12 / mm) * 180) / Math.PI;
    camera.fov = fov;
    // He stands where nothing is in front of him: neither the crown of a tree below nor the brink itself is in his picture.
    if (home) { camera.aspect = WIDE / HIGH; camera.near = Math.max(near, CLEAR * f.dist); }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  async function develop(mine) {
    const { pass } = room, rig = runtime.flight.playerRig, home = rig.matrix.clone(), k = runtime.flightState.k, began = performance.now();
    let picture = null;
    near = camera.near;
    grit.how = pass.place.grit ?? 1; grit.stop = pass.f.light > -0.1 ? 0.74 : 1; // a white aircraft in full sun: he closes the lens by a third of a stop and more
    try {
      picture = await renderStill({
        width: WIDE, height: HIGH, samples: SAMPLES, lens: { radiusM: (pass.f.mm / 2000 / F_STOP) * k, focusM: pass.f.dist * k },
        // The last sample is the middle of the exposure: what is drawn once, flame and vapour, belongs there.
        each: (i, n) => point(pass, (i === n - 1 ? 0 : (i * 0.6180339887 + 0.5) % 1 - 0.5) * pass.f.open, rig, home),
      });
    } finally { grit.how = 0; camera.near = near; camera.updateProjectionMatrix(); rig.matrix.copy(home); rig.matrixWorldNeedsUpdate = true; }
    if (mine !== run) return;
    const took = performance.now() - began, { canvas, blob } = await paper(picture, pass);
    if (mine !== run) return;
    if (room.url) URL.revokeObjectURL(room.url);
    set({ phase: 'shown', url: URL.createObjectURL(blob), blob, size: [canvas.width, canvas.height], tookMs: took });
    keepPrint(pass, canvas, blob);
  }

  const room = {
    phase: 'off', pass: null, url: null, blob: null, behind: null, tookMs: 0,
    get busy() { return room.phase !== 'off'; },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    camera(c) { camera = c; },
    open(pass) {
      const { replay } = runtime;
      if (room.busy || !camera || !photoCamera.take || !replay?.canReplay) return false;
      photoCamera.snap = (canvas) => { const c = document.createElement('canvas'); c.width = 1280; c.height = Math.round((1280 * canvas.height) / canvas.width); c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height); set({ behind: c }); };
      pass.stand.tilt ??= ((pass.stand.lat * 1e4) % 1 - 0.5) * 0.03;
      since = 0; step = 'snap'; run++;
      set({ phase: 'making', pass, url: null, blob: null, behind: null });
      return true;
    },
    /** Once a frame, before the world is drawn. */
    frame(dt) {
      const { replay } = runtime, { pass } = room;
      since += dt;
      if (step === 'snap' && room.behind) {
        replay.quiet = true;
        if (!replay.open({ from: pass.t - RUN_UP, to: pass.t + 0.6 })) { room.close(); return; }
        step = 'back';
      } else if (step === 'back' && (replay.state === 'playing' || replay.state === 'paused')) {
        point(pass, 0);
        if (replay.t >= pass.t || replay.state === 'paused') { replay.pause(); replay.seek(pass.t); since = 0; step = 'settle'; }
      } else if (step === 'settle') {
        point(pass, 0);
        grit.how = 1e-5; // its program links while the hillside comes in
        if (since > 0.2 && (runtime.terraStats?.sharp || since > MOST)) { step = 'develop'; const mine = run; develop(mine).catch((e) => { console.warn('[spotters]', e); if (mine === run) room.close(); }); }
      } else if (step === 'develop' || step === 'shown') { if (room.phase === 'shown') step = 'shown'; }
      if (step !== 'develop' && step !== 'shown' && since > 12) room.close();
    },
    close() {
      const { replay } = runtime;
      run++; step = ''; grit.how = 0;
      if (replay) { if (replay.state !== 'off') replay.close(); replay.quiet = false; }
      set({ phase: 'off' });
    },
    dispose() { if (room.busy) room.close(); if (room.url) URL.revokeObjectURL(room.url); listeners.clear(); grit.dispose(); },
  };
  return room;
}
