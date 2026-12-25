/**
 * The second sun of a city street. Glass throws a low sun back at the houses round it, and their walls in the shade carry the
 * shapes of its windows in gold. A wall looks along the sun as glass opposite mirrors it, or, if it faces the sun itself and
 * stands in somebody's shadow, as glass that stands across mirrors it: by the one ray into the town that a pane needs for its
 * own mirror (light/town-glass.js). Where that ray meets such a wall in the sun, its panes lie here as patches of light. No old
 * pane is flat: the farther it is, the more its patch is bent, gathered in one place and spread in another; a wall of glass
 * throws cleaner ones. The sun is not a point: the farther the pane, the softer the edge.
 */
/** Who asks: a wall that is no pane, by day, near enough to show a storey in four pixels. ln: sun on this wall, below 0 behind it. */
export const SECOND_SUN_ASKS = 'abs(ln) > .05 && uCinemaKey.y > .02 && cDay > .5 && cGlass < .3 && cStoreys < .26';
/** The way to the sun by that glass. */
export const SECOND_SUN_WAY = 'uCinemaKey - 2. * (ln < 0. ? ln * cNw : dot(uCinemaKey, T) * T)';
export const SECOND_SUN = /* glsl */ `
#define CITY_THROWN
  if (thrown && real.x > 0. && real.z > .01 && (ln < 0. ? real.y < .5 : real.y == 1.)) {
    bool sheer = cityHash(vec2(floor(roof / 2.7), 3.)) > .6; // one roof, one house, as its picture in the glass has it: a wall of glass, or windows in stone
    vec2 each = sheer ? vec2(1.5, 3.9) : vec2(3.1, 3.6), wide = sheer ? vec2(.47, .41) : vec2(.21, .27), px = vec2(bays * vCityM.z, cStoreys * vCityM.w) / each;
    vec2 p = vec2(ln < 0. ? cUv.x * vCityM.z + dot(back, T) * real.x : dot(back, cNw) * real.x, vCityM.x + back.y * real.x) / each;
    vec4 o = 6.2832 * cityHash4(vec2(floor(p.y) + floor(roof), 5.)); // every storey bends by itself
    vec2 bend = min(vec2(.46, sheer ? .09 : .20), real.x * (sheer ? .005 : .012) / each), q = vec2(p.y * 2.3 + o.x + 1.9 * sin(p.x * 1.4 + o.y), p.x * (sheer ? 1.15 : 3.1) + o.z + 1.9 * sin(p.x * .37 + o.w));
    p += bend * sin(q);
    vec2 soft = .5 * (real.x * .0093 / each + px), e = 1. - smoothstep(wide - soft, wide + soft, abs(fract(p) - .5)), gather = 1. + 1.6 * bend * cos(q);
    float shape = mix(e.x * e.y * min(2.6, 1. / max(.35, gather.x * gather.y)) * (.55 + .9 * cityHash(floor(p))), sheer ? .77 : .23, smoothstep(.25, .6, max(px.x, px.y)));
    cThrown = uCinemaKeyColor * (uCinemaAir.w * .3183 * abs(ln) * real.z * shape * (sheer ? .45 : .24) * (1. - smoothstep(.18, .26, cStoreys)));
  }
`;
