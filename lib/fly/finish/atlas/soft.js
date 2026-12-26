/**
 * Numbers of the atlas without its borders: asked at knots 22 km apart and drawn together by a quadratic spline. For what all land in view shows by
 * where one is: over a border it goes over within some sixty kilometres, and nothing jumps from one second to the next. What stands on one spot,
 * a house or a tree, takes placeOf with its own seed instead.
 *
 *   const dry = soft((lat, lon) => [...numbers]);
 *   dry(lat, lon);        // the numbers there
 *   dry(lat, lon, key);   // what was asked under another key (the hour, say) is asked anew, and `ask` gets the key as its third
 */
const KNOT = 0.2, MOST = 4000;
/** The three weights round the middle knot: even where two knots change hands. */
const spline = (t) => [0.5 * (0.5 - t) ** 2, 0.75 - t * t, 0.5 * (0.5 + t) ** 2];

export function soft(ask) {
  const knots = new Map(); let of = null;
  return (lat, lon, key = null) => {
    if (key !== of || knots.size > MOST) { knots.clear(); of = key; }
    const j = Math.round(lat / KNOT), down = spline(lat / KNOT - j); let sum = null;
    for (let b = -1; b <= 1; b++) {
      const row = Math.max(-89, Math.min(89, (j + b) * KNOT)), wide = KNOT / Math.cos((row * Math.PI) / 180), i = Math.round(lon / wide), across = spline(lon / wide - i);
      for (let a = -1; a <= 1; a++) {
        const name = (j + b) * 8192 + i + a; let had = knots.get(name); if (!had) knots.set(name, (had = ask(row, (i + a) * wide, key)));
        const w = down[b + 1] * across[a + 1]; sum ??= had.map(() => 0); for (let n = 0; n < had.length; n++) sum[n] += w * had[n];
      }
    }
    return sum;
  };
}
