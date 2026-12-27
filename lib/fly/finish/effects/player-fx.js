import { Matrix4, Quaternion, Vector3 } from 'three';
import { projectModelMatrix } from '../../render-scale.js';
import { FINISH_LANDING_ON } from '../../finish-line.js';
import { contrailForms, createAir, dryness, setAir } from './air.js';
import { aeroOf } from './airframe.js';
import { Crash } from './crash.js';
import { createLevels, updateLevels } from './levels.js';
import { atmosphere, smooth } from '../flight/core.js';
import { createFlightState } from '../flight/state.js';
import { daylight, updateAirLight } from './light.js';
import { Fire } from './fire.js';
import { Front } from './front.js';
import { grabDepth, grabPicture, screenRect } from './grab.js';
import { Murk } from './murk.js';
import { KIND } from './ropes.js';
import { GROUND, Spray } from './spray.js';
import { Rime } from './rime.js';
import { shows } from './seen.js';
import { Skim } from './skim.js';
import { Static } from './static.js';
import { Stubs } from './stubs.js';
import { Tatters } from './tatters.js';
import { Touch } from './touch.js';
import { FAR_POINT, highAir, lies, POINT } from './trails.js';
import { RUNS, Vapor } from './vapor.js';

const inverse = new Quaternion();
const flow = new Vector3();
const point = new Vector3();
const place = new Matrix4();
const one = new Vector3(1, 1, 1);
const wake = { kind: KIND.thread, seed: 0, life: 1, span: 0, wx: 0, wz: 0, spacing: 7, bank: 0 };
/** Rows of the shared buffer the player's aircraft needs: threads of the flight and of its film (nine seconds of them, so a rewind finds them all again), its soot, the smoke of its show, its ice. */
export const PLAYER_ROWS = [256, 256, 256, 256, 256, 256, 256, 256, 64, 900, 104, 110];
export const FILM = 4; // threads of the pilot, and as many of his film
const SOOT = 8;
export const SHOW = 9;
export const ICE = 10;
const SHOW_LIFE = 70; // s

/** Everything one aircraft does to the air near it. Knows the flight only through runtime.flightState. */
export class PlayerFx {
  /** engines: [[x, y, z]] nozzle exits in body metres; the others: what a whole scene shares (scene-fx.js), the first rows of its ropes are ours */
  constructor(id, engines, { ropes, spray, wash, bits, marks, birds }) {
    this.aero = aeroOf(id);
    this.ropes = ropes;
    this.spray = spray;
    this.wash = wash;
    this.levels = this.liveLevels = createLevels();
    this.film = false;
    this.now = null; // the moment drawn last, on the clock of the flight
    this.air = createAir();
    this.calm = null; // the wind without its gusts,
    this.slow = new Vector3(); // and as it was when our own ice began to lie
    this.vapor = new Vapor(this.aero);
    this.fire = this.aero.jet && engines.length ? new Fire(engines.map((pos) => ({ pos, radius: this.aero.jet })), this.aero.burner, this.aero.slot) : null;
    this.lit = 0; // the burner's light on the tail
    this.stubs = this.aero.stubs ? new Stubs(this.aero.stubs.flatMap(([x, y, z]) => [[-x, y, z], [x, y, z]])) : null;
    this.ready = false; // before() has run for the picture now drawn
    this.marched = false; // the march has been drawn once
    this.lo = [0, 0, 0];
    this.hi = [0, 0, 0];
    this.rect = [0, 0, 1, 1];
    this.close = [0, 0, 1, 1];
    this.ran = 0;
    // Where threads begin: the wing tips, and where the strake vortices have run out of the cloud on the wing.
    const { tip, core } = this.aero;
    this.starts = [-1, 1].flatMap((side) => [
      { level: 'tip', x: side * tip[0], y: tip[1], z: tip[2] },
      ...(core ? [{ level: 'core', x: side * (core[3] + 0.05 * (core[3] - core[0])), y: core[1], z: core[4] + 5 }] : []),
    ]);
    // Exhaust leaves in the middle of the engines, half of them on each side.
    const n = Math.max(1, engines.length);
    this.exhaust = engines.length ? [engines.reduce((v, e) => v + e[1], 0) / n, Math.max(...engines.map((e) => e[2]))] : null;
    this.span = Math.floor(this.aero.span) + Math.min(0.98, (2 * engines.reduce((v, e) => v + Math.abs(e[0]), 0)) / n / this.aero.span);
    this.loose = [spray, bits]; // what flies about and is thrown again when a film is wound
    this.lasting = [marks, birds]; // what the film finds again where the flight has left it
    this.touch = new Touch(this.aero, this.aero.jet ? engines : [], { spray, bits, marks });
    this.tatters = new Tatters(this.aero, spray);
    this.skim = new Skim(this.aero, { spray, bits });
    this.rime = new Rime(this.aero, bits);
    this.static = new Static(this.aero, bits);
    this.crash = new Crash(this.aero, { spray, bits });
    this.murk = new Murk();
    this.front = new Front();
    this.objects = [this.murk.mesh, this.front.mesh, this.vapor.mesh, ...(this.fire ? [this.fire.haze, this.fire.flame] : []), ...(this.stubs ? [this.stubs.mesh] : [])];
    for (const o of [this.vapor.mesh, this.fire?.haze, this.fire?.flame]) if (o) o.onBeforeRender = (renderer, scene, camera) => this.before(renderer, camera);
  }

  /** The targets of the volumes and the program of the march (rehearsal.js), behind the curtain. */
  rehearse(renderer, camera) {
    const tiny = [0, 0, 4, 4];
    grabDepth(renderer, tiny);
    grabPicture(renderer, tiny);
    if (!this.vapor.ready(renderer, camera)) return;
    this.vapor.march(renderer, camera, tiny, true);
    this.marched = true;
  }

  /** Once a frame, with the finished picture bound and nothing drawn on it yet: what the volumes need of it. A stage of IMAGE's frame asks (mounts.jsx); without IMAGE the first of them that is drawn. */
  before(renderer, camera) {
    if (this.ready) return;
    this.ready = true;
    if (!this.marched) this.rehearse(renderer, camera);
    const { vapor, fire, lo, hi } = this;
    const hot = !!fire && (fire.haze.visible || fire.flame.visible);
    if (!vapor.mesh.visible && !hot) return;
    // Depth is copied once for all of them, so the rectangle holds every one.
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(vapor.mesh.visible ? vapor.lo[i] : Infinity, hot ? fire.lo[i] : Infinity);
      hi[i] = Math.max(vapor.mesh.visible ? vapor.hi[i] : -Infinity, hot ? fire.hi[i] : -Infinity);
    }
    const rect = screenRect(renderer, lo, hi, vapor.mesh.matrixWorld, camera, this.rect);
    if (!rect) return;
    grabDepth(renderer, rect);
    if (hot) fire.before(renderer, camera);
    // Not before its program has linked: the rehearsal shows the mesh earlier.
    if (vapor.mesh.visible && this.marched && screenRect(renderer, vapor.lo, vapor.hi, vapor.mesh.matrixWorld, camera, this.close)) vapor.march(renderer, camera, this.close);
  }

  /** matrix: the drawn aircraft, body metres to the scene, absolute; gain: exposure of the buffer drawn into. After ropes.begin(s.t). */
  update({ s, runtime, matrix, gain, night = 0 }) {
    const film = s.mode === 'replay';
    if (this.now == null) this.fire?.jump(s); // it was out of sight: a burner that is lit does not light again
    // The clock is the flight's. It stands in a pause, runs slowly or back in a film, and jumps when somebody winds it.
    const step = this.now == null ? 0 : s.t - this.now;
    // The flight goes on from where it was wound back to.
    if (this.back && s.mode !== 'rewind' && !film) for (const o of [...this.loose, ...this.lasting]) o.forget(s.t);
    this.back = s.mode === 'rewind';
    if (step < -0.7 || step > 0.35 || film !== this.film) this.jump(s, runtime, film);
    else this.move(s, runtime, s.events.some((e) => e.type === 'sonic-up'), step);
    this.now = s.t;
    this.ready = false;
    updateAirLight(s, runtime.sky, gain);
    this.vapor.mesh.matrix.copy(matrix);
    this.vapor.update(this.levels, flow, this.ran, s.tas);
    const day = daylight(runtime.sky);
    this.lit = this.fire?.update(s, matrix, day, night, gain) ?? 0;
    this.stubs?.update(s, matrix, day, gain, step);
    this.front.update(s, shows('front') ? this.below : null, -this.aero.body[2], this.ropes.u);
    if (shows('murk')) this.murk.update(matrix, this.fire && this.exhaust, s.reheat, runtime.aircraftFx?.flashes, night, gain);
    if (!film && s.mode !== 'rewind') {
      if (shows('rime')) this.rime.step(s, runtime.sky.air, matrix, this.ropes.time, step);
      if (shows('static')) this.static.step(s, runtime.sky, matrix, this.ropes.time, step);
    }
    if (s.mode === 'rewind') this.rest();
    else this.trail(s, matrix, runtime.weather?.wx);
    // What the pilot left behind before the film waits for him unseen, and the film's own threads end with it.
    const other = film ? 0 : FILM;
    this.ropes.hide(other, other + FILM);
    for (let i = 0; i < FILM; i++) this.ropes.leave(other + i);
  }

  /** The air and the levels one step on (or back). */
  move(s, runtime, sonic, step) {
    const { sky, weather, geo } = runtime;
    // Without a report the sky knows its clouds but not the desert under them.
    const dry = (this.dry = dryness(geo?.y ?? 40, geo?.x ?? -74));
    this.wet = sky.wetness ?? 0;
    this.sky = sky;
    this.runtime = runtime;
    setAir(this.air, s.pos.y, sky.air.tempC, sky.air.inCloud + (1 - sky.air.inCloud) * sky.air.humid * (weather?.wx?.found ? 1 : dry));
    if (step !== 0) updateLevels(this.levels, s, this.aero, this.air, step, sonic);
    // Under the deck of a ship lies water, but nothing of it flies up.
    this.below = this.touch.surface(s, this.ropes.time, this.film || this.again) === 'deck' ? null : Spray.ground(s, runtime, dry);
    // The eye cannot follow 200 m/s past a wing: the grain runs aft at a tenth of it.
    this.ran = (this.ran + RUNS + step * Math.min(30, 6 + 0.1 * s.tas)) % RUNS;
    if (s.tas > 5) flow.copy(s.airVel).multiplyScalar(-1 / s.airVel.length()).applyQuaternion(inverse.copy(s.q).invert());
    else flow.set(0, 0, 1);
  }

  /** What it touched and dragged along has nothing to do with where it is now. */
  forget() { for (const o of [this.touch, this.tatters, this.skim]) o.clear(); }

  /** A film begins, ends or is wound: fly the last moments again unseen, so that the air looks as it did then. */
  jump(s, runtime, film) {
    this.levels = film ? (this.filmLevels ??= createLevels()) : this.liveLevels;
    this.fire?.jump(s);
    const back = !film && this.film; // home from the film: the pilot's own air has only waited
    this.film = film;
    const recording = runtime.finishFlight?.recording;
    if (back || !recording) { this.move(s, runtime, false, 0); return; }
    const then = (this.then ??= createFlightState());
    then.k = s.k;
    then.wind.copy(s.wind);
    then.wheels.forEach((w, i) => Object.assign(w.body, s.wheels[i].body)); // the recording leaves out what never changes
    let last = Math.max(recording.t0, s.t - 3.6);
    Object.assign(this.levels, createLevels());
    for (const o of this.loose) o.clear();
    this.forget();
    this.again = true;
    // As far back as dust hangs in the air, and finely where threads still do. A contact is told every frame: one a step is enough.
    for (;;) {
      const t = last + (s.t - last > 1.25 ? 1 / 8 : 1 / 30);
      if (t >= s.t) break;
      recording.read(t, then);
      then.airVel.subVectors(then.vel, then.wind);
      const at = atmosphere(then.pos.y);
      then.rho = at.rho; then.mach = then.tas / at.a; then.qbar = 0.5 * at.rho * then.tas * then.tas;
      then.events = recording.marks.filter((e) => e.t > last && e.t <= t && (e.type !== 'touch' || e.t > t - 1 / 40));
      this.ropes.begin(t);
      this.move(then, runtime, then.events.some((e) => e.type === 'sonic-up'), t - last);
      this.trail(then, projectModelMatrix(place.compose(then.pos, then.q, one), then.k), null, true);
      last = t;
    }
    this.again = false;
    this.ropes.begin(s.t);
    this.move(s, runtime, false, Math.max(0, s.t - last));
  }

  /** Threads off the tips and the strakes, ice and smoke of the engines, from where they are now. wx: weather; again: the moments before a cut are flown once more. */
  trail(s, matrix, wx, again = false) {
    const { ropes, levels: L, air, aero } = this;
    const v = s.airVel.length();
    wake.wx = s.wind.x * s.k; wake.wz = s.wind.z * s.k;
    const n = Math.hypot(s.vel.x * s.k, s.vel.y, s.vel.z * s.k) || 1;
    const emit = (row, x, y, z, strength) => {
      point.set(x, y, z).applyMatrix4(matrix);
      ropes.feed(row, point.x, point.y, point.z, (s.vel.x * s.k) / n, s.vel.y / n, (s.vel.z * s.k) / n, v > 20 && strength > 0.02 ? strength : 0, s.k, wake);
    };
    wake.kind = KIND.thread;
    wake.life = 0.6 + 0.6 * smooth(0.35, 0.85, air.rh);
    wake.spacing = Math.max(5, v * 0.035);
    this.starts.forEach((q, i) => {
      const thread = q.level === 'tip' ? L.tip : 0.6 * smooth(0.5, 5, L.core) * (1 - smooth(0.15, 0.7, L.burst));
      wake.seed = 0.13 + 0.21 * i;
      // A vortex leaves with the air, so behind the wing it stands above the axis of the body.
      emit((this.film ? FILM : 0) + i, q.x, q.y + (q.level === 'core' ? 0.35 * flow.y * (q.z - aero.core[2]) : 0), q.z, thread);
    });
    this.spray.tear(s, aero, ropes.time, this.below, FINISH_LANDING_ON && this.runtime.airfields ? (x, z) => this.runtime.airfields.toPaving(x, z) > 40 : null); // no sand off a runway in the desert, its shoulder and its mown strip
    if (shows('touch')) this.touch.step(s, matrix, ropes.time, { dry: this.dry, wet: this.wet, film: this.film || again, tempC: this.sky.air.tempC, ship: this.runtime.deck?.vel });
    if (shows('tatters')) this.tatters.step(s, matrix, ropes.time, this.sky);
    if (shows('skim')) this.skim.step(s, this.runtime, ropes.time);
    this.wash.lay(s, ropes.time, this.below === GROUND.water ? Math.max(this.spray.blow, this.touch.wade) : 0);
    // The film shows the ice and the smoke the flight has left; it adds none.
    if (this.film) return;
    if (this.calm) this.calm.lerp(s.wind, 1 - Math.exp(-s.dt / 20)); else this.calm = s.wind.clone();
    wake.kind = KIND.show;
    wake.seed = 0.27;
    wake.span = 0;
    wake.life = SHOW_LIFE;
    wake.spacing = Math.max(6, (v * SHOW_LIFE) / 860); // the row holds all of it at any speed
    emit(SHOW, 0, ...(this.exhaust ?? [-0.3 * aero.body[1], 0.35 * aero.body[2]]), this.runtime.smoke?.on ? 1 : 0);
    ropes.tear(SHOW, s.pos.x, s.pos.y, s.pos.z, s.vel.x * s.k, s.vel.y, s.vel.z * s.k, s.k, 0.6 * aero.span + 3, ropes.time - 4);
    if (!this.exhaust) return;
    const running = smooth(0.08, 0.4, s.spool) * smooth(55, 115, v);
    const ice = s.pos.y > 5000 ? contrailForms(highAir(s.pos.y, wx)) * running : 0;
    wake.span = this.span;
    wake.life = this.lasts || lies(s.pos.x, s.pos.y, s.pos.z); // lasts: on review pages
    // How the wings hang: its two threads begin where the engines are, and the pair sinks away from under the wings.
    const low = point.set(1, 0, 0).applyQuaternion(s.q).y;
    wake.bank = Math.atan2(-low, point.set(0, 1, 0).applyQuaternion(s.q).y);
    wake.seed = 0.61;
    // One wind for all of a trail, without the gusts and the wakes in it: each point drifts with its own for a quarter of an hour.
    if (ropes.slots[ICE].gap) this.slow.copy(this.calm);
    wake.wx = this.slow.x * s.k; wake.wz = this.slow.z * s.k;
    for (let old = 0; old < 2; old++) {
      wake.kind = old ? KIND.old : KIND.ice;
      wake.spacing = v * (old ? FAR_POINT : POINT);
      emit(ICE + old, 0, ...this.exhaust, ice);
    }
    wake.wx = s.wind.x * s.k; wake.wz = s.wind.z * s.k;
    wake.kind = KIND.soot;
    wake.life = 7;
    wake.spacing = Math.max(8, v * 0.12);
    emit(SOOT, 0, ...this.exhaust, aero.soot * running * (1 - 0.8 * s.reheat) * (1 - ice));
  }

  /** The aircraft is shown at an earlier moment: its trails end there, and nothing goes on from their old ends. */
  rest() { for (let i = 0; i < PLAYER_ROWS.length; i++) this.ropes.leave(i); }

  /** While the title or a parked airliner stands in for the aircraft. */
  hide() {
    this.now = null;
    for (const o of this.objects) o.visible = false;
    this.rest();
  }
  dispose() {
    this.vapor.dispose();
    this.murk.dispose();
    this.front.dispose();
    this.static.dispose();
    this.fire?.dispose();
    this.stubs?.dispose();
    for (let i = 0; i < PLAYER_ROWS.length; i++) this.ropes.wipe(i);
  }
}
