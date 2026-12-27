import { mercatorScale } from '../../coords.js';
import { createAirMass } from './air-mass.js';
import { Judge } from './contact.js';
import { createGround } from './ground.js';
import { createLookout } from './lookout.js';
import { Referee } from './referee.js';

/**
 * The world an aircraft flies in: the air round it, the ground below it and the referee of its runway operations.
 * flight.world for the core's adapter (before, step and after its 120 Hz steps), operations.referee for FlightOperations.
 */
export function createWorld({ runtime, flight, operations, engine }) {
  const air = createAirMass({ runtime, engine });
  const ground = createGround({ runtime, engine, operations });
  const referee = new Referee({ runtime, ops: operations });
  const judge = new Judge({ runtime, ground, heightAt: ground.heightAt });
  const lookout = createLookout({ runtime, heightAt: (x, z) => { const h = ground.heightAt(x, z); return h == null ? h : h + judge.canopy.topAt(x, z); } });
  const NEAR = 260; // m above the ground from which the wheels want to know it exactly
  let epoch = null;
  let tick = 0;

  const world = {
    air, ground, referee, lookout,
    guided: false, // on a discovery route: a sailplane is carried along it (adapter.js soar)
    /** The pose was written by somebody else: a warp, a start, a respawn. */
    moved(f, core) {
      ground.forget();
      air.reset();
      lookout.reset();
      judge.take();
      judge.graze.reset();
      if (operations.grounded) ground.update(f, core, 0);
      referee.was.touching = operations.grounded;
    },
    /** The end of a rewind: the aircraft goes on from a moment in the flight state. The air starts without a gust. */
    resumed(f, core, s) {
      ground.forget();
      air.reset();
      lookout.reset();
      judge.take();
      judge.graze.reset();
      judge.wear = 0; // nor has it touched anything yet
      referee.resumed(f, s);
    },
    /** Moves the ship at sea by dt, back in a recording. */
    sail(dt) { runtime.deck?.update(runtime.deck.t + dt); },
    before(dt, f, core) {
      if (epoch !== core) {
        core.wheels.ground = ground;
        epoch = core;
      }
      tick++;
      world.sail(dt);
      const over = f.pos.y - f.groundElev;
      // A question to the terrain is most of what all this costs: high above it the plane of a moment ago will do.
      if (over < NEAR || core.gear > 0) {
        if (!ground.known || core.gear > 0 || over < 60 || tick % 4 === 0) ground.update(f, core, dt);
      } else ground.forget();
      core.agl = ground.known ? f.pos.y - ground.h : over;
      referee.site.height = core.agl - core.wheels.clearance;
      air.calm = runtime.run?.state === 'running' && runtime.run.weather !== true;
      world.guided = !!(runtime.scenicRun || runtime.adventures?.controller.progress.active);
      air.frame(dt, f, core, Math.max(0, core.agl), tick);
    },
    step(core, dt) {
      air.step(core, dt);
      if (ground.vy) ground.h += ground.vy * dt; // a deck, a wave
    },
    after(dt, f, cmd) {
      const { core, crew } = f.dynamics;
      lookout.frame(dt, f, core, referee.site, crew, mercatorScale(f.latDeg), tick);
      const { ride } = air;
      if (ride.hit) {
        if (ride.share > 0.15) runtime.finishFlight?.event?.({ type: 'bump', force: ride.hit.force * Math.min(1, ride.share), up: ride.hit.up });
        ride.hit = null;
      }
      if (ground.known) referee.after(dt, f, cmd, ground);
      runtime.landing?.after(dt, f); // high above the ground as well, where nobody asks for it
      if (!ground.known) return;
      judge.after(dt, f, core, mercatorScale(f.latDeg));
      const { board } = core;
      if (board?.told) {
        const way = referee.site.runway ?? {};
        runtime.finishFlight?.event?.({ type: board.told, wire: board.wire, lateral: way.lateral, speed: board.rolls(core) });
        board.told = null;
      }
    },
    /** For the scene's crash check: the contact that ended the flight, and whether a contact it found itself is one. */
    takeHit: () => judge.take(),
    gentle: (hit, f, sweep, dt) => judge.gentle(hit, f, f.dynamics.core, mercatorScale(f.latDeg), sweep, dt),
  };
  flight.world = world;
  operations.referee = referee;
  runtime.airMass = air;
  world.dispose = () => {
    delete flight.world;
    operations.referee = null;
    delete runtime.airMass;
  };
  return world;
}
