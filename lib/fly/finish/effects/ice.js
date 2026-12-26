import { OVERLAY_GATE_GLSL } from '../../overlay-gate.js';

/**
 * Ice trails: how one looks at every age and from every side. Two programs' worth of text, the buffers are ropes.js's.
 *
 * A piece of trail is one ribbon that faces the eye, bends round it where it is near, and covers all of its cross-section. What stands in it is computed
 * for every pixel along its ray: two tubes, wound round each other's fall, whose waves grow until some of them touch and
 * link; the lumpy rope of cotton they fall into; and the sheet of ice they leave above themselves, which the wind shears
 * into a broad soft band. A body is met on its near and on its far side, each with billows, shade and depth of its own, so
 * it turns when one flies past it. Lengths are true metres round the middle of the trail: right (level), up, along.
 * Nothing in it is narrower than a third of its width except from near by, and nothing is finer than the pixel that shows it.
 */
const FORM_GLSL = /* glsl */ `
// The pair of an aircraft of this span at this age. b: how far apart it settles; tau: age by the time it needs to sink as far.
float pairOf(float span){ return .785 * span; }
float tauOf(float span, float age){ return age / (3. + .30 * span); }
float sinkOf(float b, float tau){ return 4. * b * (1. - exp(-.25 * tau)); }
float tubeOf(float b, float tau, float age){ return b * (.035 + .15 * sqrt(tau) + .042 * min(tau, 9.)) + 1.1 * (1. - exp(-6. * age)); }
// The sheet they leave above them and what becomes of it: x wide across, y high, both as the reach of a bell; z its middle below the flight.
vec3 curtainOf(float b, float tau, float age, float life){ float s = sinkOf(b, tau); return vec3(.40 * b + mix(.05, .30, smoothstep(120., 520., life)) * max(0., age - 1.5 * age / max(tau, 1e-3)), .55 * s + .25 * b, -.5 * s); }
// How much ice it holds; held: age as a share of the life.
float curtainThere(float tau, float held, float life){ return smoothstep(.25, 2.2, tau) * mix(.24, .40 + 1.05 * smoothstep(5., 20., tau), smoothstep(120., 300., life)) * (1. - smoothstep(.45, 1., held)); }
// The noise repeats after its own length. Whoever goes along a trail goes askew through it and never meets the same again.
vec3 askew(vec3 p){ return vec3(p.x, p.y + .37 * p.x, p.z + .23 * p.x); }
// The pair wavers in three lengths at once, round the one that grows fastest: no wave is as long or as high as the next, some touch, some never do.
const vec3 WAVES = vec3(.7306, .5417, .9973), HEIGHTS = vec3(.60, .36, .30);
// How far a stretch of the pair has come: its waves grow by a power, touch at 1, and what has touched is one rope of cotton soon after. In one stretch early, in the next late.
float grownOf(float tau, float early){ return -3.1 + 1.05 * tau * (.35 + 1.3 * early); }
float tubesLeft(float g){ return 1. - smoothstep(.7, 3.2, g); }
float ropeOf(float b, float tau){ return b * (.70 + .05 * min(tau, 30.)); }
float ropeThere(float g, float tau, float age){ return smoothstep(.4, 2.2, g) * (1. - smoothstep(16., 40., tau)) * (1. - smoothstep(170., 460., age)); }
`;

export const iceVertex = (ENDS, FRESH, TRAFFIC) => /* glsl */ `
precision highp sampler3D;
uniform sampler3D uNoise;
attribute vec4 aP0, aT0, aI0, aP1, aT1, aI1;
attribute vec4 aW0, aW1; // wind, bank
uniform float uTime, uWall, uPx;
uniform vec3 uHighDir, uHighLight, uHighMoon; // sun above the air, moon
uniform vec2 uShear; // how much faster the wind blows a metre higher: east and south, 1/s
uniform vec2 uBendCenter; uniform float uBendK, uEyeY, uRefGroundY;
uniform vec2 uAirAgl; uniform float uAirCapFrac; uniform vec2 uAirLiftRange; uniform float uAirCapFar;
varying vec4 vAt;   // place in the cross-section: right, up; metres along; age
varying vec4 vForm; // strength, metres a pixel covers, the same along the trail, how much of a trail there is here
varying vec4 vWave; // angles of the three waves, how far they have grown (power of e)
varying float vEdge; // across the ribbon, -1..1
varying vec3 vEye, vWay, vSide, vWorld, vSun, vAir;
flat varying vec4 vWho; // span, the engines' share of half of it, seed, own or not
varying float vLife;
${FORM_GLSL}
// The sun as a trail at p sees it: it lies on the horizon of 11 km, not of the street, and its light has come through
// all the air on the way. White at noon, gold, then red when the street has long been in the shade.
vec3 sunUpThere(vec3 p, float k0){
  float s = dot(normalize(vec3((p.x - cameraPosition.x) / k0, 6371e3, (p.z - cameraPosition.z) / k0)), uHighDir), h = max(p.y, 0.), H = 8000.; s += .0105 * smoothstep(.12, -.02, s); // air bends the last rays
  float low = s < 0. ? (6371e3 + h) * sqrt(max(0., 1. - s * s)) - 6371e3 : h, here = exp(-h / H) / (abs(s) + .028);
  float air = s < 0. ? 71.4 * exp(-max(low, 0.) / H) - here : here;
  return uHighLight * exp(-vec3(.038, .088, .215) * air) * smoothstep(-900., 1800., low) + uHighMoon;
}
// The two directions between which a body round c is seen, as angles from m. ax: its reach; lean: how far it leans. Whoever is in it has it all round him.
float turnTo(vec2 a, vec2 b){ return atan(a.x * b.y - a.y * b.x, dot(a, b)); }
vec2 spread(vec2 m, vec2 c, vec2 ax, float lean){
  vec2 u = vec2(c.x - lean * c.y, c.y) / ax; float away = length(u), turn = mix(3.1, asin(min(1., 1. / away)), smoothstep(.5, 1.3, away)), C = cos(turn), Z = sin(turn);
  vec2 lo = vec2(C * u.x + Z * u.y, C * u.y - Z * u.x) * ax, hi = vec2(C * u.x - Z * u.y, C * u.y + Z * u.x) * ax; lo.x += lean * lo.y; hi.x += lean * hi.y;
  return turnTo(m, c) + vec2(turnTo(c, lo), turnTo(c, hi));
}
void main(){
  bool head = aP1.w >= ${ENDS.toExponential(1)};
  int kind = int(aI0.y) & 7;
  float life = aI0.z, now = aI0.y >= ${TRAFFIC}. ? uWall : uTime, last_ = aI1.z > 0. ? aI1.z : life, since = now - aP0.w, lasts = head ? since : aP1.w - aP0.w;
  gl_Position = vec4(2., 2., 2., 1.); // a whole piece at a time: one lost corner would drag a sliver across the picture
  if (kind < 1 || kind > 2 || lasts < 0. || since < 0. || life <= 0. || since - lasts > max(life, last_) || aT1.w < 0. || abs(aT0.w) + aT1.w < 1e-3) return;
  float from = 0., to = min(1., since / max(lasts, 1e-5)), join = (since - ${FRESH}.) / max(lasts, 1e-5);
  if (kind == 1) from = max(0., join); else to = min(to, join);
  if (to <= from) return;
  // Close behind the aircraft everything happens within metres: there the steps are short.
  float x = head ? 1. - (1. - position.x) * (1. - position.x) : position.x, side = position.y;
  float h = mix(from, to, x), age = max(0., since - h * lasts), h2 = h * h, h3 = h2 * h, k0 = length(viewMatrix[1].xyz);
  vec3 a = aP0.xyz, b3 = head ? a + aP1.xyz * since : aP1.xyz; float seg = distance(a, b3);
  vec3 c = a * (2. * h3 - 3. * h2 + 1.) + aT0.xyz * seg * (h3 - 2. * h2 + h) + b3 * (3. * h2 - 2. * h3) + aT1.xyz * seg * (h3 - h2);
  vec3 t = (b3 - a) * 6. * (h - h2) + (aT0.xyz * (3. * h2 - 4. * h + 1.) + aT1.xyz * (3. * h2 - 2. * h)) * seg;
  vec2 wind = mix(aW0.xy, aW1.xy, h); c.xz += wind * age; t.xz -= wind * lasts;
  float along = mix(aI0.x, head ? aI0.x + aI1.x * since : aI1.x, h), strength = mix(abs(aT0.w), aT1.w, h), seed = fract(aI0.y); life = mix(life, last_, h);
  vec4 w = modelMatrix * vec4(c, 1.); float height = w.y;
  // Far off the world falls away under the horizon, and trails sit with the aircraft that made them.
  float far = distance(w.xz, uBendCenter), drop = far * far * uBendK;
  float airborne = smoothstep(uAirAgl.x, uAirAgl.y, w.y - uRefGroundY), cap = mix(uAirCapFrac, uAirCapFar, smoothstep(uAirLiftRange.x, uAirLiftRange.y, far));
  w.y -= mix(drop, min(drop, max(0., w.y - uEyeY) * cap), airborne);
  // From here on in true metres from the eye; the camera stretches heights by k0.
  vec3 e = (w.xyz - cameraPosition) * vec3(1., k0, 1.) / k0, T = normalize(t * vec3(1., k0, 1.) + vec3(1e-6, 0., 0.)), S = normalize(vec3(-T.z, 0., T.x) + 1e-5), U = cross(S, T);
  // The pair hangs under the wings as they were banked, and comes level as it ages.
  float span = floor(aI0.w), b = pairOf(span), tau = tauOf(span, age), roll = mix(aW0.z, aW1.z, h) * (1. - smoothstep(2., 6., tau)); S = S * cos(roll) - U * sin(roll); U = cross(S, T);
  float r = tubeOf(b, tau, age), sink = sinkOf(b, tau); vec3 sheet = curtainOf(b, tau, age, life);
  // The air is never the same for long: in one stretch the waves come early, in the next they hardly come at all.
  vec4 slow = textureLod(uNoise, askew(vec3(along / (b * 95.), seed, .5)), 0.), far_ = textureLod(uNoise, askew(vec3(along * .00011, seed * 3.7, .2)), 0.);
  float g = grownOf(tau, slow.b), G = exp(min(g, 4.)), grown = min(1., G), left = tubesLeft(G), rope = ropeThere(G, tau, age), kx = dot(vec3(uShear.x, 0., uShear.y), S) * age, Rc = ropeOf(b, tau), ice = strength * curtainThere(tau, age / life, life);
  // Looked at across the way, from the eye: the line of flight, the sheet, the pair, and m, the middle of what is seen best of them: the pair or its rope while they are there, then the sheet.
  vec2 line = vec2(dot(e, S), dot(e, U)), veil = line + vec2(0., sheet.z), pair = line - vec2(0., sink), m = mix(veil, pair, smoothstep(0., .5, max(left, rope))) + 1e-4;
  float off = length(m), ahead = dot(e, T), dist = length(vec2(off, ahead)), px = dist / uPx, steep = off / dist;
  // The ribbon reaches as far as the bodies in it do, seen from here, and a pixel and a half further. Who flies among them has ice above and below him: there it goes round the eye.
  float half_ = mix(.5 * span * fract(aI0.w), .5 * b, smoothstep(.02, .35, tau)); vec2 body = 1.2 * max(left > 0. ? vec2(1.16 * half_ * (1. + .8 * grown), .55 * b * grown) + 1.5 * r : vec2(0.), rope > 0. ? vec2(1.7 * Rc, 1.7 * Rc + .3 * b) : vec2(0.)); bool both = body.x > 0. && ice > .003;
  vec2 ends = body.x > 0. ? spread(m, pair, body, 0.) : vec2(9., -9.); if (both || body.x <= 0.) { vec2 o = spread(m, veil, sheet.xy * sqrt(clamp(log(ice * 400. + 1e-9), .01, 4.4)), kx); ends = vec2(min(ends.x, o.x), max(ends.y, o.y)); }
  half_ = max(half_, 2. * px); float mid = .5 * (ends.x + ends.y) * (1. - (both ? smoothstep(2., 3., abs(turnTo(m, veil))) : 0.)), wide = max(ends.y - mid, mid - ends.x) + 1.6 * px / max(off, half_); wide = min(wide + smoothstep(2.8, 3.05, wide), 3.14159);
  // It stands as far off as the ice does, or a ray along the trail would meet it only beyond the aircraft: flat before the eye, and beside it no nearer than the two tubes.
  float turn = mid + side * wide; vec2 n = m / off, at = max(off / max(cos(turn), .6), half_) * (n * cos(turn) + vec2(-n.y, n.x) * sin(turn));
  vec3 p = S * at.x + U * at.y + T * ahead; w.xyz = cameraPosition + p * vec3(k0, 1., k0);
  // Haze between here and there takes the blue first.
  float eye = max(cameraPosition.y, 0.), rise = height - eye, thick = abs(rise) > 50. ? 6000. * (exp(-eye / 6000.) - exp(-max(height, 0.) / 6000.)) / rise : exp(-eye / 6000.);
  vAir = exp(-dist * thick * vec3(.9, 1.3, 2.1) * 1.2e-5);
  vSun = sunUpThere(vec3(c.x + modelMatrix[3].x, height, c.z + modelMatrix[3].z), k0);
  vAt = vec4(at - line, along, age);
  vForm = vec4(strength, px, px / max(steep, .12), mix(1., smoothstep(.18, .52, far_.a * .55 + far_.b * .5), smoothstep(60., 300., age)));
  vWave = vec4(along / b * WAVES + seed * vec3(40., 91., 23.) + vec3(9., -7., 11.) * (slow.a - .5), g); vEdge = side * mix(1., .8, smoothstep(1., 2., wide));
  vWho = vec4(span, fract(aI0.w), seed, aI0.y >= ${TRAFFIC}. ? 0. : 1.); vLife = life;
  vEye = p; vWay = T; vSide = S; vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(w.xyz, 1.);
}`;

export const iceFragment = /* glsl */ `
precision highp sampler3D;
uniform sampler3D uNoise;
uniform vec3 uSkyLight, uGroundLight, uHighDir;
uniform vec2 uShear;
varying vec4 vAt, vForm, vWave;
varying float vEdge;
varying vec3 vEye, vWay, vSide, vWorld, vSun, vAir;
flat varying vec4 vWho;
varying float vLife;
${OVERLAY_GATE_GLSL}
${FORM_GLSL}
float hg(float mu, float g){ return (1. - g * g) / pow(1. + g * g - 2. * g * mu, 1.5); }
float phase; // of this ray: ice throws most of the light forward
// n: outward; deep: optical depth toward the sun; open: 0 in a crease, 1 on a crown; turned: how a knob is turned to the sun, 1 = as the whole
vec3 lit(vec3 n, float deep, float open, float turned){
  float through = exp(-deep);
  return vSun * ((.060 * phase * mix(.25, 1., through) + .108 * through) * turned * mix(.62, 1.12, open) + .014) + mix(uGroundLight, uSkyLight, .5 + .5 * n.y) * .80 * mix(.55, 1.12, open);
}
// Billows of the size of the tube. The grain has a size in metres; as the tube grows, coarser grain takes over. Young ones are drawn out along the way: the jet and the whirl pull them.
// Our own trail runs past the camera at four metres a picture: there they are longer than that, or they would flicker.
float drawn(float i){ return 1. / (1. + (3. + 13. * vWho.w) * exp2(-.8 * max(0., i - 1.))); }
vec4 billows(vec3 m, float size, float lod){
  float i = floor(size); m *= exp2(-i);
  return mix(textureLod(uNoise, askew(m * vec3(drawn(i), 1., 1.)) + vec3(.13 * i, vWho.z, .37 * i), max(lod - i, 1.)), textureLod(uNoise, askew(m * .5 * vec3(drawn(i + 1.), 1., 1.)) + vec3(.13 * i + .13, vWho.z, .37 * i + .37), max(lod - i - 1., 1.)), size - i); // never the finest level: from near by its cells would show
}
void main(){
  vec3 D = normalize(vEye), T = normalize(vWay), S = normalize(vSide - T * dot(vSide, T)), U = cross(S, T);
  vec2 p = vAt.xy, d = vec2(dot(D, S), dot(D, U)), sun2 = vec2(dot(uHighDir, S), dot(uHighDir, U)); float dz = dot(D, T), q = max(dot(d, d), 2.5e-3), slant = 1. / sqrt(q), z = vAt.z, age = vAt.w;
  float span = vWho.x, seed = vWho.z, life = vLife, held = age / life, b = pairOf(span), tau = tauOf(span, age), r = tubeOf(b, tau, age), sink = sinkOf(b, tau), px = vForm.y, pl = max(vForm.z, px), strength = vForm.x;
  float mu = dot(D, uHighDir); phase = min(.32 * hg(mu, .82) + .68 * hg(mu, .38), 9.);
  float G = exp(min(vWave.w, 4.)), dry = smoothstep(.15, 1., held), left = tubesLeft(G), whole = 0., sum = 0.; vec3 light = vec3(0.);
  // A wave shorter than some pixels is an average, not a row of dots; and a trail as thin as a line is a line.
  vec3 k = WAVES / b, high = HEIGHTS * exp(-.12 * k * k * pl * pl); float close = smoothstep(.62, .16, px / b), grown = G / sqrt(sqrt(1. + G * G * G * G));
  // --- The two tubes, and the rope of lumps they fall into
  // Behind the nozzle the air is clear for a span or so; then the first ice hangs in strands, and they grow together. Our own begins at the nozzle, a breath, and grows evenly toward the eye:
  // the chase camera stands a dozen metres behind it, and strands would hang there as a cloud with a new shape in every picture.
  float starts = mix(.0035, .0004, vWho.w) * span, strands = 1. - smoothstep(starts, mix(3.4, 20., vWho.w) * starts, age), long_ = smoothstep(120., 300., life), ice = strength * smoothstep(starts, mix(1.8, 18., vWho.w) * starts, age) * (1. - smoothstep(mix(.12, .55, long_), 1., held)); // in dry air it thins out all the way, like the tail of a comet
  float Rc = ropeOf(b, tau), rope = ropeThere(G, tau, age);
  vec2 depths = ice * vec2(3.2 * left * sqrt(.10 * b / (r + .05 * b)), 1.55 * rope * sqrt(b / Rc)); float lod = log2(pl * 64.) + .6;
  float rolled = smoothstep(.02, .35, tau), half_ = mix(.5 * span * vWho.y, .5 * b, rolled), linked = smoothstep(.7, 1.8, G), round_ = mix(1., .40, linked), whirl = 14. * (1. - exp(-1.2 * tau)), tall = 1. / (1. + grown);
  for (int i = 0; i < 3; i++) {
    bool lumpy = i == 2; float depth = lumpy ? depths.y : depths.x; if (depth < .004) continue;
    float s = lumpy ? 0. : i == 0 ? 1. : -1., R0 = lumpy ? Rc : r, R = R0, t = 0., g = 1., lean = 0., lump = .5, zi = z; vec2 c = vec2(0., -sink);
    float every = b * (lumpy ? 23. : 9.); vec4 part = textureLod(uNoise, askew(vec3(z / every, seed + s * .21, .3)), max(lod - log2(every), 0.)); // this side of the pair is thicker here and thinner there
    for (int j = 0; j < 2; j++) {
      vec3 f = vWave.xyz + k * (zi - z), way = high * cos(f); float W = way.x + way.y + way.z;
      if (lumpy) { lump = clamp(.5 + (.22 * W + 1.5 * (part.b - .5)) * mix(.5, 1., close) * (1. - .5 * smoothstep(9., 26., tau)), 0., 1.); c = b * vec2(.9 * (part.a - .5), .10 + .10 * W + .5 * (part.b - .5)); c.y -= sink; R = Rc * (.78 + .44 * lump); }
      else {
        g = max((1. + grown * W) * tall, .002); c = vec2(s * half_ * (1. + .8 * grown) * pow(g, round_), -sink + .42 * b * mix(.65, 1., close) * grown * W);
        lean = half_ * round_ * pow(g, round_ - 1.) * grown * dot(high * k, sin(f)) * tall * (1. + .8 * grown);
      }
      t = dot(c - p, d) / q; zi = z + clamp(dz * t, -6. * R - b, 6. * R + b);
    }
    vec2 miss = p + d * t - c; miss.x /= sqrt(1. + min(lean * lean, 9.)); float rho2 = dot(miss, miss), detail = lumpy ? smoothstep(.17, .05, px / R) : smoothstep(.34, .12, px / R), Rl = R * (1. - .55 * dry), wide2 = .5 * Rl * Rl + .45 * px * px; // seen from afar it is a soft line, from near by a body
    if (rho2 > max(R * R * 2.1, 5. * wide2)) continue;
    // Where the pair has linked, the bridges between the rings thin out and tear.
    float here = depth * (lumpy ? .62 + .76 * lump : mix(1., mix(smoothstep(-.1, .75, g), smoothstep(.02, .40, g), close), linked * mix(.55, 1., close)));
    float line = here * .88 * Rl / sqrt(wide2) * exp(-rho2 / wide2) * .5 * slant, half_way = sqrt(max(R * R * 1.05 - rho2, 0.));
    float size = log2(R * 5.), rough = lumpy ? .75 : max(mix(.30, .85, smoothstep(.02, 1.4, tau)), mix(.95, .30, vWho.w) * strands), worn = lumpy ? .7 * dry * dry : max(1.1 * dry * dry, .55 * (1. - left)) + mix(.55, .10, vWho.w) * strands, fine = smoothstep(.05, .02, px / R), mild = smoothstep(.030, .006, px / R); // from a few metres off it is mist, not snow: softer knobs, a wider edge
    float ang = s * (whirl + zi * .0012), ca = cos(ang), sa = sin(ang), step_ = min(half_way * slant, 2.5 * R) * dz;
    for (int j = 0; j < 2; j++) {
      float near_ = j == 0 ? -1. : 1.; vec2 e = miss + d * slant * half_way * .80 * near_; float ze = zi + step_ * near_ * .8, grain = .5, turned = 1., tk = line; vec4 n = vec4(.076, .48, .5, .5);
      if (detail > 0.) {
        vec3 m = vec3(ze, ca * e.x - sa * e.y, sa * e.x + ca * e.y); n = billows(m, size, lod);
        grain = .5 + mix(1.7, 1.2, mild) * (n.g - .48) + mix(1.9, 1.1, mild) * (n.r - .076); if (fine > 0. && j == 0) grain += fine * .55 * (textureLod(uNoise, askew(m * vec3(.35, 1., 1.) * exp2(2. - floor(size))) + .5, max(lod + 2. - floor(size), 1.)).g - .48);
        // A second look a little way toward the sun says which side of a knob it shines on.
        if (j == 0) { vec4 n1 = billows(m + vec3(dot(uHighDir, T), ca * sun2.x - sa * sun2.y, sa * sun2.x + ca * sun2.y) * .30 * R, size, lod); turned = clamp(1. + 1.9 * (n.g - n1.g) + 1.7 * (n.r - n1.r), .35, 1.7); }
        float far_ = R * (1. + rough * (1.0 * (n.b - .5) + 1.0 * (n.g - .48) + mix(1.4, .8, mild) * (n.r - .076)) + 1.6 * (part.b - .5) * min(1., tau * 2.) - worn), chord = far_ < 0. ? 0. : sqrt(max(far_ * far_ - rho2, 0.));
        tk = mix(line, here * chord / (2. * R) * slant * smoothstep(-.06, (lumpy ? 1.3 : 1.05) + .55 * mild, chord / R) * (1. + .25 * mild), detail); grain = mix(.5, grain, detail); turned = mix(1., turned, detail);
      }
      tk *= smoothstep(.4 * R, 1.6 * R + 2., dot(vEye, D) + t + step_ * near_ * .8 / (abs(dz) > .05 ? dz : 1.)); if (tk < 1e-3) continue; // what drifts past the lens does not hide the way
      vec2 o = e / max(R, sqrt(rho2)); vec3 N = normalize(S * o.x + U * o.y - D * .15 + (vec3(n.ba, grain) - .47) * 1.1 * detail);
      float up_ = dot(o, sun2), way = max(0., -up_ + sqrt(max(up_ * up_ + 1.02 - dot(o, o), 0.))) * R; // how far the light has come through this body
      float shade_ = 0.; if (!lumpy) { vec2 other = vec2(-2. * c.x, 0.) - e; float at = max(dot(other, sun2), 0.) / max(dot(sun2, sun2), .05); vec2 by = other - sun2 * at; shade_ = at > 0. ? .8 * here * exp(-dot(by, by) / (R * R)) : 0.; }
      float cover = 1. - exp(-tk), seen = cover * exp(-whole * (j == 0 ? .3 : 1.)); light += lit(N, here * way / (2. * R) * 1.5 + shade_ + (1. - grain) * .5 * here * .4, clamp(grain, 0., 1.), turned) * seen; sum += seen; whole += tk;
    }
  }
  // --- The sheet above them, and the band the wind makes of it
  vec3 sheet = curtainOf(b, tau, age, life); vec2 thin = sqrt(sheet.xy * sheet.xy + .8 * px * px), lost = sheet.xy / thin; sheet.xy = thin; float kx = dot(vec3(uShear.x, 0., uShear.y), S) * age, kz = dot(vec3(uShear.x, 0., uShear.y), T) * age, old = smoothstep(4., 18., tau);
  float mass = strength * lost.x * lost.y * mix(1., vForm.w, .8) * curtainThere(tau, held, life);
  if (mass > .004) {
    // The ray through a bell that leans with the shear: closed form.
    vec2 o = p - vec2(0., sheet.z), P = vec2((o.x - kx * o.y) / sheet.x, o.y / sheet.y), V = vec2((d.x - kx * d.y) / sheet.x, d.y / sheet.y); float vv = max(dot(V, V), 1e-9), t = -dot(P, V) / vv; vec2 M = P + V * t; float bell = exp(-dot(M, M));
    float y = o.y + d.y * t, v = y / sheet.y, zs = z + dz * t - kz * y; // places in the ice itself: the wind has carried them, not changed them
    float spread = length(vec2(sheet.x, kx * sheet.y)) / b, tk = mass * bell * min(1. / (sqrt(vv) * sheet.y), 7.) / sqrt(1. + .30 * spread * spread) * smoothstep(-1.3, 1.3, (dot(vEye, D) + t) * sqrt(vv)); // what lies behind the eye does not count
    if (tk > 3e-4) {
    // One soft body, firm above, ragged below. Its lumps are as long as it is wide or longer; what is finer shows from near by only and is faint.
    float wide = max(2. * sheet.y, 3. * b), near_ = smoothstep(.030, .008, px / wide), across = M.x * sheet.x;
    vec4 w = textureLod(uNoise, askew(vec3(zs / 7300., y / 5000. + seed * 3., .2)), max(lod - 12.8, 0.)), n = textureLod(uNoise, askew(vec3(zs * .42, y * .8, across * .6) / (4.6 * wide) + seed * 5.), max(lod - log2(11. * wide), 0.));
    float soft = 1.1 * (n.b - .5) + 1.1 * (w.b - .5), rag = 1.3 * (n.a - .5) + 1.2 * (w.a - .5), grain = .5;
    if (near_ > 0.) { vec4 f = textureLod(uNoise, askew(vec3(zs * .6, y, across) / (1.5 * wide) + seed * 7.), max(lod - log2(1.5 * wide), 0.)); grain += near_ * (.9 * (f.b - .5) + .8 * (f.g - .48)); rag += near_ * .9 * (f.a - .5); }
    float top = 1. - smoothstep(.40, 1.30, v + .35 * soft), hem = smoothstep(-1.75, -.10, v + 1.5 * rag);
    tk *= mix(1. + .35 * soft, (1. + .75 * soft) * mix(.55, 1.15, hem) * hem * 1.25, old) * mix(1., .55 + .9 * grain, .5 + .5 * old) * mix(1., top, .85);
    if (tk > 1e-3) { float cover = 1. - exp(-tk), seen = cover * exp(-whole); vec3 N = normalize(U * (.4 + v) + S * M.x * .5 - D * .3); light += lit(N, tk * .7 + max(0., -v) * .25 * tk, clamp(grain + .35 * soft, 0., 1.), 1.) * seen; sum += seen; whole += tk; }
    }
  }
  float alpha = 1. - exp(-whole); if (sum > 0.) light /= sum;
  alpha *= 1. - smoothstep(.86, 1., abs(vEdge));
  if (alpha < .002) discard;
  alpha *= ovCloudGate(vWorld);
  gl_FragColor = vec4(light * vAir * alpha, alpha * vAir.g);
}`;
