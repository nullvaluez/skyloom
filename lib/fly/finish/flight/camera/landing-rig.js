import { Matrix4, Quaternion, Vector3 } from 'three';
import { readReducedMotion } from '../../../immersive.js';
import { playerSettings } from '../../screens/player-settings.js';
import { clamp, lag, mix, smooth } from '../core.js';
import { rollSpeed } from '../state.js';
import { CHASE } from './chase-rig.js';
import { Spring } from './spring.js';

/**
 * The eye of a landing. It stands behind the tail on the line one flies, so that the runway runs straight up the
 * middle, and it is ruled by what one has to see: the place where the wheels will meet the runway, later the one where
 * the aircraft will stand, is never behind the aircraft. The nearer, the lower and the closer. Three numbers: far
 * out, over the threshold, on the wheels. It weighs itself into the picture of the chase camera (join), no cut anywhere.
 */
export const EYE = {
  near: [2600, 350], // m before the touch: between them it goes from the first number to the second
  over: [13.5, 9.5, 7.5], most: 18.5, // degrees it stands above the aircraft; for the sake of the sight not more than that
  span: [0.6, 0.7, 0.75], spanHeavy: [0.7, 0.82, 0.86], // wingspan as a share of the frame height
  middle: [-0.29, -0.36, -0.4], edge: -0.9, // where the aircraft stands, half heights; no end of it goes lower
  far: 240, // m: the sight is kept free to a point at least that far ahead, or it would climb in the last moment
  lens: [0, 5, 2], shut: 5, // degrees more than the player's; and less under full braking
  clear: [0.05, 0.6], // of the sight past the highest end of the aircraft: metre a metre of span, m
  run: 0.15, lurch: 0.12, nodDeg: 2.6, air: 0.55, shove: 0.7, // braking: share of the distance the eye runs up on the aircraft, more at the first moment, degrees the view nods; the share of all that in the air; g of a take-off that throw it back as far
  weight: 0.32, // s it goes on sinking after the aircraft has stopped to
  roll: 0.3, // share of the bank the horizon takes
  chute: { deg: 30, up: 3, room: 4.5, pan: 0.6, edge: -0.78 }, // a brake parachute stands where the eye was: it swings aside, away from the sun, and back until cloth and aircraft are both in the picture; radii of cloth between them; the share it looks over to the cloth; half heights its lower edge stays above
  come: 1.7, go: 1.3, leave: 0.8, // rad/s: into the landing, out of it, after a take-off
  walk: { after: 2.4, to: 130, rate: 12, over: 5.5, creep: 0.5, middle: -0.16, wide: [1.05, 1.3], home: 1.4 }, // s after the stop it sets off round the aircraft; degrees from the tail, degrees/s, degrees high, degrees/s for ever after; the aircraft from tip to tip in frame heights; rad/s back behind it
};
const DEG = Math.PI / 180;
const Y = new Vector3(0, 1, 0);
const dir = new Vector3();
const off = new Vector3();
const end = new Vector3();
const target = new Vector3();
const m = new Matrix4();
const q = new Quaternion();
const lean = new Quaternion();
const ORIGIN = new Vector3();
const three = (row, near, down) => mix(mix(row[0], row[1], near), row[2], down);

export class LandingRig {
  constructor(runtime) {
    this.runtime = runtime;
    this.w = new Spring(0, EYE.come); // how much of the picture is this one
    this.high = new Spring(0, 2.2); // degrees over the aircraft
    this.quick = new Spring(0, 7); // braking as the body feels it, and as it gets used to it
    this.slow = new Spring(0, 2);
    this.round = new Spring(0, EYE.walk.home); // rad round the aircraft
    this.wheels = new Spring(0, 3); // 1: it stands on them
    this.open = new Spring(0, 2.6); // 1: behind it hangs a parachute
    this.back = this.stays = this.wants = this.keeps = this.dips = this.dip = 0;
    this.snap();
  }
  snap() {
    this.fresh = this.cold = true; // fresh: a cut; cold: nothing of this picture has been seen yet
  }

  /** The side of the aircraft the light falls on: 1 right, -1 left. */
  bright(sky) {
    const sun = sky?.light?.sunDir;
    return sun && sun[1] > -0.05 && sun[0] * Math.cos(this.track) + sun[2] * Math.sin(this.track) < 0 ? -1 : 1;
  }

  /** After the chase camera has composed its picture (rig.off, rig.q, rig.fov): this one in its place, as far as it goes. */
  join(dt, s, rig, view, aspect, size, outline) {
    const { landing: L, sky } = this.runtime;
    if (!L) return;
    const still = readReducedMotion();
    const { fresh, cold } = this;
    const lands = ['approach', 'flare', 'roll', 'stopped'].includes(L.phase);
    const starts = L.phase === 'off' || (!lands && s.grounded && s.surface !== 'deck' && (rollSpeed(s) > 4 || s.throttle > 0.4)); // a take-off: the same picture, until the wheels are off the ground
    if (lands || starts) this.left = starts ? EYE.leave : EYE.go;
    const to = (lands || starts ? 1 : 0) * (1 - rig._freeAmt);
    const w = fresh ? (this.w.v = 0, this.w.x = to) : this.w.step(to, dt, to > this.w.x ? EYE.come : this.left);
    const spring = (one, x, omega) => (cold ? (one.v = 0, one.x = x) : one.step(x, dt, omega));

    this.fresh = false;
    if (w < 1e-3 && !to) {
      this.cold = true;
      return;
    }
    this.cold = false;

    // ---- the line one flies, over the ground; standing it stays the last one ----
    const over = Math.hypot(s.vel.x, s.vel.z);
    const track = over > 2 ? Math.atan2(s.vel.x, -s.vel.z) : cold ? s.heading : this.track;
    const by = Math.atan2(Math.sin(track - this.track), Math.cos(track - this.track));
    this.track = cold ? track : this.track + by * (1 - Math.exp(-5 * dt));
    dir.set(Math.sin(this.track), 0, -Math.cos(this.track));

    // ---- where on the way it is ----
    const down = spring(this.wheels, +s.grounded, s.grounded ? 3 : 1.8);
    const ahead = lands && !s.grounded ? L.touch.along - L.along : 0;
    const near = this.near = !lands ? this.near ?? 1 : 1 - smooth(EYE.near[1], EYE.near[0], ahead);
    const heavy = size.length > 40;
    const wide = smooth(1.78, 3.4, aspect);

    // ---- braking: the aircraft holds back, the eye runs up on it; let go, it falls back ----
    const holds = still ? 0 : clamp(-s.ax / (s.ax < 0 ? Math.max(0.3, view.dynamics.F.stop ?? 0.5) : EYE.shove), -1, 1) * (s.grounded ? 1 : EYE.air); // below 0 it leaps ahead of the eye: full power on a take-off, up and round again
    const braked = spring(this.slow, holds);
    const jerk = spring(this.quick, holds) - braked;

    // ---- the walk round it, once it stands ----
    const { walk } = EYE;
    const { stick } = s;
    if (L.phase !== 'stopped') this.walked = this.letGo = 0;
    else {
      this.letGo ||= +(stick.brake < 0.5);
      if (Math.abs(stick.x) + Math.abs(stick.y) > 0.1 || s.throttle > 0.2 || (this.letGo && stick.brake > 0.5)) this.walked = -1e9;
      else this.walked += dt;
    }
    const goes = !still && this.walked > walk.after && !(s.near < 60);
    if (goes && !this.side) this.side = this.bright(sky);
    if (goes) this.angle = Math.min(this.angle + walk.rate * smooth(0, 2.5, this.walked - walk.after) * smooth(walk.to + 6, walk.to - 40, this.angle) * dt + walk.creep * dt, walk.to + 40);
    else this.angle = 0;
    const { canopy } = L;
    const cloth = canopy?.on > 0.02 && s.grounded && !(s.near < 60);
    if (cloth && this.open.x < 0.02) this.lee = -this.bright(sky);
    this.opens = cold ? +!!cloth : lag(this.opens, +!!cloth, 6, dt); // every movement begins softly: a spring alone starts with its full force
    const open = spring(this.open, this.opens, cloth ? 2.6 : 1.6);
    if (cloth) {
      const hangs = Math.hypot((canopy.x - s.pos.x) / s.k, (canopy.z - s.pos.z) / s.k);
      this.stays = open > 0.9 ? Math.min(hangs, this.stays + 1.5 * dt) : hangs; // let go it stays behind: the eye goes on with the aircraft and looks back at it
      this.hangs = hangs;
      this.cloth = canopy.r;
    }
    const turned = goes ? (Object.assign(this.round, { x: this.side * this.angle * DEG, v: 0 }), this.back = this.round.x) : spring(this.round, this.back = cold ? 0 : lag(this.back, 0, 5, dt));
    if (!goes && Math.abs(turned) < 0.02) this.side = 0;
    const aside = smooth(0, 1.6, Math.abs(turned)); // 1 where one looks at its face

    // ---- lens and distance: where the lens opens the eye moves up with it, and the aircraft keeps its size ----
    const base = (2 * Math.atan(Math.tan((playerSettings().fovDeg * DEG) / 2) * mix(1, CHASE.wideTan, wide))) / DEG;
    const speed = smooth(0.1, 0.8, over / Math.max(20, L.want || 60));
    const fov = still ? base : base + mix(three(EYE.lens, near, down) * mix(1, speed, down) - EYE.shut * braked * mix(0.4, 1, down), 0, aside);
    const t = Math.tan((fov * DEG) / 2);
    const zoom = clamp(rig.zoomNow, 0.4, 3) ** mix(0.7, 0.35, near);
    const far = Math.max(size.width / (2 * t * three(heavy ? EYE.spanHeavy : EYE.span, near, down)), 1.04 * size.length, 1.15 * size.width) * zoom;
    const round = (0.5 * Math.hypot(size.width, size.length)) / (t * mix(walk.wide[0], walk.wide[1], wide)) * zoom;
    const { chute } = EYE;
    const swung = open * chute.deg * DEG;
    const reach = mix(mix(far * (1 - EYE.run * braked - EYE.lurch * jerk), this.stays ? (this.stays + chute.room * this.cloth) / Math.cos(chute.deg * DEG) : far, open), round, aside);

    // ---- height: low, but never so low that the aircraft hides the place it goes to ----
    let asks = three(EYE.over, near, down);
    if (lands && !goes) {
      const mark = s.grounded ? L.stop : L.touch;
      target.set((mark.x - s.pos.x) / s.k, mark.y - s.pos.y, (mark.z - s.pos.z) / s.k);
      const way = Math.max(EYE.far, target.dot(dir));
      let least = 0;
      for (const p of outline) {
        end.fromArray(p).applyQuaternion(s.q);
        const behind = -end.dot(dir);
        least = Math.max(least, target.y + (end.y + EYE.clear[0] * size.width + EYE.clear[1] - target.y) * ((way + reach) / (way + behind)));
      }
      asks = clamp(Math.asin(clamp(least / reach, 0, 1)) / DEG, asks, EYE.most);
    }
    const el = mix(spring(this.high, asks) + chute.up * open, walk.over, aside) * DEG;
    const pose = (up, a) => off.copy(dir).applyAxisAngle(Y, a).multiplyScalar(-Math.cos(up) * reach).addScaledVector(Y, Math.sin(up) * reach);
    pose(el, turned + (this.lee ?? 1) * swung);
    const low = 1.5 + 0.02 * size.length - s.agl; // the eye never goes into the ground
    if (off.y < low) off.y = low;

    // ---- the view: the aircraft at its height in the picture, everything else follows ----
    const middle = mix(three(EYE.middle, near, down), walk.middle, aside);
    let pitch = Math.atan2(-off.y, Math.hypot(off.x, off.z)) - Math.atan(middle * t);
    target.copy(off).setY(0).normalize();
    for (const p of outline) for (const hand of [1, -1]) { // turn the view, never move the eye
      end.set(hand * p[0], p[1], p[2]).applyQuaternion(s.q).sub(off);
      pitch = Math.min(pitch, Math.atan2(end.y, Math.max(1, -end.dot(target))) - Math.atan(EYE.edge * t));
    }
    const hung = cloth && this.hangs < this.stays + 1;
    let caught = 0;
    if (hung) {
      end.set((canopy.x - s.pos.x) / s.k, Math.max(canopy.y - canopy.r - s.pos.y, -s.agl), (canopy.z - s.pos.z) / s.k).sub(off);
      const before = -end.dot(target);
      const dip = Math.atan2(end.y, Math.max(6, before)) - Math.atan(chute.edge * t), fresh = this.keeps < 1e-3;
      this.dips = fresh ? dip : lag(this.dips, dip, 14, dt);
      this.dip = fresh ? dip : lag(this.dip, this.dips, 14, dt); // it falls together in a tenth of a second: the eye does not
      caught = smooth(9, 22, before); // only once it hangs well before the eye: under it there is nothing to keep in the picture
    }
    this.wants = cold ? 0 : lag(this.wants, caught, hung ? 9 : 4, dt); // two in a row, so that it begins softly too
    this.keeps = cold ? 0 : lag(this.keeps, this.wants, hung ? 9 : 2.6, dt);
    if (this.keeps > 1e-3) {
      const over = pitch - this.dip;
      const soft = 1.5 * DEG;
      pitch -= open * this.keeps * (over < -soft ? 0 : over > soft ? over : (over + soft) ** 2 / (4 * soft));
    }
    if (!still) pitch -= EYE.nodDeg * jerk * DEG;
    end.set(-off.x, 0, -off.z).normalize();
    if (open > 1e-3) { // halfway over to the cloth
      target.copy(dir).multiplyScalar(-this.hangs).sub(off).setY(0).normalize();
      end.lerp(target, 0.5 * chute.pan * open).normalize();
    }
    end.multiplyScalar(Math.cos(pitch)).addScaledVector(Y, Math.sin(pitch));
    q.setFromRotationMatrix(m.lookAt(ORIGIN, end, Y));
    if (!still) q.multiply(lean.setFromAxisAngle(end.set(0, 0, 1), -EYE.roll * (1 - down) * (1 - aside) * s.bank));

    // The eye has weight: where the aircraft stops sinking it sinks on, and comes back.
    this.sinks = cold || still ? s.vel.y : lag(this.sinks, s.vel.y, 1 / EYE.weight, dt);
    this.late = cold || still ? 0 : clamp(lag(this.late, 0, 1.5, dt) + (this.sinks - s.vel.y) * dt * clamp(reach / 22, 1, 2.5), -0.09 * reach, 0.09 * reach);
    off.y = Math.max(off.y + this.late, low);
    // A hill behind the threshold, a bank beside the runway.
    if (s.agl > 4 || aside > 0.01) off.y = Math.max(off.y, (rig.around.groundAt(s.pos.x + off.x * s.k, s.pos.z + off.z * s.k) ?? -Infinity) + 1.6 - s.pos.y);

    // ---- into the picture of the chase camera; round the aircraft, never through it ----
    const e = clamp(w, 0, 1);
    const length = mix(rig.off.length(), off.length(), e);
    rig.off.lerp(off, e).setLength(length);
    rig.q.slerp(q, e);
    rig.fov = mix(rig.fov, fov, e);
  }
}
