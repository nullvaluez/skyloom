/**
 * Lights that move or show pictures, in the one draw of a place's lamps (lights.js). By kind of point:
 *   6, 7  two searchlights that turn with their backs to each other; 11 one that stands upright. size: how wide it leaves the lamp
 *   9     a hanger hung with lamps from its head down, `size` metres of it: four pictures run over all of them (the Bay Lights)
 *   10    a globe of lamps about its point, `size` its radius: its pictures look at whoever flies by (the Sphere in Las Vegas)
 *   12    a jet of water, `size` metres at its highest: a row of them dances (the fountains of Bellagio)
 * All but the globe are ribbons that face the eye and never get thinner than a pixel. What a fragment needs lies in vSpot.
 */
export const SHOW_VERTEX = /* glsl */ `
varying float vKind; varying vec2 vTilt;
/** From A to B in view space, as wide as wa and wb metres at its ends: y of the quad runs along it. Returns the corner; at: how far along, seen: half its width, far: metres from the eye. */
vec4 ribbon(vec3 A, vec3 B, float wa, float wb, float least, float px, out float at, out float seen, out float far) {
  float unit = length(viewMatrix[1].xyz); vec2 cut = vec2(0., 1.);
  if (A.z > -.6) cut.x = (-.6 - A.z) / (B.z - A.z); else if (B.z > -.6) cut.y = (-.6 - A.z) / (B.z - A.z);
  at = position.y > 0. ? cut.y : cut.x;
  vec3 p = mix(A, B, at), side = cross(p, B - A); // the other way round it shows its back and is not drawn
  far = length(p) / unit; seen = max(mix(wa, wb, at), far * px * least);
  return projectionMatrix * vec4(p + side / max(length(side), 1e-5) * position.x * seen * unit, 1.);
}
/** How high a jet stands, 0 to 1: a wave along the row, all together, two crossing crests, shots. */
float dance(vec2 at, float own, float t) {
  float s = t / 18., k = mod(floor(s), 4.), f = fract(s), along = dot(at, vec2(.021, .037));
  float h = k < .5 ? .16 + .5 * pow(.5 + .5 * sin(along * 3. - t * 1.7), 2.) : k < 1.5 ? .3 + .26 * sin(t * 1.15) + .12 * sin(along * 6. + t * 2.3) : k < 2.5 ? .12 + .5 * pow(max(0., sin(along * 1.6 + t * .9)), 3.) + .3 * pow(max(0., sin(along * 1.6 - t * 1.1)), 3.) : pow(max(0., sin(t * 1.4 + floor(own * 4.) * 1.57)), 4.);
  return max(.02, h * smoothstep(0., .07, f) * smoothstep(1., .9, f));
}
/** Places a corner of kind 6 and higher. */
void show(float kind, vec4 world, int base, float on, float px) {
  gl_Position = vec4(2., 2., 2., 1.); vKind = kind;
  float unit = length(viewMatrix[1].xyz), power = aLook.y, at, seen, far; vec3 look = normalize((world.xyz - cameraPosition) * vec3(1., unit, 1.)), light, through, A = (viewMatrix * world).xyz, B;
  if (kind > 11.5) on = mix(.45, 1., uNight) * uLmLamp[base + 1].w; else if (kind > 9.5 && kind < 10.5) on = mix(.4, 1., uNight) * uLmLamp[base + 1].w;
  if (on < .004) return;
  if (kind > 9.5 && kind < 10.5) { // a square before the globe, as large as its outline; the picture finds the globe behind it
    float D = length(A), r = aLook.x * unit; if (D < r * 1.03) return;
    vec3 to = A / D, X = normalize(cross(to, normalize(viewMatrix[1].xyz))), Y = cross(X, to); float s = (D - r) / sqrt(D * D - r * r);
    vec3 p = to * (D - r) + (X * position.x + Y * position.y) * s * r; if (p.z > -.6) return;
    lmAir(look, D / unit, light, through); gl_Position = projectionMatrix * vec4(p, 1.);
    vec3 up = normalize(viewMatrix[1].xyz); vTilt = vec2(dot(Y, up), -dot(to, up));
    vSpot = vec3(position.xy * s, D / r); vGlow = through * flyVeil(gl_Position, D / unit) * power * on;
    return;
  }
  float turn = uTime * .42 + (kind > 6.5 && kind < 7.5 ? PI : 0.);
  if (kind > 11.5) B = vec3(0., aLook.x * dance(aAt.xz, aLook.w, uTime), 0.); else if (kind > 10.5) B = vec3(0., 3600., 0.); else if (kind > 8.5) B = vec3(0., -aLook.x, 0.); else B = vec3(cos(turn), .012, sin(turn)) * 2400.;
  float high = B.y; B = (viewMatrix * lmPlace(aAt.xyz + B, base)).xyz; if (A.z > -.6 && B.z > -.6) return;
  bool beam = kind < 8.5 || (kind > 10.5 && kind < 11.5);
  gl_Position = beam ? ribbon(A, B, aLook.x, kind > 10.5 ? 24. : 55., 1.2, px, at, seen, far) : kind > 11.5 ? ribbon(A, B, .3, .3 + .07 * high, 1., px, at, seen, far) : ribbon(A, B, .2, .2, 1.5, px, at, seen, far);
  lmAir(beam ? normalize(look + vec3(0., .02, 0.)) : look, far, light, through);
  vGlow = aTint.rgb * aTint.rgb * through * flyVeil(gl_Position, far) * power * on;
  if (beam) { vSpot = vec3(position.x * seen, at, seen); vGlow *= .5 * pow(aLook.x / seen, .75); } // metres across: over a ribbon that widens only their quotient is straight
  else if (kind > 11.5) { vSpot = vec3(position.x, at, high); vGlow *= .55 * min(1., (.3 + .07 * high) / seen); }
  else { vSpot = vec3(position.x, aAt.y - aLook.x * at, aAt.x * 1.548); vGlow *= 5. * pow(min(1., .2 / (.9 * far * px)), .8); } // metres up, metres along: the bridge's bearing is 40.2 degrees
}
`;

export const SHOW_FRAGMENT = /* glsl */ `
uniform float uTime, uMonth;
varying float vKind; varying vec2 vTilt; // how upright the globe's picture and the line to the eye are
float hash1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
float cloud(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); float n = i.x + i.y * 57.; return mix(mix(hash1(n), hash1(n + 1.), f.x), mix(hash1(n + 57.), hash1(n + 58.), f.x), f.y); }
/** Four pictures that melt into one another, half a minute each: clouds, rain, swell, rings. p: metres along and up. */
float bayLights(vec2 p, float t) {
  float h = hash1(floor(p.x / 9.144 + .5)), at = t / 32., now = floor(at), d = length((p - vec2(1100. * sin(t * .031), 96.)) * vec2(1., 1.7));
  vec4 play = vec4(smoothstep(.36, .72, cloud(vec2(p.x * .010 - t * .15, p.y * .032 + t * .05)) * .65 + cloud(vec2(p.x * .027 + t * .2, p.y * .07 - t * .12)) * .35),
    pow(fract(p.y * .019 + t * (.08 + .1 * h) + h * 13.), 6.),
    smoothstep(7., -12., p.y - 106. - 23. * sin(p.x * .0085 - t * .42) - 9. * sin(p.x * .023 + t * .61)),
    pow(.5 + .5 * sin(d * .021 - t * 1.1), 3.) * exp(-d * .0012));
  vec4 one = vec4(lessThan(abs(mod(now, 4.) - vec4(0., 1., 2., 3.)), vec4(.5))), two = vec4(lessThan(abs(mod(now + 1., 4.) - vec4(0., 1., 2., 3.)), vec4(.5)));
  return .04 + .96 * dot(play, mix(one, two, smoothstep(.78, 1., at - now)));
}
// The pictures of the globe. n: where on it, x right, y up, z to the eye.
vec3 eyeBall(vec3 n, float t) {
  vec3 g = normalize(vec3(.2 * sin(t * .61) + .1 * sin(t * 1.7), .1 * sin(t * .43), 1.)); vec2 d = normalize(n.xy - g.xy + 1e-4); float a = acos(clamp(dot(n, g), -1., 1.)), pupil = .17 + .03 * sin(t * .8);
  float fibre = cloud(d * 8. + a * 2. + 20.) * .55 + cloud(d * 21. + a * 4. + 50.) * .45, veins = smoothstep(.62, .8, cloud(n.xy * vec2(6., 19.) + 30. + 2. * cloud(n.yx * 9. + 10.)));
  vec3 c = mix(vec3(.01, .10, .24), vec3(.14, .55, .66), fibre) + vec3(.55, .30, .04) * smoothstep(pupil + .15, pupil + .02, a) * fibre;
  c = mix(c * smoothstep(.49, .42, a), vec3(.80, .78, .74) - vec3(0., .42, .42) * veins * smoothstep(.55, 1.2, a), smoothstep(.46, .5, a)) * smoothstep(pupil, pupil + .02, a) + smoothstep(.115, .085, length(n.xy - vec2(-.15, .19)));
  float shut = smoothstep(.93, .955, fract(t / 6.7)) * smoothstep(.995, .97, fract(t / 6.7)), lid = abs(n.y + .05) - .64 * (1. - shut) * sqrt(max(0., 1. - .85 * n.x * n.x));
  return mix(c, vec3(.60, .30, .20) * (.45 + .55 * n.z) * (1. - .5 * smoothstep(.05, 0., lid)), smoothstep(-.01, .015, lid));
}
vec3 face(vec3 n, float t, bool hat) {
  float tilt = .15 * sin(t * .9), wink = smoothstep(.90, .92, fract(t / 6.1)) * smoothstep(.99, .97, fract(t / 6.1)); vec2 p = mat2(cos(tilt), sin(tilt), -sin(tilt), cos(tilt)) * n.xy - vec2(.12 * sin(t * .5), .0), e = vec2(abs(p.x) - .3, p.y - .17);
  vec3 c = mix(vec3(.80, .30, .01), vec3(1., .66, .04), smoothstep(-.9, .6, n.y + .4 * n.z)); c = mix(c, vec3(1., .28, .12), .5 * smoothstep(.17, .05, length(vec2(abs(p.x) - .55, p.y + .10))));
  float open = p.x > 0. ? 1. - .92 * wink : 1., eye = length(e / vec2(.10, .165 * open)); c = mix(vec3(.05, .02, .01), c, smoothstep(.92, 1.06, eye)); c += (1. - wink) * smoothstep(.045, .03, length(e - vec2(.03 * sign(p.x), .07)));
  float mouth = max(p.y + .13, length(p * vec2(1., 1.12)) - .56); c = mix(p.y > -.215 ? vec3(.95) : mix(vec3(.75, .06, .05), vec3(.16, .01, .01), smoothstep(.24, .27, length(p - vec2(0., -.60)))), c, smoothstep(-.008, .012, mouth));
  if (hat) { float brim = p.y - .55 + .10 * p.x * p.x; c = mix(c, brim > .13 ? vec3(.75, .015, .02) * (.6 + .5 * n.z) : vec3(.92) - .2 * cloud(p * 26. + 40.), smoothstep(-.012, .012, brim)); }
  return c;
}
vec3 snowGlobe(vec3 n, float t) {
  vec3 c = mix(vec3(.02, .06, .20), vec3(.05, .17, .40), smoothstep(.8, -.5, n.y)); float hill = n.y + .42 + .06 * sin(n.x * 5. + 1.); c = mix(vec3(.72, .82, .95) * (.7 + .3 * n.z), c, smoothstep(-.01, .01, hill));
  float y = n.y + .48, tier = fract(y * 3.4), tree = abs(n.x) - (.46 * (1. - y / 1.15) * (.72 + .28 * (1. - tier))); if (y > .06 && y < 1.15) c = mix(vec3(.01, .16, .05) * (.6 + .6 * (1. - tier)), c, smoothstep(-.01, .01, tree));
  vec2 g = floor(vec2(n.x * 11., y * 11.)), q = fract(vec2(n.x * 11., y * 11.)) - .5; float r = hash1(g.x + g.y * 31. + 7.); if (tree < -.02 && y > .1 && y < 1.1 && r > .45) c += (r > .8 ? vec3(1., .75, .2) : r > .62 ? vec3(1., .1, .06) : vec3(.15, .45, 1.)) * smoothstep(.30, .12, length(q)) * (.45 + .55 * sin(t * 2.2 + r * 40.));
  c += vec3(1., .82, .3) * smoothstep(.10, .02, length(n.xy - vec2(0., .69))) * (1. + .3 * sin(t * 3.));
  for (float i = 1.; i < 4.; i++) { vec2 s = vec2(n.x + .10 * sin(t * .5 + i * 2. + n.y * 2.), n.y + t * .10 * (1. + .3 * i)) * (6. + 3.5 * i), o = floor(s), f = fract(s) - .5 - .5 * (vec2(hash1(o.x * 3.1 + o.y * 17. + i), hash1(o.x * 7.7 + o.y * 5.3 + i)) - .5); c += .85 * smoothstep(.16, .05, length(f)) * step(.45, hash1(o.x * 1.7 + o.y * 9.1 + i * 3.)); }
  return c;
}
vec3 bauble(vec3 n, float t) {
  float s = sin(atan(n.x, n.z) * 5. + n.y * 8. - t * .9), band = abs(n.y) - .12, glitter = pow(cloud(n.xy * 42. + 60. + floor(t * 5.)), 9.); vec3 c = mix(vec3(.62, .01, .02), vec3(.90, .88, .84), smoothstep(-.12, .12, s)); c = mix(vec3(.95, .58, .10) * (.7 + .4 * sin(n.x * 30. + t)), c, smoothstep(0., .02, band));
  return c * (.55 + .5 * n.z) + glitter + .7 * smoothstep(.28, .0, length(n.xy - vec2(-.38, .42)));
}
vec3 basketBall(vec3 n, float t) {
  float a = t * .7, b = .5; vec3 m = vec3(n.x * cos(a) + n.z * sin(a), n.y, n.z * cos(a) - n.x * sin(a)); m = vec3(m.x, m.y * cos(b) - m.z * sin(b), m.z * cos(b) + m.y * sin(b));
  float line = min(min(abs(m.x), abs(m.y)), abs(abs(m.z) - .66)); return vec3(.88, .26, .04) * (.75 + .25 * cloud(m.xy * 60. + 99.)) * (.45 + .6 * n.z) * smoothstep(.018, .03, line);
}
vec3 moon(vec3 n, float t) {
  vec2 p = vec2(atan(n.x, n.z) + t * .06, n.y) * 3. + 40.; float sea = smoothstep(.42, .62, cloud(p * .8) * .7 + cloud(p * 2.1) * .3), rough = cloud(p * 5.) * .5 + cloud(p * 13.) * .3 + cloud(p * 31.) * .2; vec2 o = floor(p * 2.2), f = fract(p * 2.2) - .5; float r = .12 + .3 * hash1(o.x + o.y * 19.), d = length(f) / r;
  return vec3(.92, .90, .84) * mix(.45, 1., sea) * (.6 + .5 * rough) * (1. + .35 * smoothstep(1.25, 1., d) * smoothstep(.75, 1., d) - .25 * smoothstep(.9, .5, d)) * (.35 + .7 * max(0., dot(n, normalize(vec3(-.5, .3, .8)))));
}
vec3 globe(vec3 n, float t) {
  float s = t / 15., now = floor(s), i = mod(now + step(cloud(n.xy * 9. + 20. + mod(now, 7.) * 5.), smoothstep(.93, 1., s - now) * 1.02), 4.); bool christmas = uMonth > 11.5;
  if (i < .5) return eyeBall(n, t);
  if (i < 1.5) return face(n, t, christmas);
  if (i < 2.5) return christmas ? snowGlobe(n, t) : basketBall(n, t);
  return christmas ? bauble(n, t) : moon(n, t);
}
/** What a fragment of kind 6 and higher shows. */
vec4 shown() {
  if (vKind > 11.5) { float foam = .55 + .6 * cloud(vec2(vSpot.x * 1.5 + 20., vSpot.y * vSpot.z * .35 - uTime * 5.)); return vec4(vGlow * exp(-2.6 * vSpot.x * vSpot.x) * foam * (1. - smoothstep(.72, 1., vSpot.y + .2 * foam - .1)) * mix(1.25, .7, vSpot.y), 1.); }
  if (vKind > 10.5 || vKind < 8.5) { float x = vSpot.x / vSpot.z; return vec4(vGlow * exp(-4.5 * x * x) * pow(1. - vSpot.y, 1.4), 1.); }
  if (vKind > 9.5) {
    vec3 o = vec3(0., 0., vSpot.z), d = vec3(vSpot.xy, 1. - vSpot.z); float a = dot(d, d), b = dot(o, d), q = b * b - a * (vSpot.z * vSpot.z - 1.); if (q <= 0.) return vec4(0.);
    vec3 n = o + d * ((-b - sqrt(q)) / a); if (dot(n.yz, vTilt) < -.33) return vec4(0.); // below, it stands in its podium
    return vec4(vGlow * globe(n, uTime) * mix(.5, 1., n.z) * smoothstep(0., .05, n.z), 1.);
  }
  float lamps = vSpot.y / .3048, near = smoothstep(.9, .25, fwidth(lamps));
  return vec4(vGlow * exp(-3.2 * vSpot.x * vSpot.x) * bayLights(vSpot.zy, uTime) * mix(1., 2.4 * smoothstep(.42, .1, abs(fract(lamps) - .5)), near), 1.);
}
`;
