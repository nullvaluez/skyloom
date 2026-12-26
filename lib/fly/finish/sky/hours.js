/**
 * What the hour does to the sky and the air, by true sun elevation: one column
 * for the falling sun, one for the rising. All light is scene-linear.
 *
 *   sun, side, away  the last degrees of sky over the horizon, toward the sun, across it, opposite it
 *                    (by day the lowest sky is the palest: so much air lies there that all of the sun's colours come out of it again. Painted blue it was a dark violet strip on the land)
 *   band             how high that light stands (sine of elevation), toward the sun and elsewhere
 *   share            how far it replaces the physical sky down there
 *   mid              hue of the sky just above it: gold runs into blue over rose, never over green
 *   gain, sat        the physical sky above it
 *   haze             extinction of the ground air (1/km), and the kilometres before it begins
 *   thin             hue of thin haze, and how much of it (deep haze takes the colour of the horizon behind it)
 *
 * Under the horizon the physical sky turns violet and far too dark, so there the dome is painted (TWILIGHT):
 *   share            how far
 *   top, high        overhead, and at 25 degrees all round
 *   glow             ten degrees over the sun: from it to `high` the sky runs through green-blue
 *
 * Opposite a low sun the lowest sky is no gold: it is the shadow of the earth, grey-blue, with a rose belt on it (BELT):
 *   belt, beltAt     its colour, its height (sine)
 *   shows            how much of it
 */
const row = (el, sun, side, away, band, share, mid, gain, sat, haze, thin) => ({ el, sun, side, away, band, share, mid, gain, sat, haze, thin });
const PM = [
  row(-14, [1e-4, 1e-4, 1e-4], [1e-4, 1e-4, 1e-4], [1e-4, 1e-4, 1e-4], [0.09, 0.09], 0, [1, 1, 1], 1, 1, [0.024, 4], [0.52, 0.86, 1.85, 0.6]),
  row(-8, [0.089, 0.021, 0.0045], [0.0114, 0.0148, 0.0238], [0.005, 0.0093, 0.0187], [0.085, 0.085], 0.6, [0.92, 0.97, 1.08], 6, 1, [0.028, 4], [0.54, 0.86, 1.8, 0.7]),
  row(-4, [0.42, 0.081, 0.017], [0.0417, 0.0389, 0.0461], [0.0168, 0.0198, 0.0309], [0.1, 0.09], 0.75, [1.02, 0.93, 1.1], 6.5, 1, [0.03, 4], [0.62, 0.86, 1.7, 0.7]),
  row(-1, [1.0, 0.27, 0.06], [0.1617, 0.1035, 0.0831], [0.0524, 0.0525, 0.0649], [0.11, 0.09], 0.8, [1.14, 0.9, 1.06], 3, 1.05, [0.031, 4], [0.74, 0.88, 1.46, 0.6]),
  row(2, [1.42, 0.5, 0.12], [0.282, 0.17, 0.132], [0.0718, 0.0769, 0.0961], [0.1, 0.08], 0.8, [1.18, 0.9, 1.02], 1.3, 1.1, [0.031, 4], [0.82, 0.94, 1.3, 0.5]),
  row(7, [1.4, 0.72, 0.26], [0.355, 0.262, 0.215], [0.1176, 0.1282, 0.1598], [0.09, 0.07], 0.78, [1.12, 0.94, 1.02], 1.08, 1.12, [0.031, 4], [1.0, 0.92, 1.12, 0.32]),
  row(14, [0.98, 0.68, 0.38], [0.335, 0.345, 0.35], [0.25, 0.272, 0.31], [0.075, 0.055], 0.8, [1.05, 0.975, 1.01], 1, 1.12, [0.021, 2], [0.8, 0.97, 1.26, 0.55]),
  row(25, [0.63, 0.59, 0.51], [0.315, 0.375, 0.425], [0.4, 0.452, 0.512], [0.06, 0.052], 0.85, [1, 1, 1], 1, 1.12, [0.0107, 0], [0.7, 0.97, 1.4, 0.75]),
  row(45, [0.49, 0.56, 0.6], [0.335, 0.41, 0.475], [0.41, 0.495, 0.565], [0.05, 0.05], 0.88, [1, 1, 1], 1, 1.12, [0.0115, 0], [0.66, 0.97, 1.46, 0.75]),
];
// Morning air is cleaner and cooler: more rose and lemon, less copper.
const AM = PM.map((r) => ({ ...r, ...({
  '-4': { sun: [0.37, 0.09, 0.028], side: [0.038, 0.039, 0.05] },
  '-1': { sun: [0.9, 0.3, 0.1], side: [0.145, 0.1, 0.092] },
  2: { sun: [1.34, 0.56, 0.21], side: [0.27, 0.172, 0.14] },
  7: { sun: [1.32, 0.74, 0.34], side: [0.34, 0.262, 0.228] },
})[r.el] }));
const twilight = (el, share, top, high, glow) => ({ el, share, top, high, glow });
const TWILIGHT = [
  twilight(-14, 1, [1e-4, 1e-4, 1e-4], [1e-4, 1e-4, 1e-4], [1e-4, 1e-4, 1e-4]),
  twilight(-8, 1, [0.0011, 0.0037, 0.0125], [0.0026, 0.0072, 0.0178], [0.0172, 0.0244, 0.0322]),
  twilight(-4, 1, [0.0042, 0.0098, 0.0258], [0.0106, 0.0192, 0.0355], [0.0759, 0.0806, 0.0754]),
  twilight(-1, 0.9, [0.0135, 0.0232, 0.0478], [0.0315, 0.0455, 0.0735], [0.3212, 0.2578, 0.1557]),
  twilight(2.5, 0, [0.03, 0.05, 0.1], [0.07, 0.1, 0.16], [0.5, 0.42, 0.26]),
];
const belt = (el, shows, belt, beltAt) => ({ el, shows, belt, beltAt });
const BELT = [
  belt(-14, 0, [1e-3, 1e-3, 1e-3], 0.3),
  belt(-8, 0.35, [0.0072, 0.0098, 0.0202], 0.26),
  belt(-4, 0.7, [0.0476, 0.0335, 0.0452], 0.16),
  belt(-1, 0.85, [0.1363, 0.0759, 0.0816], 0.1),
  belt(2, 0.9, [0.2155, 0.1144, 0.1138], 0.085),
  belt(7, 0.85, [0.2371, 0.1525, 0.1468], 0.082),
  belt(14, 0.45, [0.26, 0.231, 0.246], 0.08),
  belt(22, 0, [0.35, 0.42, 0.52], 0.08),
];
const FIELDS = Object.keys(PM[0]).filter((f) => f !== 'el'), DUSK = Object.keys(TWILIGHT[0]).filter((f) => f !== 'el'), LOG = new Set(['sun', 'side', 'away', 'top', 'high', 'glow', 'belt']), BAND = Object.keys(BELT[0]).filter((f) => f !== 'el');
const mix = (a, b, t) => a + (b - a) * t;

function between(a, b, t, fields = FIELDS) {
  const out = {};
  for (const f of fields) {
    if (!Array.isArray(a[f])) out[f] = mix(a[f], b[f], t);
    // Twilight fades by the same factor each minute: light is mixed by its logarithm.
    else out[f] = a[f].map((v, i) => (LOG.has(f) ? Math.exp(mix(Math.log(v), Math.log(b[f][i]), t)) : mix(v, b[f][i], t)));
  }
  return out;
}

function rowAt(rows, el, fields) {
  let i = 0;
  while (i < rows.length - 2 && el > rows[i + 1].el) i++;
  return between(rows[i], rows[i + 1], Math.min(1, Math.max(0, (el - rows[i].el) / (rows[i + 1].el - rows[i].el))), fields);
}

/** The painted dome of the twilight at a sun elevation in degrees. */
export const twilightAt = (el) => ({ ...rowAt(TWILIGHT, el, DUSK), ...rowAt(BELT, el, BAND) });

/** The row for a sun elevation in degrees; evening 0 = the rising sun's, 1 = the falling sun's. */
export function hourAt(el, evening) {
  if (evening >= 1) return rowAt(PM, el);
  return evening <= 0 ? rowAt(AM, el) : between(rowAt(AM, el), rowAt(PM, el), evening);
}
