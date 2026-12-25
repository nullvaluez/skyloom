/**
 * Windscreen wipers of the flight decks. They start when water stands on the glass, now and then in drizzle and without
 * a pause in heavy rain, and always go home to the post. Pure; dt in seconds, wet 0..1 from the glass.
 */
export const SWEEP = 1.18; // radians from the post outboard
export const createWiper = () => ({ t: 99, stroke: 1.5, wait: 0, before: 99, angle: 0 });

export function stepWiper(w, dt, wet) {
  w.t = Math.min(w.t + dt, 99);
  if (wet > 0.05 && w.t >= w.stroke + w.wait) {
    const rain = Math.min(1, wet / 0.45);
    w.before = w.t; // how long ago the last stroke began, for what the blade has not reached yet
    w.t = 0;
    w.stroke = 1.6 - 0.5 * rain;
    w.wait = 4 * Math.max(0, 0.75 - rain);
  }
  w.angle = w.t < w.stroke ? (SWEEP / 2) * (1 - Math.cos((2 * Math.PI * w.t) / w.stroke)) : 0;
  return w.angle;
}

/** Seconds since the blade last passed an angle: what the glass shader works out for every spot. */
export function sincePass(w, angle) {
  const go = (Math.acos(1 - (2 * angle) / SWEEP) / (2 * Math.PI)) * w.stroke;
  const back = w.stroke - go;
  return w.t > back ? w.t - back : w.t > go ? w.t - go : w.t + w.before - back;
}
