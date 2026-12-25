import { smooth } from './core.js';
import { flightSettings } from './settings.js';
import { onSoftGround, rollSpeed } from './state.js';

const EVERY = 0.05; // s between two effects; each lasts a little longer, so that they join
const AWAY = 12; // s without the pad before it stops shaking the desk

/** Rumble from the loads of the moment: the big motor for the airframe, the small one for the air. */
export function createRumble(input) {
  let wait = 0;
  let idle = Infinity;
  let blow = 0;
  return {
    update(s, dt) {
      idle = input.padActive || input.padRoll || input.padPower || input.padBrake ? 0 : idle + dt;
      for (const e of s.events) {
        const { sink = 1, force = 0.4 } = e;
        const hit = { impact: 1, touchdown: 0.35 + 0.3 * sink, bounce: 0.2 + 0.25 * sink, 'nose-down': 0.15 + 0.2 * sink, tyre: 0.9, scrape: 0.4 + 0.5 * force, splash: 0.8, trap: 1, shot: 1, bolter: 0.6, wake: 0.25 + 0.5 * force, bump: 0.12 + 0.4 * force, 'sonic-up': 0.7, 'burner-on': 0.45, touch: 0.2 + 0.6 * force, whoosh: 0.25, ring: 0.2 }[e.type];
        if (hit) blow = Math.max(blow, Math.min(1, hit));
      }
      blow *= Math.exp(-7 * dt);
      wait -= dt;
      const share = flightSettings().rumble;
      if (wait > 0 || idle > AWAY || !share || input.padIndex == null) return;
      wait = EVERY;
      const rolls = smooth(3, 60, rollSpeed(s));
      const strong = share * Math.min(1, 0.5 * s.buffet + 0.12 * s.reheat + 0.4 * s.turb + 0.25 * s.highG + 0.22 * smooth(5, 10, s.n) + (onSoftGround(s) ? 0.5 : 0.1) * rolls + blow);
      const weak = share * Math.min(1, 0.4 * s.transonic + 0.5 * s.stall + 0.22 * smooth(180, 400, s.eas) + 0.5 * blow);
      if (strong + weak < 0.03) return;
      try {
        navigator.getGamepads()[input.padIndex]?.vibrationActuator?.playEffect('dual-rumble', { duration: 90, strongMagnitude: strong, weakMagnitude: weak })?.catch(() => {});
      } catch { /* the browser may refuse it */ }
    },
  };
}
