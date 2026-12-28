/**
 * "Dawn": the middle cell undyed, every cell toward the ends longer in the same bath, the ends out of a dark one. The dyes are the paint of the
 * aircraft one left, so nobody jumps with somebody else's parachute. All colours linear. Pure.
 */
const RESCUE = [0.86, 0.19, 0.03], PALE = [0.93, 0.915, 0.86], NIGHT = [0.018, 0.045, 0.12]; // the orange that is looked for from the air; undyed cloth; the dark that a grey aircraft gets
const REMEMBERED = [0.9, 0.75, 1.15, 0.8]; // hull, trim, accent, more: the accent is what one remembers of an aircraft
const DARK = [0.22, 0.34]; // the strongest colour of the dark dye: under that no light comes through at all, over it it is no longer dark
const BATHS = { top: [0, 0.55, 0.95, 1.5], low: [0, 0.38, 0.66, 1.05], ends: 0.62 }; // how long a cell lies in the bath: half as long is the root of the colour, not half of it, and orange turns gold instead of brown
/** What of the light one skin of nylon sends back and lets through: gain and power of its dye, each. */
export const NYLON = { back: [0.24, 0.95], through: [0.70, 0.95] };

const mix = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);
const light = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
/** How far a colour is from grey, 0..1. */
const depth = (c) => { const hi = Math.max(...c); return hi < 1e-4 ? 0 : (hi - Math.min(...c)) / hi; };

/** paints: hull, trim, accent, more, as the hull wears them (hero.u.uPaint). own: false where all of them are too grey for a wing. */
export function dyesOf(paints) {
  const score = (c, i) => depth(c) ** 1.5 * Math.min(1, Math.max(...c) / 0.18) * REMEMBERED[i];
  const best = paints.reduce((b, c, i) => (score(c, i) > score(paints[b], b) ? i : b), 0), own = depth(paints[best]) > 0.45 && Math.max(...paints[best]) > 0.05;
  const strong = own ? paints[best] : RESCUE, hi = Math.max(...strong), lo = 0.85 * Math.min(...strong);
  const bright = strong.map((x) => Math.max(0.006, (x - lo) / (hi - lo)) * Math.min(0.90, Math.max(0.62, hi * 1.25))); // full dye: nylon has no pastel, light washes it out by itself
  let dark = paints.filter((_, i) => i !== best || !own).sort((a, b) => light(a) - light(b))[0];
  const alike = Math.hypot(...dark.map((x, i) => x / (light(dark) + 1e-3) - bright[i] / (light(bright) + 1e-3))) < 1.2;
  if (depth(dark) < 0.3 || alike) dark = mix(dark, NIGHT, 0.8);
  const most = Math.max(...dark, 1e-4), grey = 0.7 * Math.min(...dark), k = Math.min(DARK[1], Math.max(DARK[0], most)) / (most - grey); // no grey in it either, or light makes steel of it
  return { pale: PALE, dark: dark.map((x) => (x - grey) * k), bright, own };
}

/** From the middle cell to the ends: the upper skin, and the lower one, which has less dye in it. */
export function rampOf({ pale, dark, bright }) {
  const bathed = (c, k) => c.map((x, i) => Math.max(0.0015, pale[i] ** Math.max(0, 1 - k) * x ** k));
  return { top: [...BATHS.top.map((k) => bathed(bright, k)), dark], low: [...BATHS.low.map((k) => bathed(bright, k)), bathed(dark, BATHS.ends)] };
}
