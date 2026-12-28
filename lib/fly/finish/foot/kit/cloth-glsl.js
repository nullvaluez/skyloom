import { CRINKLE } from './crinkle.js';
import { ARC, CELLS, CHORD, HALF, HALVES, LINES_AT, LIP, LOW, PORTS, RADIUS, ROWS, STANDS, THICK, TOP } from './pattern.js';
import { KIND, YARN } from './wing.js';

/**
 * The program of the wing. The vertex half hangs every point between its nodes (wing.js, pose.js). The fragment half is a closed formula for the light in a
 * ram-air wing: a point of the lower skin looks once back along the sun, through which place of the upper skin, over which ribs or through which open nose
 * the light has come. No texture, no shadow map. Everything in the frame of the canopy, metres.
 *
 * The numbers of LOOK are a fit to a path tracer's pictures of the same wing under four suns (art/finish/foot/look/); scripts/finish/verify-kit-look.mjs holds them.
 */
export const LOOK = {
  straight: 0.353, beam: 0.453, // of what a skin lets through goes straight on, the rest leaves it in all directions; and how much of the sun's beam arrives like that
  near: 0.312, // of what the upper skin spreads arrives on the lower one
  weft: 0.479, soft: 0.562, // the dark band of the upper skin in that glow: how much of it, how wide it has grown (m)
  nose: 1.5, tint: 0.696, // light through the open noses, and how much of the dye it has taken on
  bounce: 1.8, // it goes on between two skins of one colour
  bleed: 0.246, reach: 0.40, // the next cell shines through the rib: how much, how far (m)
  valley: 1, from: 0.254, self: 1.109, // over the ribs without lines the lower skin lies in a valley: no sky gets there, but the glow of both flanks
  low: 0.913, side: 0.671, gloss: 0.015, // light on the lower skin from the land, from the sides, and what of it nylon mirrors
  other: [0.467, 0], // the glow of the other half of the wing, in the middle and what comes on top toward the ends
  rib: 0.086, // what a rib leaves of the beam
  nose_: -1.243, tail: 1.54, // m: where the wing ends for a beam that passes it
  bows: [0.035, 0.05], // m the lower and the upper skin bulge between ribs
  eases: 0.46, used: 6, // how far the eye gets used to the cloth over one, and up to how much too dark; not of the path tracer
  lobe: 0.20, disc: 900 * 0.38 ** 2, // rad: what goes straight on is a glow of this width round the sun; and the trace of its disc (image/sun-glare.js) that comes through both skins
};
const f = (x) => { const s = String(Number(x.toPrecision(7))); return /[.e]/.test(s) ? s : `${s}.`; }, V = (list) => list.map(f).join(', ');
const PEAK = 1 / (Math.PI * LOOK.lobe ** 2), INSIDE = (RADIUS + 0.12) ** 2, SEWN = LINES_AT.map((r) => LOW[r - LIP]); // INSIDE: from here to the shoulders, squared, a place lies under the arch
const HEAD = /* glsl */ `precision highp float; precision highp int; precision highp sampler2D;
uniform vec3 uEye; uniform float uTime; // the eye; s
`;

const SHEET = 'const vec2 SHEET = vec2(.74, .58);'; // m: the slider, from ring to ring and from front to back
export const VERTEX = /* glsl */ `${HEAD}${SHEET}
uniform sampler2D uNodes; uniform mat4 uViewProj; uniform float uBag, uWide, uLimp; // uLimp: 0..1, the pilot chute has no air in it and lies on the ground.
// // uWide: m a pixel at 1 m, where the lines are drawn for themselves: they are cut a pixel wider than they are, for their soft edge
in vec4 position, aRows, aWeight, aSlope, aRows2, aWeight2;
out vec3 vP, vU, vV, vW; out vec4 vAt; flat out ivec2 vKind;
// vP: the point; vU, vV: along the span and along the chord, m for a half cell and for the whole chord; vW: from rib to rib, of a line how wide, of a strap or a hard thing which way it looks; vAt: u, v, height of the cell here, m this place went since the last picture
invariant gl_Position;
vec4 node(float i) { return texelFetch(uNodes, ivec2(int(i + .5), 0), 0); }
vec3 four(vec4 rows, vec4 w) { return node(rows.x).xyz * w.x + node(rows.y).xyz * w.y + node(rows.z).xyz * w.z + node(rows.w).xyz * w.w; }
// One row of a half cell: a bow through rib, middle and rib. w, d: shares of the three in the place and in the slope; s, g: of this row along the chord.
void lay(float row, float s, float g, vec3 w, vec3 d) {
  float o = position.w * ${f(2 * ROWS)} + row; vec4 a = node(o), b = node(o + ${f(ROWS)}), c = node(o + ${f(2 * ROWS)});
  vec3 m = a.xyz * w.x + b.xyz * w.y + c.xyz * w.z, n = vec3(a.w, b.w, c.w), went = floor(n);
  vP += m * s; vV += m * g; vU += (a.xyz * d.x + b.xyz * d.y + c.xyz * d.z) * s; vW += (c.xyz - a.xyz) * s; vAt.zw += vec2(dot(n - went, w), dot(went, w) * .001) * s;
}
void main() {
  int kind = int(position.z + .5); vKind = ivec2(kind, int(position.w + .5)); vAt = vec4(position.xy, 0., 0.); vP = vU = vV = vW = vec3(0.);
  if (kind <= ${KIND.LOW}) {
    float t = position.x - position.w; vec3 w = vec3((1. - t) * (1. - 2. * t), 4. * t * (1. - t), t * (2. * t - 1.)), d = vec3(4. * t - 3., 4. - 8. * t, 4. * t - 1.);
    lay(aRows.x, aWeight.x, aSlope.x, w, d); lay(aRows.y, aWeight.y, aSlope.y, w, d); lay(aRows.z, aWeight.z, aSlope.z, w, d); lay(aRows.w, aWeight.w, aSlope.w, w, d);
    vP += normalize(cross(vV, vU) + vec3(0., 1e-5, 0.)) * (kind == ${KIND.TOP} ? 1. : -1.) * max(0., .007 - .25 * vAt.z); // an empty cell is two cloths one on the other, not two in one place
  } else if (kind <= ${KIND.STAB}) { // what hangs between two edges
    vec3 a = four(aRows, aWeight), b = four(aRows2, aWeight2); vP = mix(a, b, position.w); vU = b - a; vV = four(aRows, aSlope); vAt.zw = vec2(position.w, floor(node(aRows.y).w) * .001);
  } else if (kind == ${KIND.LINE}) {
    vec4 a = node(aRows.x), b = node(aRows.y); a.xyz += aSlope.xyz; b.xyz += aWeight2.xyz; vV = b.xyz - a.xyz; float far, reach = length(vV); vV /= max(reach, 1e-5);
    vP = a.xyz + vV * reach * aRows.z;
    if (aRows2.z > .5) { // through its nodes in a curve
      float t = aRows.z, r = 1. - t; vec3 g = (b.xyz - node(aRows2.x).xyz) * .5, h = (node(aRows2.y).xyz - a.xyz) * .5; vP = a.xyz * (1. + 2. * t) * r * r + b.xyz * t * t * (3. - 2. * t) + (g * r - h * t) * t * r; vV = normalize((b.xyz - a.xyz) * 6. * t * r + g * r * (1. - 3. * t) + h * t * (3. * t - 2.) + vV * 1e-5);
    }
    vec3 eye = uEye - vP; far = length(eye);
    vU = cross(vV, eye); vU /= max(length(vU), 1e-5); // it faces the eye
    vP += vU * aRows.w * (aWeight.x + uWide * far); vW = vec3(aWeight.x); vAt = vec4(aRows.w, reach * aRows.z, aWeight.y, floor(mix(a.w, b.w, aRows.z)) * .001);
  } else if (kind == ${KIND.STRAP}) { // it lies flat to the side, and is as thick as it is
    vec4 a = node(aRows.x), b = node(aRows.y); vV = b.xyz - a.xyz; float reach = length(vV); vV /= max(reach, 1e-5); reach -= aSlope.w; vU = normalize(vec3(0., 0., 1.) - vV * vV.z); vec3 n = cross(vU, vV);
    vP = a.xyz + vV * reach * aRows.z + vU * position.x * aWeight.x + n * aWeight.y; vW = vU * aRows2.x + n * aRows2.y; vAt = vec4(position.x * aWeight.x, reach * (1. - aRows.z), aWeight.x, floor(mix(a.w, b.w, aRows.z)) * .001);
  } else if (kind == ${KIND.HARD}) { // turned as the strap that holds it
    vec4 c = node(aRows.x); vec3 y = normalize(c.xyz - node(aRows.y).xyz), x = normalize(vec3(0., 0., 1.) - y * y.z), z = cross(x, y);
    vP = c.xyz + x * aWeight.x + y * aWeight.y + z * aWeight.z; vW = x * aSlope.x + y * aSlope.y + z * aSlope.z; vAt.zw = vec2(aRows.z, floor(c.w) * .001);
  } else if (kind == ${KIND.SLIDER}) { // four corners, front left and round, and the middle, which the wind fills
    vec3 a = node(aRows.x).xyz, b = node(aRows.x + 1.).xyz, c = node(aRows.x + 2.).xyz, d = node(aRows.x + 3.).xyz; vec4 e = node(aRows.x + 4.);
    vec2 q = (position.xy * SHEET - .028) / (SHEET - .056), r = max(4. * q * (1. - q), 0.); vec3 up = e.xyz - (a + b + c + d) * .25 + .010 * sin(uTime * 41. + q.x * 9.) * sin(uTime * 29. + q.y * 7.), out_ = normalize(cross(d - a, b - a)); out_ *= out_.y < 0. ? -1. : 1.;
    vP = mix(mix(a, b, q.x), mix(d, c, q.x), q.y) + up * r.x * r.y; vAt.w = floor(e.w) * .001;
    vU = mix(b - a, c - d, q.y) + up * 4. * (1. - 2. * q.x) * r.y; vV = mix(d - a, c - b, q.x) + up * 4. * (1. - 2. * q.y) * r.x;
    vec2 loose = sqrt(clamp(1. - vec2(length(b - a) + length(c - d), length(d - a) + length(c - b)) * .5 / SHEET, 0., .7)) * vec2(.030, .040) * (1. - (1. - r.x) * (1. - r.y)), w = vec2(18.85, 15.71), o = q * w + vec2(1.1 * sin(q.y * 4.) - uTime * 11., 1.3 * sin(q.x * 5. + uTime * 9.) + uTime * 14.); // where its rings come closer than it is wide, it lies in folds
    vP += out_ * dot(loose, sin(o)); vU += out_ * loose.x * w.x * cos(o.x); vV += out_ * loose.y * w.y * cos(o.y);
  } else { // the pilot chute, a bowl open toward the bag; the bag, a flat pillow on the bridle, limp once the wing is out of it
    vec4 c = node(aRows.x); vec3 z = c.xyz - node(aRows.y).xyz; z /= max(length(z), 1e-4); vec3 x = normalize(cross(vec3(0., 1., .013), z)), y = cross(z, x); bool bowl = kind == ${KIND.CHUTE};
    float o = position.x * 6.2831853, q = position.y * (bowl ? 1.35 : 3.1415927), big = smoothstep(.05, .7, length(c.xyz));
    vec3 s = bowl ? vec3(.36) : vec3(.18, uBag, .14), r = vec3(cos(o) * sin(q), sin(o) * sin(q), cos(q)), n = normalize(r / s); if (!bowl) r = sign(r) * pow(abs(r), vec3(.5));
    vP = c.xyz + (x * r.x * s.x + y * r.y * s.y + z * (r.z - (bowl ? .6 : 0.)) * s.z) * big; n = x * n.x + y * n.y + z * n.z; if (bowl) { float flat_ = -${f(STANDS)} + .012 + .05 * r.z + .016 * sin(o * 5.) * sin(q * 4.); vP = mix(vP, vec3(vP.x, flat_, vP.z), uLimp); n = normalize(mix(n, vec3(.35 * cos(o * 5.) * sin(q * 4.), 1., .35 * sin(o * 5.) * cos(q * 4.)), uLimp)); }
    vU = cross(vec3(.01, 1., .02), n); vV = cross(n, vU); vAt.w = floor(c.w) * .001;
  }
  gl_Position = uViewProj * vec4(vP, 1.);
}`;

/** The inside of a cell. */
const CELL = /* glsl */ `
float hole(float v, float y, float high) { // over 0 in a hole of a rib. v: share of the chord, y: m over the lower skin, high: the rib there
  const vec4 at[3] = vec4[3](${PORTS.map((p) => `vec4(${V(p)})`).join(', ')});
  float most = 0.; for (int i = 0; i < 3; i++) { vec2 q = vec2((v - at[i].x) * ${f(CHORD)}, y - at[i].y * high) / at[i].zw; most = max(most, 1. - dot(q, q)); }
  return most;
}
float rise(float v) { float x = clamp(v, .02, 1.); return ${f(10 * THICK * CHORD)} * (.2969 * sqrt(x) - .126 * x - .3516 * x * x + .2843 * x * x * x - .1036 * x * x * x * x); } // m of a rib over the lower skin
float bow(float v, float f) { return 4. * f * (1. - f) * smoothstep(0., .08, v) * (1. - smoothstep(.8, 1., v)); } // how far a skin bulges between two ribs, 0..1
bool open(vec4 at) { float high = rise(at.y); return at.x > .5 && at.x < ${f(HALVES - 0.5)} && hole(at.y, at.z * high, high) > .62; } // the holes one sees are smaller than those the light is reckoned with: large ones are eyes`;

/** What shows only a share of itself, a wing that has come late or is let go; and what the rebuild has to know of a place (image/resolve.js). */
export const GONE = /* glsl */ `
uniform vec3 uGone; // the share that is gone, the noise of this picture, 1 in the cabin's slice of depth and 0 in the world
void fades() { if (uGone.x > 0. && fract(52.9829189 * fract(dot(gl_FragCoord.xy + uGone.y, vec2(.06711056, .00583715)))) < uGone.x) discard; }
float tag(float went, float px) { return uGone.z < .5 ? uGone.x > 0. ? 16. : 0. : 1. + .9 * smoothstep(.4, 5., went / max(px, 1e-5)); } // went: m this place of the cloth has moved by itself: so much of the picture before is worth nothing here`;

/** The slider as it is cut: straight in front, both sides and the back cut in a curve, round at its rings. */
const CUT = /* glsl */ `
${SHEET}
/** m from the side, from the back edge, from the front edge, from the middle of the nearest ring; below 0 is outside. */
vec4 cut(vec2 at) {
  vec2 p = at * SHEET, e = min(p, SHEET - p) - .028, t = clamp((p - .05) / (SHEET - .10), 0., 1.); t *= 1. - t;
  float r = length(e), round_ = e.x < 0. && e.y < 0. ? .036 - r : 1.;
  return vec4(min(min(p.x, SHEET.x - p.x) - .27 * t.y, round_), SHEET.y - p.y - .07 * t.x, p.y, r);
}
bool cutAway(vec4 c) { return min(c.x, c.y) < 0. || c.w < .0125; }`;

export const DEPTH = /* glsl */ `${HEAD}
in vec4 vAt; flat in ivec2 vKind; out vec4 oColor;
${CELL}${CUT}${GONE}
void main() { fades(); if (vKind.x == ${KIND.RIB} && open(vAt) || vKind.x == ${KIND.SLIDER} && cutAway(cut(vAt.xy))) discard; oColor = vec4(1.); }`;

/** Light on the wing and on what hangs under it (light.js). */
export const LIGHT = /* glsl */ `
uniform vec3 uToSun, uSun, uUp, uFlat; // to the light and its irradiance; what is up; the light's side, level
uniform vec3 uAmb[5], uFront, uUnder; // sky and land as in image/chunk.js flyAmbient: from above, below, the light's side, the other one, the sides; on a wall that looks ahead; from above where the wing hides most of the sky
uniform vec3 uTop[5], uLow[5], uTint; // dyes from the middle cell to the ends; what light keeps on its way through both skins, a mean over the wing
uniform vec4 uNylon; // of one skin: gain and power of its dye in what it sends back, and in what it lets through (NYLON in dyes.js)
uniform vec3 uLamp, uLook; uniform float uPx, uOpen, uBright; // of the helmet, at 1 m, and where it shines; m a pixel at 1 m; how far the wing stands; what is bright in this picture
const float PI = 3.14159265;
vec3 ambient(vec3 n) {
  float y = dot(n, uUp), a = dot(n, uFlat), yy = y * y, aa = a * a;
  return yy * (y > 0. ? uAmb[0] : uAmb[1]) + aa * (a > 0. ? uAmb[2] : uAmb[3]) + max(0., 1. - yy - aa) * uAmb[4];
}
// Nylon: what a dye sends back, and what it lets through.
vec3 back(vec3 c) { return uNylon.x * pow(c, vec3(uNylon.y)) + .010; }
vec3 through(vec3 c) { return uNylon.z * pow(c, vec3(uNylon.w)) + .004; }
int from(float cell) { return int(min(4., abs(cell - 4.)) + .5); } // how far a cell is from the middle one
vec3 dye(bool top, float cell, float v, float soft) { // the upper skin wears a dark band that only shows against the light
  int a = from(cell); if (!top) return uLow[a];
  float s = soft / ${f(2 * CHORD)} + .001; return a == 4 ? uTop[4] : mix(uTop[a], uTop[4], smoothstep(.245 - s, .245 + s, v) * (1. - smoothstep(.355 - s, .355 + s, v)));
}
float tape(float d, float w, float soft) { return clamp((w - abs(d)) / soft + .5, 0., 1.); }
/** What is left of the light where cloth lies on cloth: seams over the ribs, hems, tapes, the squares where lines are sewn on. */
float seams(float u, float v, bool top, float px) {
  float f = fract(u), edge = min(f, 1. - f) * ${f(HALF)}, loaded = (mod(floor(u), 2.) < .5 ? f : 1. - f) * ${f(HALF)}, s = max(px, .0015), sv = s / ${f(CHORD)} + .001;
  bool game = uBright > 0.; float big = game ? .5 : 1.; // beside the path tracer the seams of its cloth
  float d = (1. - .62 * tape(edge, .0065, s)) * (1. - .5 * tape(v - (top ? ${f(TOP[0])} : ${f(LOW[0])}), .008, sv)) * (1. - .55 * tape(v - 1., .006, sv));
  if (top) return d * (1. - .3 * tape(v - .40, .003, sv)) * (1. - .3 * tape(v - .72, .003, sv));
  vec4 at = vec4(${V(SEWN)}), q = 1. - .72 * clamp((.015 * big - abs(v - at)) / sv + .5, 0., 1.) * tape(loaded, .024 * big, s);
  if (game) d *= (1. - .42 * tape(v - at.y, .0042, sv)) * (1. - .42 * tape(v - at.w, .0042, sv));
  return d * q.x * q.y * q.z * q.w * (1. - .42 * tape(v - at.x, .0042, sv)) * (1. - .42 * tape(v - at.z, .0042, sv));
}
float mouth(float v) { float d = max(0., v - .03) * ${f(CHORD)}; return .5 * (1. - d / sqrt(d * d + .0676)); } // how much of the sky ahead the inside of a cell sees through its nose
/** 1 where the wing stands between a place and the sun. r2: how far it is from the shoulders, squared, 0 for a place of the wing itself; H: where that light goes through it. */
float arch(vec3 P, float r2, out vec3 H) {
  float a = max(dot(uToSun.xy, uToSun.xy), 1e-4), b = dot(P.xy, uToSun.xy), c = min(0., dot(P.xy, P.xy) - r2), t = (-b + sqrt(max(b * b - a * c, 0.))) / a, s;
  H = P + t * uToSun; s = abs(atan(H.x, H.y));
  return t < .05 ? 0. : uOpen * (1. - smoothstep(.98, 1.02, s)) * smoothstep(${f(LOOK.nose_ - 0.03)}, ${f(LOOK.nose_ + 0.03)}, H.z) * (1. - smoothstep(${f(LOOK.tail - 0.04)}, ${f(LOOK.tail + 0.04)}, H.z));
}
/** Under the wing: what is left of the sun, through both skins; and the light from round about, with the wing's glow in place of the sky it hides. */
vec3 sunUnder(vec3 P) {
  vec3 H; float a = arch(P, ${f(INSIDE)}, H), cell = clamp(floor((atan(H.x, H.y) / ${f(ARC)} + 1.) * ${f(CELLS / 2)}), 0., ${f(CELLS - 1)}), v = H.z / ${f(CHORD)} + .27;
  return uSun * mix(vec3(1.), ${f(LOOK.straight ** 2)} * through(dye(true, cell, v, .1)) * through(dye(false, cell, v, .1)), a);
}
vec3 under(vec3 n) { float y = max(0., dot(n, uUp)); return ambient(n) + y * y * (uUnder - uAmb[0]); }
vec3 torch(vec3 P, vec3 n, vec3 eye) { vec3 d = uEye - P; return uLamp * max(0., dot(n, eye)) * smoothstep(.80, .97, -dot(eye, uLook)) / max(dot(d, d), .05); }
float toward(vec3 eye) { float off = length(eye + uToSun) / ${f(LOOK.lobe)}; return exp(-off * off) * ${f(PEAK)}; } // of what goes straight on: the glow round the sun
/** One cloth in the air, lit from both sides. behind: the light round about on its other side. */
vec3 single(vec3 P, vec3 n, vec3 eye, vec3 R, vec3 T, vec3 sun, vec3 around, vec3 behind) {
  float d = dot(n, uToSun); vec3 b = sun * max(-d, 0.);
  return ((sun * max(d, 0.) + around + torch(P, n, eye)) * R + (b * ${f(1 - LOOK.straight)} + behind) * T) / PI + b * ${f(LOOK.straight)} * T * toward(eye);
}`;

export const GEAR = /* glsl */ `
/** Polished metal: what stands round about, and the sun in it. tint: brass is no steel */
vec3 steel(vec3 P, vec3 n, vec3 eye) {
  vec3 r = reflect(-eye, n); float edge = 1. - max(dot(n, eye), 0.);
  return (under(r) * (.50 + .45 * edge * edge * edge) + torch(P, n, eye) * .5 + sunUnder(P) * (.18 * max(dot(n, uToSun), 0.) + 16. * pow(max(dot(r, uToSun), 0.), 90.))) / PI;
}
float speck(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
/** Wear and dirt: soft patches, 0..1. */
float mottle(vec2 p) { vec2 i = floor(p), t = p - i; t *= t * (3. - 2. * t); return mix(mix(speck(i), speck(i + vec2(1., 0.)), t.x), mix(speck(i + vec2(0., 1.)), speck(i + 1.), t.x), t.y); }
/** Webbing: threads that run along it and dive under those across, side by side by half a float, or by a quarter there and back: herringbone. p: m across from its middle and along it; t: how wide a thread is, how far it floats. -> how it leans across and along, how much light gets down to it, how much of all this one can see from here. */
vec4 woven(vec2 p, vec2 t, bool herring, float px) {
  float fine = 1. - smoothstep(.20, .48, px / t.x), i = floor(p.x / t.x); vec2 q = vec2(fract(p.x / t.x), fract(p.y / t.y + (herring ? abs(mod(i, 8.) - 4.) * .25 : mod(i, 2.) * .5))) * 2. - 1.;
  float deep = max(abs(q.x), q.y * q.y); return vec4(vec2(q.x * .62, q.y * abs(q.y) * .55) * fine, mix(.90, 1.06 - .50 * smoothstep(.45, 1., deep), fine), fine);
}
/** Its colour and lean, with the edge it is woven to: there the thread across turns back. half_: m from its middle to its edge. */
vec4 webbed(vec2 p, vec2 t, bool herring, float half_, float px) {
  vec4 w = woven(p, t, herring, px); float e = half_ - abs(p.x), s = max(px, .0002), hem = 1. - smoothstep(.0007, .0010 + s, e), turns = fract(p.y / (t.y * 1.5)) * 2. - 1.;
  w.xy = mix(w.xy, vec2(sign(p.x) * .5, turns * .55 * w.w), hem); w.z *= mix(1., 1. - .35 * w.w * turns * turns, hem) * (1. - .30 * exp(-pow((e - .00115) / (.00022 + .5 * px), 2.))); return w;
}
/** Threads that shine: nylon has its gleam across the way it runs. */
vec3 gleam(vec3 T, vec3 n, vec3 eye, vec3 sun) { float a = dot(T, normalize(eye + uToSun)), e = 1. - max(dot(n, eye), 0.); return (sun * max(dot(n, uToSun), 0.) * .16 * pow(max(0., 1. - a * a), 26.) + under(reflect(-eye, n)) * (.018 + .16 * e * e * e)) / PI; }
/** A row of stitches. q: m beside it and along it; r: half a thread. -> how much of a thread lies here, and how it leans */
vec2 sewn(vec2 q, float pitch, float r, float px) { float on = smoothstep(.44, .36, abs(fract(q.y / pitch) - .5)); return vec2(clamp((r - abs(q.x)) / max(px, 1e-5) + .5, 0., 1.) * mix(.72, on, clamp(pitch * .25 / max(px, 1e-5) - .4, 0., 1.)), clamp(q.x / r, -1., 1.)); }
/** The same along a line from a to b. */
vec2 sewn(vec2 p, vec2 a, vec2 b, float pitch, float r, float px) { vec2 d = normalize(b - a), q = p - a; float s = dot(q, d); return s < 0. || s > length(b - a) ? vec2(0.) : sewn(vec2(q.x * d.y - q.y * d.x, s), pitch, r, px); }
/** The webbing of a riser: herringbone, two threads of the bright dye, at its end sewn back on itself. at: m across and from the link; half_: m to its edge; n: which way it looks. */
vec3 webbing(vec2 at, float half_, vec3 U, vec3 V, inout vec3 n, float px) {
  vec4 w = webbed(at, vec2(.00092, .0034), true, half_, px); float s = max(px, .0003), x = abs(at.x); n = normalize(n + U * w.x + V * w.y);
  vec3 c = mix(uTop[4] * .34 + .014, uTop[2] * .72, tape(x - .62 * half_, .00092, s)) * w.z * (.80 + .4 * mottle(at * 160.));
  float zig = abs(fract(at.y / .0062) - .5) * 4. - 1.; vec2 k = sewn(vec2((at.x - half_ * .66 * zig) * .62, at.y), .0021, .00042, px); k.x *= step(.004, at.y) * step(at.y, .052);
  return mix(c, vec3(.018), k.x * .92) * (1. - .45 * tape(at.y - .0545, .0010, s));
}`;

/** What makes it cloth from near by: gathers along the seams, folds that run from where it is held, threads. */
const WEAVE = /* glsl */ `
const float WRINKLED = 1.;
vec3 silk = vec3(0.); float crease = 1.; // what the satin of the cloth mirrors here; how much brighter a wrinkle makes this place than the cloth round it
float hash(float n) { return fract(sin(n * 12.9898) * 43758.547); }
float noise(float x, float s) { float i = floor(x) + s * 57., t = fract(x); t *= t * (3. - 2. * t); return mix(hash(i), hash(i + 1.), t) * 2. - 1.; }
/** Slope of the folds round a place that is held. q: m from it; n: how many of them in a half turn. */
vec2 folds(vec2 q, float n, float reach, float s) { float r = length(q) + 1e-4; return vec2(-q.y, q.x) / r * sin(atan(q.y, q.x) * n + s) * exp(-r * r / (reach * reach)) * smoothstep(.01, .05, r); }
/** Slope of the small wrinkles of a skin, across and along. x: m along the chord, a: m from the left rib, h: number of the half cell; low: the skin with the lines; full: how high the cell stands. */
vec2 wrinkles(float x, float a, float h, float v, bool low, float full, float px) {
  float b = ${f(HALF)} - a, fine = 1. - smoothstep(.006, .014, px), odd = mod(h, 2.), l = noise(x * 7., h), r = noise(x * 7., h + 1.);
  // Gathers: here and there a few, no comb.
  float left = max(0., .45 + .8 * noise(x * 11., h + 20.)) * mix(.27, .16, odd), right = max(0., .45 + .8 * noise(x * 11., h + 21.)) * mix(.16, .27, odd);
  vec2 s = vec2(0., fine * (left * cos(170. * x + 11. * l) * exp(-a / (.03 + .05 * left)) + right * cos(170. * x + 11. * r) * exp(-b / (.03 + .05 * right))));
  float at = v < .25 ? ${f(SEWN[0])} : v < .52 ? ${f(SEWN[1])} : v < .75 ? ${f(SEWN[2])} : ${f(SEWN[3])}; // the nearest line
  if (low) s += .30 * folds(vec2(odd < .5 ? a : -b, x - at * ${f(CHORD)}), 9., .17, h * 1.7 + at * 9.);
  s += .055 * vec2(sin(x * 19. + a * 31. + 3. * l), sin(a * 24. - x * 15. + 2. * r));
  if (uBright > 0.) { // where the air presses, wrinkles from rib to rib; a limp cell lies in larger folds of the same cloth
    float stands = smoothstep(.35, .85, full), way = odd < .5 ? 1. : -1., t = odd < .5 ? a / ${f(HALF)} : b / ${f(HALF)};
    vec2 tight = crinkle(v, t, low ? h : h + 5., px), limp = crinkle(mod(h * .37, .6) + v * .4, .2 + .6 * t, h + 7., px * .4);
    s = mix(s + 1.3 * limp * vec2(way, 1.), WRINKLED * tight * vec2(way, 1.), stands);
  }
  s.y += .11 * smoothstep(.70, 1., v) * sin(x * 27. - uTime * 66. + h * 2.1 + 2. * l); // the tail trembles
  return s;
}
float threads(vec2 q, float px) { vec2 d = abs(fract(q / .0066) - .5) * .0066; return 1. - .17 * (1. - smoothstep(.0014, .0036, px)) * max(tape(d.x, .0005, max(px, .0004)), tape(d.y, .0005, max(px, .0004))); } // ripstop`;

const SKINS = /* glsl */ `
/** Satin: what woven nylon mirrors, of the sky and the land round about, and of the sun, a broad gleam and a narrow one. sun: how much of it reaches this place, with its cosine. */
vec3 satin(vec3 n, vec3 eye, float sun) {
  float e = 1. - clamp(dot(n, eye), 0., 1.), c = max(dot(n, normalize(eye + uToSun)), 0.); e *= e;
  return ((.03 + .30 * e * e) * ambient(reflect(-eye, n)) + uSun * sun * (.10 * pow(c, 14.) + .30 * pow(c, 90.))) / PI;
}
float sewnIn(float u, float v, bool top, float px) { return pow(seams(u, v, top, px), uBright > 0. ? 1.5 : 1.); } // the eye that gets used to the dark would lose them
/** The lower skin. W: from rib to rib, V: along the chord, m; h: number of the half cell, f: way across it; full: how high the cell stands against what it should. */
vec3 lower(vec3 P, vec3 N, vec3 W, vec3 V, float h, float f, float v, float full, vec3 eye, float px) {
  float u = h + f, odd = mod(h, 2.), cell = floor(h * .5), fold = odd < .5 ? f : 1. - f, wide = max(length(W) * 1.07, .02), deep = max(length(V), .1); // fold: 0 at the rib with lines, 1 at the other one
  // The cell as a whole: across it, along it, up through it; and which way its roof looks.
  vec3 A = W / max(length(W), 1e-4), Vm = normalize(V - A * dot(V, A)), Nm = cross(Vm, A), roof = normalize(mix(Nm, vec3(P.xy, 0.) / max(length(P.xy), .1), uOpen));
  float day = max(0., dot(roof, uToSun)), up = max(0., dot(roof, uUp)), rises = dot(Nm, uToSun);
  vec2 s = wrinkles(v * ${f(CHORD)}, f * ${f(HALF)}, h, v, true, full, px); vec3 n = normalize(N - A * s.x - Vm * s.y), lit = normalize(roof + uToSun * smoothstep(0., .2, rises));
  vec3 R = back(dye(false, cell, v, px)), T = through(dye(false, cell, v, px)) * sewnIn(u, v, false, px) * threads(vec2(f * ${f(HALF)}, v * ${f(CHORD)}), px);
  crease = clamp(1. + 1.5 * (dot(N, lit) - dot(n, lit)), .45, 1.6); T *= crease; // a wrinkle turns toward the light inside, or away from it

  // Light that has been spread inside the cell: the roof glows, the noses let the sky in, the next cell shines through the rib.
  int a = from(cell), b = from(cell + (odd < .5 ? -1. : 1.)); float w = (v - .30) * ${f(CHORD / LOOK.soft)}; vec3 Ra = back(uTop[a]);
  vec3 over = mix(mix(through(uTop[a]), through(uTop[4]), a == 4 ? 0. : ${f(LOOK.weft)} * exp(-w * w)), through(uTop[b]), ${f(LOOK.bleed)} * exp(-fold * ${f(HALF / LOOK.reach)}));
  vec3 spread = (uSun * day * ${f(1 - LOOK.straight)} + uAmb[0] * up) * over * ${f(LOOK.near)} + uFront * mouth(v) * ${f(LOOK.nose)} * (${f(1 - LOOK.tint)} + ${f(2 * LOOK.tint)} * Ra);
  spread /= 1. - min(vec3(.9), ${f(LOOK.bounce)} * Ra * R);

  // The beam: back along the sun until it meets the roof, or leaves through the open nose; over the ribs between.
  vec3 beam = vec3(0.), left = vec3(0.); float sN = -dot(n, uToSun);
  if (rises > .03 && sN > 0.) {
    float ax = dot(A, uToSun) / rises / wide, bx = dot(Vm, uToSun) / rises / deep, y0 = -${f(LOOK.bows[0])} * bow(v, f) * full, lo = y0, hi = .46 * full, y, nose = 0., below = 0., above = 0.;
    if (bx < 0.) { y = y0 + (.04 - v) / bx; nose = 1. - smoothstep(-.014, .014, y - (rise(${f(TOP[0])}) + ${f(LOOK.bows[1])} * bow(.1, fract(u + (y - y0) * ax))) * full); hi = min(hi, max(y, y0 + .01)); }
    for (int i = 0; i < 6; i++) { // nothing here has a hard edge: the sun is a disc, and cloth is no glass
      y = .5 * (lo + hi); float v1 = clamp(v + (y - y0) * bx, .02, 1.), d = y - (rise(v1) + ${f(LOOK.bows[1])} * bow(v1, fract(u + (y - y0) * ax))) * full;
      if (d < 0.) { lo = y; below = d; } else { hi = y; above = d; }
    }
    y = below < 0. && above > 0. ? mix(lo, hi, below / (below - above)) : .5 * (lo + hi);
    float u1 = u + (y - y0) * ax, v1 = clamp(v + (y - y0) * bx, ${f(TOP[0])}, 1.), pass = u1 < 0. || u1 > ${f(HALVES)} ? 0. : 1., k = ceil(min(u, u1)), last = floor(max(u, u1));
    for (int i = 0; i < 4 && k <= last; i++, k += 1.) {
      float yk = y0 + (k - u) / (abs(ax) < 1e-6 ? 1e-6 : ax), vk = v + (yk - y0) * bx;
      if (k < .5 || k > ${f(HALVES - 0.5)}) pass = 0.; else pass *= mix(1., mix(${f(LOOK.rib)}, 1., smoothstep(-.16, .16, hole(vk, yk, rise(vk) * full))), smoothstep(0., .03, abs(u1 - k) * wide));
    }
    left = (k <= last ? 0. : pass) * mix(through(dye(true, clamp(floor(u1 * .5), 0., ${f(CELLS - 1)}), v1, px + .02)) * seams(u1, v1, true, px + .012), vec3(1.), nose);
    beam = uSun * sN * left * mix(${f(LOOK.straight)}, 1., nose) * ${f(LOOK.beam)};
  }

  // From below: a low sun or a bank lights the outside, unless the wing itself stands in the way. The whole sheet must face it, not one flank of a bulge; its tail and its nose curve away from the rest.
  float faces = max(smoothstep(0., .14, -dot(roof, uToSun)), smoothstep(0., .02, -rises) * (dot(Vm, uToSun) > 0. ? smoothstep(.55, .8, v) : 1. - smoothstep(.2, .45, v))), direct = 0.;
  if (sN < 0. && faces > 0.) { vec3 H; direct = -sN * faces * (1. - arch(P, 0., H)); }
  // What else falls on it from outside: the land, the sky at the sides, and the glow of the other half of the wing.
  float y = dot(n, uUp), shut = ${f(LOOK.valley)} * smoothstep(${f(LOOK.from)}, 1., fold) * full; vec3 level = y * y * (y > 0. ? uAmb[0] : uAmb[1]);
  vec3 around = (level * ${f(LOOK.low)} + (ambient(n) - level) * ${f(LOOK.side)}) * (1. - shut);
  around += ${f(LOOK.near)} * uTint * (uSun * max(0., dot(vec3(-roof.x, roof.y, 0.), uToSun)) + uAmb[0]) * (${f(LOOK.other[0])} + ${f(LOOK.other[1])} * roof.x * roof.x) * uOpen;
  if (dot(N, eye) < 0.) return ((spread + beam) * R + (around + uSun * direct) * T) / PI; // seen from within
  if (uBright > 0.) { silk = satin(n, eye, direct) * (1. - .8 * shut); if (direct > 0.) crease = mix(crease, clamp(-sN / max(dot(N, uToSun), .08), .4, 2.), .8); }

  vec3 inside = spread * ${f(1 + LOOK.straight)} + beam * ${f(1 - LOOK.straight)}, disc = left * uSun / max(max(uSun.r, max(uSun.g, uSun.b)), 1e-5) * ${f(LOOK.disc)} * (1. - smoothstep(.0044, .0052, length(eye + uToSun)));
  vec3 lamp = torch(P, n, eye), c = (inside * T + around * (R + ${f(LOOK.gloss)}) + (uSun * direct + lamp) * R) / (1. - min(vec3(.9), shut * ${f(LOOK.self)} * R)) / PI + T * (beam * ${f(LOOK.straight)} * toward(eye) + disc);
  if (uBright > 0.) { vec4 far = abs(v - vec4(${V(SEWN)})) * ${f(CHORD)}; c = mix(c, vec3(.60, .58, .52) * (around + uSun * direct + lamp) / PI, tape(fold * ${f(HALF)}, .0055, px) * tape(min(min(far.x, far.y), min(far.z, far.w)), .011, px)); } // a white tab where a line is sewn on
  return c;
}
/** The upper skin, from the sky or from within its cell. */
vec3 upper(vec3 P, vec3 N, vec3 W, vec3 V, float h, float f, float v, float full, vec3 eye, float px) {
  float cell = floor(h * .5); vec2 s = wrinkles(v * ${f(CHORD)}, f * ${f(HALF)}, h, v, false, full, px); vec3 n = normalize(N - normalize(W) * s.x - normalize(V) * s.y);
  vec3 dyed = dye(true, cell, v, px), R = back(dyed), T = through(dyed) * sewnIn(h + f, v, true, px) * threads(vec2(f * ${f(HALF)}, v * ${f(CHORD)}), px), day = uSun * max(0., dot(n, uToSun)), sky = ambient(n), glow = .30 * (day + sky) * T; // glow: what the cell sends back up
  bool above = dot(N, eye) > 0.; vec3 c = above ? ((day + sky) * R + sky * ${f(LOOK.gloss)} + glow * T) / PI : ((day * ${f(1 - LOOK.straight)} + sky) * T + (glow + uFront * mouth(v)) * R) / PI + day * ${f(LOOK.straight)} * T * toward(eye);
  if (above && uOpen < 1.) c = mix(single(P, n, eye, R, T, uSun, sky, ambient(-n)), c, uOpen); // before it stands there is no cell behind it, only the day
  if (above && uBright > 0.) { float d = max(0., dot(n, uToSun)); silk = satin(n, eye, d); crease = clamp((d + .3) / (max(0., dot(N, uToSun)) + .3), .5, 1.8); }
  return c;
}`;

export const FRAGMENT = /* glsl */ `${HEAD}
in vec3 vP, vU, vV, vW; in vec4 vAt; flat in ivec2 vKind; layout(location = 0) out vec4 oColor;
${CELL}${CUT}${GONE}${LIGHT}${GEAR}${CRINKLE}${WEAVE}${SKINS}
void main() {
  fades();
  int kind = vKind.x; vec3 eye = uEye - vP, c; float far = length(eye), px = far * uPx, v = vAt.y; eye /= far;
  if (kind <= ${KIND.LOW}) {
    vec3 N = normalize(cross(vV, vU)); float h = float(vKind.y), f = clamp(vAt.x - h, 0., .99999); // N: out of the wing
    float full = clamp(vAt.z / max(rise(v) + ${f(LOOK.bows[0] + LOOK.bows[1])} * bow(v, f), .02), .04, 1.3);
    c = kind == ${KIND.TOP} ? upper(vP, N, vW, vV, h, f, v, full, eye, px) : lower(vP, -N, vW, vV, h, f, v, full, eye, px);
  } else if (kind == ${KIND.STRAP}) {
    vec3 n = normalize(vW), sun = sunUnder(vP), col = webbing(vAt.xy, vAt.z, normalize(vU), normalize(vV), n, px / max(abs(dot(n, eye)), .18)); c = (sun * max(0., dot(n, uToSun)) + under(n) + torch(vP, n, eye)) * col / PI + gleam(normalize(vV), n, eye, sun);
  } else if (kind == ${KIND.HARD}) c = steel(vP, normalize(vW), eye);
  else {
    vec3 n = normalize(cross(vU, vV)); if (dot(n, eye) < 0.) n = -n;
    if (kind == ${KIND.RIB}) { // from both sides lit by the cells: only a nose or an open wing shows it. It wears the dye of the cell one looks into, and the light falls off into the depth of that
      if (open(vAt)) discard;
      bool end = vAt.x < .5 || vAt.x > ${f(HALVES - 0.5)}, right = dot(cross(vU, vV), eye) > 0.; float cell = clamp(floor(vAt.x * .5 + (right ? .25 : -.25)), 0., ${f(CELLS - 1)}); vec3 dyed = end ? uTop[4] : mix(uTop[from(cell)], uLow[from(cell)], .5);
      vec3 roof = (uSun * max(0., dot(uUp, uToSun)) + uAmb[0]) * through(uTop[from(cell)]) * .5, glow = (roof + uFront * mouth(v) * 1.6) * mix(1., .34 + .66 * exp(-3.2 * v), clamp(uOpen + .55, 0., 1.)) * (.55 + .45 * vAt.z);
      c = single(vP, n, eye, back(dyed), through(dyed), uSun * (end ? .5 : .06), end ? ambient(n) : glow, end ? glow * .3 : glow);
    } else if (kind == ${KIND.STAB} || kind == ${KIND.SLIDER}) {
      vec3 dyed = kind == ${KIND.SLIDER} ? uTop[1] : uTop[4], T = through(dyed), R = back(dyed), a = normalize(vU), b = normalize(vV), sun = sunUnder(vP); // the slider in the light dye: for a moment it is all one sees
      if (kind == ${KIND.SLIDER}) { // double cloth round it and in two bands from front to back, a pale tape along its front edge, a steel ring in every corner
        vec4 k = cut(vAt.xy); if (cutAway(k)) discard;
        vec2 p = vAt.xy * SHEET, t = vec2(vAt.x < .5 ? 1. : -1., v < .5 ? 1. : -1.), q = min(p, SHEET - p) - .028; float m = max(px, .0007), still = 1. - smoothstep(5., 25., vAt.w / max(px, 1e-5)), near = still * (1. - smoothstep(.0008, .0025, px)), band = p.x - SHEET.x * (vAt.x < .5 ? .335 : .665);
        if (k.w < .0225) { vec3 g = normalize(n + (a * q.x * t.x + b * q.y * t.y) / k.w * (k.w - .0175) * 230.); oColor = vec4((steel(vP, g, eye) + .16 * under(g) / PI) * (.35 + .65 * smoothstep(.0125, .0150, k.w)), tag(0., px)); return; }
        // Fine folds: out of every ring, off its hems, from both sides of the bands; and the air runs along under it.
        vec2 side = crinkle(.30 + p.y * .4, k.x * 6., 3. + t.x, px), hind = crinkle(.42 + p.x * .4, k.y * 7., 9., px), tuck = crinkle(.55 + p.y * .4, abs(band) * 9., 6. + t.x, px);
        vec2 s = .30 * folds(q, 9., .10, 1.3) * t + .9 * exp(-k.x / .07) * side * vec2(t.x, 1.) + .9 * exp(-k.y / .06) * vec2(hind.y, -hind.x) + .55 * exp(-abs(band) / .05) * tuck * vec2(sign(band), 1.);
        s += vec2(.05 * sin(p.x * 25.5 + 1.57) + .03 * sin(p.x * 31. + uTime * 17.), .06 * smoothstep(.08, .5, p.y) * sin(p.y * 34. - uTime * 38. + 2. * noise(p.x * 5., 3.)));
        n = normalize(n - a * s.x - b * s.y);
        float hem = max(max(tape(k.x, .052, m), tape(k.y, .046, m)), max(tape(k.z, .022, m), tape(band, .0135, m))), patch_ = tape(k.w, .058, m), sewn = near * max(max(tape(k.x - .049, .0008, m), tape(k.y - .043, .0008, m)), max(tape(abs(band) - .0105, .0008, m), tape(k.w - .054, .0008, m)));
        T *= mix(1., threads(p, px), still); /* whipping past the eyes its weave runs together */ T = mix(T, 1.25 * T * T, hem); T = mix(T, T * dyed, patch_); R *= 1. + .25 * hem; // what is double is darker against the light and deeper in its colour
        float pale = tape(k.z, .0095, m); T = mix(T, vec3(.10, .095, .08), pale) * (1. - .5 * sewn); R = mix(R, vec3(.60, .57, .49), pale) * (1. - .35 * sewn);
        crease = clamp(1. + dot(n, eye) - dot(normalize(cross(vU, vV)) * (dot(cross(vU, vV), eye) < 0. ? -1. : 1.), eye), .6, 1.5);
        silk = satin(n, eye, max(dot(n, uToSun), 0.) * sun.g / max(uSun.g, 1e-5));
      } else { vec2 s = .5 * folds(vec2(vAt.z * .25, (v - .5) * 1.8), 11., .5, 2.); n = normalize(n - a * s.x - b * s.y); }
      c = single(vP, n, eye, R, T, sun, under(n), under(-n));
    } else { // above the wing: the pilot chute in its bright dye, the bag
      vec3 dyed = kind == ${KIND.CHUTE} ? uTop[2] : uTop[3] * .5; c = single(vP, n, eye, back(dyed), kind == ${KIND.CHUTE} ? through(dyed) * (1. - .5 * tape(fract(vAt.x * 8. + .5) - .5, .02, .02)) : vec3(0.), uSun, ambient(n), ambient(-n));
    }
  }
  if (kind <= ${KIND.LOW} && uBright > 0.) { float l = dot(c, vec3(.2126, .7152, .0722)); c = max(mix(vec3(l), c, 1. + .30 * (1. - smoothstep(.10, .60, l / uBright))), 0.); } // a dark place of a dyed cloth keeps its colour, or orange would be brown
  if (kind < ${KIND.HARD} && uBright > 0.) c = (c + silk) * pow(clamp(uBright * crease / max(max(c.r, max(c.g, c.b)), 1e-5), .3, ${f(LOOK.used)}), kind == ${KIND.STRAP} ? ${f(LOOK.eases * 0.6)} : ${f(LOOK.eases)}); // the eye goes half way toward the dark cells: orange in the shade is not brown; to a wrinkle or a gleam it does not get used
  oColor = vec4(max(c, 0.), tag(vAt.w, px));
}`;

/** The lines, drawn for themselves on the finished picture (kit.js): round braided threads that cover a pixel by as much as they are wide, so that none of them is ever a row of dots. */
export const LINES = /* glsl */ `${HEAD}
in vec3 vP, vU, vV, vW; in vec4 vAt; flat in ivec2 vKind; layout(location = 0) out vec4 oColor;
${GONE}${LIGHT}
void main() {
  vec3 eye = uEye - vP; float far = length(eye), px = far * uPx, wide = vW.x / px, x = vAt.x * (wide + 1.), cover = clamp(min(x + .5, wide) - max(x - .5, -wide), 0., 1.) * (1. - uGone.x); eye /= far; if (cover < .002) discard;
  int yarn = int(vAt.z + .5); bool high = vP.y > 3.4; float t = clamp(x / max(wide, .5), -1., 1.) * smoothstep(.5, 1.5, wide); vec3 n = vU * t + eye * sqrt(1. - t * t);
  float pick = vAt.y * (yarn == ${YARN.CORD} ? 1150. : 2600.); n = normalize(n + (vV * sin(pick) * cos(3.14 * t) + vU * .6 * cos(pick) * sin(3.14 * t)) * (yarn == ${YARN.CORD} ? .20 : .22) * (1. - smoothstep(.00012, yarn == ${YARN.CORD} ? .0008 : .00034, px))); // braided, as long as one can see it
  vec3 col = yarn == ${YARN.WHITE} || yarn == ${YARN.CORD} ? vec3(.66, .62, .52) : yarn == ${YARN.GOLD} ? vec3(.70, .48, .09) : vec3(.034, .036, .040);
  vec3 c = ((high && yarn == ${YARN.BLACK} ? uSun : sunUnder(vP)) * mix(.62, max(0., dot(n, uToSun)), smoothstep(.5, 1.5, wide)) + (high ? ambient(n) : under(n)) + torch(vP, n, eye)) * col / PI; // a thread thinner than a pixel shows all its sides at once
  oColor = vec4(max(c, 0.) * cover, cover);
}`;
