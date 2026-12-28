import { flightSettings } from '../flight/settings.js';
import { clamp } from './calc.js';

/**
 * What the hands feel of it on a pad: the big motor for every blow (the lines, the cloth, the slider, a wall, the ground), the small one for all that trembles.
 * As flight/haptics.js does it for the aircraft, with the same setting; nobody's pad shakes on a desk while he plays with the keys.
 */
const EVERY = 0.05, LASTS = 90, AWAY = 12; // s between two effects, ms of each, so that they join; s without the pad
const BLOWS = { out: 0.3, bump: 0.7, hook: 0.9, seat: 0.3 };

export function createFootPad({ foot, hands, share = () => flightSettings().rumble }) {
  let wait = 0, blow = 0;
  return {
    /** Once a picture, after the pilot has moved. */
    update(dt) {
      const { jolt, mode, exit } = foot, cloth = mode === 'open' || mode === 'canopy', door = !!exit && exit.phase !== 'seat'; // door: at that of his aircraft, and in its wake (exit/shake.js)
      for (const e of foot.events) blow = Math.max(blow, BLOWS[e.type] ?? (e.type === 'touch' ? clamp(0.25 + 0.14 * (e.sink ?? 1), 0, 1) : 0));
      blow *= Math.exp(-7 * dt); wait -= dt;
      if (wait > 0 || hands.idle > AWAY) return;
      const k = share(), motor = k ? hands.motor() : null;
      if (!motor) return;
      wait = EVERY;
      const wind = mode === 'fall' || cloth ? 0.16 * clamp((cloth ? foot.canopy.speed : foot.fall.speed) / 50, 0, 1.6) ** 2 : 0;
      const strong = k * clamp(Math.max(blow, cloth ? jolt.strong : door ? exit.strong : 0), 0, 1), weak = k * clamp(wind + (cloth ? jolt.weak : door ? exit.weak : 0), 0, 1);
      if (strong + weak < 0.03) return;
      try { motor.playEffect('dual-rumble', { duration: LASTS, strongMagnitude: strong, weakMagnitude: weak })?.catch(() => {}); } catch { /* the browser may refuse it */ }
    },
  };
}
