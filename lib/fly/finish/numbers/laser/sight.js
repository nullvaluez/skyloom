const HOUSE = 24, AFAR = 4000, HIGH = 11, CAST = 800, LOW = 0.0157; // m round the middle of a house that may be seen of it; m beyond which a changed roof is less than a pixel; how high a house is; how far from the eye houses throw a shadow; a light lower than this, as the sine of its height, throws it as if it stood there (LOWEST in light/sun-rig.js)

/**
 * Is a house in the picture, or its shadow? camera: a three.js camera whose matrices stand; anchor: where its scene lies on the map; land: m the ground lies over the sea; k: map metres a true metre; light: the way to
 * the sun or moon that throws the shadows (x east, y up, z south), or null. The answer is a function of a place on the map (x, z) and of how many m round it count (r). Its ground may lie a hundred metres higher or lower than the land under the pilot:
 * whatever could be in the picture is.
 */
export function inPicture(camera, anchor, land, k, light = null) {
  const e = camera.matrixWorldInverse.elements, p = camera.projectionMatrix.elements, w = 1 / p[0], h = 1 / p[5], W = Math.hypot(1, w), H = Math.hypot(1, h), eye = camera.position;
  const run = light?.[1] > -0.03 ? Math.min(HIGH / Math.max(LOW, light[1]), 2 * CAST) : 0, sx = -(light?.[0] ?? 0) * run * k, sz = -(light?.[2] ?? 0) * run * k, steps = Math.ceil(Math.hypot(sx, sz) / k / 40); // from the house to the end of its shadow, looked at every forty metres
  return (x, z, wide = HOUSE) => {
    const X = x - anchor.x, Z = z - anchor.z, far = Math.hypot(X - eye.x, Z - eye.z) / k; if (far > AFAR) return false; const r = (Math.max(HOUSE, wide) + Math.min(100, 0.12 * far)) * k;
    const at = (X, y, Z) => { const a = e[0] * X + e[4] * y + e[8] * Z + e[12], b = e[1] * X + e[5] * y + e[9] * Z + e[13], c = -(e[2] * X + e[6] * y + e[10] * Z + e[14]); return c > -r && Math.abs(a) < c * w + r * W && Math.abs(b) < c * h + r * H; };
    if (at(X, land, Z) || at(X, land + 12, Z)) return true; if (far < CAST) for (let i = 1; i <= steps; i++) if (at(X + (sx * i) / steps, land, Z + (sz * i) / steps)) return true; return false;
  };
}
