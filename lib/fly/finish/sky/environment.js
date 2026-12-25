const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a + (b - a) * t;
const MOONLIGHT = 0.9; // the key light of a full moon high up
// What the sky sends down at night on level ground: stars alone, and under a full moon.
const STARLIT = [0.024, 0.045, 0.082], MOONLIT = [0.24, 0.335, 0.45];

/**
 * Before the scene takes its lights from `e`: the clouds that are drawn take the sun from what
 * stands under them (sky-pass.js), so the sun itself is never dimmed by a cloud report, and
 * `overcast` is what is really overhead: it greys the light in the shade.
 *
 * At night the real moon lights the land, by its phase and height: woods, fields, roofs and
 * snow are to be read under a full one. `nightSky` is the light in its shade (IMAGE, skylight.js).
 */
export function finishSkyEnvironment(e, runtime) {
  const field = runtime.sky?.field;
  if (!field?.placed) return;
  // Nearly the same: keyDir was divided by a length that is one but for its last bit, and the sun went out and on again as it moved.
  if (Math.abs(e.keyDir[1] - e.sunDir[1]) < 1e-6) e.sun /= 1 - 0.84 * e.overcast;
  const dark = 1 - smooth(-12, -5, (Math.asin(clamp(e.sunDir[1], -1, 1)) * 180) / Math.PI), tint = field.moonTint, l = 0.2126 * tint[0] + 0.7152 * tint[1] + 0.0722 * tint[2];
  if (dark > 0) {
    e.sun = mix(e.sun, MOONLIGHT * field.moon * (0.35 + 0.65 * l), dark);
    for (let i = 0; i < 3; i++) e.keyColor[i] *= mix(1, tint[i] / l, 0.5 * dark); // low, it is warmer
  }
  e.nightSky = STARLIT.map((v, i) => mix(v, MOONLIT[i], field.moon));
  e.sun *= 1 - 0.7 * field.sheet; // a closed sheet higher up casts no shadows of its own: it takes the light from everything
  e.overcast = Math.max(field.deck, 0.9 * field.sheet);
  e.sunVisibility = 1 - e.fog;
}
