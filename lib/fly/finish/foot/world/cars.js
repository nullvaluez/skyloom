import { DataTexture, GLSL3, InstancedBufferGeometry, Mesh, MeshPhysicalMaterial, NearestFilter, RGBAIntegerFormat, RGIntegerFormat, RawShaderMaterial, RedIntegerFormat, ShortType, UnsignedShortType } from 'three';
import { LAND_UNIFORMS } from '../../land/canvas.js';
import { BAND, BESIDE, CAR_GLSL, LAMP_GLSL } from '../../land/traffic-shaders.js';
import { PAINT_GLSL } from '../../land/vehicle-models.js';
import { asPicture, linked } from '../../pace/when-linked.js';
import { mix } from '../calc.js';
import { FOOT_CARS } from './sway.js';

/**
 * A car one stands beside. From the air a car is a few boxes in the colour of its paint (land/vehicle-models.js); within some forty metres of whoever
 * is down the same car, at the same place, in the same paint, driving or parked, is drawn from art/finish/foot/world/cars.mjs: curved sheet with gaps
 * between the doors, panes that mirror the sky with seats behind them, lamps with something in them, wheels that turn. It passes over by the dots all
 * levels of a car pass over with. One draw, from the fourth list of the street (traffic-shaders.js BESIDE).
 */
const FILE = '/finish/foot/world/cars.bin', REACH = [42, 27], WIDE = 4096; // m in a street of houses and between towers, where so many stand that the near ones would find no seat
const HEAD = (kinds, parts) => { const row = (f) => kinds.map(f).join(', '); return /* glsl */ `
const int CB_FIRST[${kinds.length}] = int[](${row((k) => k.first)}), CB_COUNT[${kinds.length}] = int[](${row((k) => k.count)}), CB_CORNER[${kinds.length}] = int[](${row((k) => k.corner)});
const vec4 CB_WHEEL[${kinds.length}] = vec4[](${row((k) => `vec4(${k.axles[0].toFixed(4)}, ${k.axles[1].toFixed(4)}, ${k.r.toFixed(4)}, ${k.out.toFixed(3)})`)});
${parts.map((n, i) => `#define CB_${n.toUpperCase()} ${i}`).join('\n')}
`; };
const VERTEX = /* glsl */ `
uniform highp isampler2D uCarCorners, uCarFold; uniform highp usampler2D uCarIndex; uniform float uFootCars;
varying vec3 vCarAt, vCarEye, vCarPaint, vCarN; varying vec4 vCarIs; flat varying int vCarPart; flat varying ivec2 vCarKind; // the normal too: a geometry without one is flat to three; place in the car (m); the way of the look there; paint; sky it sees, how far, night, dice; part; which, lamp
int cbKind() { return ${BESIDE.kinds.map((k, i) => `carKind == ${k} ? ${i} : `).join('')}-1; }`;
const NORMAL = /* glsl */ `
vec3 cbAt = vec3(0.), cbN = vec3(0., 1., 0.); int cbPart = 0; float cbSky = 1.; bool here = carSeat(gl_InstanceID + ${BESIDE.first}); int cb = here ? cbKind() : -1; here = cb >= 0 && carFar < uFootCars * ${(1 + BAND).toFixed(2)} && gl_VertexID < (cb < 0 ? 0 : CB_COUNT[cb]);
if (here) {
  int i = CB_FIRST[cb] + gl_VertexID, c = CB_CORNER[cb] + int(texelFetch(uCarIndex, ivec2(i & ${WIDE - 1}, i >> 12), 0).r); ivec2 q = ivec2(c & ${WIDE - 1}, c >> 12); ivec4 a = texelFetch(uCarCorners, q, 0); ivec2 f = texelFetch(uCarFold, q, 0).rg;
  cbAt = vec3(a.xyz) * .001; vec2 e = vec2(a.w, f.x) / 32640.; float u = 1. - abs(e.x) - abs(e.y); if (u < 0.) e = (1. - abs(e.yx)) * vec2(e.x < 0. ? -1. : 1., e.y < 0. ? -1. : 1.); cbN = normalize(vec3(e.x, u, e.y)); cbPart = f.y >> 8; cbSky = float(f.y & 255) / 255.;
  if (cbPart == CB_TYRE || cbPart == CB_RIM || cbPart == CB_CHROME && abs(cbAt.x) > .5) { // a wheel has turned as far as the car has come
    vec4 w = CB_WHEEL[cb]; float z = abs(cbAt.z - w.x) < abs(cbAt.z - w.y) ? w.x : w.y; if (length(vec2(cbAt.y - w.z, cbAt.z - z)) < w.z * 1.03) { float t = -dot(carAt.xz, carWay.xy) / uTime.w / w.z + carDice * 40.; mat2 m = mat2(cos(t), sin(t), -sin(t), cos(t)); vec2 p = m * vec2(cbAt.z - z, cbAt.y - w.z), n = m * cbN.zy; cbAt.zy = p + vec2(z, w.z); cbN.zy = n; }
  }
}
vec3 objectNormal = here ? normalize(carTurn(cbN)) : vec3(0., 1., 0.);`;
const PLACE = /* glsl */ `
vec3 transformed = vec3(0., -1e6, 0.); vCarAt = cbAt; vCarPart = cbPart; vCarKind = ivec2(cb, int(carLamp)); vCarIs = vec4(cbSky, carFar, carLamp > 6.5 ? 0. : uEye.w, carDice); vCarPaint = vec3(0.); vCarEye = vec3(0.); vCarN = normalMatrix * objectNormal;
if (here) {
  transformed = carPut(cbAt * carSize); float r = carDice, seed = fract(r * 37.7); bool cab = carKind == 0 && seed < uTaxi.w && carLamp < 6.5; vCarPaint = cab ? uTaxi.rgb : carKind == 2 && seed < .68 ? vec3(.62, .62, .60) : carColour(r);
  vec3 g = vec3((cameraPosition.x - transformed.x) / uTime.w, cameraPosition.y - transformed.y, (cameraPosition.z - transformed.z) / uTime.w), ahead = carTurn(vec3(0., 0., -1.)), right = carTurn(vec3(1., 0., 0.)), up = carTurn(vec3(0., 1., 0.)); vCarEye = vec3(dot(g, right), dot(g, up), -dot(g, ahead));
  vCarLamp = uLandLamp * lampAt(carAt.xz);
}`;
const FRAGMENT = /* glsl */ `
varying vec3 vCarAt, vCarEye, vCarPaint, vCarLamp, vCarN; varying vec4 vCarIs; flat varying int vCarPart; flat varying ivec2 vCarKind;
float cbHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float cbNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(cbHash(i), cbHash(i + vec2(1, 0)), f.x), mix(cbHash(i + vec2(0, 1)), cbHash(i + 1.), f.x), f.y); }
float cbBox(vec2 p, vec2 h, float r) { vec2 q = abs(p) - h + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
vec3 cbColour, cbGlow; float cbRough, cbMetal, cbCoat;
// Through a pane: the look goes on into the cabin, past the seats, and either out of the pane opposite or into the dark. p: car's metres, d: the way it goes.
vec3 cbInside(vec3 p, vec3 d, vec4 k) { // k: belt, roof, half width, middle of the front row
  float dark = .012; vec3 seat = vec3(.020, .020, .022) * (.6 + .8 * fract(vCarIs.w * 13.7)), out_ = vec3(-1.); float near = 1e3;
  for (int i = 0; i < 4; i++) { // backs and headrests of two rows
    float z = k.w + (i < 2 ? 0. : .92), x = (i & 1) == 0 ? -.37 : .37, t = (z - p.z) / (abs(d.z) < 1e-3 ? 1e-3 : d.z); vec2 q = (p + d * t).xy - vec2(x, k.x); if (t <= .02 || t > near) continue;
    if (min(cbBox(q - vec2(0., -.05), vec2(.24, .20), .09), cbBox(q - vec2(0., .235), vec2(.13, .085), .05)) < 0.) { near = t; out_ = seat * (.5 + .6 * smoothstep(-.2, .3, q.y)); }
  }
  float side = (d.x > 0. ? k.z : -k.z), tx = (side - p.x) / (abs(d.x) < 1e-3 ? 1e-3 : d.x), ty = ((d.y > 0. ? k.y - .06 : k.x - .5) - p.y) / (abs(d.y) < 1e-3 ? 1e-3 : d.y); vec3 far = p + d * tx;
  if (near < min(tx, ty)) return out_;
  bool pane = tx < ty && far.y > k.x + .05 && far.y < k.y - .09 && abs(far.z - k.w + .15) > .05 && far.z > k.w - .75 && far.z < k.w + 1.35;
  if (!pane) return vec3(dark);
  return mix(vec3(.085, .095, .075), vec3(.30, .33, .37), smoothstep(-.02, .06, d.y)) * .42; // two tinted panes, land and sky behind them
}
void cbStuff(vec3 look) {
  vec3 p = vCarAt; float dice = vCarIs.w, dust = (.16 + .5 * fract(dice * 91.3)) * smoothstep(.95, .22, p.y) * (.55 + .45 * cbNoise(p.zy * 9.)) ; cbColour = vec3(.02); cbGlow = vec3(0.); cbRough = .6; cbMetal = 0.; cbCoat = 0.;
  float night = vCarIs.z; bool brakes = vCarKind.y == 2 || vCarKind.y == 1;
  if (vCarPart == CB_PAINT) { cbColour = vCarPaint * (.93 + .14 * cbNoise(p.xz * 900.)); cbRough = .42; cbMetal = fract(dice * 17.9) < .55 ? .35 : 0.; cbCoat = 1.; }
  else if (vCarPart == CB_GLASS || vCarPart == CB_SHIELD) { vec4 k = vCarKind.x == 0 ? vec4(.93, 1.44, .74, -.20) : vCarKind.x == 1 ? vec4(1.09, 1.68, .80, -.28) : vCarKind.x == 2 ? vec4(1.30, 2.10, .90, -1.05) : vec4(1.20, 1.88, .84, -.10); cbColour = vec3(.004); cbGlow = cbInside(p, -look, k) * (vCarPart == CB_SHIELD ? 1.15 : .8); cbRough = .04; }
  else if (vCarPart == CB_TRIM) { cbColour = vec3(.026); cbRough = .72; }
  else if (vCarPart == CB_GAP) { cbColour = vec3(.006); cbRough = .8; dust *= .3; }
  else if (vCarPart == CB_INSIDE) cbColour = vec3(.05);
  else if (vCarPart == CB_CHROME) { cbColour = vec3(.62, .62, .63); cbMetal = 1.; cbRough = .16; }
  else if (vCarPart == CB_RIM) { cbColour = vec3(.42, .43, .45) * (fract(dice * 5.1) < .25 ? .12 : 1.); cbMetal = .85; cbRough = .30; dust *= 1.3; }
  else if (vCarPart == CB_TYRE) { cbColour = vec3(.020, .020, .021); cbRough = .88; dust *= .8; }
  else if (vCarPart == CB_SIGN) { vec2 q = vec2(p.x * (p.z < 0. ? -1. : 1.), p.y); float i = floor((q.x + .115) / .033), g = abs(fract((q.x + .115) / .033) - .5); cbColour = vec3(.62, .63, .60); cbRough = .5; if (abs(q.x) < .115 && g < .36 && cbHash(vec2(i, floor(dice * 991.))) > .02) { float yy = (q.y - floor(q.y / .156) * .156); if (cbHash(vec2(floor((q.x + .115) / .0085), floor(q.y / .016) + i * 7. + floor(dice * 313.))) > .42) cbColour *= .13; } }
  else if (vCarPart == CB_GRILLE) { float bar = smoothstep(.25, .45, abs(fract(p.y / .036) - .5)) ; cbColour = mix(vec3(.004), vec3(.05), bar); cbRough = .35; }
  else if (vCarPart == CB_HEAD) { // a clear cover, a dark bowl, two lenses and a strip of light along its upper edge
    vec2 q = vec2(abs(p.x), p.y); float low = 1.; cbColour = vec3(.10, .105, .11); for (int i = 0; i < 2; i++) { vec2 c = vCarKind.x == 0 ? vec2(.645 + .125 * float(i), .640 + .025 * float(i)) : vCarKind.x == 1 ? vec2(.66 + .14 * float(i), .845 + .03 * float(i)) : vCarKind.x == 2 ? vec2(.74 + .13 * float(i), .93) : vec2(.74 + .15 * float(i), .955); low = min(low, length(q - c) - .034); }
    cbColour = mix(vec3(.55, .57, .60), cbColour, smoothstep(-.004, .004, low)); cbColour = mix(vec3(.02), cbColour, smoothstep(0., .007, abs(low - .006))); cbColour += .10 * smoothstep(.3, .5, abs(fract(q.x / .022) - .5)) * step(.01, low);
    cbGlow = vec3(1., .93, .82) * 9. * night * smoothstep(.006, -.006, low) + vec3(.9, .95, 1.) * (vCarKind.y < 7 ? .35 : 0.) * smoothstep(.02, -.01, low); cbRough = .05; cbCoat = 1.; }
  else if (vCarPart == CB_TAIL) { float rib = smoothstep(.12, .3, abs(fract(p.y / .021) - .5)); cbColour = vec3(.20, .008, .008) * (.6 + .7 * rib); cbGlow = vec3(1., .03, .015) * ((brakes ? 3.2 : 0.) + (vCarKind.y < 7 ? .9 * night : 0.)) * (.5 + .7 * rib); cbRough = .08; cbCoat = 1.; }
  else if (vCarPart == CB_BLINK) { cbColour = vec3(.42, .17, .03); cbRough = .1; cbCoat = 1.; }
  if (vCarPart != CB_GLASS && vCarPart != CB_SHIELD) { cbColour = mix(cbColour, vec3(.105, .095, .082), dust * .62); cbRough = mix(cbRough, .85, dust * .7); cbCoat *= 1. - .8 * dust; }
  else cbRough += .05 * dust;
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
      .replace('#include <common>', `#include <common>\n#include <fly_image>\n${CAR_GLSL}${PAINT_GLSL}${LAMP_GLSL}\nuniform vec4 uTaxi; varying vec3 vCarLamp;${HEAD(table.kinds, table.parts)}${VERTEX}`)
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
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += (vCarPart == CB_GLASS || vCarPart == CB_SHIELD ? cbGlow * flyAmbient(vec3(0., 1., 0.)) : cbGlow) + cbColour * vCarLamp * (.42 + .58 * max(dot(normalize(vCarN), normalize(viewMatrix[1].xyz)), 0.));')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = nonPerturbedNormal = normalize(vCarN);');
  };
  m.customProgramCacheKey = () => 'foot-cars-2';
  return m;
}

/** Its shadow, for the map of all that moves round whoever stands there (world.js, light/sun-rig.js): the cars within BESIDE.casts metres. */
export function carShadow(uniforms, table) {
  const own = { uCarCorners: { value: table.corners }, uCarFold: { value: table.fold }, uCarIndex: { value: table.index } };
  return new RawShaderMaterial({ name: 'foot-cars-shadow', glslVersion: GLSL3, uniforms: { ...uniforms, ...own }, vertexShader: `precision highp float; precision highp int; uniform mat4 projectionMatrix, modelViewMatrix;\n${CAR_GLSL}${HEAD(table.kinds, table.parts)}
uniform highp isampler2D uCarCorners, uCarFold; uniform highp usampler2D uCarIndex; uniform float uFootCars; int cbKind() { return ${BESIDE.kinds.map((k, i) => `carKind == ${k} ? ${i} : `).join('')}-1; }
void main() {
${NORMAL.replace(/vec3 objectNormal = .*$/, '')}
  gl_Position = here && carFar < ${BESIDE.casts + 1}. ? projectionMatrix * modelViewMatrix * vec4(carPut(cbAt * carSize), 1.) : vec4(2., 2., 2., 1.);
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
    update(down, camera, place = null) {
      if (!runtime.landTraffic) { FOOT_CARS.value = 0; return; } if (runtime.foot?.on) made(camera);
      WALLS.value = place?.known ? Math.max(0.85 * place.dense, 0.6 * place.walls, 0.5 * place.wood) : 0; FOOT_CARS.value = ready && down > 0 ? mix(...REACH, place?.dense ?? 0) * down ** 0.5 : 0; if (mesh) mesh.visible = FOOT_CARS.value > 0.5;
    },
    rest() { FOOT_CARS.value = 0; if (mesh) mesh.visible = false; },
    dispose() { dead = true; FOOT_CARS.value = 0; if (mesh) { mesh.removeFromParent(); mesh.material.dispose(); mesh.geometry.dispose(); } for (const k of ['corners', 'fold', 'index']) table?.[k].dispose(); },
  };
}
