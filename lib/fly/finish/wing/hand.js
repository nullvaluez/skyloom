import { G, clamp } from '../flight/core.js';

const off = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
/** s between a wish and the path that follows it: a hand, the roll and the pull of the type (game/pilot.js has measured them). */
export const lateness = (F) => 0.16 + 1.1 / F.wp + 0.5 / F.ka;

/**
 * His hand on stick, throttle and brake. a: the acceleration he wants, m/s2, without gravity; never applied to anything, the
 * flight core has to make it. over: he may go over on his back for it; lean: rad of bank on top (he rocks his wings).
 */
export function handle(core, F, a, out, over = false, lean = 0) {
  const v = core.vel;
  const V = Math.max(20, Math.hypot(v.x, v.y, v.z));
  const vx = v.x / V;
  const vy = v.y / V;
  const vz = v.z / V;
  const h = Math.max(0.05, Math.hypot(vx, vz));
  const y = a.y + G;
  const right = (a.x * -vz + a.z * vx) / h / G;
  const up = (y * h - ((a.x * vx + a.z * vz) / h) * vy) / G;
  const now = core.bank + 0.18 * core.p;
  let bank = Math.atan2(right, up);
  // A small wish needs no wing on its edge; downward is a push while he can push that hard, and on his back where he means it.
  if (!over && Math.hypot(right, up) < 1.7) bank = clamp(2 * up, -1, 1) * Math.atan2(right, Math.max(Math.abs(up), 0.8));
  else if (!over && up < 0 && off(bank + Math.PI, now) < off(bank, now) + 0.6) bank = Math.atan2(-right, -up);
  bank += lean;
  out.fly ??= {};
  out.fly.right = Math.sin(bank);
  out.fly.up = Math.cos(bank);
  out.fly.load = clamp(right * Math.sin(now - lean) + up * Math.cos(now - lean), 0.7 * F.nmin, F.nmax);
  // The levers: what the engine has to give for the speed he wants, the burner when dry power will not do, the brake when idle will not.
  const W = F.m * G;
  const brakeG = clamp(F.nmax / 7, 0.3, 1.3);
  const braking = core.brakeOut * brakeG * W * Math.min(1.8, core.qbar / (0.6125 * F.ias.cruise ** 2));
  const drag = Math.max(0, core.drag - braking);
  const dry = Math.max(1, core.excess * W + core.drag);
  const along = a.x * vx + a.y * vy + a.z * vz + G * vy;
  const needs = (F.m * along + drag) / dry;
  out.lit = F.eng === 'ab' && needs > (out.lit ? 0.8 : 1.12);
  out.preset = 'boost'; // the lever decides; any other would open the brake by itself past its speed
  out.lever = out.lit ? 1 : clamp(needs, 0.03, F.eng === 'ab' ? 0.94 : 1);
  const slows = (-(F.m * along) - drag) / (brakeG * W);
  out.brake = slows > (out.brake > 0 ? 0.02 : 0.12) ? clamp(slows, 0, 1) : 0;
  return out;
}
