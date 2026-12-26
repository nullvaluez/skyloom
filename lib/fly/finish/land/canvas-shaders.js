import { FIRST_MARK, GROUND, KIND, SAND, SAND_REACH, SHORE, SHORE_ID, SHORE_REACH, TILE_UNITS, whole } from './kit-format.js';
import { PAINT_GLSL } from './vehicle-models.js';

/**
 * Paints one page of the ground canvas. A page is drawn once and then only
 * sampled, so these may be rich. Every pattern hangs on the absolute place on
 * the map or on a street's own length and width: a page that comes back is
 * identical, and neighbours join. Colours are linear albedo, stored as square roots.
 */
const defines = (prefix, table) => Object.entries(table).map(([k, v]) => `#define ${prefix}${k.toUpperCase()} ${v}`).join('\n');
const HEAD = /* glsl */ `precision highp float; precision highp int;
${defines('G_', GROUND)}
${defines('K_', KIND)}
${defines('S_', SHORE)}
#define TILE ${TILE_UNITS}.
uniform vec4 uPage; // north-west corner x z and width of the page in kit units; metres a sample
uniform float uUnit; // kit units a true metre
const float LAMP_SCALE = .25; // lamp light 0 to 4 in a byte
`;
const AT = 'vec4 pageAt(vec2 p) { return vec4((p - uPage.xy) / uPage.z * 2. - 1., 0., 1.); }\n';

const NOISE = /* glsl */ `
uniform ivec2 uTile;
uint hash3(ivec3 c) { uvec3 u = uvec3(c) * uvec3(0x9E3779B1u, 0x85EBCA77u, 0xC2B2AE3Du); uint h = u.x ^ u.y ^ u.z; h ^= h >> 15; h *= 0x2C1B3C6Du; h ^= h >> 12; h *= 0x297A2D39u; return h ^ (h >> 15); }
float rnd(ivec3 c) { return float(hash3(c) & 65535u) / 65535.; }
float rnd(int a, int b, int c) { return rnd(ivec3(a, b, c)); }
// Value noise over the whole map, 2^m cells across a tile (1.8 km in New York): 10 is 1.8 m, 7 is 14 m.
float grain(vec2 u, int m) {
  vec2 q = u / TILE * float(1 << m), f = q - floor(q); f = f * f * (3. - 2. * f);
  ivec2 i = ivec2(floor(q)) + (uTile << m);
  return mix(mix(rnd(ivec3(i, m)), rnd(ivec3(i + ivec2(1, 0), m)), f.x), mix(rnd(ivec3(i + ivec2(0, 1), m)), rnd(ivec3(i + 1, m)), f.x), f.y);
}
// The same on a lattice turned by 27 degrees one way or the other, still whole cells from tile to tile: sums of straight ones are woven like cloth.
float turned(vec2 u, int m, int way) {
  vec2 a = u / TILE * float(1 << m), q = a + .5 * float(way) * vec2(a.y, -a.x), f = q - floor(q); f = f * f * (3. - 2. * f);
  ivec2 t = uTile << m, i = ivec2(floor(q)) + t + way * ivec2(t.y / 2, -t.x / 2);
  return mix(mix(rnd(ivec3(i, m)), rnd(ivec3(i + ivec2(1, 0), m)), f.x), mix(rnd(ivec3(i + ivec2(0, 1), m)), rnd(ivec3(i + 1, m)), f.x), f.y);
}
float grain3(vec2 u, int m) { return turned(u, m, 1) * .5 + turned(u, m + 1, -1) * .3 + grain(u, m + 2) * .2; }
`;

const PAINT = /* glsl */ `
uniform vec3 uWalk, uPlaza, uPath, uKerb, uAsphalt;
// Nothing lies in the picture darker than this: under it the tone turns paint to a black hole.
vec3 floored(vec3 c) { return c * max(1., .05 / max(dot(c, vec3(.2126, .7152, .0722)), 1e-4)); }
// p: metres along and across the thing itself, u: kit units in the tile.
vec3 slabs(vec3 base, vec2 p, vec2 u, int seed, float size) {
  ivec2 s = ivec2(floor(p / size)); vec2 e = abs(fract(p / size) - .5) * size;
  float joint = smoothstep(.5 * size - .05 - uPage.w * .5, .5 * size - .02, max(e.x, e.y)) * clamp(.06 / uPage.w, 0., 1.);
  float tone = 1. + (rnd(s.x, s.y, seed) - .5) * .13 + (rnd(s.x >> 3, s.y >> 2, seed + 9) - .5) * .12;
  float stain = grain3(u, 7), dirt = smoothstep(.62, .9, grain3(u + 911., 9));
  return base * tone * mix(.84, 1.1, stain) * (1. - .22 * dirt) * (1. - .3 * joint);
}
vec3 asphalt(vec2 p, vec2 u, int seed) {
  float age = rnd(seed, 3, 1);
  vec3 c = uAsphalt * mix(.66, 1.3, age); // new .06, old .12
  c *= mix(.84, 1.16, grain3(u, 5)) * mix(.90, 1.10, turned(u, 8, -1)) * mix(.93, 1.07, grain3(u, 10));
  ivec2 cell = ivec2(floor(p / vec2(7., 3.2))); float pick = rnd(cell.x, cell.y, seed + 5);
  vec2 at = fract(p / vec2(7., 3.2)), in_ = step(vec2(.08, .1), at) * step(at, vec2(.4 + .55 * rnd(cell.x, cell.y, seed + 6), .9));
  c *= 1. + step(pick, .11) * in_.x * in_.y * (rnd(cell.x, cell.y, seed + 7) < .6 ? -.26 : .2);
  return c;
}
vec3 road(vec2 p, vec2 u, int seed, int aux, float half_) {
  int lanes = aux & 15, park = (aux >> 4) & 3; float fast = float((aux >> 7) > 4); // a motorway is bleached, and its lanes are worn dark
  vec3 c = asphalt(p, u, seed) * (1. + .16 * fast);
  float left = -half_ + (park == 2 ? 2.1 : 0.), right = half_ - (park >= 1 ? 2.1 : 0.), lane = (right - left) / float(max(lanes, 1));
  if (p.y > left && p.y < right) {
    float off = abs(fract((p.y - left) / lane) - .5) * lane;
    float track = 1. - smoothstep(.18, .55, abs(off - .78)), oil = 1. - smoothstep(.1, .5, off);
    c *= 1. + .07 * track - (.09 + .13 * fast) * oil * mix(.5, 1.3, grain(u, 7));
  } else c *= mix(.80, 1.0, grain(u, 9)); // where cars stand, oil and tyre dust
  c *= 1. - .22 * smoothstep(half_ - .55, half_, abs(p.y)); // the gutter
  vec2 m = vec2(p.x - 31. * floor(p.x / 31.) - 15.5 - 9. * (rnd(int(floor(p.x / 31.)), 2, seed) - .5), p.y - lane * .5);
  c = mix(c, vec3(.05), step(length(m), .38) * .7);
  return c;
}
vec3 lawn(vec2 u) {
  float wide = grain3(u, 5), mid = grain3(u, 8), fine = grain3(u, 11);
  vec3 c = mix(vec3(.054, .080, .029), vec3(.104, .115, .047), smoothstep(.25, .8, wide * .55 + mid * .45));
  c = mix(c, vec3(.135, .112, .062), smoothstep(.66, .86, mid * .6 + fine * .4) * .5);
  return c * mix(.78, 1.2, fine);
}
vec3 ground(int id, vec2 u, int seed) {
  vec2 p = u / uUnit; float r = float(seed) / 1023.;
  float turn = r * 3.14; vec2 q = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * p;
  if (id == G_ASPHALT) return asphalt(p, u, seed);
  if (id == G_PLAZA) return slabs(uPlaza * mix(.80, 1.12, r), q, u, seed, r < .3 ? 3. : 1.5);
  if (id == G_LAWN) return lawn(u);
  if (id == G_GARDEN) return mix(vec3(.054, .064, .030), vec3(.105, .089, .055), smoothstep(.3, .75, grain3(u, 10))) * mix(.7, 1.25, grain(u, 11));
  if (id == G_WOOD) return mix(vec3(.062, .054, .032), vec3(.100, .081, .049), grain3(u, 8)) * mix(.75, 1.2, grain(u, 11));
  if (id == G_PITCH) { float band = step(.5, fract(q.x / 10.)); return vec3(.034, .078, .028) * mix(.86, 1.12, band) * mix(.85, 1.12, grain3(u, 8)); }
  if (id == G_TRACK) return vec3(.175, .062, .044) * mix(.86, 1.1, grain3(u, 8));
  if (id == G_COURT) return mix(vec3(.105, .098, .088), r < .5 ? vec3(.12, .062, .045) : vec3(.05, .085, .085), step(.55, grain(u, 7))) * mix(.85, 1.1, grain3(u, 9));
  if (id == G_SAND) return vec3(${SAND}) * mix(.84, 1.07, grain3(u, 5)) * mix(.92, 1.06, grain3(u, 8)) * (1. - .20 * smoothstep(.52, .86, grain(u, 11) * .45 + grain(u, 12) * .55)); // trodden
  if (id == G_TIMBER) return vec3(.155, .138, .112) * (.86 + .28 * rnd(int(floor(q.y / .9)), int(floor(q.x / 5.)), seed)) * mix(.8, 1.1, grain3(u, 8));
  // Yards and lots between the houses: concrete, tar and gravel in pieces.
  vec3 c = mix(uWalk * .72, uAsphalt * 1.5, smoothstep(.42, .58, grain(u, 6) * .75 + grain(u, 9) * .25));
  return c * mix(.80, 1.14, grain3(u, 8)) * mix(.88, 1.1, grain(u, 11));
}
`;

// ---- colour, 16 samples a texel ---------------------------------------------
/** The whole page: paved yards between tall houses. Where they are low the photograph knows the gardens. */
export const FILL = {
  vertexShader: `${HEAD}in vec3 position; out vec2 vU; void main() { vU = uPage.xy + (position.xy * .5 + .5) * uPage.z; gl_Position = vec4(position.xy, 0., 1.); }`,
  fragmentShader: `${HEAD}${NOISE}${PAINT}
uniform sampler2D uShare; in vec2 vU; out vec4 o;
float bayer(ivec2 p) { int x = p.x & 3, y = p.y & 3, k = x ^ y; return (float((k & 1) << 3 | (y & 1) << 2 | (k & 2) | (y & 2) >> 1) + .5) / 16.; }
void main() {
  vec2 built = texture(uShare, vU / TILE).ba; // here, and in the district: a lot or a quay between towers counts too
  if (max(smoothstep(.15, .30, built.r), smoothstep(.13, .26, built.g)) < bayer(ivec2(gl_FragCoord.xy))) discard;
  o = vec4(sqrt(ground(G_YARD, vU, 7)), float(G_YARD) / 255.);
}`,
};

export const POLYGON = {
  vertexShader: `${HEAD}${AT}in vec4 aPoint;${whole('aPoint')}out vec2 vU; flat out int vTag, vSure; void main() { vU = aPoint.xy; vTag = int(aPoint.z); vSure = int(aPoint.w); gl_Position = pageAt(vU); }`,
  fragmentShader: `${HEAD}${NOISE}${PAINT}
uniform sampler2D uShare; in vec2 vU; flat in int vTag, vSure; out vec4 o; // vSure: a pier or a terminal's yard, painted wherever it lies
float bayer(ivec2 p) { int x = p.x & 3, y = p.y & 3, k = x ^ y; return (float((k & 1) << 3 | (y & 1) << 2 | (k & 2) | (y & 2) >> 1) + .5) / 16.; }
void main() {
  int id = vTag & 31;
  // Outside a town the photograph knows the fields and woods better than the map does.
  if (vSure == 0 && id != G_TIMBER && smoothstep(.07, .16, texture(uShare, vU / TILE).g) < bayer(ivec2(gl_FragCoord.xy))) discard;
  o = vec4(sqrt(floored(ground(id, vU, vTag >> 5))), float(id) / 255.);
}`,
};

/** Quad along a line, given its half width in metres. */
const STRIP_VERTEX = (width) => /* glsl */ `${HEAD}${AT}
in vec3 position; in vec4 aLine, aData; in vec2 aMore;${whole('aLine', 'aData', 'aMore')}out vec2 vP; out vec2 vU; flat out vec3 vSize; flat out ivec4 vWhat; flat out vec2 vCaps;
void main() {
  vec2 d = aLine.zw - aLine.xy; float len = length(d) / uUnit; d = len > 0. ? d / (len * uUnit) : vec2(1., 0.);
  int kind = int(aData.z), caps = int(aMore.y);
  float real = aData.x * .005, half_ = ${width};
  vCaps = vec2(caps & 1, caps >> 1);
  float pad = kind == K_CAR ? .5 : 0., s = position.x < .5 ? -vCaps.x * half_ - pad : len + vCaps.y * half_ + pad;
  vP = vec2(s, position.y * (half_ + pad)); vSize = vec3(len, half_, min(1., real / half_));
  vWhat = ivec4(kind, int(aData.w), int(aMore.x), int(aData.y));
  vU = aLine.xy + (d * vP.x + vec2(-d.y, d.x) * vP.y) * uUnit;
  gl_Position = pageAt(vU);
}`;
const CAPS = 'float beyond = max(-vP.x, vP.x - vSize.x); if (beyond > 0. && length(vec2(beyond, vP.y)) > vSize.y) discard;';

export const STRIPS = {
  vertexShader: STRIP_VERTEX('real'),
  fragmentShader: `${HEAD}${NOISE}${PAINT}
in vec2 vP; in vec2 vU; flat in vec3 vSize; flat in ivec4 vWhat; flat in vec2 vCaps; out vec4 o;
void main() {
  ${CAPS}
  int kind = vWhat.x, seed = vWhat.y, aux = vWhat.z, id = G_ASPHALT; if (kind >= ${FIRST_MARK}) discard;
  vec2 p = vec2(vP.x + float(vWhat.w) * .1, vP.y); vec3 c;
  if (kind == K_ROAD) c = road(p, vU, seed, aux, vSize.y);
  else if (kind == K_SERVICE) c = asphalt(p, vU, seed) * 1.18 * (1. + .3 * float(aux) * smoothstep(vSize.y - .25, vSize.y - .1, abs(p.y)));
  else if (kind == K_WALK) { c = slabs(uWalk * mix(.92, 1.06, rnd(seed, 1, 1)) * (aux == 1 ? .82 : 1.), p, vU, seed, 1.5); id = G_CONCRETE; }
  else if (kind == K_KERB) { c = uKerb * mix(.85, 1.05, grain(vU, 9)) * (aux == 1 ? .62 : 1.); id = G_CONCRETE; }
  else if (kind == K_RAIL) {
    c = vec3(.105, .094, .082) * mix(.8, 1.15, grain3(vU, 10));
    c = mix(c, vec3(.075, .066, .056), step(fract(p.x / .62), .42) * step(abs(p.y), 1.3) * clamp(.3 / uPage.w, 0., 1.));
    c = mix(c, vec3(.27, .24, .21), (1. - smoothstep(.04, .04 + uPage.w, abs(abs(p.y) - .72))) * clamp(.12 / uPage.w, 0., 1.)); id = G_RAIL;
  } else { c = aux == 1 ? asphalt(p, vU, seed) * 1.1 : slabs(uPath, p, vU, seed, 1.2); c *= 1. - .16 * smoothstep(vSize.y - .35, vSize.y, abs(p.y)); id = aux == 1 ? G_ASPHALT : G_PLAZA; }
  o = vec4(sqrt(floored(c)), float(id) / 255.);
}`,
};

/** Paint on the road and parked cars, blended over the colour: a line thinner than a sample is widened to one and loses weight instead. */
export const MARKS = {
  vertexShader: STRIP_VERTEX('kind == K_CAR || kind == K_ZEBRA ? real : max(real, uPage.w * .75)'),
  fragmentShader: `${HEAD}${NOISE}
in vec2 vP; in vec2 vU; flat in vec3 vSize; flat in ivec4 vWhat; flat in vec2 vCaps; out vec4 o;
// Share of a pulse train (on for "duty" of every "period") under a sample w wide.
float pulse(float x, float period, float duty, float w) { x /= period; w = max(w / period, .0001); float a = x - .5 * w, b = x + .5 * w; return clamp((min(fract(b), duty) + floor(b) * duty - min(fract(a), duty) - floor(a) * duty) / w, 0., 1.); }
${PAINT_GLSL}void main() {
  int kind = vWhat.x, seed = vWhat.y, aux = vWhat.z; if (kind < ${FIRST_MARK}) discard;
  float along = vP.x + float(vWhat.w) * .1, y = vP.y, w = uPage.w;
  if (kind == K_CAR) {
    vec4 car = carTop(vP, vec2(vSize.x * .5, vSize.y), rnd(seed, 1, 7), w); o = vec4(sqrt(car.rgb), car.a); return;
  }
  float beyond = max(-vP.x, vP.x - vSize.x); if (beyond > 0. && length(vec2(beyond, y)) > vSize.y) discard;
  float a = vSize.z; vec3 c = vec3(.47, .468, .45);
  if ((kind == K_LINE || kind == K_DOUBLE) && aux == 1) c = vec3(.45, .275, .045);
  if (kind == K_DASH) a *= pulse(along, 9., .34, w);
  if (kind == K_DOUBLE) a = w > .3 ? a * .55 : 1. - smoothstep(.05, .05 + w, abs(abs(y) - .15));
  if (kind == K_ZEBRA) a = pulse(along, 1.22, .5, w) * step(abs(y), vSize.y);
  float worn = mix(.42, .88, smoothstep(.2, .7, grain(vU, 7) * .6 + grain(vU, 11) * .4)) * mix(.75, 1., rnd(seed, 4, 1));
  o = vec4(sqrt(c), a * worn);
}`,
};

/** For the paint of other areas (finish/homes/paint-pages.js). */
export const KITCHEN = { HEAD, NOISE, PAINT, STRIP_VERTEX };

// ---- response, 4 samples a texel -------------------------------------------
const LINE_VERTEX = (reach) => /* glsl */ `${HEAD}${AT}
in vec3 position; in vec4 aLine; in vec2 aMore;${whole('aLine', 'aMore')}out vec2 vP; flat out vec2 vL;
void main() {
  vec2 d = aLine.zw - aLine.xy; float len = length(d) / uUnit; d /= len * uUnit;
  vP = vec2(position.x < .5 ? -${reach} : len + ${reach}, position.y * ${reach}); vL = vec2(len, aMore.x);
  gl_Position = pageAt(aLine.xy + (d * vP.x + vec2(-d.y, d.x) * vP.y) * uUnit);
}`;
const LINE_DISTANCE = 'float d = length(vec2(max(max(-vP.x, vP.x - vL.x), 0.), vP.y));';
/** Shade where a wall meets the ground: drawn with the lowest value winning. */
export const WALL_SHADE = { vertexShader: LINE_VERTEX('8.'), fragmentShader: `${HEAD}in vec2 vP; flat in vec2 vL; out vec4 o; void main() { ${LINE_DISTANCE} o = vec4(1., 1. - .55 * exp(-d / 2.2) * (1. - smoothstep(6., 8., d)), 1., 1.); }` };
/** What shop fronts throw on the pavement, one every seven metres and a third of them closed: added. */
export const WALL_LIGHT = {
  vertexShader: LINE_VERTEX('7.').replace('flat out vec2 vL;', 'flat out vec2 vL; flat out float vSeed;').replace('vL = vec2(len, aMore.x);', 'vL = vec2(len, aMore.x); vSeed = aMore.y;'),
  fragmentShader: `${HEAD}in vec2 vP; flat in vec2 vL; flat in float vSeed; out vec4 o;
float open_(float n) { float r = fract(sin(n * 12.9898 + vSeed * .7431) * 43758.5453); return r < .36 ? .04 : .35 + r; }
void main() {
  ${LINE_DISTANCE} float f = 1. - smoothstep(0., 7., d), wide = vL.x / max(1., floor(vL.x / 7. + .5)), at = clamp(vP.x, 0., vL.x - .01) / wide, n = floor(at), q = fract(at) - .5;
  float shop = mix(open_(n), open_(n + sign(q)), .5 * smoothstep(.25, .5, abs(q)));
  o = vec4(LAMP_SCALE * .30 * shop * vL.y / 100. * f * f, 0., 0., 0.);
}`,
};
/** A lamp's pool: added. */
export const LAMP_POOL = {
  vertexShader: `${HEAD}${AT}in vec3 position; in vec4 aLamp;${whole('aLamp')}out vec2 vP; flat out vec2 vL; void main() { float r = aLamp.z * .1; vP = vec2(position.x * 2. - 1., position.y) * r; vL = vec2(r, aLamp.w / 100.); gl_Position = pageAt(aLamp.xy + vP * uUnit); }`,
  fragmentShader: `${HEAD}in vec2 vP; flat in vec2 vL; out vec4 o; void main() { float d = length(vP), a = d / (vL.x * .29); o = vec4(LAMP_SCALE * .80 * vL.y * pow(1. + a * a, -1.7) * (1. - smoothstep(.45, 1., d / vL.x)), 0., 0., 0.); }`,
};
/** A lit street seen from afar, a string of beads 32 m apart: the highest value wins. */
export const GLOW = {
  vertexShader: STRIP_VERTEX('real'),
  fragmentShader: `${HEAD}in vec2 vP; in vec2 vU; flat in vec3 vSize; flat in ivec4 vWhat; flat in vec2 vCaps; out vec4 o; void main() { ${CAPS} float bead = .58 + .42 * cos((vP.x + float(vWhat.w) * .1) * .19635); o = vec4(LAMP_SCALE * .62 * bead * float(vWhat.z) / 100. * (1. - smoothstep(.45, 1., abs(vP.y) / vSize.y)), 0., 0., 0.); }`,
};
export const WATER = { vertexShader: `${HEAD}${AT}in vec4 aPoint;${whole('aPoint')}void main() { gl_Position = pageAt(aPoint.xy); }`, fragmentShader: `${HEAD}uniform vec4 uValue; out vec4 o; void main() { o = uValue; }` };

/** How far the nearest shore is (m), how far a beach, what the nearest is (exact to 64 m), how far a weir: into a target of their own, the lowest values winning. */
export const EDGE = { vertexShader: LINE_VERTEX(`${SHORE_REACH}.`), fragmentShader: `${HEAD}in vec2 vP; flat in vec2 vL; out vec4 o; void main() { ${LINE_DISTANCE} int kind = int(vL.y + .5); if (d > ${SHORE_REACH}. || (kind == S_WEIR && vP.y < -.5)) discard; o = vec4(d, kind == S_BEACH ? d : 1e4, floor(d * 4.) * 8. + float(kind), kind == S_WEIR ? d : 1e4); }` };

// ---- from the scratch targets into the canvas -------------------------------
const SCREEN = 'in vec3 position; void main() { gl_Position = vec4(position.xy, 0., 1.); }';
const RESOLVE_HEAD = `${HEAD}${NOISE}
uniform highp sampler2D uPaint, uWet, uEdge; uniform ivec2 uAt; out vec4 o; // the three scratch pictures of the page
#define PAGE_PX 256.
// A natural water line strays from the map's straight cuts: metres, toward the land.
float stray(int kind, vec2 u) {
  if (kind == S_QUAY || kind == S_WEIR) return 0.;
  vec3 a = kind == S_BEACH ? vec3(2.4, .7, 0.) : kind == S_MARSH ? vec3(4., 6., 2.5) : kind == S_ROCK ? vec3(2., 5., 3.5) : vec3(2., 2.2, 1.2);
  return dot(a, vec3(grain(u, 6), grain(u, 8), grain(u, 10)) - .5);
}
// One of the 512 x 512 samples of the page: metres from the water line (land +), the kind of shore, metres to a beach or a weir.
vec3 shoreAt(ivec2 q, vec2 u) {
  vec4 e = texelFetch(uEdge, q, 0); float side = texelFetch(uWet, q, 0).b > .5 ? -1. : 1.; if (e.r > 1e3) return vec3(1e3 * side, 0., 1e3);
  int kind = e.b < 2048. ? int(e.b) & 7 : 0; float k = stray(kind, u) * smoothstep(60., 20., e.r), soft = min(e.g, e.a);
  return vec3(side * e.r - k, float(kind), soft > 1e3 ? 1e3 : max(0., k - side * soft));
}
`;
export const RESOLVE_COLOUR = {
  vertexShader: `precision highp float; ${SCREEN}`,
  fragmentShader: `${RESOLVE_HEAD}
// What a natural shore looks like above its water: wet black rock with a paler rim, mud and tufts, trodden earth, a line of wrack.
vec4 rim(vec3 at, vec2 u) {
  int kind = int(at.y); float s = at.x, n = grain3(u, 8), fine = grain(u, 11); if (s < -1.5 || s > 16. || kind == S_QUAY) return vec4(0.);
  if (kind == S_ROCK) return vec4(mix(vec3(.052, .050, .044), vec3(.120, .112, .092), smoothstep(1.2, 4.5, s + 2. * n - 1.)) * mix(.7, 1.25, fine), .86 * smoothstep(7. + 4. * n, 2., s));
  if (kind == S_MARSH) { float tuft = smoothstep(.42, .62, grain(u, 9) * .5 + grain(u, 11) * .5 + .04 * (s - 4.)); return vec4(mix(vec3(.066, .055, .040), mix(vec3(.118, .100, .052), vec3(.072, .084, .036), n), tuft) * mix(.75, 1.2, fine), .82 * smoothstep(13., 6. + 5. * n, s)); }
  if (kind == S_BANK) return vec4(mix(vec3(.062, .052, .037), vec3(.105, .088, .062), n) * mix(.75, 1.25, fine), .80 * smoothstep(3.4 + 2.4 * n, .8, s));
  if (kind == S_BEACH) return vec4(vec3(.105, .083, .056), .34 * smoothstep(1.1, .3, abs(s - 11. - 6. * grain(u, 7))) * smoothstep(.45, .7, n));
  return vec4(0.);
}
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy) - uAt, b = at * 4; vec4 s = vec4(0.); float loose = 0.; // loose: of it, sand
  for (int i = 0; i < 16; i++) { vec4 t = texelFetch(uPaint, b + ivec2(i & 3, i >> 2), 0); if (t.a > 0.) s += vec4(t.rgb * t.rgb, 1.); loose += step(abs(t.a * 255. - float(G_SAND)), .5) / 16.; }
  s /= 16.; // light times cover, cover
  if (texelFetch(uEdge, at * 2, 0).r < 40.) {
    vec4 r = vec4(0.); // a road along the water stays a road, and the wrack lies on a beach's sand
    for (int i = 0; i < 4; i++) { ivec2 q = at * 2 + ivec2(i & 1, i >> 1); vec2 u = uPage.xy + (vec2(q) + .5) / (2. * PAGE_PX) * uPage.z; vec3 e = shoreAt(q, u); vec4 c = rim(e, u); float hard = int(e.y) == S_BEACH ? s.a - loose : s.a; r += vec4(c.rgb * c.a, c.a) * .25 * (1. - hard * smoothstep(.2, .9, hard)); }
    s = vec4(s.rgb * (1. - r.a) + r.rgb, s.a + (1. - s.a) * r.a); // a road along the water stays a road
  }
  o = vec4(sqrt(s.rgb / max(s.a, .0001)) * s.a, s.a);
}`,
};
export const RESOLVE_RESPONSE = {
  vertexShader: `precision highp float; ${SCREEN}`,
  fragmentShader: `${RESOLVE_HEAD}
float coded(float d) { return sqrt(clamp(d / ${SHORE_REACH}., 0., 1.)); }
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy) - uAt, b = at * 2; vec4 s = vec4(0.); float texel = uPage.z / uUnit / PAGE_PX; vec3 e; float wet;
  int id = int(texelFetch(uPaint, b * 2 + 1, 0).a * 255. + .5);
  for (int i = 0; i < 4; i++) {
    ivec2 q = b + ivec2(i & 1, i >> 1); vec4 t = texelFetch(uWet, q, 0); e = shoreAt(q, uPage.xy + (vec2(q) + .5) / (2. * PAGE_PX) * uPage.z);
    wet = clamp(.5 - e.x / texel, 0., 1.); bool bare = id == 0 || id == G_SAND, sand = int(e.y) == S_BEACH && e.x < ${SAND_REACH}. && bare;
    // Over water how far a shore and a soft one are; on land lamp light and the shade of walls, or how far up the beach. All are 0 at the water line, so that they filter across it.
    s += vec4(wet > .5 ? vec2(coded(-e.x), coded(e.z)) : vec2(sqrt(t.r), sand ? max(e.x, 0.) / ${SAND_REACH}. : t.g), wet, 0.) * .25;
  }
  int kind = int(e.y); float rim = kind == S_BEACH ? ${SAND_REACH}. : kind == S_ROCK ? 5. : kind == S_MARSH ? 9. : kind == S_BANK ? 2.5 : 0.;
  o = vec4(s.rgb, float(wet > .5 || (e.x < rim && (id == 0 || kind == S_BEACH && id == G_SAND)) ? ${SHORE_ID} + kind : id) / 255.);
}`,
};
