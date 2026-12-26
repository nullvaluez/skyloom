import { picture } from '../image/skylight.js';
import { Birds } from './birds.js';
import { Bits } from './bits.js';
import { updateLampAir } from './lamps.js';
import { Landings } from './landings.js';
import { daylight, updateWorldLight } from './light.js';
import { Marks } from './marks.js';
import { FILM, ICE, PLAYER_ROWS, PlayerFx } from './player-fx.js';
import { Rehearsal } from './rehearsal.js';
import { Ropes } from './ropes.js';
import { shows } from './seen.js';
import { Spray } from './spray.js';
import { RINGS, TrafficTrails } from './trails.js';
import { Wash } from './wash.js';

const TRAILS = 72; // ice trails of the traffic at a time

/** Everything aircraft do to the air of one scene: the player's own, the trails overhead, and the one buffer they share. */
export class SceneFx {
  /** earth: EARTH_UNIFORMS of the terrain (its water lies there), left out where there is none */
  constructor(earth = {}) {
    this.ropes = new Ropes([...PLAYER_ROWS, ...Array.from({ length: TRAILS }, () => RINGS).flat()], 2 * FILM, ICE);
    this.traffic = new TrafficTrails(this.ropes, PLAYER_ROWS.length, TRAILS);
    this.spray = new Spray();
    this.wash = new Wash(earth);
    this.bits = new Bits();
    this.marks = new Marks();
    this.birds = new Birds();
    this.landings = new Landings(this.spray);
    this.player = null;
    this.rehearsal = new Rehearsal();
    this.rehearsal.call([...this.airborne, ...this.grounded]);
  }
  /** Everything has been drawn once: nothing of it is new to the graphics card when it is needed. */
  get rehearsed() { return this.player?.marched === true && this.rehearsal.waiting.size === 0; }
  /** What is drawn in the air, sharp and after everything else; and what lies on the ground, in the world's own pass. */
  get airborne() { return [...this.ropes.objects, this.spray.mesh, this.bits.mesh, this.birds.mesh]; }
  get grounded() { return [this.wash.mesh, this.marks.mesh]; }

  /** The player sits in another aircraft: its id and nozzle exits, or null for none. Returns what has to be drawn for it. */
  board(id, engines) {
    // The new one first: programs live as long as somebody uses them.
    const before = this.player;
    this.player = id ? new PlayerFx(id, engines, this) : null;
    if (before) {
      this.rehearsal.dismiss(before.objects);
      before.dispose();
    }
    const own = this.player?.objects ?? [];
    this.rehearsal.call(own);
    if (this.player && !before) this.rehearsal.dress(this);
    return own;
  }

  /**
   * s: runtime.flightState; matrix: the drawn aircraft, body metres to the scene, or null while there is none; camera;
   * wall: s, the clock the traffic goes by; gain: exposure of the buffer drawn into; px: pixels a scene unit at distance 1.
   */
  update({ s, runtime, matrix, eye, wall, gain, px, night = 0 }) {
    const { ropes, player } = this;
    ropes.begin(s.t, wall);
    ropes.near(eye.x, eye.z);
    if (matrix) player?.update({ s, runtime, matrix, gain, night });
    else player?.hide();
    this.traffic.update(runtime, s.k);
    if (s.mode !== 'replay' && s.mode !== 'rewind') {
      if (matrix && shows('birds')) this.birds.watch(s, runtime, ropes.time, night);
      if (shows('landings')) this.landings.update(runtime.traffic?.items ?? [], ropes.time, wall, runtime.sky.wetness ?? 0);
    }
    updateWorldLight(ropes.u, runtime.sky, gain);
    updateLampAir(daylight(runtime.sky), runtime.sky.air, picture.exposure);
    ropes.end(px);
    const late = (shows('crash') && player?.crash.late(s, ropes.time, performance.now() / 1000, runtime.sky.light.sunDir)) || 0;
    this.spray.end(ropes.time + late, px, gain, s.wind, ropes.u);
    this.bits.end(ropes.time + late, px, gain, s.wind, ropes.u);
    this.marks.end(ropes.time, s.k, px, ropes.u.uSunDir.value);
    this.birds.end(ropes.time, px, ropes.u);
    this.wash.end(ropes.time, s.k, player?.aero.span ?? 14, night);
    this.rehearsal.stage();
  }

  /** Somewhere else: what lay in the air of the old place is gone. */
  clear() {
    for (const o of [this.ropes, this.spray, this.wash, this.bits, this.marks, this.birds, this.landings, this.traffic]) o.clear();
    if (this.player) {
      this.player.now = null;
      this.player.forget();
    }
  }
  dispose() {
    this.board(null);
    for (const o of [this.ropes, this.spray, this.wash, this.bits, this.marks, this.birds]) o.dispose();
  }
}
