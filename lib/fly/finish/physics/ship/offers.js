import { SLOPE } from '../deck.js';

const NEAR = 9000; // m from the ship the way in is offered
const OUT = 2600; // m before the ramp it begins
const SHOWN = 14; // s that sentence stands
const AGAIN = 75; // s until it comes back

/**
 * What the ship offers somebody with a hook, one sentence at a time, on Enter: the way in onto her deck, and from the
 * wire to a catapult, where full power is the sign to fire. board(n) stands the aircraft on catapult n; free(): nothing lies over the flight.
 */
export function createOffers({ runtime, flight, board, free }) {
  let offer = null; // { id, go }
  let clock = 0;
  let next = 4;
  let ends = 0;
  let stands = 0;
  let down = false; // the button of the gamepad
  const drop = () => { if (offer) runtime.prompts?.drop('ship'); offer = null; };
  function say(id, key, pad, text, sec, go) {
    if (offer?.id === id && clock < ends - 1) return;
    offer = { id, go };
    ends = clock + sec;
    runtime.prompts.push({ id: 'ship', key, pad, text, priority: 5, ttlMs: sec * 1000 });
  }
  /** On the slope behind her, slow: from there hands off it takes a wire. */
  function wayIn() {
    const { deck, operations } = runtime, { core, crew } = flight.dynamics, { strip, aim, height } = deck.plan, { x: sin, z: minus } = deck.ahead;
    const x = strip.x + Math.sin(strip.turn) * OUT, z = strip.z + Math.cos(strip.turn) * OUT;
    if (operations.phase !== 'airborne') operations.warp(flight);
    flight.pos.set(deck.pos.x + (-x * minus - z * sin) * deck.k, height + (OUT + aim) * Math.tan((SLOPE * Math.PI) / 180) + core.wheels.clearance, deck.pos.z + (x * sin - z * minus) * deck.k);
    Object.assign(flight, { heading: deck.heading - strip.turn, pitch: 0, bank: 0, turnRate: 0, pitchRate: 0, speed: crew.gear.approach * 1.3, groundElev: 0, agl: flight.pos.y, _trimT: 0 });
    flight.resetRoll?.();
    flight.dynamics.reset();
    runtime.crashSys?.disarm();
    runtime.autopilot?.disengage();
    runtime.chaseRig?.snap();
    runtime.input.speedPreset = 'slow';
  }

  return {
    /** Before GAME reads the keys: Enter is hers while her sentence stands. */
    hand() {
      const { input } = runtime, p = input.padIndex == null ? null : navigator.getGamepads?.()[input.padIndex], pressed = !!p?.buttons[0]?.pressed;
      const hit = offer?.go && clock < ends && (input.consumePress('enter') || (pressed && !down));
      down = pressed;
      if (!hit) return;
      const { go } = offer;
      drop();
      next = clock + AGAIN;
      go();
    },
    update(dt, deck, metres) {
      clock += dt;
      const core = flight.dynamics?.core, held = core?.board;
      if (runtime.worldLoading) next = clock + 3; // whoever has just arrived is asked
      if (!held || !runtime.prompts || runtime.worldLoading || !free() || (runtime.replay && runtime.replay.state !== 'off') || runtime.run?.state === 'finished') { drop(); return; } // GAME's result says what comes next
      if (held.deck && core.wheels.touching) {
        next = clock + AGAIN; // whoever has just left her is left alone for a while
        stands = core.wheels.rolls < 1 && !held.shot ? stands + dt : 0;
        if (stands < 1.4) drop();
        else if (deck.catapult(core, held, core.wheels)) say('shot', '3', 'RT', 'Full power, and she throws you off the bow', 40);
        else say('catapult', 'Enter', 'A', 'On to the catapult', 40, () => board(0));
        return;
      }
      stands = 0;
      if (offer && (offer.id !== 'in' || clock > ends)) drop();
      if (held.passed) next = Math.min(next, clock + 9); // but past the wires it is once more round
      const busy = runtime.scenicRun || ['armed', 'running', 'finished'].includes(runtime.run?.state);
      if (metres < NEAR && clock > next && !busy && !runtime.flightState?.deck.near) { next = clock + AGAIN; say('in', 'Enter', 'A', 'Land on the carrier', SHOWN, wayIn); }
    },
    again: wayIn,
    dispose: drop,
  };
}
