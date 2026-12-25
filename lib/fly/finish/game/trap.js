import { clamp } from '../flight/core.js';
import { CARRIER } from '../physics/deck.js';
import { LANDING, figures, medalOf, nextOf } from './landing.js';

/**
 * A landing on the aircraft carrier, worth a medal like every other: which wire, how far beside the middle of the strip,
 * how hard. Nobody has to ask for it, and it is told once she has stopped the aircraft. PHYSICS flies it (physics/deck.js).
 */
export const TRAP = Object.freeze({
  id: 'carrier',
  name: 'Carrier landing',
  wire: [0, 60, 85, 100, 80], // the lens leads to the third
  cross: [0.8, 9], // m: full marks, and none
  sink: [3, 6.5], // m/s: nobody flares over a ship
  bolter: 20, // points for every time past the wires before
  own: 1.5, // s with a hand on the stick on the way in; without it she has landed him, and that is silver at best
  standSec: 1,
  leadSec: 12, // before the wire: where the replay of it begins
});
const share = (v, [full, none]) => clamp((none - v) / (none - full), 0, 1);
const SILVER = LANDING.medals.find(([m]) => m === 'gold')[1] - 1;
export function judgeTrap({ wire, crossM, sink, bolters = 0, own = true }) {
  const points = [TRAP.wire[wire] ?? 0, 100 * share(Math.abs(crossM), TRAP.cross), 100 * share(sink, TRAP.sink)].map(Math.round);
  return { points, score: Math.min(own ? 300 : SILVER, Math.max(0, points[0] + points[1] + points[2] - TRAP.bolter * bolters)) };
}

/** What is struck on its medal: the deck from above, bow up, and on the strip the way to the wire that held. As a line of course.js: [line, from, to]. */
export function deckLine(wire) {
  const { outline, strip, wires } = CARRIER;
  const at = (d) => [strip.x - d * Math.sin(strip.turn), strip.z - d * Math.cos(strip.turn)];
  const way = [at(0), ...outline, at(0), at(wires[wire - 1])];
  return [{ points: way.flatMap(([x, z]) => [x, 0, z]), count: way.length }, 0, way.length - 1];
}

/**
 * Watches for one. step(s: the flight state, hand: the pilot's is on the stick, core, dt) returns
 * { wire, crossM, alongM, sink, windKt, score, medal, next, facts, own, t } once she has stopped it.
 */
export function createTraps() {
  let falls = 0; // m/s towards the deck, until the wheels meet it
  let bolters = 0;
  let flown = 0; // s with a hand on the stick, of the last ones
  let last = null;
  return {
    step(s, hand, { vel, wheels, board }, dt) {
      flown = clamp(flown + (hand ? dt : -dt / 12), 0, 4);
      if (!wheels.touching && board.deck && !last) falls = board.deck.vel.y - vel.y;
      for (const e of s.events) {
        if (e.type === 'bolter') bolters++;
        else if (e.type === 'trap') last = { wire: e.wire, crossM: e.lateral ?? 0, sink: Math.max(0, falls), bolters, own: flown > TRAP.own, t: s.t, sec: 0 };
        else if (e.type === 'shot' || e.type === 'rewind') { last = null; bolters = 0; }
      }
      if (!last || !board.done || !board.deck || (last.sec += dt) < TRAP.standSec) return null;
      const { score } = judgeTrap(last);
      const [hard, beside] = figures({ ...last, alongM: 0 });
      const out = { ...last, alongM: last.wire, windKt: 0, score, medal: medalOf(score), next: nextOf(score), facts: [{ label: 'Wire', value: String(last.wire), unit: 'of 4' }, beside, hard] };
      last = null;
      bolters = 0;
      return out;
    },
  };
}
