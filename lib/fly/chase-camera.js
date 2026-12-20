import { satelliteVisualsOn, SATELLITE_VISUALS } from './satellite-visuals';
import { airflow, speedResponse } from './scenic-motion.js';
import { SCENIC_FLIGHTS_ON } from './scenic-flags';
import { immersiveOn, readReducedMotion } from './immersive';
import { STYLIZED_EARTH, stylizedEarthOn, cinematicFlightOn } from './stylized-earth';
import { metricDirection } from './render-scale';
import { useFlyStore } from '../../stores/fly-store';
import { Vector3, Quaternion, Matrix4, Euler, MathUtils } from 'three';
import { CAMERA, CANVAS, FLIGHT, SHAKE, SPEED_FEEL } from './fly-constants';
import { expApproach } from './coords';
import { getTrauma } from './juice';
import { groundCameraCue, nearGroundOn } from './near-ground';
import { cameraModelSize, fittedChaseDistance, WORLD_FRAMING } from './camera-framing';
import { CINEMATIC_EARTH, cinematicEarthOn } from './cinematic-earth';
import { cinemaOn } from './cinema-policy';
import { avoidOperationsHangar } from './operations-hangar';

const _anchor = new Vector3();
const _lookTarget = new Vector3();
const _orbOffIdeal = new Vector3();
const _orbitPos = new Vector3();
const _orbitLook = new Vector3();
const _fwd = new Vector3();
const _m = new Matrix4();
const _q = new Quaternion();
const _up = new Vector3();
const _axis = new Vector3(), _level = new Vector3(), _cross = new Vector3();
const _yAxis = new Vector3(0, 1, 0);
const _shakeE = new Euler(0, 0, 0, 'YXZ');
const _shakeQ = new Quaternion();

const DEG = Math.PI / 180;

/**
 * Round 18 shake noise: three pairs of sines with IRRATIONAL frequency
 * ratios, one pair per axis. Rational ratios re-phase on a short period and
 * the shake reads as a mechanical wobble; √2/φ/√3-ish ratios never repeat
 * inside a burst, so the same three cheap sines read as handheld camera.
 * Phase offsets keep the three axes from peaking together on frame 0.
 */
const SHAKE_WAVES = [
  [1.0, 0.0, 1.618034, 1.7], // yaw
  [0.7071068, 2.3, 1.324718, 4.1], // pitch
  [1.236068, 0.9, 0.8660254, 5.2], // roll
];

function shakeAxis(w, t) {
  return Math.sin(w[0] * t + w[1]) * 0.6 + Math.sin(w[2] * t + w[3]) * 0.4;
}

/**
 * Damped chase rig. Position follows an offset anchor behind/above the
 * plane (exponential damping — lag sells speed); orientation slerps toward
 * a look-ahead point and inherits a fraction of the plane's bank; FOV
 * widens with speed.
 *
 * Hold-RMB free-look (round 7): a true ORBIT pose — spherical offset around
 * the plane with unbounded yaw and clamped pitch, aimed AT the plane — is
 * blended in over the chase pose while the button is held, and blends back
 * out on release (snapback). The old rig kept the chase look-ahead target
 * during free-look, so a 180° drag pointed the camera away from the plane.
 *
 * The orbit pose damps its OFFSET (plane-relative), not its world position:
 * the chase pose's world-space lag (v·τ ≈ 45m at cruise — it sells speed)
 * would flatten any orbit of a moving plane into a trailing arc and the
 * camera could never get overhead.
 */
export class ChaseCamera {
  constructor() {
    this.fov = CANVAS.fov;
    this._look = { yaw: 0, pitch: 0 }; // free-look offsets (rad)
    this._freeAmt = 0; // 0 = pure chase pose, 1 = pure orbit pose
    this._transportUp = new Vector3(0, 1, 0);
    this._chasePos = new Vector3(); // damped world-space chase position
    this._lastFlightPos = new Vector3();
    this._orientation = new Quaternion(); // stable rig pose, before optical shake
    this._orbOff = new Vector3(); // damped plane-relative orbit offset
    this._initialized = false;
    this._shakeT = 0; // round 18: shake noise phase (seconds)
    // Round 19 (E): boost-ENGAGE FOV punch. `_punchDeg` is the live transient
    // and `_wasBoosting` is the edge detector. Both start at rest, and rest is
    // exactly the pre-R19 rig — see the FOV block at the end of update().
    this._punchDeg = 0;
    this._wasBoosting = false;
    this._opsBlend=0;
    this.zoom = 1;
    this.minZoom = 0.35;
  }

  /** Hard-cut to the ideal pose on the next update (used by warp). */
  snap() {
    this.previousSpeed = null;
    this._initialized = false;
    this._look.yaw = 0;
    this._look.pitch = 0;
    this._freeAmt = 0;
  }

  /** Positive wheel motion moves away. Return a seat selection only at a boundary. */
  scroll(delta, seated, seatAvailable) {
    if (!delta || (seated && delta < 0)) return null;
    const origin = seated ? this.minZoom : this.zoom;
    const next = origin * Math.exp(MathUtils.clamp(delta * 0.002, -3, 3));
    this.zoom = MathUtils.clamp(next, this.minZoom, 5);
    if (seated) return false;
    return next < this.minZoom && seatAvailable ? true : null;
  }

  /**
   * @param dt seconds
   * @param flight FlightModel (pos in world units, heading/pitch/bank rad)
   * @param camera three PerspectiveCamera
   * @param freeLook {active, dx, dy} accumulated drag deltas
   * @param k horizontal mercator scale (world units per true meter)
   */
  update(dt, flight, camera, freeLook, k, groundSignal) {
    // --- Free-look offsets -------------------------------------------------
    const FL = CAMERA.freeLook;
    if (freeLook.active) {
      this._look.yaw -= freeLook.dx * FL.yawRate;
      this._look.pitch = MathUtils.clamp(
        this._look.pitch - freeLook.dy * FL.pitchRate,
        FL.minPitchRad,
        FL.maxPitchRad
      );
      freeLook.dx = 0;
      freeLook.dy = 0;
    } else {
      const l = 1 - Math.exp(-dt / (CAMERA.freeLookSnapbackSec / 4));
      this._look.yaw += (0 - this._look.yaw) * l;
      this._look.pitch += (0 - this._look.pitch) * l;
    }

    // Orbit-pose blend: in fast while held, out with the snapback so the
    // camera swings home together with the decaying look offsets.
    const freeTarget = freeLook.active ? 1 : 0;
    const bl = freeLook.active ? FL.blendLambda : 4 / CAMERA.freeLookSnapbackSec;
    this._freeAmt += (freeTarget - this._freeAmt) * (1 - Math.exp(-bl * dt));

    // Round 17: the envelope comes from the AIRCRAFT (flight.cfg), not the
    // global FLIGHT block — a 95 m/s Skylark must reach full FOV kick and full
    // follow-lengthening at ITS boost, not at the fighter's 750. cameraOffsetScale
    // then sizes the whole rig to the airframe (a 70 m 747 needs 2.8× the standoff
    // a 20 m fighter does). The chase pose is damped, so a mid-flight swap glides
    // to the new standoff instead of cutting. Fighter's scale is 1 ⇒ unchanged.
    const F = flight.cfg ?? FLIGHT;
    const camScale = F.cameraOffsetScale ?? 1;
    const speedFrac = SCENIC_FLIGHTS_ON ? airflow(flight.speed, F.speeds) : Math.min(1, flight.speed / F.speeds.boost);
    const followScale = 1 + (CAMERA.boostOffsetScale - 1) * speedFrac;
    const cinematic = useFlyStore.getState().mapStyle === 'satellite' && satelliteVisualsOn('scale');
    const immersive = cinematic && immersiveOn('camera');
    const reduced = (immersive || flight.dynamics?.active || SCENIC_FLIGHTS_ON) && readReducedMotion();
    const groundCue = cinematic && nearGroundOn('camera')
      ? groundCameraCue(groundSignal, readReducedMotion()) : 0;
    const earth = cinematic && stylizedEarthOn();
    const framed = earth && cinematicFlightOn('camera');
    let back = CAMERA.offset.z * followScale * k * camScale * (earth ? STYLIZED_EARTH.camera.distance : cinematic ? SATELLITE_VISUALS.scale.chaseDistance : 1);
    let up = CAMERA.offset.y * followScale * camScale * (earth ? framed ? STYLIZED_EARTH.camera.height : 1.45 : cinematic ? SATELLITE_VISUALS.scale.chaseHeight : 1);
    this.modelSize=cameraModelSize(flight);
    const hero = cinematicEarthOn();
    const worldView = useFlyStore.getState().chaseFraming !== 'close';
    const framing = worldView ? {...(hero ? CINEMATIC_EARTH.camera : STYLIZED_EARTH.camera), ...WORLD_FRAMING} : hero ? CINEMATIC_EARTH.camera : STYLIZED_EARTH.camera;
    if((framed||worldView)&&this.modelSize){
      const size=this.modelSize;
      const targetWidth=worldView?(size.length>40?WORLD_FRAMING.largeWidth:WORLD_FRAMING.targetWidth):hero?(size.length>40?.26:.23):framing.targetWidth;
      back=fittedChaseDistance(size,camera.aspect,framing.fov,targetWidth,up,k);
    }
    const ops=flight.operations,opsGround=ops?.grounded;
    const runway=ops?.runway && ops?.profile;
    const scenic = SCENIC_FLIGHTS_ON && cinematic && !ops?.profile && !reduced && worldView;
    const changed = this._aircraft !== F;
    this._aircraft = F;
    if (changed) this.previousSpeed = null;
    const accelerating = this.previousSpeed != null && flight.speed > this.previousSpeed;
    const surge = SCENIC_FLIGHTS_ON ? speedResponse(this, flight, dt, scenic && !freeLook.active) : 0;
    // Under power the camera trails slightly. Ease back in as the aircraft
    // sheds speed. Leave precise orbit, runway and close framing to their rigs.
    if (surge) back *= 1 + .055 * surge * (1 - this._freeAmt);
    const final=runway && ops.phase==='approach';
    const groundBlend=final ? MathUtils.clamp(1-(flight.agl-180)/220,0,1) : ops?.profile&&(opsGround||ops.lowSpeed)?Math.max(0,Math.min(1,1-(flight.agl-ops.profile.clearance)/100)):0;
    this._opsBlend=this._initialized?expApproach(this._opsBlend,groundBlend,3,dt):groundBlend;
    if(this._opsBlend>0.001){const len=ops?.profile?.length??20;
      if (runway) {
        const width=this.modelSize?.width ?? len;
        const roll=Math.min(1,flight.speed/ops.profile.rotate);
        const dist=Math.max(17,len*(worldView?1.94:1.52),width*1.08/Math.max(.49,camera.aspect));
        back+=(dist*k-back)*this._opsBlend;
        const eye=dist*(.38-.146*roll)+(final?Math.min(7,Math.max(0,flight.agl-ops.profile.clearance)*.12):0);
        up+=(eye-up)*this._opsBlend;
      } else {
        back+=(Math.max(24,len*1.8)*k-back)*this._opsBlend;up+=(Math.max(6,len*.4)-up)*this._opsBlend;
      }
    }
    // Keep the closest exterior eye behind even the largest aircraft's tail.
    this.minZoom = MathUtils.clamp((this.modelSize?.length ?? F.lengthM ?? 20) * 0.58 * k / back, 0.12, 0.95);
    back *= Math.max(this.minZoom, this.zoom);
    up *= this.zoom;
    const verticalBack = back / k;

    // --- Chase pose: behind + above in the plane's heading frame -----------
    const yaw = flight.heading;
    const elevation = flight.path ?? flight.pitch;
    _anchor.set(
      flight.pos.x - Math.sin(yaw) * back,
      flight.pos.y + up + Math.sin(-elevation) * verticalBack * 0.35,
      flight.pos.z + Math.cos(yaw) * back
    );
    if (flight.path != null) {
      _fwd.set(Math.sin(yaw)*Math.cos(elevation),Math.sin(elevation),-Math.cos(yaw)*Math.cos(elevation));
    } else flight.forward(_fwd);
    const aerobatic = flight.dynamics?.active && !runway;
    if (aerobatic) {
      // Parallel transport the chase up-vector through the two verticals.
      // Reacquire the horizon at a bounded rate when it becomes well defined.
      const above = this._transportUp;
      if (!this._initialized) above.set(0, 1, 0);
      above.addScaledVector(_fwd, -above.dot(_fwd));
      if (above.lengthSq() < 1e-8) above.set(Math.sin(yaw), 0, -Math.cos(yaw));
      above.normalize();
      _level.copy(_yAxis).addScaledVector(_fwd, -_fwd.y);
      const weight = MathUtils.smoothstep(_level.length(), .08, .55);
      if (weight) {
        _level.normalize();
        const angle = Math.atan2(_cross.crossVectors(above, _level).dot(_fwd), above.dot(_level));
        above.applyAxisAngle(_fwd, MathUtils.clamp(angle, -3 * dt, 3 * dt) * weight);
      }
      _anchor.set(flight.pos.x - _fwd.x * back + above.x * up * k,
        flight.pos.y - _fwd.y * verticalBack + above.y * up,
        flight.pos.z - _fwd.z * back + above.z * up * k);
    }
    if (cinematic) _lookTarget.copy(flight.pos).add(metricDirection(_fwd, CAMERA.lookAheadM * (earth ? framed ? framing.lookAhead : .55 : 1), k));
    else _lookTarget.copy(flight.pos).addScaledVector(_fwd, CAMERA.lookAheadM * k);
    if(hero) _lookTarget.y += CINEMATIC_EARTH.camera.liftM * camScale;
    if (this.zoom < 1) _lookTarget.lerp(flight.pos, 1 - this.zoom);

    if(this._opsBlend>0.001){
      const ahead=runway ? verticalBack*1.5 : (ops?.profile?.length??20)*.4;
      _fwd.set(flight.pos.x+Math.sin(yaw)*ahead*k,flight.pos.y,flight.pos.z-Math.cos(yaw)*ahead*k);
      if (runway) _fwd.y+=verticalBack*(final?-.047:.045);
      _lookTarget.lerp(_fwd,this._opsBlend);
    }

    // Aim slightly into a bank without changing the pilot's heading, FOV
    // or input response. Existing camera damping handles the roll-out.
    if (scenic && !flight.manualBank) {
      const lead = MathUtils.clamp((flight.turnRate || 0) * .42, -.066, .066) * back;
      _lookTarget.x += Math.cos(yaw) * lead;
      _lookTarget.z += Math.sin(yaw) * lead;
    }

    // --- Orbit pose: spherical PLANE-RELATIVE offset, damped in offset
    // space so the camera rides the plane rigidly while swinging around it.
    const fa = this._freeAmt;
    const a = flight.heading + this._look.yaw;
    const cp = Math.cos(this._look.pitch);
    const sp = Math.sin(this._look.pitch);
    _orbOffIdeal.set(-Math.sin(a) * back * cp, up + verticalBack * sp, Math.cos(a) * back * cp);

    const snapPose = !this._initialized;
    const l = 1 - Math.exp(-CAMERA.posLambda * (immersive ? 0.85 : 1) * dt);
    if (snapPose) {
      this._chasePos.copy(_anchor);
      this._orbOff.copy(_orbOffIdeal);
      this._initialized = true;
    } else {
      if(framed){
        // Transport most translation with the aircraft. Retain only a bounded
        // 7-metre trailing cue, instead of speed/lambda (50+ metres at cruise).
        _fwd.copy(flight.pos).sub(this._lastFlightPos);
        const retained=Math.min(1,STYLIZED_EARTH.camera.lagMaxM*CAMERA.posLambda/Math.max(1,flight.speed));
        this._chasePos.addScaledVector(_fwd,1-retained);
      }
      this._chasePos.lerp(_anchor, l); // world-space lag (sells speed)
      this._orbOff.lerp(_orbOffIdeal, l); // offset-space (orbits cleanly)
    }
    this._lastFlightPos.copy(flight.pos);

    camera.position.copy(this._chasePos);
    if (fa > 0.001) {
      _orbitPos.copy(flight.pos).add(this._orbOff);
      _orbitLook.set(
        flight.pos.x,
        flight.pos.y + CAMERA.offset.y * FL.orbitAimUpFrac,
        flight.pos.z
      );
      camera.position.lerp(_orbitPos, fa);
      _lookTarget.lerp(_orbitLook, fa);
    }

    // Large airframes need a longer ground standoff, which can put the camera
    // behind the apron hangar roof. Keep the aircraft's sightline unobstructed.
    avoidOperationsHangar(camera.position, flight.pos, ops?.airport);

    // --- Orientation: bank share fades out in orbit (world-up there) -------
    const tilt = Math.sin(flight.bank);
    const lean = SCENIC_FLIGHTS_ON && !ops?.profile ? 30 * DEG :
      CAMERA.bankShare * (cinemaOn() ? .42 : hero ? framing.bankShare : immersive ? 0.7 : 1);
    const bankShare = tilt * lean * (1 - fa) * (reduced ? 0 : 1);
    _up.set(Math.sin(bankShare), Math.cos(bankShare), 0);
    // Rotate the banked up-vector into the heading frame so the tilt is
    // about the view axis, not world X.
    _up.applyAxisAngle(_yAxis, -flight.heading);
    if (aerobatic) {
      _axis.subVectors(_lookTarget, camera.position).normalize();
      _up.copy(this._transportUp).lerp(_yAxis, fa).normalize()
        .applyAxisAngle(_axis, bankShare * MathUtils.smoothstep(Math.cos(elevation), .05, .6));
    }

    _m.lookAt(camera.position, _lookTarget, _up);
    _q.setFromRotationMatrix(_m);
    if (snapPose) {
      this._orientation.copy(_q); // warp/first-frame: no swing-in
    } else {
      const ol = 1 - Math.exp(-CAMERA.lookLambda * dt);
      this._orientation.slerp(_q, ol);
    }
    camera.quaternion.copy(this._orientation);

    // --- Screen shake (round 18) -------------------------------------------
    // Applied AFTER the slerp and in CAMERA-LOCAL space (right-multiply), so
    // the rig's settled pose is still the thing being damped — the shake is a
    // pure post-effect on the final orientation and cannot fight the damping.
    //
    // Two terms, both zero at rest: a SPEED buzz that wires the two dead
    // CAMERA.shakeSpeedFraction/shakeMaxDeg semantics (silent below
    // SHAKE.speedFrac of the AIRCRAFT's own boost — cruise is 180/750 = 0.24,
    // so every harness probe and every normal flight sits at exactly 0), and
    // TRAUMA squared (juice.js accumulator) for discrete hits. When the total
    // amplitude is zero we do not touch the quaternion AT ALL: that is what
    // makes SHAKE.enabled:false — and enabled:true at cruise — byte-identical
    // to the pre-R18 pose verify-chase-cam pins.
    if (SHAKE.enabled && !reduced) {
      this._shakeT += dt;
      const over = (speedFrac - SHAKE.speedFrac) / (1 - SHAKE.speedFrac);
      const s = MathUtils.clamp(over, 0, 1);
      const speedShake = s * s * (3 - 2 * s); // smoothstep — no step at the gate
      const trauma = getTrauma();
      const ampDeg = (SHAKE.maxDeg * speedShake + SHAKE.traumaMaxDeg * trauma * trauma) * (cinemaOn() ? .10 : immersive ? 0.18 : 1);
      if (ampDeg > 1e-4) {
        const t = this._shakeT * (2 * Math.PI * SHAKE.noiseHz);
        const a = ampDeg * DEG;
        _shakeE.set(
          shakeAxis(SHAKE_WAVES[1], t) * a,
          shakeAxis(SHAKE_WAVES[0], t) * a,
          shakeAxis(SHAKE_WAVES[2], t) * a,
          'YXZ'
        );
        camera.quaternion.multiply(_shakeQ.setFromEuler(_shakeE));
      }
    }

    // --- FOV kick with speed ------------------------------------------------
    // Round 19 (E): a PUNCH on top of the damped kick. The kick alone is the
    // whole of R18's speed sensation and it is a slow exponential — by the time
    // it arrives you have stopped noticing you accelerated. The punch is the
    // event: a few degrees thrown in on the ENGAGE EDGE and decayed away in
    // half a second, so hitting boost shoves the world at you and then settles
    // into the steady kick.
    //
    // Zero at every probe speed BY CONSTRUCTION, no pin: `_punchDeg` only ever
    // leaves 0 on a rising boost edge, and a harness that never boosts never
    // creates one. When it is 0 the expression below is `fovTarget + 0`, which
    // is IEEE-identical to the R18 line, so verify-chase-cam / verify-photo /
    // every projection gate measure the numbers they always did. It is also
    // deliberately NOT tier-gated: decision 2's "medium/low byte-identical" is
    // about GPU spend, and camera feel is not spend — a phone that can boost
    // gets the punch.
    const boosting = !!flight.boosting;
    if (SPEED_FEEL.enabled) {
      if (changed || snapPose) this._punchDeg = 0;
      else if (boosting && !this._wasBoosting && (!scenic || accelerating))
        this._punchDeg = SPEED_FEEL.fovPunch.deg;
      this._wasBoosting = boosting;
      if (this._punchDeg > 1e-4) {
        // Exponential decay with a ~decaySec time constant (3τ ≈ the quoted
        // 0.5 s to visually nothing), then a hard zero so the transient can
        // never leave a permanent sub-threshold offset on the FOV.
        this._punchDeg *= Math.exp((-3 * dt) / Math.max(0.05, SPEED_FEEL.fovPunch.decaySec));
        if (this._punchDeg <= 1e-4) this._punchDeg = 0;
      }
    }
    const cruiseFov = (worldView ? framing.fov : earth ? framed ? framing.fov : 60 : immersive ? 62 : cinematic ? SATELLITE_VISUALS.scale.fov : CANVAS.fov) + CAMERA.fovBoost * Math.pow(speedFrac, 1.5) * (reduced ? 0 : immersive ? 0.35 : 1) + groundCue * 0.85 * (1 - this._freeAmt);
    const fovTarget=runway ? MathUtils.lerp(cruiseFov,MathUtils.clamp(51/camera.aspect+21,49,78)+
      (reduced?0:Math.min(1,flight.speed/ops.profile.rotate)*4),this._opsBlend) : cruiseFov;
    this.fov = expApproach(this.fov, fovTarget, CAMERA.fovLambda, dt);
    // The punch rides OUTSIDE the damped state on purpose. Added to the target
    // instead, CAMERA.fovLambda (2 ⇒ τ 0.5 s) would swallow a 0.5 s transient
    // almost entirely — the rig would chase ~1° of a 4° event and the punch
    // would be a rounding error. Applied here it lands whole, and `this.fov`
    // stays the clean damped speed curve every other frame's arithmetic uses.
    const fovOut = this.fov + this._punchDeg * (reduced ? 0 : scenic ? .9 : immersive ? 0.15 : 1) + 1.35 * surge;
    if (Math.abs(camera.fov - fovOut) > 0.05) {
      camera.fov = fovOut;
      camera.updateProjectionMatrix();
    }
  }
}
