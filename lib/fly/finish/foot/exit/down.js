import { DEG, clamp, mix, smooth, soft } from '../calc.js';

/**
 * The way down from where no door opens: the drill of a crew that has lost its cabin, in eight seconds instead of eight minutes. The nose goes over, the aircraft turns off its
 * way, the clouds come up, the wings come level and one is pressed into the seat. Told as a film of the aircraft: height, speed, nose, wings, and what one feels of it. Pure.
 */
export const DOWN = { least: 1.4, most: 7.6, nose: -25, wings: -28, brakes: 21 }; // s; degrees at the steepest; m/s2 where it only has to slow down
export function wayDown({ y0, y1, v0, v1 }) {
  const falls = Math.max(0, y0 - y1), slows = Math.max(0, v0 - v1), dives = smooth(100, 1500, falls);
  const sec = clamp(dives > 0 ? 3.3 + 1.15 * Math.log2(1 + falls / 900) : slows / DOWN.brakes, DOWN.least, DOWN.most);
  return { sec, falls, at(t, out = {}) {
    const u = clamp(t / sec, 0, 1), over = soft(u / 0.42) * (1 - soft((u - 0.55) / 0.42));
    out.y = y0 - falls * soft(u);
    out.vy = (-30 * falls * u * u * (1 - u) ** 2) / sec;
    out.speed = mix(v0, v1, dives > 0.5 ? soft((u - 0.35) / 0.65) : soft(u));
    out.pitch = DEG * (dives * DOWN.nose * over + (1 - dives) * 5 * Math.sin(Math.PI * u)); // to slow down only, the nose comes up a little
    out.bank = DEG * dives * DOWN.wings * soft(u / 0.3) * (1 - soft((u - 0.42) / 0.4));
    out.load = 1 - dives * 0.75 * smooth(0, 0.12, u) * (1 - smooth(0.2, 0.4, u)) + dives * 1.1 * smooth(0.6, 0.76, u) * (1 - smooth(0.88, 1, u)) ; // g: light over the top, heavy at the bottom
    out.rush = dives * Math.sin(Math.PI * Math.min(1, u * 1.04)) ** 0.7; // 0..1: how much it roars and shakes
    out.brake = clamp(slows / (sec * 9.81), 0, 2.4) * (1 - dives) * Math.sin(Math.PI * u);
    return out;
  } };
}
