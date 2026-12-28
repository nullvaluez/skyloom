import { DataTexture, GLSL3, InstancedBufferGeometry, Mesh, MeshStandardMaterial, NearestFilter, RGBAIntegerFormat, RawShaderMaterial, RedIntegerFormat, ShortType, UnsignedShortType, Vector4 } from 'three';
import { LAND_UNIFORMS } from '../../land/canvas.js';
import { LAMP_GLSL } from '../../land/traffic-shaders.js';

/**
 * People and a dog one can stand beside, on the card: the figures and clips of art/finish/foot/world/people.mjs, each corner on two bones, each bone from
 * a film of its gait. One draw for all of them; who is where, at which step, in which coat, folk.js says in a handful of numbers a head.
 */
export const SEATS = 12, WHO = 5; // so many at once; vec4 each: place and course; clip row, frames, step 0..1, share of a second clip; its row, frames, step, share that is there; head yaw, pitch, figure, dice; -
const WIDE = 4096, FILE = '/finish/foot/world/people.bin';

export function unpackPeople(bytes) {
  const n = new DataView(bytes).getUint32(0, true), told = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, n))); let at = 4 + n;
  const take = (T, count) => { const a = new T(bytes, at, count); at += count * T.BYTES_PER_ELEMENT; return a; }, all = take(Int16Array, told.corners * 10), films = take(Int16Array, told.rows * 8), index = take(Uint16Array, told.index);
  const corners = new Int16Array(WIDE * Math.ceil((told.corners * 3) / WIDE) * 4); for (let i = 0; i < told.corners; i++) corners.set(all.subarray(i * 10, i * 10 + 10), i * 12);
  const rows = new Int16Array(WIDE * Math.ceil((told.rows * 2) / WIDE) * 4); rows.set(films); const numbers = new Uint16Array(WIDE * Math.ceil(told.index / WIDE)); numbers.set(index);
  const texture = (data, comps, format, type, internal) => Object.assign(new DataTexture(data, WIDE, data.length / comps / WIDE, format, type), { internalFormat: internal, minFilter: NearestFilter, magFilter: NearestFilter, generateMipmaps: false, unpackAlignment: 2, needsUpdate: true });
  return { ...told, tex: { corners: texture(corners, 4, RGBAIntegerFormat, ShortType, 'RGBA16I'), films: texture(rows, 4, RGBAIntegerFormat, ShortType, 'RGBA16I'), index: texture(numbers, 1, RedIntegerFormat, UnsignedShortType, 'R16UI') }, most: Math.max(...told.figures.map((f) => f.count)) };
}

const SKIN = (told) => { const f = told.figures, row = (g) => f.map(g).join(', '); return /* glsl */ `
uniform highp isampler2D uPpCorners, uPpFilms; uniform highp usampler2D uPpIndex; uniform vec4 uPpWho[${SEATS * WHO}]; uniform float uPpMetre;
const int PP_FIRST[${f.length}] = int[](${row((g) => g.first)}), PP_COUNT[${f.length}] = int[](${row((g) => g.count)}), PP_CORNER[${f.length}] = int[](${row((g) => g.corner)}); const vec3 PP_NECK[${f.length}] = vec3[](${row((g) => `vec3(${g.head.map((v) => v.toFixed(4)).join(', ')})`)});
vec3 ppTurn(vec4 q, vec3 v) { vec3 t = 2. * cross(q.xyz, v); return v + q.w * t + cross(q.xyz, t); }
void ppBone(int row, float frames, float step, int bone, out vec4 q, out vec3 o) {
  float f = fract(step) * frames; int a = int(f), b = (a + 1) % int(frames); f -= float(a); ivec2 i = ivec2(((row + a) * ${told.bones} + bone) * 2, ((row + b) * ${told.bones} + bone) * 2);
  vec4 q0 = vec4(texelFetch(uPpFilms, ivec2(i.x & ${WIDE - 1}, i.x >> 12), 0)), q1 = vec4(texelFetch(uPpFilms, ivec2(i.y & ${WIDE - 1}, i.y >> 12), 0)); if (dot(q0, q1) < 0.) q1 = -q1; q = normalize(mix(q0, q1, f)); i += 1;
  o = mix(vec3(texelFetch(uPpFilms, ivec2(i.x & ${WIDE - 1}, i.x >> 12), 0).xyz), vec3(texelFetch(uPpFilms, ivec2(i.y & ${WIDE - 1}, i.y >> 12), 0).xyz), f) * 1e-4;
}
/** Not everybody has a hat, a scarf or a satchel on. */
bool ppWorn(int part, int fig, float dice) { return part == ${told.parts.indexOf('hat')} ? fract(dice * 41.7) < (fig == ${f.findIndex((g) => g.name === 'child')} ? .9 : fig > 3 ? .55 : .58) : part == ${told.parts.indexOf('scarf')} ? fract(dice * 29.3) < .62 : part == ${told.parts.indexOf('strap')} && fig != ${f.findIndex((g) => g.name === 'dog')} ? fract(dice * 23.9) < .7 : true; }
vec3 ppRest, ppAt, ppN; int ppPart; float ppSky; vec4 ppPlace, ppHead; float ppThere;
bool ppCorner(int who, int id) {
  vec4 c1 = uPpWho[who * ${WHO} + 1], c2 = uPpWho[who * ${WHO} + 2]; ppPlace = uPpWho[who * ${WHO}]; ppHead = uPpWho[who * ${WHO} + 3]; ppThere = c2.w; if (ppThere <= 0.) return false; int fig = int(ppHead.z); if (id >= PP_COUNT[fig]) return false;
  int i = PP_FIRST[fig] + id, c = (PP_CORNER[fig] + int(texelFetch(uPpIndex, ivec2(i & ${WIDE - 1}, i >> 12), 0).r)) * 3; ivec4 a = texelFetch(uPpCorners, ivec2(c & ${WIDE - 1}, c >> 12), 0); c++; ivec4 b = texelFetch(uPpCorners, ivec2(c & ${WIDE - 1}, c >> 12), 0); c++; ivec4 d = texelFetch(uPpCorners, ivec2(c & ${WIDE - 1}, c >> 12), 0);
  ppRest = vec3(a.xyz) * 1e-4 + vec3(0., 1., 0.); vec2 e = vec2(a.w, b.x) / 32000.; float u = 1. - abs(e.x) - abs(e.y); if (u < 0.) e = (1. - abs(e.yx)) * vec2(e.x < 0. ? -1. : 1., e.y < 0. ? -1. : 1.); vec3 n = normalize(vec3(e.x, u, e.y)); ppPart = d.x >> 8; ppSky = float(d.x & 255) / 255.; if (!ppWorn(ppPart, fig, ppHead.w)) return false; if (fig != ${f.findIndex((g) => g.name === 'dog')} && ppRest.y > .72 && ppRest.y < 1.44) { float s = sign(ppRest.x), x = abs(ppRest.x), arm = smoothstep(.19, .23, x); ppSky *= 1. - .62 * arm * smoothstep(.15, -.6, n.x * s) - .30 * (1. - arm) * smoothstep(.35, .9, n.x * s); }
  ppAt = ppN = vec3(0.); for (int k = 0; k < 2; k++) { int bone = k == 0 ? b.y : b.z; float w = float(b.w) / 32000.; if (k == 1) w = 1. - w; if (w <= .002) continue;
    vec4 q; vec3 o; ppBone(int(c1.x), c1.y, c1.z, bone, q, o); if (c1.w > .001) { vec4 q2; vec3 o2; ppBone(int(c2.x), c2.y, c2.z, bone, q2, o2); if (dot(q, q2) < 0.) q2 = -q2; q = normalize(mix(q, q2, c1.w)); o = mix(o, o2, c1.w); }
    vec3 p = ppTurn(q, ppRest) + o, m = ppTurn(q, n); if (bone == 3) { vec3 j = ppTurn(q, PP_NECK[fig]) + o; float s = sin(ppHead.x), cs = cos(ppHead.x), sp = sin(ppHead.y), cp = cos(ppHead.y); mat3 y = mat3(cs, 0., s, 0., 1., 0., -s, 0., cs) * mat3(1., 0., 0., 0., cp, sp, 0., -sp, cp); p = j + y * (p - j); m = y * m; }
    ppAt += w * p; ppN += w * m; }
  float s = sin(ppPlace.w), cs = cos(ppPlace.w); ppAt = vec3(cs * ppAt.x - s * ppAt.z, ppAt.y, s * ppAt.x + cs * ppAt.z); ppN = normalize(vec3(cs * ppN.x - s * ppN.z, ppN.y, s * ppN.x + cs * ppN.z)); return true;
}
`; };
/** Their clothes: colours by lot, and what cloth, wool, down and fur look like from a few metres, by the place on the figure at rest. */
const CLOTHES = (told) => /* glsl */ `
const vec4 PP_FACE[${told.figures.length}] = vec4[](${told.figures.map((f) => `vec4(${f.face.map((v) => v.toFixed(4)).join(', ')})`).join(', ')});
${told.parts.map((n, i) => `#define PP_${n.toUpperCase()} ${i}`).join('\n')}
varying vec3 vPpRest, vPpN, vPpLamp; flat varying ivec2 vPpIs; varying vec3 vPpSky; // place at rest; normal, view; light of the street lamps; part, figure; sky it sees, dice, share that is there
float ppHash(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float ppNoise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(ppHash(i), ppHash(i + vec3(1, 0, 0)), f.x), mix(ppHash(i + vec3(0, 1, 0)), ppHash(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(ppHash(i + vec3(0, 0, 1)), ppHash(i + vec3(1, 0, 1)), f.x), mix(ppHash(i + vec3(0, 1, 1)), ppHash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
vec3 ppPick(float r, float s) { r = fract(r); vec3 c = r < .2 ? vec3(.018, .020, .026) : r < .36 ? vec3(.020, .034, .075) : r < .48 ? vec3(.055, .060, .040) : r < .6 ? vec3(.13, .018, .018) : r < .7 ? vec3(.17, .125, .075) : r < .8 ? vec3(.09, .10, .115) : r < .88 ? vec3(.33, .31, .27) : r < .94 ? vec3(.030, .085, .070) : vec3(.36, .20, .030); return c * (.8 + .5 * s); }
vec3 ppHair(float d, bool young) { float r = fract(d * 5.9); return r < .3 ? vec3(.115, .066, .028) : r < .55 ? vec3(.034, .020, .012) : r < .8 ? vec3(.013, .011, .010) : young ? vec3(.20, .125, .055) : vec3(.23, .21, .19); }
// Eyes, brows and a mouth on the skin of the face (art/finish/foot/world/people.mjs headSkin has the hollows for them): lids over an iris, a line of lashes, a beard on some. p in head sizes from the middle of the head; high: m it stands out.
void ppFace(vec3 p, float d, vec3 hair, bool man, bool young, inout vec3 c, inout float rough, inout float high) {
  float side = abs(p.x), lot = fract(d * 5.3), cold = .30; if (p.z > -.030) { c = mix(c, c * vec3(1.05, .72, .68), cold * .8 * smoothstep(.066, .078, side) * smoothstep(.034, .020, abs(p.y + .010))); return; }
  vec3 bare = c; // blood: cheeks, the tip of the nose, round the mouth
  c = mix(c, bare * vec3(1.06, .80, .77), cold * (.75 * exp(-dot(vec2(side - .041, p.y + .024), vec2(side - .041, p.y + .024)) / .00042) + .6 * smoothstep(-.094, -.103, p.z) * smoothstep(-.012, -.030, p.y)));
  c *= 1. - .20 * exp(-pow(length(vec2((side - .0205) * 1.3, p.y - .0085)) / .0085, 2.)) - .13 * smoothstep(.0065, .0, abs(p.y + .0060 + .10 * (side - .030))) * smoothstep(.017, .010, abs(side - .031));
  if (man) { float b = smoothstep(-.036, -.050, p.y + .10 * side) * smoothstep(-.112, -.096, p.y) + smoothstep(.018, .012, side) * smoothstep(-.047, -.051, p.y) * step(-.058, p.y), full = step(.62, fract(d * 3.3)), n = ppNoise(p * vec3(1500., 520., 1500.)); b = min(b, 1.); c = mix(c, c * vec3(.74, .76, .80), .55 * b); c = mix(c, hair * (.7 + .8 * n), full * b * smoothstep(.12, .5, b + .5 * n - .25) * .92); high += full * b * (.0028 + .0016 * n); }
  // the mouth: two lips and the line between them
  float line_ = -.0632 + .0026 * (side / .024) * (side / .024) - .0006 * cos(side * 420.), over = .0060 * (1. - pow(side / .0235, 2.)) - .0014 * exp(-side * side / .000016), below = .0072 * (1. - pow(side / .0205, 2.)), m = p.y - line_, lip = m > 0. ? smoothstep(over + .0006, over - .0010, m) * step(0., over) : smoothstep(below + .0008, below - .0014, -m) * step(0., below);
  vec3 red = man ? vec3(.86, .60, .57) : lot < .3 ? vec3(.80, .42, .42) : vec3(.90, .62, .60); c = mix(c, bare * red, .85 * lip); rough = mix(rough, .36, lip); high += .0011 * lip * (m > 0. ? sqrt(max(0., 1. - pow(m / max(over, .001) * 2. - 1., 2.))) : 1.35 * sqrt(max(0., 1. - pow(-m / max(below, .001) * 2. - 1., 2.))));
  float shut_ = smoothstep(.0011, .0002, abs(m)) * smoothstep(.0262, .0225, side); c *= 1. - .72 * shut_; high -= .0011 * shut_;
  // nostrils, and the fold behind their wings; a child's sit higher
  float s = young ? .0045 : 0.;
  c *= 1. - .85 * smoothstep(1.1, .6, length(vec3((side - .0060) / .0030, (p.y + .0430 - s) / .0040, (p.z + .0945) / .0046))); c *= 1. - .22 * smoothstep(.0022, .0, abs(length(vec2(side - .0105, (p.y + .0375 - s) * 1.05)) - .0082)) * step(.0105, side) * smoothstep(-.080, -.084, p.z);
  // the eye
  float ex = side - .0315, ey = p.y - .0032 - .07 * ex, big = young ? 1.14 : man ? 1. : 1.06, w = 1. - pow(ex / (.0146 * big), 2.), top = .0052 * big * sqrt(max(w, 0.)) * (.80 + .20 * w), low = -.0036 * big * max(w, 0.), open = smoothstep(-.0004, .0004, min(top - ey, ey - low)) * step(0., w); float gaze = p.x > 0. ? -.0006 : .0006; vec2 e = vec2(p.x > 0. ? ex : -ex, ey) - vec2(gaze, .0006); float r = length(e) / big;
  vec3 iris = lot < .5 ? vec3(.075, .036, .016) : lot < .8 ? vec3(.085, .140, .205) : vec3(.090, .115, .055), eye = mix(vec3(.50, .45, .42), iris * (.45 + 1.1 * smoothstep(.0052, .0028, r)), smoothstep(.0062, .0055, r)); eye = mix(eye, vec3(.004), smoothstep(.0027, .0021, r)); eye *= .34 + .66 * smoothstep(-.0002, .0036, top - ey); eye += vec3(.34, .37, .42) * smoothstep(.0014, .0007, length(e - vec2(-.0016, .0017)));
  c = mix(c, eye, open); rough = mix(rough, .16, open); high -= .0010 * open; float rim = smoothstep(.0, .10, w);
  c = mix(c, vec3(.020, .013, .010), (man ? .70 : .92) * smoothstep(man ? .0012 : .0017, .0003, abs(ey - top - .0002)) * rim); c = mix(c, c * vec3(.72, .52, .48), .6 * smoothstep(.0012, .0, abs(ey - low + .0003)) * rim);
  float lid = smoothstep(.0, .0012, ey - top) * smoothstep(.0052, .0038, ey - top) * rim; high += .0009 * lid; c *= 1. - .34 * smoothstep(.0013, .0, abs(ey - top - .0046)) * smoothstep(-.02, .25, w + .15); c = mix(c, c * (man ? vec3(.94) : vec3(.84, .74, .72)), lid);
  // the brow, hair by hair
  float bx = clamp((side - .0135) / .0350, 0., 1.), by = p.y - mix(.0205, .0250, smoothstep(0., .62, bx)) + .0052 * smoothstep(.62, 1., bx), thick = mix(.0036, .0010, pow(bx, 1.4)) * (man ? 1.12 : young ? .62 : .72); float brow = smoothstep(-.02, .06, bx) * smoothstep(1., .93, bx) * smoothstep(thick, thick * .45, abs(by)) * step(.0125, side); c = mix(c, hair * .85, brow * (.55 + .40 * ppNoise(vec3(p.x * 1500. + p.y * 1300., p.y * 420., 3.)))); high += .0007 * brow;
}
/** How cloth falls: across a sleeve at the elbow, down a skirt, in heaps over the shoe. Metres it stands out. */
float ppFolds(vec3 p, bool legs, bool skirted) {
  float s = sign(p.x), arm = smoothstep(.17, .22, abs(p.x)) * step(p.y, 1.46) * step(.78, p.y) * (legs ? 0. : 1.), down = dot(p.xy, vec2(s * .559, -.829)), side = dot(p.xy, vec2(s * .829, .559)), h = 0.;
  if (arm > 0.) { float elbow = exp(-pow((down + 1.075 - .0) / .085, 2.)); h += arm * ((.010 * elbow + .0035) * (1. - abs(2. * ppNoise(vec3(down * 42. + 1.5 * side, side * 11., p.z * 11.)) - 1.)) + .003 * ppNoise(vec3(down * 90., side * 20., p.z * 20.))); }
  if (!legs) { float waist = exp(-pow((p.y - 1.02) / .09, 2.)); h += (1. - arm) * (.007 * waist * ppNoise(vec3(p.x * 9., p.y * 34. + p.x * 6., p.z * 9.)) + .006 * ppNoise(p * vec3(8., 13., 8.))); if (skirted && p.y < 1.02) { float fall_ = smoothstep(1.02, .72, p.y), a = atan(p.x, p.z); h += .021 * fall_ * (1. - abs(2. * ppNoise(vec3(a * 4.6 + 9., p.y * 1.7, 2.)) - 1.)); } }
  else { float knee = exp(-pow((p.y - .50) / .10, 2.)), heap = smoothstep(.27, .12, p.y), hip = smoothstep(.74, .90, p.y); h += (.010 * knee + .013 * heap + .008 * hip) * (1. - abs(2. * ppNoise(vec3(p.x * 13. + p.y * 9., p.y * 38., p.z * 13.)) - 1.)) + .005 * ppNoise(vec3(p.x * 34., p.y * 3., p.z * 34.)); }
  return h;
}
vec3 ppColour; float ppRough, ppHigh; // its height: the light finds creases, seams and knots
void ppStuff() {
  vec3 p = vPpRest; float d = vPpSky.y, falls = 0., fine = ppNoise(p * vec3(26., 60., 26.)), wide = ppNoise(p * vec3(9., 17., 9.) + 7.); bool down = vPpIs.y == 0 || vPpIs.y == 2; ppHigh = 0.; ppRough = .85;
  vec3 jeans = mix(vec3(.022, .036, .075), vec3(.055, .075, .115), wide * .7 + .3 * fine);
  if (vPpIs.x == PP_SKIN) { ppColour = mix(vec3(.55, .375, .295), vec3(.155, .088, .058), step(.72, fract(d * 7.7)) * (.35 + .65 * fract(d * 3.1))) * (.95 + .1 * fine); ppRough = .5; }
  else if (vPpIs.x == PP_HAIR) { // strand beside strand: from the parting to the sides on top, down from there
    vec4 f = PP_FACE[vPpIs.y]; vec3 q = (p - f.xyz) / f.w; bool lng = vPpIs.y == 1 || vPpIs.y == 5; float top = smoothstep(.040, .085, q.y), way = lng ? 1. : .35; vec3 u = mix(vec3(q.x, q.y * .07, q.z), vec3(q.z, abs(q.x - .018) * .10, .4), top); float s = .62 * ppNoise(u * 230. * way + 5.) + .38 * ppNoise(u * 620.), wave = ppNoise(vec3(q.x * 26., q.y * 5., q.z * 26.));
    ppColour = ppHair(d, vPpIs.y == 2) * (.42 + 1.05 * s) * (.8 + .4 * wave); ppColour *= 1. + .22 * s * exp(-pow((q.y - .066 + .010 * wave) / .013, 2.)); ppRough = .56; ppHigh = .0011 * s + (lng ? .0030 * wave : 0.); if (lng) ppColour *= 1. - .55 * smoothstep(.0022, .0004, abs(q.x - .018 + .004 * (q.z + .03))) * step(.080, q.y) * step(q.z, .035); }
  else if (vPpIs.x == PP_COAT) { ppColour = ppPick(d * 11.3, fract(d * 29.)); falls = ppFolds(p, false, vPpIs.y == 1); ppHigh = falls + .0015 * fine; if (down) { float row = abs(fract(p.y / .062) - .5) * 2.; ppHigh += .011 * sqrt(max(0., 1. - row * row)); ppColour *= mix(.62, 1., smoothstep(1., .82, row)); ppRough = .48; } else { ppColour *= .86 + .28 * ppNoise(p * 420.); ppHigh += .0008 * ppNoise(p * 300.); }
    float zip = abs(p.x); if (p.z < 0. && zip < .012 && vPpIs.y != 3) { ppColour *= zip < .004 ? 2.2 : .5; } }
  else if (vPpIs.x == PP_SHIRT) { ppColour = fract(d * 9.1) < .4 ? vec3(.50, .50, .47) : ppPick(d * 6.7, .9) * 1.6; falls = ppFolds(p, false, false); ppHigh = falls + .0015 * fine; }
  else if (vPpIs.x == PP_LEGS) { ppColour = vPpIs.y == 3 || (vPpIs.y == 1 && fract(d * 3.7) < .6) ? vec3(.014, .015, .019) : fract(d * 4.3) < .62 ? jeans : ppPick(d * 2.9, .4); falls = ppFolds(p, true, false) * (vPpIs.y == 3 ? .35 : vPpIs.y == 1 ? .5 : 1.); ppHigh = falls + .0012 * fine; }
  else if (vPpIs.x == PP_SHOES) { bool run = vPpIs.y > 2; ppColour = p.y < .024 ? (run ? vec3(.42) : vec3(.020)) : run ? ppPick(d * 8.3, 1.) * 1.5 : mix(vec3(.060, .034, .019), vec3(.016), step(.5, fract(d * 2.3))); ppRough = .6; }
  else if (vPpIs.x == PP_GLOVES) { ppColour = vec3(.016, .016, .019); ppHigh = .001 * fine; }
  else if (vPpIs.x == PP_HAT) { ppColour = ppPick(d * 17.9 + .35, .9) * 1.2; float a = atan(p.x, p.z); if (vPpIs.y != 4) { ppHigh = .0035 * abs(sin(a * 34.)) + .0012 * ppNoise(p * 300.); ppColour *= .7 + .5 * abs(sin(a * 34.)); } }
  else if (vPpIs.x == PP_SCARF) { float stripe = step(.5, fract(p.y * 13. + p.x * 5.)); vec3 a = ppPick(d * 13.7 + .3, 1.) * 1.3; ppColour = mix(a, a * .45 + .06, stripe * step(.5, fract(d * 21.))); float knit = abs(sin((p.x + p.y) * 330.)); ppHigh = .0016 * knit; ppColour *= .82 + .18 * knit; }
  else if (vPpIs.x == PP_STRAP) { ppColour = ppPick(d * 23.1 + .5, 1.) * 1.3; ppHigh = .003 * fine; ppRough = .7; }
  else if (vPpIs.x == PP_FUR) { vec3 a = fract(d * 6.1) < .45 ? vec3(.36, .215, .095) : fract(d * 6.1) < .75 ? vec3(.018, .015, .013) : vec3(.135, .062, .026); ppColour = a * (.62 + .8 * ppNoise(p * vec3(120., 120., 34.))) * mix(1.25, .9, smoothstep(.25, .6, p.y)); ppHigh = .0045 * ppNoise(p * vec3(110., 110., 30.)); ppRough = .8; }
  else if (vPpIs.x == PP_EYE) { // the dog's; people have theirs painted (ppFace)
     float iris = vPpIs.y == 6 ? 1. : smoothstep(.0052, .0040, abs(abs(p.x) - (vPpIs.y == 2 ? .0240 : .0285))); ppColour = mix(vec3(.62, .57, .53), vec3(.030, .020, .013), iris); ppRough = .12; } else if (vPpIs.x == PP_LIPS) { ppColour = vec3(.33, .145, .115); ppRough = .5; } else ppColour = vec3(.012);
  if (vPpIs.x == PP_COAT || vPpIs.x == PP_SHIRT || vPpIs.x == PP_LEGS) ppColour *= mix(.60, 1.14, smoothstep(.0, .016, falls)); // what lies deep between two folds is dark
  if (vPpIs.x == PP_SKIN && vPpIs.y < 6) { vec4 f = PP_FACE[vPpIs.y]; ppFace((p - f.xyz) / f.w, d, ppHair(d, vPpIs.y == 2), vPpIs.y == 0 || vPpIs.y == 3 || vPpIs.y == 4, vPpIs.y == 2, ppColour, ppRough, ppHigh); }
}`;

export function peopleStuff(told, who) {
  const uniforms = { uPpCorners: { value: told.tex.corners }, uPpFilms: { value: told.tex.films }, uPpIndex: { value: told.tex.index }, uPpWho: { value: who }, uPpMetre: { value: 1 } }, m = new MeshStandardMaterial({ roughness: 0.85, metalness: 0 }); m.name = 'foot-people'; m.defines.FLY_MOVES = '';
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, LAND_UNIFORMS);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n#include <fly_image>\nvarying vec3 vPpRest, vPpN; flat varying ivec2 vPpIs; varying vec3 vPpSky, vPpLamp;${SKIN(told)}${LAMP_GLSL}`)
      .replace('#include <beginnormal_vertex>', `bool here = ppCorner(gl_InstanceID, gl_VertexID); vec3 objectNormal = here ? ppN : vec3(0., 1., 0.);`)
      .replace('#include <begin_vertex>', `vec3 transformed = here ? ppPlace.xyz + ppAt * vec3(uPpMetre, 1., uPpMetre) : vec3(0., -1e6, 0.); vPpRest = ppRest; vPpIs = ivec2(ppPart, int(ppHead.z)); vPpSky = vec3(ppSky, ppHead.w, ppThere); vPpN = normalMatrix * objectNormal; vPpLamp = vec3(0.);
if (here && uLandLamp.x > 0.) { // by night: the pool of a street lamp, and where it hangs: the way the pool gets brighter
  vec2 q = ppPlace.xz; float m = 1.6 * uPpMetre, l = lampAt(q); vec2 g = vec2(lampAt(q + vec2(m, 0.)) - lampAt(q - vec2(m, 0.)), lampAt(q + vec2(0., m)) - lampAt(q - vec2(0., m))); vec3 to = normalize(vec3(g / max(length(g), .02) * smoothstep(.0, .12, length(g)), 1.15)).xzy; vPpLamp = uLandLamp * l * (.16 + 1.25 * max(dot(objectNormal, to), 0.)); }`)
      .replace('#include <project_vertex>', `#include <project_vertex>\nflyMoved(here ? vec3(uPpWho[gl_InstanceID * ${WHO} + 4].xyz) : vec3(0.));`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n#include <fly_image>${CLOTHES(told)}`)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nflyFadeIn(vPpSky.z);')
      .replace('#include <color_fragment>', '#include <color_fragment>\nppStuff(); diffuseColor.rgb = ppColour * mix(.55, 1., vPpSky.x); flySkyShare = min(flySkyShare, vPpSky.x);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = ppRough;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vPpLamp * smoothstep(.05, .5, vPpSky.x);')
      // The creases: the height above the skin, leaned against by its steps on the screen (Mikkelsen 2010).
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n{ vec3 n = normalize(vPpN), px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), a = cross(py, n), b = cross(n, px); float det = dot(px, a), k = smoothstep(26., 6., length(vViewPosition) / flyF.eye.w); vec3 g = sign(det) * (dFdx(ppHigh) * a + dFdy(ppHigh) * b) * flyF.eye.w; normal = nonPerturbedNormal = normalize(abs(det) * n - k * g); }')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= smoothstep(.10, .42, vPpSky.x); reflectedLight.directSpecular *= smoothstep(.10, .42, vPpSky.x);');
  };
  m.customProgramCacheKey = () => 'foot-people-2';
  const depth = new RawShaderMaterial({ name: 'foot-people-shadow', glslVersion: GLSL3, uniforms, vertexShader: `precision highp float; precision highp int; uniform mat4 projectionMatrix, modelViewMatrix;${SKIN(told)}\nvoid main() { bool here = ppCorner(gl_InstanceID, gl_VertexID) && ppThere > .5; gl_Position = here ? projectionMatrix * modelViewMatrix * vec4(ppPlace.xyz + ppAt * vec3(uPpMetre, 1., uPpMetre), 1.) : vec4(2., 2., 2., 1.); }`, fragmentShader: 'void main() {}' });
  return { material: m, depth, uniforms };
}

/** Everybody as one mesh; who: SEATS x WHO vec4, written by folk.js. */
export function peopleMesh(told) {
  const who = Array.from({ length: SEATS * WHO }, () => new Vector4()), { material, depth, uniforms } = peopleStuff(told, who), g = new InstancedBufferGeometry(); g.setDrawRange(0, told.most); g.instanceCount = SEATS;
  const mesh = new Mesh(g, material); Object.assign(mesh, { name: 'foot-people-life', frustumCulled: false, matrixAutoUpdate: false, receiveShadow: true, castShadow: false, customDepthMaterial: depth, visible: false }); mesh.userData.paceRange = true;
  return { mesh, who, uniforms, dispose() { g.dispose(); material.dispose(); depth.dispose(); for (const t of Object.values(told.tex)) t.dispose(); } };
}
export const fetchPeople = () => fetch(FILE).then((r) => { if (!r.ok) throw Error(`${r.status}`); return r.arrayBuffer(); }).then(unpackPeople);
