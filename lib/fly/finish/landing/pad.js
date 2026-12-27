import { clamp, smooth } from '../flight/core.js';
import { onSoftGround, rollSpeed } from '../flight/state.js';

const SLAB = 15.2; // m: every second joint of the runway, more than that no motor can tell apart
const OWN = new Set(['touchdown', 'bounce', 'nose-down']);

/**
 * What the hands feel of a landing, beside flight/haptics.js. The big motor sits in the left grip, the small one in the
 * right: so the wheels come down where they are. feel(s, L, dt) -> { strong, weak, left }, left: the trigger of the brake.
 */
export function createLandingPad() {
  const out = { strong: 0, weak: 0, left: 0 };
  const was = { on: [false, false, false], air: [9, 9, 9], gear: -1, sink: 0 };
  let big = 0;
  let small = 0;
  let way = 0;
  const blow = (a, b) => { big = Math.max(big, a); small = Math.max(small, b); };
  return {
    /** The blows of the flight that this one tells better. */
    takes: (e) => OWN.has(e.type) && !['water', 'deck'].includes(e.kind),
    feel(s, L, dt) {
      const fade = Math.exp(-9 * dt);
      big *= fade;
      small *= fade;
      const v = rollSpeed(s);
      const { gear, brake, spoiler, reverse } = s.surf;
      const hard = smooth(0.4, 3.4, was.sink);
      for (let i = 0; i < 3; i++) {
        const w = s.wheels[i];
        if (w.on && !was.on[i] && was.air[i] > 0.25) blow([0.35 + 0.65 * hard, 0.1 + 0.5 * hard, 0.2][i], [0.1 + 0.5 * hard, 0.35 + 0.65 * hard, 0.3][i]);
        was.air[i] = w.on ? 0 : was.air[i] + dt;
        was.on[i] = w.on;
      }
      if (!s.grounded) was.sink = Math.max(0, -s.vel.y);
      if (was.gear >= 0 && gear !== was.gear && (gear === 1 || was.gear === 0)) blow(0.4, 0.3); // the lock, and the doors
      was.gear = gear;
      if (L) for (const e of L.events) {
        if (e.type === 'taken') blow(0.12, 0.4);
        if (e.type === 'call' && e.ft <= 100) blow(0, 0.16 + 0.12 * (1 - e.ft / 100));
        if (e.type === 'refused') blow(0.3, 0.65); // a short buzz: locked
        if (e.type === 'chute') blow(0.75, 0.5);
        if (e.type === 'stopped') blow(0.3, 0.1);
      }
      const push = Math.min(1, s.eas / 130) ** 2;
      const foot = s.grounded && L ? clamp(L.foot, 0, 1) : 0;
      if (s.grounded && !onSoftGround(s) && (way += v * dt) > SLAB) { way %= SLAB; blow(0.1 + 0.12 * smooth(4, 40, v), 0.05); }
      out.strong = big + 0.3 * brake * push + 0.2 * spoiler * push + 0.3 * reverse * smooth(20, 60, v) + 0.16 * foot * smooth(1, 20, v);
      out.weak = small + 0.1 * brake * push + 0.1 * foot * smooth(1, 20, v);
      out.left = foot * (0.2 + 0.5 * smooth(1, 40, v)) * (v > 0.5 ? 1 : 0);
      return out;
    },
  };
}
