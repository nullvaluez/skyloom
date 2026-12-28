/**
 * NATURE: the ground at wheel height. Grass, stubble and stones that stand up
 * round the eye while it is within twenty metres of the ground: one draw, and
 * for the CPU a few numbers a frame.
 *
 * Four square fields of tufts lie in one another, each twice as wide and as
 * open as the next one in. A tuft belongs to a lattice of the world, so nothing
 * swims; it grows out of the ground at the rim of its field. The shader asks
 * the ground canvas what lies there (paint, water, photo) and the CPU's little
 * map what the land is, and wears the colour of the ground it stands on.
 */
import { BufferAttribute, DataTexture, InstancedBufferGeometry, Mesh, NearestFilter, RedFormat, Sphere, UnsignedByteType, Vector2, Vector3, Vector4 } from 'three';
import { LAND_DECL } from '../land/ground-shader.js';
import { LAND_UNIFORMS, LEVELS } from '../land/canvas.js';
import { FOOT_GROUND_ON } from '../../finish-line.js';
import { LIFT } from '../foot/ground/lift.js';
import { FAR, NEAR_GLSL, NEAR_UNIFORMS } from '../foot/ground/near-uniforms.js';
import { GROUND } from '../land/kit-format.js';
import { CINEMA_PIGMENT_GLSL } from '../../cinema-art.js';
import { EARTH_UNIFORMS } from '../../earth-surface-material.js';
import { EARTH_SURFACE as E } from '../../stylized-earth.js';
import { GROUND_LAYERS } from './ground-layers.js';
import { GROUND_MATERIAL_UNIFORMS } from './ground-materials.js';
import { NATURE_PHOTO_DECL } from './ground-shader.js';
import { RIME } from './season.js';
import { NATURE_PHOTO_UNIFORMS } from './photo-pages.js';
import { createGrownMaterial } from './tree-material.js';
import { YEAR_AT } from './year.js';

/** Metres between tufts, and the height of the eye below which the field stands. Coarse first: how many are drawn is a prefix. */
const FIELDS = [[1.3, 20], [0.55, 14], [0.24, 9], [0.12, 4.4]], SIDE = 64, BLADES = 8;
export const TURF_TOP = FIELDS[0][1];
/** The CPU's map of what the land is: cells of 8 m. */
const KINDS = 24, KIND_M = 8;

/** Eight blades of five points, and a stone of twelve. aPart: across, along, which one, 1 for the stone. */
function geometry() {
  const at = [], index = [];
  for (let b = 0; b < BLADES; b++) { const o = b * 5; at.push(-1, 0, b, 0, 1, 0, b, 0, -1, 0.5, b, 0, 1, 0.5, b, 0, 0, 1, b, 0); index.push(o, o + 1, o + 2, o + 2, o + 1, o + 3, o + 2, o + 3, o + 4); }
  const t = (1 + Math.sqrt(5)) / 2, o = BLADES * 5;
  for (const [x, y, z] of [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]]) { const l = Math.hypot(1, t); at.push(x / l, y / l, z / l, 1); }
  for (const i of [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1]) index.push(o + i);
  const g = new InstancedBufferGeometry(); g.setAttribute('aPart', new BufferAttribute(new Float32Array(at), 4)); g.setIndex(index); g.instanceCount = 0; g.boundingSphere = new Sphere(new Vector3(), Infinity);
  return g;
}

const is = (...ids) => ids.map((id) => `id == ${id}`).join(' || '), was = (...ids) => ids.map((id) => `kind == ${id}`).join(' || ');
const vertex = {
  pars: /* glsl */ `attribute vec4 aPart;
uniform vec4 uTurfField[4], uTurfCell[4]; uniform vec2 uTurfView, uTurfWind; uniform vec3 uTurfKindAt; uniform sampler2D uTurfKind;
uniform vec3 uEarthPattern; uniform vec2 uEarthMaterialPhase; uniform float uNatRock[${YEAR_AT + 12}]; uniform vec4 uEarthLight;
// An airfield (finish/airports/sheet-shader.js): how far its paving is, its lawn, its floodlight. at: scene x z of its middle, 1 / k, 1 where the eye is at one.
uniform sampler2D uFieldEdge, uFieldLawn, uFieldTone; uniform vec4 uFieldAt, uFieldBox, uFieldBox2; uniform vec3 uFieldLamp; uniform vec2 uFieldLook; // shoulder m, how green
flat varying vec3 vTurfTint, vTurfLamp; varying vec4 vTurf; varying vec3 vTurfN; flat varying float vNatNeedle; flat varying vec2 vNatFloor;
${LAND_DECL}${NATURE_PHOTO_DECL}${CINEMA_PIGMENT_GLSL}${FOOT_GROUND_ON ? NEAR_GLSL : ''}
vec4 turfHash(vec2 cell, int k) { uvec2 q = uvec2(cell) * uvec2(1597334677u, 3812015801u); uint n = (q.x ^ q.y ^ uint(k) * 2912667907u) * 1597334677u; n ^= n >> 15; uvec4 r = n * uvec4(1u, 747796405u, 2891336453u, 3266489917u); r ^= r >> 16u; return vec4(r * 2246822519u >> 8) / 16777216.; }
${FOOT_GROUND_ON ? `// 1 round whoever has left his aircraft, where the land is raised for him; 0 for all who sit.
float turfOwn(float d) { return smoothstep(0., ${(LIFT / 2).toFixed(4)}, wfRaise(d)); }` : ''}
// Does the canvas have a street, a yard of stone or a quay within a metre of p?
bool turfHard(vec2 p, float k) {
  int i = landLevel(p, .5 * k); if (i < 0) return false;
  for (int j = 0; j < 4; j++) { vec2 q = p + (j < 2 ? vec2(float(j * 2 - 1), 0.) : vec2(0., float(j * 2 - 5))) * k; vec2 uv = fract(q * uLandWin[i].z + uLandWin[i].xy);
    ivec3 at = ivec3(uv * float(textureSize(uLandCanvas, 0).x), int(uLandRect[i].w)); int id = int(texelFetch(uLandCanvas, at + ivec3(0, 0, ${LEVELS}), 0).a * 255. + .5);
    if (texelFetch(uLandCanvas, at, 0).a > .4 && (${is(GROUND.asphalt, GROUND.concrete, GROUND.plaza)})) return true; }
  return false;
}`,
  main: /* glsl */ `{
  int field = gl_InstanceID >> 12, at = gl_InstanceID & 4095; vec2 ij = vec2(at & 63, at >> 6); vec4 F = uTurfField[field];
  vec2 cell = mod(uTurfCell[field].xy + ij, 4096.); vec4 r = turfHash(cell, field), r2 = turfHash(cell, field + 7);
  vec2 p = F.xy + (ij + r.xy) * F.z; float k = uTurfView.x;
  float stand = F.w * (1. - smoothstep(.35, .97, max(abs(p.x - uTurfCell[field].z), abs(p.y - uTurfCell[field].w)) / (${SIDE / 2}. * F.z)));
  if (stand <= .01) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float flatD = distance(p, uWfEye.xz), y = wfHeight(p, flatD); if (y < -9e3) { gl_Position = vec4(2., 2., 2., 1.); return; }
  // Out of the picture: no need to ask what grows there.
  vec4 clip = projectionMatrix * viewMatrix * vec4(p.x, y, p.y, 1.); if (clip.w < -2. || max(abs(clip.x), abs(clip.y)) > clip.w * 1.05 + 6.) { gl_Position = vec4(2., 2., 2., 1.); return; }

  // ---- what lies here
  landSample(p, vec2(.01 * k, 0.), vec2(0., .01 * k)); natPhoto(p, vec2(.03 * k, 0.), vec2(0., .03 * k));
  vec4 now = natSeason(y); int kind = int(texelFetch(uTurfKind, ivec2(clamp((p - uTurfKindAt.xy) * uTurfKindAt.z, 0., ${KINDS - 1}.)), 0).r * 255. + .5), id = int(landReply.a + .5);
  bool paint = landColour.a * landGot > .5; const vec3 Y = vec3(.2126, .7152, .0722);
  vec3 c = paint ? landColour.rgb / landColour.a : cinemaPigment(natPage.rgb, 1.2) * .86; if (paint) c *= c;
  float lum = max(.004, dot(c, Y)), green = smoothstep(.02, .26, (c.g - max(c.r * .93, c.b)) / lum), warm = smoothstep(.10, .60, (c.r - c.b) / lum), rest = 1. - now.z;
  // As the ground does (natureLiftText): no paint darker than its kind.
  if (!paint) { float least = mix(.085, mix(.090, .125, rest), green), want = .5 * (lum + least + sqrt((lum - least) * (lum - least) + .0012)); c *= want / lum; lum = want; }
  if (!paint || ${is(GROUND.lawn, GROUND.garden, GROUND.yard)}) c = mix(c, lum * vec3(1.30, 1.02, .50), .40 * rest * green);
  // Inside an airport's fence the ground is not the photo but the lawn AIRPORTS lays: mown, in its own colour.
  vec3 lamp = uLandLamp * (4. * landReply.r * landReply.r * landGot * lampWave(p)); float paving = 99.; bool mown = false;
  if (uFieldAt.w > .5) {
    vec2 q = (p - uFieldAt.xy) * uFieldAt.z - uFieldBox.xy, uv = q * uFieldBox.zw;
    if (all(greaterThan(uv, vec2(0.))) && all(lessThan(uv, vec2(1.)))) {
      paving = textureLod(uFieldEdge, uv, 0.).r - uFieldLook.x; mown = paving < 40.;
      if (mown) { vec3 land = textureLod(uFieldLawn, q * uFieldBox2.zw, 0.).rgb; land *= land; c = mix(vec3(dot(land, vec3(.3, .6, .1))), land, .78) * mix(vec3(.88), vec3(.70, .86, .62), uFieldLook.y); lum = max(.004, dot(c, Y)); green = uFieldLook.y; float t = textureLod(uFieldTone, q * uFieldBox2.xy, 0.).r; lamp = uFieldLamp * t * t; }
    }
  }
  if (paving < 1. || !mown && turfHard(p, k)) { gl_Position = vec4(2., 2., 2., 1.); return; } // a metre from everything that is paved
  // Whatever stood in the field when the photo was taken, by now it is cut.
  if (kind == ${E.farmland} && !paint) { c = mix(c, lum * vec3(1.34, 1.02, .52), .6 * rest * green); green *= 1. - .9 * rest; }
  // x blades, y their height, z how far they lean, w stones
  vec4 what = vec4(.95, .30, .55, 0.);
  if (paint) what = ${is(GROUND.lawn, GROUND.yard)} ? vec4(1., .055, .4, 0.) : id == ${GROUND.pitch} ? vec4(1., .035, .3, 0.) : id == ${GROUND.garden} ? vec4(.8, .20, .5, .06) : id == ${GROUND.wood} ? vec4(.45, .22, .6, .05) : ${is(GROUND.dirt, GROUND.gravel)} ? vec4(.06, .08, .5, .8) : id == ${GROUND.sand} ? vec4(.02, .2, .5, .05) : vec4(0.);
  else if (natPage.a < .5 || ${was(E.asphalt, E.concrete, E.water, E.tidal, E.snow)}) what = vec4(0.);
  else if (kind == ${E.farmland}) what = green > .55 ? vec4(1., .55, .45, 0.) : lum < .10 ? vec4(.05, .12, .5, .8) : vec4(.38, .24, .12, .02);
  else if (kind == ${E.wetland}) what = vec4(1., 1.1, .30, 0.);
  else if (kind == ${E.wood}) what = vec4(.40, .26, .6, .06);
  else if (${was(E.rock, E.bare, E.sand, E.scrub)}) what = mix(vec4(kind == ${E.sand} ? .05 : .22, .26, .6, kind == ${E.sand} ? .04 : .5), vec4(.8, .30, .55, .08), max(green, kind == ${E.scrub} ? .35 : 0.));
  if (mown) what = vec4(1., .07, .4, 0.);${FOOT_GROUND_ON ? `
  else if (wfRaise(flatD) > ${(LIFT / 2).toFixed(4)}) { // the sheet at one's feet has blades of its own on a lawn, and beside a street, a walk or a drive somebody mows
    if (paint) { if (${is(GROUND.lawn, GROUND.yard, GROUND.pitch)}) what = vec4(0.); }
    else { vec4 e = footEdges((p - uFootAt.xy) / uFootAt.z); if (max(max(e.r, e.g), max(e.b, e.a)) > ${(FAR + 1).toFixed(1)}) what = vec4(0.); }
  }` : ''}
${FOOT_GROUND_ON ? `  if (turfOwn(flatD) > .5) { // the clay of an infield is raked (homes/plot-shader.js P_DIAMOND: it is redder than all other earth), elsewhere few lie, on gravel some more
    bool clay = paint && id == ${GROUND.dirt} && c.r > 2.5 * c.b && c.r > 1.55 * c.g; what.w *= clay ? 0. : paint && id == ${GROUND.gravel} ? .6 : .3;
  }` : ''}
  if (landReply.b * landGot > .25) what = vec4(0.);
  bool stalks = kind == ${E.farmland} && !paint && !mown && green < .55, stone = r.z > what.x; if (stone && r.z > what.x + what.w * .5) { gl_Position = vec4(2., 2., 2., 1.); return; }
  if (stone != (aPart.w > .5)) { gl_Position = vec4(2., 2., 2., 1.); return; }

  float gx = wfHeight(p + vec2(3. * k, 0.), flatD), gz = wfHeight(p + vec2(0., 3. * k), flatD); vec2 grade = gx < -9e3 || gz < -9e3 ? vec2(0.) : (vec2(gx, gz) - y) / 3.;
  float px = uTurfView.y * max(clip.w, .5); // metres a pixel here
  float sink = 0.; { float b = distance(p, uBendCenter); sink = b * b * uBendK; }
  vec3 local; float light = 1.;
  if (stone) {
    bool rocky = !paint && (${was(E.rock, E.bare, E.scrub)}); float size = min(F.z / k * mix(.06, .42, r.w * r.w * r.w), rocky ? .6 : .10); vec4 cut = turfHash(cell, int(aPart.z * 50. + aPart.x * 170. + 400.));
    local = aPart.xyz * (.72 + .5 * cut.x) * vec3(1., .62, .8) * size * stand; local = wfTurn(local, r2.y * 6.28); local.y += size * .12;
    vTurf = vec4(1., 0., 0., 1.); vTurfN = vec3(0., 1., 0.);${FOOT_GROUND_ON ? ' vTurf.y = turfOwn(flatD) * max(.35, smoothstep(.12, .5, px / max(size, .01)));' : ''} c = mix(vec3(dot(c, Y)) * vec3(1.04, 1., .94), c, ${FOOT_GROUND_ON ? 'mix(rocky ? .5 : .25, .85, turfOwn(flatD))' : 'rocky ? .5 : .25'}) * ${FOOT_GROUND_ON ? 'mix(mix(.75, .82, turfOwn(flatD)), mix(1.35, 1.22, turfOwn(flatD)), r2.z)' : 'mix(.75, 1.35, r2.z)'}; light = .92; // round a pilot on foot they are of the ground they lie in; y: how flat a small one far off is lit, or its one dark side is a hole in the ground
  } else {
    float b = aPart.z, t = aPart.y; if (stalks && b > 2.5) { gl_Position = vec4(2., 2., 2., 1.); return; } vec4 q = turfHash(cell, int(b) * 13 + field + 31);
    // Tall patches and short ones, some hands across and some steps across; a straw here and there stands above the rest.
    vec2 world = p / k + uEarthMaterialPhase; float patches = wfPatch(world / 2.6) * .5 + wfPatch(world / 11. + 400.) * .5, straw = step(.90, fract(q.w * 7.7)) * step(.12, what.y) * step(.3, what.z); if (!stalks) { what.y *= mix(.62, 1.45, patches) * (1. + .55 * straw); what.z *= 1. - .5 * straw; }
    float az = (b + q.x) * ${(6.28318 / BLADES).toFixed(5)} + r.w * 6.28, lean = what.z * (.35 + .9 * q.y), tall = what.y * (.55 + .75 * q.z) * mix(1.25, .7, smoothstep(0., .5, now.w)) * stand, spread = F.z / k * .62 * sqrt(q.w);
    vec2 out1 = vec2(cos(az), sin(az)), root = vec2(cos(az * 2.7 + 1.), sin(az * 2.7 + 1.)) * spread;
    if (kind == ${E.farmland} && !paint) { // in the rows of the ground's own stubble (ground-materials.js)
      float cs = cos(uNatRock[2]), sn = sin(uNatRock[2]), rows = 12. * ${(Math.round(4096 / GROUND_LAYERS.stubble[0]) / 4096).toFixed(8)}; vec2 m = (p + root * k) / k + uEarthMaterialPhase, across = vec2(cs, -sn);
      float u = dot(m, across) * rows; root += across * (floor(u + .5) + (q.w - .5) * .10 - u) / rows;
    }
    // Gusts run over the field; the tip moves, the root does not.
    float wind = length(uTurfWind), gust = sin(dot(world, uTurfWind / max(wind, .1)) * .35 - uWfTime * (1.2 + wind * .35)) * .5 + .5, sway = min(.8, wind * .035) * (.35 + gust) * t * t;
    vec2 tip = out1 * lean * t * t + uTurfWind / max(wind, .1) * sway + vec2(sin(uWfTime * 5. + q.x * 40.), cos(uWfTime * 4.3 + q.y * 40.)) * .03 * t * t;
    vec3 toEye = uWfEye - vec3(p.x, y, p.y); vec2 side = normalize(vec2(-toEye.z, toEye.x) + out1.yx * vec2(-1., 1.) * length(toEye.xz) * .35);
    float wide = max(stalks ? .012 : .0045 + .003 * q.w, px * .62) * (1. - t * t * .85);
    local = vec3(root.x + tip.x * tall, tall * t * (1. - .35 * min(1., dot(tip, tip))), root.y + tip.y * tall) + vec3(side.x, 0., side.y) * aPart.x * wide; local.y += dot(grade, root) - .02;
    vTurf = vec4(t, .38 * uEarthLight.x, 0., 0.); vTurfN = normalize(vec3(out1.x * .5, 1., out1.y * .5));
    // Dead blades among the living, and the other way round.
    float dry = max(straw, step(q.x, mix(.10, .55, rest) * (.5 + patches)));${FOOT_GROUND_ON ? `
    { // Round whoever stands in it a blade is a plant, whatever the photograph has there, a tarpaulin, a car or a pool: as light as that, with the colour of grass.
      float odd = max(smoothstep(.95, 1.10, c.b / max(max(c.r, c.g), 1e-4)), smoothstep(1.9, 2.4, c.r / max(c.g, 1e-4))) * turfOwn(flatD); c = mix(c, dot(c, Y) * mix(vec3(1.22, 1.02, .40), vec3(.86, 1.12, .40), max(green, .35)), odd);
    }` : ''}
    c = mix(c, dot(c, Y) * mix(mix(vec3(1.18, 1.03, .55), vec3(.80, 1.12, .42), green), vec3(1.42, 1.02, .46), dry), .45 * (green + .3)); light = mix(.52, 1.22, t) * (.8 + .4 * q.z);
    if (what.y < .07) light = mix(light, 1., .35); else { float far = clamp(px * 45. - .15, 0., 1.); light = mix(light, .80, .75 * far); } // from higher up a tuft is a shade in the ground, not a sprout on it
  }
  if (now.w > .05) c = mix(c, vec3(.74, .79, .87), now.w * .8 * (1. - vTurf.x));
  wfRoot = vec3(p.x, y, p.y); wfLocal = vec3(local.x * k, local.y, local.z * k); wfNormal = vTurfN;
  vTurf.z = wfSunlit(wfRoot + vec3(0., .5 - sink, 0.)); vTurfTint = mix(c, ${RIME}, .62 * uNatFrost * (.7 + .3 * r.w)) * light * .84; vTurfLamp = lamp; vNatNeedle = 0.; vNatFloor = vec2(0.);
}`,
};
const fragment = {
  pars: 'flat varying vec3 vTurfTint, vTurfLamp; varying vec4 vTurf; varying vec3 vTurfN;\nvec3 natToView(vec3 d) { float k = length(viewMatrix[1].xyz); return normalize(mat3(viewMatrix) * vec3(d.x, d.y / k, d.z)); }',
  main: /* glsl */ `{
  natOpenW = vec3(0., 1., 0.); natOpen = natToView(natOpenW); natWrap = .35; natCastNear = 0.; natSun = vTurf.z;
  if (vTurf.w > .5) { natLeaf = 0.; natShare = 1.; natLeafN = normalize(cross(dFdx(-vViewPosition), dFdy(-vViewPosition)));${FOOT_GROUND_ON ? ' natLeafN = normalize(mix(natLeafN, natToView(vec3(0., 1., 0.)), vTurf.y));' : ''} }
  else { natLeaf = vTurf.y; natShare = mix(.55, 1., vTurf.x); natLeafN = natToView(vTurfN); }
  diffuseColor.rgb = vTurfTint; totalEmissiveRadiance += vTurfTint * vTurfLamp; // the lamps that light the ground here
}`,
};

const mod = (v, n) => ((v % n) + n) % n;
export class Turf {
  /** uniforms: the forest's (heights of the drawn ground, season, eye). */
  constructor(uniforms) {
    this.kinds = new DataTexture(new Uint8Array(KINDS * KINDS), KINDS, KINDS, RedFormat, UnsignedByteType); this.kinds.minFilter = this.kinds.magFilter = NearestFilter; this.kinds.unpackAlignment = 1; this.kinds.needsUpdate = true;
    this.u = {
      uTurfField: { value: FIELDS.map(() => new Vector4()) }, uTurfCell: { value: FIELDS.map(() => new Vector4()) }, // first tuft (scene x z), step, how much of the field stands; its number in the world's lattice, middle of the field
      uTurfView: { value: new Vector2(1, 0.001) }, uTurfWind: { value: new Vector2(3, 0) }, // scene units a metre, metres a pixel at one metre
      uTurfKind: { value: this.kinds }, uTurfKindAt: { value: new Vector3() },
      uFieldEdge: { value: null }, uFieldLawn: { value: null }, uFieldTone: { value: null }, uFieldAt: { value: new Vector4() }, uFieldBox: { value: new Vector4() }, uFieldBox2: { value: new Vector4() }, uFieldLamp: { value: new Vector3() }, uFieldLook: { value: new Vector2() },
    };
    const material = createGrownMaterial('turf', vertex, fragment, { ...uniforms, ...LAND_UNIFORMS, ...NATURE_PHOTO_UNIFORMS, ...this.u, uEarthPattern: EARTH_UNIFORMS.uEarthPattern, uEarthLight: EARTH_UNIFORMS.uEarthLight, uEarthMaterialPhase: EARTH_UNIFORMS.uEarthMaterialPhase, uNatRock: GROUND_MATERIAL_UNIFORMS.uNatRock, ...(FOOT_GROUND_ON && NEAR_UNIFORMS) });
    this.mesh = new Mesh(geometry(), material); this.mesh.name = 'nature-turf'; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.receiveShadow = true; this.mesh.raycast = () => {};
    this.kindAt = null; this.grown = 0; this.warmed = 0;
  }

  /** view: { camera, eye (scene), agl of the eye (m), ax, az (anchor), k, dt, lines (render pixels up the picture), wind [x, z] m/s, landAt(x, z) class of the land, fields: AIRPORTS' (runtime.airfields.fields) } */
  update({ camera, eye, agl, ax, az, k, dt, lines, wind, landAt, fields }) {
    const want = agl < TURF_TOP && LAND_UNIFORMS.uLandMix.value.x > 0 ? 1 : 0; this.grown += Math.sign(want - this.grown) * Math.min(Math.abs(want - this.grown), dt / 0.6);
    const mesh = this.mesh; mesh.visible = this.grown > 0; if (!mesh.visible) { if (this.warmed < 4) { this.warmed++; mesh.visible = true; mesh.geometry.instanceCount = 0; } return; } // linked before it is wanted
    const u = this.u, e = camera.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1, fx = -e[8] / l, fz = -e[10] / l; let n = 0;
    FIELDS.forEach(([s, top], i) => {
      const step = s * k, wide = SIDE * step, mx = eye.x + fx * wide * 0.34, mz = eye.z + fz * wide * 0.34, cx = Math.floor((mx + ax) / step) - SIDE / 2, cz = Math.floor((mz + az) / step) - SIDE / 2;
      const f = Math.min(1, Math.max(0, (top - agl) / (top * 0.3))) * this.grown; if (f > 0) n = i + 1;
      u.uTurfField.value[i].set(cx * step - ax, cz * step - az, step, f); u.uTurfCell.value[i].set(mod(cx, 4096), mod(cz, 4096), mx, mz);
    });
    mesh.geometry.instanceCount = n * SIDE * SIDE;
    u.uTurfView.value.set(k, 2 / (camera.projectionMatrix.elements[5] * lines)); u.uTurfWind.value.set(wind[0], wind[1]);
    const cell = KIND_M * k, kx = Math.floor((eye.x + ax) / cell) - KINDS / 2, kz = Math.floor((eye.z + az) / cell) - KINDS / 2, key = `${kx}/${kz}`;
    if (key !== this.kindAt) {
      this.kindAt = key; const d = this.kinds.image.data; for (let j = 0; j < KINDS; j++) for (let i = 0; i < KINDS; i++) d[j * KINDS + i] = Math.max(0, landAt((kx + i + 0.5) * cell, (kz + j + 0.5) * cell));
      this.kinds.needsUpdate = true;
    }
    u.uTurfKindAt.value.set(kx * cell - ax, kz * cell - az, 1 / cell);
    u.uFieldAt.value.w = 0;
    if (fields) for (const { data: d, uniforms: f } of fields.values()) {
      if (!d || !f?.uEdge.value || Math.abs(((eye.x + ax - d.x0) / d.k - f.uBox.value.x) * f.uBox.value.z - 0.5) > 0.6 || Math.abs(((eye.z + az - d.z0) / d.k - f.uBox.value.y) * f.uBox.value.w - 0.5) > 0.6) continue;
      const [, , dark, green] = f.uWeather.value.toArray();
      u.uFieldAt.value.set(d.x0 - ax, d.z0 - az, 1 / d.k, 1); u.uFieldBox.value.copy(f.uBox.value); u.uFieldBox2.value.copy(f.uBox2.value); u.uFieldLook.value.set(f.uField.value.y, green); u.uFieldLamp.value.copy(f.uFlood.value).multiplyScalar(1.2 * dark);
      u.uFieldEdge.value = f.uEdge.value; u.uFieldLawn.value = f.uGround.value; u.uFieldTone.value = f.uTone.value; break;
    }
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.kinds.dispose(); }
}
