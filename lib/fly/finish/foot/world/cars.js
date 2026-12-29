import { DataTexture, GLSL3, InstancedBufferGeometry, Mesh, MeshPhysicalMaterial, NearestFilter, RGBAIntegerFormat, RGIntegerFormat, RawShaderMaterial, RedIntegerFormat, ShortType, UnsignedShortType } from 'three';
import { LAND_UNIFORMS } from '../../land/canvas.js';
import { BAND, BESIDE, CAR_GLSL, LAMP_GLSL } from '../../land/traffic-shaders.js';
import { PAINT_GLSL } from '../../land/vehicle-models.js';
import { asPicture, linked } from '../../pace/when-linked.js';
import { mix, slew } from '../calc.js';
import { FOOT_CARS, FOOT_OUT } from './sway.js';
import { TRUCK_GLSL } from './trucks-glsl.js';

/**
 * A car one stands beside. From the air a car is a few boxes in the colour of its paint (land/vehicle-models.js); within some forty metres of whoever
 * is down the same car, at the same place, in the same paint, driving or parked, is drawn from art/finish/foot/world/cars.mjs: curved sheet with gaps
 * between the doors, panes that mirror the sky with seats behind them, lamps with something in them, wheels that turn. Lorries, buses, tractors and trailers
 * too (trucks.mjs, trucks-glsl.js). It passes over by the dots all levels of a car pass over with. One draw, from the fourth list of the street (traffic-shaders.js BESIDE).
 */
const FILE = '/finish/foot/world/cars.bin', REACH = [42, 27], WIDE = 4096; // m in a street of houses and between towers, where so many stand that the near ones would find no seat
const HEAD = (kinds, parts) => { const row = (f) => kinds.map(f).join(', '), four = (name, f) => `const vec4 ${name}[${kinds.length}] = vec4[](${row((k) => `vec4(${f(k).map((v) => v.toFixed(4)).join(', ')})`)});`; return /* glsl */ `
const int CB_FIRST[${kinds.length}] = int[](${row((k) => k.first)}), CB_COUNT[${kinds.length}] = int[](${row((k) => k.count)}), CB_CORNER[${kinds.length}] = int[](${row((k) => k.corner)});
${four('CB_WHEEL', (k) => [k.axles[0], k.axles[1], k.axles[2] ?? k.axles[1], k.r])} // up to three axles, the radius of a wheel
${four('CB_LENS', (k) => k.lens)} // the two lenses of a lamp, across and up
${four('CB_CABIN', (k) => k.cabin)} // belt, roof, half its width, first row of seats
${parts.map((n, i) => `#define CB_${n.toUpperCase()} ${i}`).join('\n')}
`; };
const VERTEX = /* glsl */ `
uniform highp isampler2D uCarCorners, uCarFold; uniform highp usampler2D uCarIndex; uniform float uFootCars;
varying vec3 vCarAt, vCarEye, vCarPaint, vCarN; varying vec4 vCarIs; flat varying int vCarPart; flat varying ivec2 vCarKind; flat varying mat3 vCarTurn; flat varying float vCarRolled; // place in the car (m); the way of the look there; paint; how the sheet lies, in the car: a geometry without a normal is flat to three; sky it sees, how far, night, dice; part; which, lamp; the car's axes to the eye; how far its wheels have turned (rad)
int cbKind() { return ${BESIDE.kinds.map((k, i) => `carKind == ${k} ? ${i} : `).join('')}-1; }
`;
const ROLLED = 'float cbRolled(int cb) { return -dot(carAt.xz, carWay.xy) / uTime.w / CB_WHEEL[cb].w + carDice * 40.; }';
const NORMAL = /* glsl */ `
vec3 cbAt = vec3(0.), cbN = vec3(0., 1., 0.); int cbPart = 0; float cbSky = 1.; bool here = carSeat(gl_InstanceID + ${BESIDE.first}); int cb = here ? cbKind() : -1; here = cb >= 0 && carFar < uFootCars * ${(1 + BAND).toFixed(2)} && gl_VertexID < (cb < 0 ? 0 : CB_COUNT[cb]);
if (here) {
  int i = CB_FIRST[cb] + gl_VertexID, c = CB_CORNER[cb] + int(texelFetch(uCarIndex, ivec2(i & ${WIDE - 1}, i >> 12), 0).r); ivec2 q = ivec2(c & ${WIDE - 1}, c >> 12); ivec4 a = texelFetch(uCarCorners, q, 0); ivec2 f = texelFetch(uCarFold, q, 0).rg;
  cbAt = vec3(a.xyz) * .001; vec2 e = vec2(a.w, f.x) / 32640.; float u = 1. - abs(e.x) - abs(e.y); if (u < 0.) e = (1. - abs(e.yx)) * vec2(e.x < 0. ? -1. : 1., e.y < 0. ? -1. : 1.); cbN = normalize(vec3(e.x, u, e.y)); cbPart = f.y >> 8; cbSky = float(f.y & 255) / 255.;
  if (cbPart == CB_TYRE || cbPart == CB_RIM || cbPart == CB_CHROME && abs(cbAt.x) > .5) { // a wheel has turned as far as the car has come
    vec4 w = CB_WHEEL[cb]; float z = abs(cbAt.z - w.x) < abs(cbAt.z - w.y) ? w.x : w.y; if (abs(cbAt.z - w.z) < abs(cbAt.z - z)) z = w.z; if (length(vec2(cbAt.y - w.w, cbAt.z - z)) < w.w * 1.03) { float t = cbRolled(cb); mat2 m = mat2(cos(t), sin(t), -sin(t), cos(t)); vec2 p = m * vec2(cbAt.z - z, cbAt.y - w.w), n = m * cbN.zy; cbAt.zy = p + vec2(z, w.w); cbN.zy = n; }
  }
}
vec3 objectNormal = here ? normalize(carTurn(cbN)) : vec3(0., 1., 0.);`;
const PLACE = /* glsl */ `
vec3 transformed = vec3(0., -1e6, 0.); vCarAt = cbAt; vCarPart = cbPart; vCarKind = ivec2(cb, int(carLamp)); vCarIs = vec4(cbSky, carFar, carLamp > 6.5 ? 0. : uEye.w, carDice); vCarPaint = vec3(0.); vCarEye = vec3(0.); vCarN = cbN; vCarTurn = mat3(1.); vCarRolled = 0.;
if (here) {
  transformed = carPut(cbAt * carSize); float r = carDice, seed = fract(r * 37.7); bool cab = carKind == 0 && seed < uTaxi.w && carLamp < 6.5; vCarPaint = cab ? uTaxi.rgb : cbPart == CB_BOX ? (carKind == 4 ? uBus : boxColour(r)) : carKind == 2 && seed < .68 ? vec3(.62, .62, .60) : carKind == 6 ? mix(carColour(r), vec3(.32, .03, .02), step(.7, seed)) : carColour(r); // as from the air (land/traffic.js)
  vec3 g = vec3((cameraPosition.x - transformed.x) / uTime.w, cameraPosition.y - transformed.y, (cameraPosition.z - transformed.z) / uTime.w), ahead = carTurn(vec3(0., 0., -1.)), right = carTurn(vec3(1., 0., 0.)), up = carTurn(vec3(0., 1., 0.)); vCarEye = vec3(dot(g, right), dot(g, up), -dot(g, ahead));
  vCarLamp = uLandLamp * lampAt(carAt.xz); vCarTurn = normalMatrix * mat3(right, up, -ahead); vCarRolled = cbRolled(cb);
}`;
const FRAGMENT = /* glsl */ `
varying vec3 vCarAt, vCarEye, vCarPaint, vCarLamp, vCarN; varying vec4 vCarIs; flat varying int vCarPart; flat varying ivec2 vCarKind; flat varying mat3 vCarTurn; flat varying float vCarRolled; uniform vec3 uBand;
float cbHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float cbNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(cbHash(i), cbHash(i + vec2(1, 0)), f.x), mix(cbHash(i + vec2(0, 1)), cbHash(i + 1.), f.x), f.y); }
float cbBox(vec2 p, vec2 h, float r) { vec2 q = abs(p) - h + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
vec3 cbColour, cbGlow, cbWay; float cbRough, cbMetal, cbCoat; // cbWay: how the sheet lies, rivets and all
${TRUCK_GLSL}// Through a pane: the look goes on into the cabin, past the seats, and either out of the pane opposite or into the dark. p: car's metres, d: the way it goes.
vec3 cbInside(vec3 p, vec3 d, vec4 k) { // k: belt, roof, half width, middle of the front row
  float dark = .012; vec3 seat = vec3(.020, .020, .022) * (.6 + .8 * fract(vCarIs.w * 13.7)), out_ = vec3(-1.); float near = 1e3;
  bool big = vCarKind.x > 3; for (int i = 0; i < (big ? 2 : 4); i++) { // backs and headrests of two rows, in a lorry of one
    float z = k.w + (i < 2 ? 0. : .92), x = (i & 1) == 0 ? -.37 : .37, t = (z - p.z) / (abs(d.z) < 1e-3 ? 1e-3 : d.z); vec2 q = (p + d * t).xy - vec2(big ? x * 1.35 : x, k.x + (big ? .16 : 0.)); if (t <= .02 || t > near) continue;
    if (min(cbBox(q - vec2(0., -.05), vec2(.24, .20), .09), cbBox(q - vec2(0., .235), vec2(.13, .085), .05)) < 0.) { near = t; out_ = seat * (.5 + .6 * smoothstep(-.2, .3, q.y)); }
  }
  if (vCarKind.y < 7) { // whoever drives
    vec3 at = vec3(big ? -.50 : -.37, k.x + (big ? .40 : .20), k.w - .17); float a = cbBall(p, d, at, vec3(.080, .115, .096)); if (a < near) { near = a; out_ = (p.y + d.y * a > at.y + .035 ? vec3(.012, .009, .007) : vec3(.085, .052, .038)) * (.6 + .5 * fract(vCarIs.w * 7.7)); }
    a = cbBall(p, d, at - vec3(0., .41, 0.), vec3(.225, .30, .14)); if (a < near) { near = a; out_ = .010 + .05 * vec3(fract(vCarIs.w * 31.), fract(vCarIs.w * 43.), fract(vCarIs.w * 59.)); }
  }
  float side = (d.x > 0. ? k.z : -k.z), tx = (side - p.x) / (abs(d.x) < 1e-3 ? 1e-3 : d.x), ty = ((d.y > 0. ? k.y - .06 : k.x - .5) - p.y) / (abs(d.y) < 1e-3 ? 1e-3 : d.y); vec3 far = p + d * tx;
  if (near < min(tx, ty)) return out_;
  bool pane = tx < ty && far.y > k.x + .05 && far.y < k.y - .09 && abs(far.z - k.w + .15) > .05 && far.z > k.w - .75 && far.z < k.w + (big ? .22 : 1.35);
  if (!pane) return vec3(dark);
  return mix(vec3(.085, .095, .075), vec3(.30, .33, .37), smoothstep(-.02, .06, d.y)) * .42; // two tinted panes, land and sky behind them
}
void cbStuff(vec3 look) {
  vec3 p = vCarAt, way = normalize(vCarN); bool big = vCarKind.x > 3, bus = vCarKind.x == 5; float px = max(length(dFdx(p)), length(dFdy(p))); cbWay = way; cbLit = vec3(0.); float dice = vCarIs.w, dust = (.16 + .5 * fract(dice * 91.3)) * smoothstep(big ? 1.45 : .95, .22, p.y) * (.55 + .45 * cbNoise(p.zy * 9.)) ; cbColour = vec3(.02); cbGlow = vec3(0.); cbRough = .6; cbMetal = 0.; cbCoat = 0.;
  float night = vCarIs.z, off = smoothstep(10., 40., vCarIs.y); // by night a bus is a lantern from afar and a room from close by: land/traffic.js meets it half way
  bool brakes = vCarKind.y == 2 || vCarKind.y == 1;
  if (vCarPart == CB_PAINT) { cbColour = vCarPaint * (.93 + .14 * cbNoise(p.xz * 900. + p.y * vec2(813., 677.))); cbRough = .42; cbMetal = fract(dice * 17.9) < .55 ? .35 : 0.; cbCoat = 1.; }
  else if (vCarPart == CB_BOX) { // the other colour of a big one: the body of a bus, the box of a lorry
    cbColour = vCarPaint; cbRough = .46; cbCoat = bus ? 1. : .10;
    if (bus) { cbColour = way.y > .55 && p.y > 3. ? vec3(.46) : abs(way.x) > .5 && p.y > .5 && p.y < .86 && p.z > -5.7 && p.z < 5.8 ? uBand : cbColour; cbCoat = way.y > .55 ? .2 : 1.; if (abs(way.x) > .9 && p.y > 1.) cbWay = normalize(way + vec3(0., .02 * (cbNoise(p.zy * vec2(1.6, 2.3)) - .5), .02 * (cbNoise(p.zy * vec2(1.3, 1.7) + 9.) - .5))); }
    else if (max(abs(way.x), -way.z) > .93) { bool flank = abs(way.x) > .5, van = vCarKind.x == 7; vec3 s = cbSheet(flank ? p.zy : p.xy, van ? .406 : .610, van ? 1.275 : 1.115, van ? 3.95 : 3.37, px, dice); cbWay = normalize(way + (flank ? vec3(0., s.y, s.x) : vec3(s.xy, 0.))); cbColour *= s.z; }
    float ink = 0.; int number = 1000 + int(fract(dice * 631.7) * 8999.); vec2 seen = vec2(abs(way.x) > .5 ? -p.z * sign(way.x) : p.x * sign(way.z), p.y);
    if (bus) ink = abs(way.x) > .5 ? cbNumber(seen - vec2(way.x > 0. ? 2.02 : 4.45, 1.10), number, 4, .11, px) : way.z < -.5 ? cbNumber(seen - vec2(.42, 1.0), number, 4, .055, px) : cbNumber(seen - vec2(-.80, 2.64), number, 4, .13, px);
    else if (vCarKind.x == 7) ink = way.z > .5 ? cbNumber(seen - vec2(-.76, 3.40), number, 4, .12, px) : abs(way.x) > .5 ? cbNumber(seen - vec2(way.x > 0. ? 6.2 : -6.75, 3.62), number, 4, .13, px) : 0.;
    cbColour = mix(cbColour, dot(cbColour, vec3(.33)) > .16 ? vec3(.02) : vec3(.62), ink); }
  else if (vCarPart == CB_STEEL) { // bare metal, zinc or grey paint: rails, bars, skirts
    cbColour = vec3(.30) * (.86 + .28 * cbNoise(p.zy * vec2(3., 160.)) * cbNoise(p.xz * 40.)); cbRough = .44; cbMetal = .30;
    float along = vCarKind.x == 7 && abs(way.x) > .8 && abs(p.y - 1.215) < .025 && mod(p.z + 7.3, 1.62) < 1.38 ? mod(p.z + 7.3, 1.62) : (vCarKind.x == 7 && abs(p.y - .515) < .028 || vCarKind.x == 4 && abs(p.y - .510) < .028) && way.z > .8 && p.z > 4. ? p.x + 1.38 : -1.; if (along >= 0.) { cbColour = mod(along, .46) < .28 ? vec3(.40, .018, .014) : vec3(.62); cbColour *= .9 + .2 * step(.5, fract((along + p.y) * 160.)) * step(px, .002); cbRough = .28; cbMetal = 0.; } }
  else if (vCarPart == CB_GLASS || vCarPart == CB_SHIELD) { cbColour = vec3(.004); cbGlow = bus ? cbRide(p, -look, night, vCarKind.y < 7, dice) : cbInside(p, -look, CB_CABIN[vCarKind.x]) * (vCarPart == CB_SHIELD ? 1.15 : .8); cbRough = .04; }
  else if (vCarPart == CB_TRIM) { cbColour = vec3(.026); cbRough = .72; if (bus && p.y > 1.33 && p.y < 2.94 && max(abs(way.x), abs(way.z)) > .55 && (abs(p.x) > 1.25 || abs(p.z) > 5.85)) { cbColour = vec3(.007); cbRough = .20; cbCoat = smoothstep(.75, .95, max(abs(way.x), abs(way.z))); } }
  else if (vCarPart == CB_GAP) { cbColour = vec3(.006); cbRough = .8; dust *= .3; }
  else if (vCarPart == CB_INSIDE) cbColour = vec3(.05);
  else if (vCarPart == CB_CHROME) { cbColour = vec3(.62, .62, .63); cbMetal = 1.; cbRough = .16; }
  else if (vCarPart == CB_RIM) { cbColour = vec3(.42, .43, .45) * (fract(dice * 5.1) < .25 ? .12 : 1.); cbMetal = .85; cbRough = .30; dust *= 1.3; }
  else if (vCarPart == CB_TYRE) { cbColour = vec3(.020, .020, .021); cbRough = .88; dust *= .8;
    if (big) { vec4 w = CB_WHEEL[vCarKind.x]; float z = abs(p.z - w.x) < abs(p.z - w.y) ? w.x : w.y; if (abs(p.z - w.z) < abs(p.z - z)) z = w.z; vec2 q = vec2(p.y - w.w, p.z - z); float r = length(q) / w.w, turn = atan(q.x, q.y) - vCarRolled, near = 1. - smoothstep(.002, .006, px); // grooves and blocks of the tread; rings and raised letters on the side
      if (abs(way.x) < .6) { float x = abs(fract(abs(p.x) / .056) - .5) * .056, cut_ = smoothstep(.0045, .0065, .028 - x), lug = smoothstep(.004, .006, abs(fract(turn * 12.) - .5) * .083 * w.w); cbColour *= mix(.75, mix(.12, 1., cut_ * (r > .985 ? 1. : lug)), near); }
      else { float ring = abs(fract(r * 46.) - .5), word = step(.80, r) * step(r, .87) * step(.42, cbHash(vec2(floor(turn * 26.), floor(r * 55.)))) * step(.25, fract(turn * 1.2)); cbColour *= 1. + near * (.35 * (ring - .25) + .5 * word); cbWay = normalize(way + vec3(0., q / max(length(q), .01) * near * (ring - .25) * .5)); } } }
  else if (vCarPart == CB_SIGN && bus && p.y > 2.) { float on = cbSignLight(p.z < 0. ? vec2(-p.x, p.y - 2.725) : vec2(p.x - .60, p.y - 2.71), dice, p.z < 0., px); cbColour = vec3(.006); cbRough = .12; cbCoat = 1.; if (vCarKind.y < 7) cbGlow = vec3(1., .50, .10) * on * mix(1.6, mix(9., 20., off), night); }
  else if (vCarPart == CB_SIGN) { vec2 q = vec2(p.x * (p.z < 0. ? -1. : 1.), p.y); float i = floor((q.x + .115) / .033), g = abs(fract((q.x + .115) / .033) - .5); cbColour = vec3(.62, .63, .60); cbRough = .5; if (abs(q.x) < .115 && g < .36 && cbHash(vec2(i, floor(dice * 991.))) > .02) { float yy = (q.y - floor(q.y / .156) * .156); if (cbHash(vec2(floor((q.x + .115) / .0085), floor(q.y / .016) + i * 7. + floor(dice * 313.))) > .42) cbColour *= .13; } }
  else if (vCarPart == CB_GRILLE) { float bar = smoothstep(.25, .45, abs(fract(p.y / .036) - .5)) ; cbColour = mix(vec3(.004), vec3(.05), bar); cbRough = .35; }
  else if (vCarPart == CB_HEAD) { // a clear cover, a dark bowl, two lenses and a strip of light along its upper edge
    vec2 q = vec2(abs(p.x), p.y); float low = 1.; cbColour = vec3(.10, .105, .11); vec4 l = CB_LENS[vCarKind.x]; low = min(length(q - l.xy), length(q - l.zw)) - (big ? .056 : .034);
    cbColour = mix(vec3(.55, .57, .60), cbColour, smoothstep(-.004, .004, low)); cbColour = mix(vec3(.02), cbColour, smoothstep(0., .007, abs(low - .006))); cbColour += .10 * smoothstep(.3, .5, abs(fract(q.x / .022) - .5)) * step(.01, low);
    cbGlow = vec3(1., .93, .82) * 9. * night * smoothstep(.006, -.006, low) + vec3(.9, .95, 1.) * (vCarKind.y < 7 ? .35 : 0.) * smoothstep(.02, -.01, low); cbRough = .05; cbCoat = 1.; }
  else if (vCarPart == CB_TAIL) { float rib = smoothstep(.12, .3, abs(fract(p.y / .021) - .5)); cbColour = vec3(.20, .008, .008) * (.6 + .7 * rib); cbGlow = vec3(1., .03, .015) * ((brakes && p.y < 2. ? 3.2 : 0.) + (vCarKind.y < 7 ? .9 * night : 0.)) * (.5 + .7 * rib); cbRough = .08; cbCoat = 1.; }
  else if (vCarPart == CB_BLINK) { cbColour = vec3(.42, .17, .03); cbRough = .1; cbCoat = 1.; if (big && vCarKind.y < 7) cbGlow = vec3(1., .40, .05) * 2.6 * night; }
  if (vCarPart != CB_GLASS && vCarPart != CB_SHIELD) { cbColour = mix(cbColour, vec3(.105, .095, .082), dust * .62); cbRough = mix(cbRough, .85, dust * .7); cbCoat *= 1. - .8 * dust; }
  else { cbRough += .05 * dust; cbLit *= (1. - .3 * dust) * mix(1., 3., off); }
  cbWay = normalize(vCarTurn * cbWay);
}`;

/** What stands round the street, 0..1: the picture of the sky all things mirror knows no houses, and between them a pane that looks level would be as white as the horizon. */
const WALLS = { value: 0 };
/** The car's sheet in the light of the scene. table: what the file told. */
export function carStuff(uniforms, table) {
  const m = new MeshPhysicalMaterial({ roughness: 0.5, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03 }); m.name = 'foot-cars';
  m.defines.FLY_MOVES = '';
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, LAND_UNIFORMS, { uCarWalls: WALLS, uCarCorners: { value: table.corners }, uCarFold: { value: table.fold }, uCarIndex: { value: table.index } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n#include <fly_image>\n${CAR_GLSL}${PAINT_GLSL}${LAMP_GLSL}\nuniform vec4 uTaxi; uniform vec3 uBus; varying vec3 vCarLamp;${HEAD(table.kinds, table.parts)}${VERTEX}${ROLLED}`)
      .replace('#include <beginnormal_vertex>', NORMAL).replace('#include <begin_vertex>', PLACE)
      .replace('#include <project_vertex>', '#include <project_vertex>\nflyMoved(vec3(carWay.x * uTime.w, carWay.z, carWay.y * uTime.w) * (here ? carSpeed : 0.));');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n#include <fly_image>\nuniform float uFootCars, uCarWalls;${HEAD(table.kinds, table.parts)}${FRAGMENT}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nflyFadeOut(smoothstep(uFootCars * ${(1 - BAND * 0.9).toFixed(3)}, uFootCars * ${(1 + BAND * 0.9).toFixed(3)}, vCarIs.y));`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ncbStuff(normalize(vCarEye)); diffuseColor.rgb = cbColour; flySkyShare = min(flySkyShare, mix(.12, 1., vCarIs.x));')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = cbRough;').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = cbMetal;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat = cbCoat;')
      // What sees little of the sky, under the sills and in the wells, sees no sun; and hardly mirrors anything.
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ float own = smoothstep(.10, .34, vCarIs.x), sees = smoothstep(.05, .6, vCarIs.x) * mix(1., .10 + .90 * smoothstep(.10, .80, dot(reflect(-geometryViewDir, normal), normalize(viewMatrix[1].xyz))), uCarWalls); reflectedLight.directDiffuse *= own; reflectedLight.directSpecular *= own; reflectedLight.indirectSpecular *= sees; clearcoatSpecularDirect *= own; clearcoatSpecularIndirect *= sees; }')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += (vCarPart == CB_GLASS || vCarPart == CB_SHIELD ? cbGlow * flyAmbient(vec3(0., 1., 0.)) + cbLit : cbGlow) + cbColour * vCarLamp * (.42 + .58 * max(dot(cbWay, normalize(viewMatrix[1].xyz)), 0.));')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = nonPerturbedNormal = cbWay;');
  };
  m.customProgramCacheKey = () => 'foot-cars-3';
  return m;
}

/** Its shadow, for the map of all that moves round whoever stands there (world.js, light/sun-rig.js): the cars within BESIDE.casts metres, a long one from as much farther as it is longer. */
export function carShadow(uniforms, table) {
  const own = { uCarCorners: { value: table.corners }, uCarFold: { value: table.fold }, uCarIndex: { value: table.index } };
  return new RawShaderMaterial({ name: 'foot-cars-shadow', glslVersion: GLSL3, uniforms: { ...uniforms, ...own }, vertexShader: `precision highp float; precision highp int; uniform mat4 projectionMatrix, modelViewMatrix;\n${CAR_GLSL}${HEAD(table.kinds, table.parts)}
uniform highp isampler2D uCarCorners, uCarFold; uniform highp usampler2D uCarIndex; uniform float uFootCars; int cbKind() { return ${BESIDE.kinds.map((k, i) => `carKind == ${k} ? ${i} : `).join('')}-1; }
${ROLLED}
void main() {
${NORMAL.replace(/vec3 objectNormal = .*$/, '')}
  gl_Position = here && carFar < castsOf() + 1. ? projectionMatrix * modelViewMatrix * vec4(carPut(cbAt * carSize), 1.) : vec4(2., 2., 2., 1.);
}`, fragmentShader: 'void main() {}' });
}

/** What the file holds, as textures. */
export function unpackCars(bytes) {
  const n = new DataView(bytes).getUint32(0, true), told = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, n))), all = new Int16Array(bytes, 4 + n, told.corners * 6), index = new Uint16Array(bytes, 4 + n + told.corners * 12, told.index);
  const high = Math.ceil(told.corners / WIDE), at = new Int16Array(WIDE * high * 4), fold = new Int16Array(WIDE * high * 2); for (let i = 0; i < told.corners; i++) { at.set(all.subarray(i * 6, i * 6 + 4), i * 4); fold.set(all.subarray(i * 6 + 4, i * 6 + 6), i * 2); }
  const tall = Math.ceil(told.index / WIDE), numbers = new Uint16Array(WIDE * tall); numbers.set(index);
  const texture = (data, h, format, type, internal) => Object.assign(new DataTexture(data, WIDE, h, format, type), { internalFormat: internal, minFilter: NearestFilter, magFilter: NearestFilter, generateMipmaps: false, unpackAlignment: 2, needsUpdate: true });
  return { ...told, corners: texture(at, high, RGBAIntegerFormat, ShortType, 'RGBA16I'), fold: texture(fold, high, RGIntegerFormat, ShortType, 'RG16I'), index: texture(numbers, tall, RedIntegerFormat, UnsignedShortType, 'R16UI'), most: Math.max(...told.kinds.map((k) => k.count)) };
}

export function createNearCars({ gl, runtime, scene }) {
  let mesh = null, table = null, asked = false, ready = false, home = null, dead = false, none = false;
  const ask = () => { asked = true; fetch(FILE).then((r) => { if (!r.ok) throw Error(`${r.status}`); return r.arrayBuffer(); }).then((b) => { if (!dead) table = unpackCars(b); }).catch((error) => { none = true; console.warn('[foot] no cars to stand beside', error); }); };
  /** Its table, its mesh, its program: true when it can be drawn, false while the program links, null as long as there is nothing to link yet. */
  function made(camera) {
    const traffic = runtime.landTraffic; if (!asked) ask(); if (none) return true; if (!traffic || !table) return null;
    if (!mesh || home !== traffic) { mesh?.removeFromParent(); mesh?.material.dispose(); mesh?.geometry.dispose(); const g = new InstancedBufferGeometry(); g.setDrawRange(0, table.most); g.instanceCount = BESIDE.seats; mesh = new Mesh(g, carStuff(traffic.uniforms, table)); mesh.customDepthMaterial = carShadow(traffic.uniforms, table); Object.assign(mesh, { name: 'foot-cars', frustumCulled: false, matrixAutoUpdate: false, receiveShadow: true, visible: false }); mesh.userData.paceRange = true; home = traffic; ready = false; traffic.group.add(mesh); }
    return (ready ||= linked(gl, mesh, camera, asPicture(), scene));
  }
  return {
    get mesh() { return mesh; }, ahead: [made],
    update(down, camera, place = null, dt = 0) {
      FOOT_OUT.value = slew(FOOT_OUT.value, runtime.foot?.on ? 1 : 0, dt / 1.5);
      if (!runtime.landTraffic) { FOOT_CARS.value = 0; return; } if (runtime.foot?.on) made(camera);
      WALLS.value = place?.known ? Math.max(0.85 * place.dense, 0.6 * place.walls, 0.5 * place.wood) : 0; FOOT_CARS.value = ready && down > 0 ? mix(...REACH, place?.dense ?? 0) * down ** 0.5 : 0; if (mesh) mesh.visible = FOOT_CARS.value > 0.5;
    },
    rest() { FOOT_CARS.value = 0; if (mesh) mesh.visible = false; },
    dispose() { dead = true; FOOT_CARS.value = FOOT_OUT.value = 0; if (mesh) { mesh.removeFromParent(); mesh.material.dispose(); mesh.geometry.dispose(); } for (const k of ['corners', 'fold', 'index']) table?.[k].dispose(); },
  };
}
