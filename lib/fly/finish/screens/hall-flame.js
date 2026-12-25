import { Matrix4 } from 'three';
import { aircraftFacts } from '../aircraft/manifest.js';
import { aeroOf } from '../effects/airframe.js';
import { Fire } from '../effects/fire.js';
import { daylight, hotMetal } from '../effects/light.js';

/** The burner of the aircraft in the hall, for the seconds before the catapult: EFFECTS' flame on the exhibit. */
export class HallFlame {
  /** null for an aircraft without one. */
  static of(id) {
    const { jet, burner, slot } = aeroOf(id);
    const { engines, clearanceM } = aircraftFacts(id);
    return jet && engines.length ? new HallFlame(engines.map((e) => ({ pos: e.pos, radius: jet })), burner, slot, clearanceM) : null;
  }

  constructor(nozzles, burner, slot, clearanceM) {
    this.fire = new Fire(nozzles, burner, slot);
    this.lift = new Matrix4().makeTranslation(0, clearanceM, 0);
    this.at = new Matrix4();
    this.seen = { t: 0, spool: 0, reheat: 0, mach: 0, pos: { y: 0 } }; // what Fire reads of a flight state
  }

  /** `group` carries the stage frame, `hero` is the aircraft that stands in it. */
  update(runtime, group, camera, hero, dt) {
    const { fire, seen, at } = this;
    const { stage } = runtime;
    const e = runtime.cinemaEnvironment;
    at.multiplyMatrices(group.matrixWorld, this.lift);
    seen.t += Math.min(dt, 0.05);
    seen.spool = stage.spool;
    seen.reheat = stage.reheat;
    seen.pos.y = camera.position.y;
    const lit = fire.update(seen, at, daylight(runtime.sky), e?.night ?? 0, e?.exposure ?? 1);
    if (!hero) return;
    hotMetal(hero.u.uHeat.value, 0.4 * stage.spool + 0.6 * fire.level);
    hero.setFire(lit, at, camera);
  }

  hide() { this.fire.flame.visible = this.fire.haze.visible = false; }
}
