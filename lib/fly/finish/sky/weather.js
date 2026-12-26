/**
 * What the sky is made of, from the report of the place. The report says how much,
 * how high and how violent; how it is arranged is ours (field.js arrange).
 *
 * Covers are 0..1, heights metres above the ground. A city keeps its light: fair
 * weather leaves more blue over it, and no cloud comes under 1,000 m there: at three thousand feet one flies under it, not in it.
 */
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a + (b - a) * t;
const num = (v) => (Number.isFinite(v) ? v : null);
/** Low cover (percent) from which a fair sky has its full heaps. */
const FEW = 22;

/** The player's choice (settings row "Sky") as a report. 'live' is the real one. */
const CHOICES = {
  fair: { low: 34, mid: 12, high: 35, tempC: 22, humidityPct: 48, windMps: 5, windDirDeg: 250 },
  broken: { low: 76, mid: 40, high: 30, tempC: 14, humidityPct: 68, windMps: 9, windDirDeg: 260 },
  storm: { low: 62, mid: 55, high: 70, tempC: 26, humidityPct: 66, windMps: 11, windDirDeg: 235, cape: 2600, code: 95, precip: 'rain', precipMm: 2.5 },
};
export const skyChoice = (choice) => CHOICES[choice] ?? null;

/** Low, middle and high cover (percent). A feed without layers gives the total: most of it is taken as low cloud. */
function layers(r) {
  const total = clamp(num(r.cloudCoverPct) ?? 25, 0, 100);
  if (num(r.low) !== null) return [r.low, num(r.mid) ?? 0, num(r.high) ?? 0];
  return total < 65 ? [total * 0.75, total * 0.35, total * 0.5] : [total, total * 0.4, total * 0.3];
}

/**
 * How hard it thunders at a place just now, 0..1. Only what is reported counts: thunder itself, or a shower of rain out of air that is ready
 * for it. Much CAPE alone is a chance of a storm, and a clear report stays a clear sky.
 */
export function thunders(r) {
  const code = num(r?.code);
  if (code === 95 || code === 96 || code === 99) return 1;
  return code !== null && code >= 80 && code <= 82 && (num(r.precipMm) ?? 0) > 0 && (num(r.cape) ?? 0) > 1000 ? mix(0.6, 1, smooth(1000, 2400, num(r.cape))) : 0;
}

/** The storms on the horizon that are really there: [{ lat, lon, force }], from the ring of places the route asks round the player's own. */
export const stormsOf = (r) => (Array.isArray(r?.storms) ? r.storms.filter((s) => Number.isFinite(s?.lat) && Number.isFinite(s?.lon) && s.force > 0) : NO_STORMS);
const NO_STORMS = [];

/**
 * r: the report (app/api/weather) or null, city 0..1, day 0..1.
 * cumulus, deck, mid, high: covers. base: of the low cloud. tall, deckTall: heights of it.
 * storm 0..1: thunderstorms (storm.js). rain, snow 0..1: what falls, and only below cloud.
 */
export function skyOf(r, { city = 0, day = 1 } = {}) {
  const near = smooth(0.12, 0.4, city);
  if (!r) return { cumulus: mix(0.22, 0.17, near), deck: 0, base: 1250, tall: 2300, deckTall: 480, mid: 0.1, high: 0.4, storm: 0, rain: 0, snow: 0 };
  const [low, mid, high] = layers(r), tempC = num(r.tempC) ?? 14, damp = num(r.humidityPct) ?? 60, cape = num(r.cape) ?? 0;
  const mm = r.precip === 'rain' || r.precip === 'snow' ? num(r.precipMm) ?? 0.4 : 0, falls = mm > 0 ? clamp(0.25 + 0.75 * (mm / 3)) : 0;
  const storm = thunders(r);

  // Fair weather: heaps. From 65 % a deck closes, with some towers through it. A clear report is a clear sky: under
  // FEW percent the heaps thin out to a few small ones far apart, and at nothing there is none.
  const closed = smooth(58, 72, low), few = clamp(low / FEW) ** 1.2;
  const cumulus = Math.min(0.1 + 0.0026 * Math.min(low, 65), mix(0.27, 0.19, near)) * few * (1 - 0.45 * closed) + 0.05 * storm;
  let deck = closed * (0.55 + (0.38 * clamp(low - 65, 0, 35)) / 35);
  // A deck has gaps with sun in them. When it rains out of it, it is closed.
  deck = mm > 0 && !storm ? mix(deck, 1, closed) : Math.min(deck, mix(0.82, 0.7, near)) * (1 - 0.4 * storm);
  // Air that rises cools until it is wet: 125 m for each degree between the air and its dew point.
  const dew = tempC - (100 - damp) / 5, spread = clamp(125 * Math.max(0, tempC - dew), 0, 3200);
  const reported = num(r.baseM), wanted = reported ?? (closed > 0.5 ? mix(700, 1500, clamp((100 - low) / 35)) : clamp(spread, 900, 3200));
  const base = Math.max(wanted, closed > 0.5 ? mix(450, 1000, near) : mix(900, 1150, near));
  // Heat builds towers; so does air that is waiting to rise (CAPE).
  // The few of a clear day stay flat: nothing pushes them up.
  const heat = smooth(2, 26, tempC) * (0.35 + 0.65 * day);
  return {
    cumulus, deck, base, mid: clamp(mid / 100), high: clamp(high / 100), storm,
    tall: Math.max(mix(mix(420, 900, heat), mix(1500, 2600, heat), smooth(10, 30, low)), mix(0, 3900, smooth(300, 2200, cape))),
    deckTall: Math.max(mix(380, 680, clamp((low - 60) / 40)), mm > 0 ? mix(900, 1900, falls) : 0), // rain needs a deep cloud
    rain: r.precip === 'snow' ? 0 : falls, snow: r.precip === 'snow' ? falls : 0,
  };
}
