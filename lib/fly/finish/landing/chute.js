import { G } from '../flight/core.js';

/**
 * The brake parachute of a jet: who has one, when it goes out and when it is let go. The aircraft feels it through
 * landing.chute (0 packed or gone, 1 open; more for a moment while it fills), landing/service.js steps it, and what is
 * seen (Chute.jsx) goes by the two events, which a recording keeps: 'chute' and 'chute-drop'.
 *
 *   span m across when open; tail m from the origin of the aircraft to where its line leaves it (right, up, back);
 *   pull g at 130 knots, falling with the square of the speed; paint of the cloth, linear
 */
const ORANGE = [0.9, 0.235, 0.012], WHITE = [0.8, 0.78, 0.72], SAND = [0.62, 0.47, 0.27], RED = [0.62, 0.025, 0.02], SEA = [0.03, 0.2, 0.42];
export const CHUTES = Object.freeze({
  fighter: { span: 5.4, tail: [0, 0.75, 9.3], pull: 0.25, paint: [ORANGE, WHITE] },
  military: { span: 5.4, tail: [0, 0.9, 7.9], pull: 0.25, paint: [WHITE, RED] },
  f35: { span: 5.2, tail: [0, 1.1, 6.9], pull: 0.25, paint: [ORANGE, WHITE] },
  shrike: { span: 5.8, tail: [0, 0.6, 9.9], pull: 0.25, paint: [RED, WHITE] },
  'warbird-jet': { span: 4.2, tail: [0, 0.35, 5.9], pull: 0.25, paint: [ORANGE, SAND] },
  bane: { span: 9.5, tail: [0, 0.5, 11.6], pull: 0.2, paint: [WHITE, SEA] },
});

/** ms: least m/s it goes out at; drop: m/s it is let go at; beat: s of Space on all wheels before it goes. */
export const CHUTE = { least: 41, drop: 7.5, beat: 0.35, taut: 0.55, full: 1.25 };
const at130 = 66.9 ** 2 * 1.225;

/** How much of it pulls, `t` s after its door opened: the lines run, a jerk as they come taut, it fills in half a second, too far, and breathes back. */
export function fills(t) {
  const { taut, full } = CHUTE;
  if (t < taut) return 0;
  if (t < full) return Math.max(0.16 * Math.exp(-(((t - taut - 0.03) / 0.03) ** 2)), 1.12 * ((t - taut) / (full - taut)) ** 2.7);
  const s = t - full;
  return 1 + 0.12 * Math.exp(-3.4 * s) * Math.cos(9.5 * s);
}

/** m/s^2 it takes from this aircraft when open, v m/s through air of this density. */
export const chutePull = (id, v, rho = 1.225) => ((CHUTES[id]?.pull ?? 0) * G * rho * v * v) / at130;

/**
 * landing.chute from one frame to the next. Everything follows from two moments on the clock of the flight, so five
 * seconds back in time pack it again by themselves.
 */
export function createChute({ runtime }) {
  let clock = 0;
  let held = 0;
  let out = null; // { t, id, drop: t or null }
  let flown = true; // since the last one
  const now = () => runtime.flightState?.t ?? clock;
  const tell = (L, type, more) => {
    L.events.push({ type, ...more });
    runtime.finishFlight?.event?.({ type, ...more });
  };
  return {
    /** After the steps of a frame. L: runtime.landing; f: the flight. */
    step(dt, f, L) {
      clock += dt;
      const t = now();
      const { core, crew } = f.dynamics;
      const id = f.cfg.aircraftId;
      if (out && (t < out.t - 0.05 || out.id !== id)) { out = null; flown = true; }
      if (out && out.drop !== null && t < out.drop - 0.05) out.drop = null;
      if (!core.down) flown = true;
      const { wheels } = core;
      const ready = !!CHUTES[id] && L.phase === 'roll' && L.holding && f.speed > CHUTE.least && wheels.legs.every((leg) => leg.load > 0.05) && !(crew.climbing > 0) && !wheels.ground?.deck;
      held = ready ? held + dt : 0;
      if (held > CHUTE.beat && flown && (!out || out.drop !== null)) {
        out = { t, id, drop: null };
        flown = false;
        tell(L, 'chute', { id });
      }
      if (out && out.drop === null && (f.speed < CHUTE.drop || crew.climbing > 0 || (!core.down && t - out.t > 0.5))) {
        out.drop = t;
        tell(L, 'chute-drop', { id, v: f.speed });
      }
      L.chute = out && out.drop === null ? fills(t - out.t) : 0;
    },
  };
}
