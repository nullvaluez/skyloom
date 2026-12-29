import { Color, MeshDepthMaterial, MeshPhysicalMaterial, MeshStandardMaterial, Vector2, Vector3, Vector4 } from 'three';
import { US_PLAIN_ON } from '../../finish-line.js';
import { DRAWN_GLSL } from './paint-glsl.js';
import { FOOT_EXITS_ON } from '../../finish-line.js';
import { HOLE, HOLE_HEAD, holeUniforms } from '../foot/exit/cut.js';

/**
 * The three materials of a new airframe. Every vertex names its moving part
 * (_rig.x), its material in the palette (.y), how open it stands (.z) and, on
 * nozzle petals, how far they swing (.w), so a whole aircraft is three draws.
 *
 * The skin's colour map holds what panels, grime and marks do to the paint
 * (1.0 is stored as .5 linear); the paint itself is the livery: hull, trim and
 * accent, chosen by the two alpha channels.
 */
export const PATTERNS = { plain: 0, tactical: 0, camo: 1, splinter: 2, airline: 3, executive: 3, sport: 3 };

const RIG_HEAD = /* glsl */ `
attribute vec4 _rig; // normalised: bytes read as whole numbers have the program built twice (finish/pace)
#define RIG floor(_rig * 255. + .5)
uniform mat4 uPart[64]; // as many as any type may have, so that all thirteen share their programs
uniform float uUnit, uPetals;
uniform vec2 uNozzle;
uniform vec3 uFlex; // lift beyond level flight in g, where the wing leaves the body, metres of rise a g and square metre
varying vec3 vHull;
varying vec3 vPetal; // metres from the axis of the nozzle, and the way down a petal
`;
const RIG_POINT = /* glsl */ `
vec3 transformed = position * uUnit;
vHull = transformed;
vec2 rigAxis = vec2(sign(transformed.x) * uNozzle.x, uNozzle.y);
vPetal = vec3(transformed.xy - rigAxis, _rig.w);
transformed.xy = mix(transformed.xy, rigAxis + (transformed.xy - rigAxis) * uPetals, _rig.w);
transformed = (uPart[int(RIG.x + .5)] * vec4(transformed, 1.)).xyz;
float outboard = max(abs(transformed.x) - uFlex.y, 0.);
transformed.y += uFlex.x * uFlex.z * outboard * outboard; // the wing bends, and what hangs on it goes along
`;
const RIG_NORMAL = /* glsl */ `
#include <beginnormal_vertex>
objectNormal = mat3(uPart[int(RIG.x + .5)]) * objectNormal;
`;

// Light from the lit ground and the sky on the shaded side, until IMAGE's
// ambient light does it for every material (then FLY_IMAGE is defined).
export const BOUNCE = { uLand: { value: new Vector3() }, uBounceUp: { value: new Vector3(1.3, 1.6, 2.1) }, uBounceDown: { value: new Vector3(0.6, 0.6, 0.55) } };
export const BOUNCE_HEAD = '\nuniform vec3 uBounceUp, uBounceDown, uLand;\n'; // uLand: how much more than IMAGE's average the land below throws back, 0 = as much
export const bounce = (access) => /* glsl */ `
#ifndef FLY_IMAGE
{
  float up = inverseTransformDirection(normal, viewMatrix).y;
  vec3 floorLight = mix(uBounceDown, uBounceUp, up * up * up * -.25 + up * .75 + .5) * RECIPROCAL_PI * material.diffuseContribution;
  vec3 shade = max(reflectedLight.indirectDiffuse, floorLight);
  reflectedLight.indirectDiffuse = mix(vec3(dot(shade, vec3(.2126, .7152, .0722))), shade, .6) * ${access}; // or a white hull turns lilac at dusk
}
#else
  // IMAGE's sky is the clear blue one; up here half of what lights the shade are the sunlit clouds and the bright horizon.
  // And its ground is one grey for the whole Earth: what lies below throws back more where it is sand, snow or cloud.
  vec3 fromBelow = flyF.amb[1].rgb * flyF.amb[0].w * uLand * (.5 - .5 * inverseTransformDirection(normal, viewMatrix).y) * RECIPROCAL_PI * material.diffuseContribution;
  reflectedLight.indirectDiffuse = (mix(vec3(dot(reflectedLight.indirectDiffuse, vec3(.2126, .7152, .0722))), reflectedLight.indirectDiffuse, .58) + fromBelow) * ${access};
#endif
`;

const NOISE = /* glsl */ `float paintHash(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float paintNoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(paintHash(i),paintHash(i+vec3(1,0,0)),f.x),mix(paintHash(i+vec3(0,1,0)),paintHash(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(paintHash(i+vec3(0,0,1)),paintHash(i+vec3(1,0,1)),f.x),mix(paintHash(i+vec3(0,1,1)),paintHash(i+vec3(1,1,1)),f.x),f.y),f.z);}
`;
const PAINT_HEAD = /* glsl */ `
uniform sampler2D uOrm;
uniform vec3 uPaint[8], uBare; // four colours of the paint now, then of the one before
uniform vec2 uSheet, uPaintCover; // share of bare sheet metal in the hull colour, how far a drawn design runs over fins and edges: now and before
uniform vec4 uPaintStyle; // pattern now, pattern before, wipe position in metres, length / 20 m
uniform vec4 uPaintFit[2];
uniform float uPaintGlow; // light of its own that some paints give, 0 by day
uniform vec2 uWet; // 0 dry .. 1 water stands on it, metres the runnels have crept aft
uniform float uRime; // EFFECTS: ice on what faces the wind
varying vec3 vHull;
${NOISE}
#ifdef DRAWN_PAINT
${US_PLAIN_ON ? 'uniform sampler2D uPlain;uniform vec2 uPaintPlain;uniform vec3 uPaintInk[2]; // the map without the house paint; does the paint now, the one before lie on it; the colour of their marks\n' : ''}${DRAWN_GLSL}
#endif
vec3 livery(int at, float style, float trim, float accent, vec3 turnTo, inout float sheet, inout vec3 glow){
  vec3 hull=uPaint[at],dark=uPaint[at+1],mark=uPaint[at+2],field=hull;
  #ifdef DRAWN_PAINT
  if(style>3.5){
    vec3 c[4];c[0]=hull;c[1]=dark;c[2]=mark;c[3]=uPaint[at+3];
    field=drawn(int(style+.5),c,uPaintFit[at/4],normalize(cross(dFdx(vHull),dFdy(vHull))),turnTo,sheet,glow);
    float own=1.-uPaintCover[at/4];trim*=own;accent*=own;glow*=1.-max(trim,accent);
  }else
  #endif
  if(style>.5&&style<1.5){
    vec3 q=vHull*.7;float n=paintNoise(q+paintNoise(q*.7)*2.)*.86+paintNoise(q*2.3)*.14,w=max(fwidth(n),.012);
    field=mix(mix(hull,dark,smoothstep(.43-w,.43+w,n)),mark,smoothstep(.65-w,.65+w,n));
  }else if(style>1.5&&style<2.5){
    vec3 q=vHull*vec3(1.2,1.45,.9);q.x+=q.z*.6;q.z-=q.y*.7;
    float n=paintHash(floor(q)+17.);field=n<.34?hull:n<.66?dark:mark;
  }
  return mix(mix(field,dark,trim),mark,accent);
}
`;
// A design that runs over the whole hull lies on the plain map: no house camouflage under it, no fins and edges in the trim of the house.
// Numbers and roundels are painted on afresh in the one colour that stands out, with a thin shade round them where it is the light one.
const ON_PLAIN = US_PLAIN_ON ? /* glsl */ `
#ifdef DRAWN_PAINT
vec4 flat_ = texture2D(uPlain, vMapUv), wide_ = textureLod(uPlain, vMapUv, 4.5); float halo = texture2D(uPlain, vMapUv, 2.4).a, fine_ = max(texel.x, texel.y) * float(textureSize(uPlain, 0).x) / float(textureSize(map, 0).x);
float on_ = before ? uPaintPlain.y : uPaintPlain.x;
if (on_ > .5) {
  if (on_ > 1.5) orm.b = 0.;
  skin = vec4(flat_.rgb, 0.); round_ = wide_.rgb; role = vec2(0.); bare *= .62; // what the engines have heated is dull beside a deep colour
  marks = saturate((flat_.a - .5) * clamp(1.6 / max(fine_, .2), 1., 8.) + .5); ring = saturate(2.2 * halo) * (1. - marks) * saturate(1.6 - .4 * fine_);
}
#endif
` : '';
const MARKS = US_PLAIN_ON ? /* glsl */ `
#ifdef DRAWN_PAINT
{ vec3 ink = uPaintInk[before ? 1 : 0]; paint = mix(paint * (1. - .55 * ring * step(.2, dot(ink, vec3(.2126, .7152, .0722)))), ink, .92 * marks); glow *= 1. - marks; sheet *= 1. - marks; }
#endif
` : '';
const PAINT = /* glsl */ `
vec4 skin = texture2D(map, vMapUv), orm = texture2D(uOrm, vMapUv);
// The painter leaves the livery's edges three texels soft; where a texel is larger than a pixel they are drawn sharp again.
vec2 texel = fwidth(vMapUv) * vec2(textureSize(map, 0));
vec2 role = saturate((vec2(skin.a, orm.a) - .5) * clamp(1.6 / max(max(texel.x, texel.y), .2), 1., 8.) + .5);
bool before = vHull.z > uPaintStyle.z;
float sheet = before ? uSheet.y : uSheet.x;
${US_PLAIN_ON ? `float marks = 0., ring = 0.; vec3 bare = uBare, round_ = textureLod(map, vMapUv, 4.5).rgb;${ON_PLAIN}` : ''}vec3 glow = vec3(0.), paint = livery(before ? 4 : 0, before ? uPaintStyle.y : uPaintStyle.x, role.x, role.y, normalize(vNormal), sheet, glow);
${MARKS}// A joint is painted as a line of ink. On a real aircraft it is a few millimetres wide, filled and dusty: seen from outside it is hardly darker than the sheet beside it, and the light shows it, not the paint.
${US_PLAIN_ON ? '' : 'vec3 round_ = textureLod(map, vMapUv, 4.5).rgb; '}float joint = smoothstep(.12, .45, 1. - dot(skin.rgb, vec3(1.)) / max(dot(round_, vec3(1.)), .02));
skin.rgb = mix(skin.rgb, round_, joint * .62);
diffuseColor.rgb = skin.rgb * 2. * mix(paint, ${US_PLAIN_ON ? 'bare' : 'uBare'}, orm.b) * (1. - .20 * uWet.x * (1. - orm.b)); // wet paint is darker
float rime = 0.;
if (uRime > 0.) { rime = smoothstep(1.02 - .55 * uRime, 1.25 - .5 * uRime, -normalize(cross(dFdx(vHull), dFdy(vHull))).z + .5 * paintNoise(vHull * 9.)) * min(1., 3. * uRime); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.76, .82, .88), rime); }
`;
// A nozzle is grey metal that has been hot: it darkens toward the lip, and only there heat has laid thin bands across every leaf, straw, violet, blue. No line runs along a leaf: that would be grain, and the leaf a plank.
const PETAL_HEAD = `varying vec3 vPetal, vHull, vRight, vUp;\nuniform float uLeaves;\nuniform vec2 uLip, uMouth, uFanTurn;uniform vec3 uSunHull;uniform vec4 uFan;\n${NOISE}`;
const PETAL = /* glsl */ `
diffuseColor.rgb = vPaint.rgb;
float scorched = 0., bared = vKind.x, opened = vKind.y; // opened: how much of the sky it sees
// A fan at speed: blades and the dark between them brushed together, paler outward, with a trace of their curved edges that creeps round; on the spinner the white comma has become a ring.
// It stands in the light as its blades do and not as a disc: at the hub they show the eye their flat side, at the tip their edge, so one half of it takes the sun and the other turns away.
vec3 fanned = vec3(0.);
if (uFanTurn.y > .5) {
  float side = vHull.x < 0. ? -1. : 1.; vec2 d = vec2(vHull.x * side, vHull.y) - uFan.xy;
  float out_ = length(d) / uFan.w, ahead = (uFan.z - vHull.z) / uFan.w;
  if (out_ < .3045 ? abs(ahead) < .62 : out_ < 1.005 && abs(ahead - .125) < .05) { // the spinner, and the disc behind it: not the duct round them
    float blades = floor(uFanTurn.y), slow = uFanTurn.y - blades, f = saturate((out_ - .305) / .695), trace = cos(blades * (.155 + .551 * f - .65 * f * f - atan(d.y, d.x)) + uFanTurn.x), rings = paintNoise(vec3(out_ * 26., 2., 5.));
    if (out_ < .3045) diffuseColor.rgb = mix(vPaint.rgb, vec3(.34), .22 * smoothstep(.05, .10, out_) * smoothstep(.235, .17, out_));
    else {
      float twist = .31 + .80 * pow(f, .85); vec3 eye = normalize(vViewPosition); vec2 t = vec2(-d.y, d.x) / length(d);
      diffuseColor.rgb *= mix(.34, 1., smoothstep(-.05, .8, f)) * (1. + (mix(.42, .22, f) + .34 * slow) * trace) * (.94 + .12 * rings) * (1. - .6 * smoothstep(.95, 1., out_));
      bared = .35; opened = mix(.20, .42, f);
      fanned = normalize(cross(vUp, vRight) * sin(twist) - (vRight * side * t.x + vUp * t.y) * cos(twist)); fanned = normalize(fanned + eye * max(0., .1 - dot(fanned, eye)));
    }
  }
}
if (vPetal.z > .004) {
  // Round nozzles are rows of leaves that lie over one another; a flat one is two flaps of three plates.
  bool flat_ = uLeaves < .5, under = vPaint.r < .2; // under: what lies between and below two leaves, and their thickness
  float turn = flat_ ? vPetal.x * 1.6 : atan(vPetal.y, vPetal.x) * .1591549 * uLeaves, plate = flat_ ? step(-.18, vPetal.x) + step(.18, vPetal.x) + 4. * step(0., vPetal.y) : floor(turn + .5), leaf = paintHash(vec3(plate, 3., 7.)), across = flat_ ? 0. : turn - floor(turn + .5);
  float cloud = paintNoise(vec3(turn * 1.7, vPetal.z * 3., 5.)), run = vPetal.z + .05 * (leaf - .5) + .07 * (cloud - .5), brushed = paintNoise(vec3(turn * .8, vPetal.z * 46., 9.)) - .5;
  vec3 metal = vec3(.395, .40, .41) * (.93 + .14 * leaf) * (.94 + .12 * cloud) * (1. - .30 * smoothstep(.10, .85, run));
  metal *= mix(vec3(1.), vec3(1.07, 1., .90), smoothstep(.54, .62, run) * smoothstep(.76, .66, run));
  metal *= mix(vec3(1.), vec3(.98, .90, 1.01), smoothstep(.68, .75, run) * smoothstep(.86, .78, run));
  metal *= mix(vec3(1.), vec3(.88, .96, 1.07), smoothstep(.78, .84, run) * smoothstep(.98, .90, run));
  metal *= mix(1., .46, smoothstep(.86, 1.01, run)); // soot at the lip
  if (!flat_) metal *= 1. + .30 * smoothstep(.33, .42, across) - .40 * smoothstep(-.28, -.44, across); // rounded edges: the sky lies on one of them, the neighbour's shade on the other
  diffuseColor.rgb = under ? metal * mix(.74, .5, smoothstep(.8, 1., run)) : metal; if (under) opened = max(opened, .5); // shade between two leaves, no black joint
  bared = under ? .45 : .72; scorched = (under ? .12 : -.09) + .10 * brushed + .20 * smoothstep(.80, 1., run);
}
if (vKind.z > .5) { // the flame side of a nozzle: pale ceramic, sooted in streaks, leaf by leaf; the liner is cooled through rows of small holes
  float turn = atan(vPetal.y, vPetal.x), z = vHull.z, wide = length(fwidth(vHull));
  float burnt = paintNoise(vec3(turn * 1.6, z * 4.5, 3.)) * .7 + paintNoise(vec3(turn * 5., z * 17., 8.)) * .3, leaf = paintHash(vec3(floor(turn * .1591549 * max(uLeaves, 1.) + .5), 5., 1.));
  diffuseColor.rgb = dot(diffuseColor.rgb, vec3(.34)) * mix(vec3(.30, .305, .315), vec3(.66, .675, .69), smoothstep(.12, .84, burnt)) * (.90 + .16 * leaf) * (1. - .62 * exp(-3.2 * max(0., uLip.x - z))); // ash grey, sooted toward the open end
  if (vKind.z > 1.5) {
    vec2 cell = vec2(turn * 11.46, z / .045); cell.x += .5 * mod(floor(cell.y), 2.);
    vec2 q = (fract(cell) - .5) * vec2(length(vPetal.xy) * .0873, .045);
    diffuseColor.rgb *= 1. - .82 * (1. - smoothstep(.0075 - .5 * wide, .0075 + .5 * wide, length(q))) * saturate(1.5 - wide * 60.);
    diffuseColor.rgb *= .86 + .14 * cos(z * 41.9) * saturate(1.4 - wide * 18.); // its corrugations
  }
}
`;
// A flat nozzle is a slot a hand high: far too fine for the shadow map, which leaves it black with the sun straight behind. So each point asks itself whether its way to the sun leads out through the mouth.
const MOUTH = /* glsl */ `
if (uMouth.x > 0. && vKind.z > .5) {
  float away = uSunHull.z, deep = max(0., uLip.x - vHull.z); vec2 out_ = vPetal.xy + uSunHull.xy * (deep / max(away, .02)), in_ = smoothstep(vec2(.004) + .03 * deep, -vec2(.004) - .03 * deep, abs(out_) - uMouth);
  vec3 sun = directionalLights[0].color * material.diffuseColor * RECIPROCAL_PI;
  reflectedLight.directDiffuse = sun * (smoothstep(.02, .06, away) * (in_.x * in_.y * saturate(dot(normal, directionalLights[0].direction)) + .10 * away * exp(-2.2 * deep))); // and what the lit flap throws at the others
}
`;
const FIRE_HEAD = 'uniform vec4 uFire[2];uniform vec4 uFlash[4];uniform vec3 uFlashTint[4];uniform float uSheen, uBelow;\n';
const FIRE = /* glsl */ `
// The picture is open far by night, and the moon is one lamp for all the light of the sky: seen flat in a wing it would burn like a flame. It lies there as a sheen.
reflectedLight.directSpecular *= uSheen / (uSheen + max(reflectedLight.directSpecular.r, reflectedLight.directSpecular.b));
#ifdef USE_CLEARCOAT
clearcoatSpecularDirect *= uSheen / (uSheen + max(clearcoatSpecularDirect.r, clearcoatSpecularDirect.b));
// The mirror knows a bright horizon and no dark land under it: a flat tail between us and a low sun showed that haze from edge to edge, and was brown.
clearcoatSpecularIndirect *= 1. - uBelow * (1. - smoothstep(-.10, .05, inverseTransformDirection(reflect(-geometryViewDir, geometryClearcoatNormal), viewMatrix).y));
#endif
for (int i = 0; i < 2; i++) {
  vec3 l = uFire[i].xyz + vViewPosition; float q = dot(l, l);
  reflectedLight.directDiffuse += vec3(1., .47, .20) * (uFire[i].w * saturate(dot(normal, l) / sqrt(q) * .8 + .2) / (q + 1.)) * RECIPROCAL_PI * material.diffuseColor;
}
for (int i = 0; i < 4; i++) if (uFlash[i].w > 0.) { // EFFECTS: strobes and beacons on the skin beside them
  vec3 l = uFlash[i].xyz + vViewPosition; float q = dot(l, l);
  reflectedLight.directDiffuse += uFlashTint[i] * (uFlash[i].w * saturate(dot(normal, l) / sqrt(q) * .9 + .1) / (q + .06)) * RECIPROCAL_PI * material.diffuseColor;
}
`;
// Rain: a film of water smooths the coat and gathers in runnels that the air pushes aft.
const WET = /* glsl */ `
#include <clearcoat_normal_fragment_maps>
if (uWet.x > 0.) {
  vec3 q = vHull * vec3(14., 14., 2.2); q.z -= uWet.y * 2.2;
  float h = smoothstep(.44, .80, paintNoise(q) * .72 + paintNoise(q * vec3(2.9, 2.9, 5.)) * .28);
  // Seen from an arm's length the film breaks into beads that stand still while the runnels pass.
  float near = saturate(1.6 - 90. * length(fwidth(vHull)));
  if (near > 0.) { vec3 b = vHull * 62.; h += near * .55 * smoothstep(.60, .72, paintNoise(b) * .7 + paintNoise(b * 2.3) * .3) * (1. - h); }
  vec3 along = dFdx(-vViewPosition), up = dFdy(-vViewPosition), a = cross(up, clearcoatNormal), b = cross(clearcoatNormal, along);
  float size = dot(along, a);
  clearcoatNormal = normalize(abs(size) * clearcoatNormal - sign(size) * (dFdx(h) * a + dFdy(h) * b) * .015 * uWet.x);
}
`;
export const occlude = (access, bare = '') => /* glsl */ `
{
  float open = ${access}, slit = smoothstep(.02, .42, open);${bare}
  reflectedLight.directDiffuse *= slit; reflectedLight.directSpecular *= slit; // hinge gaps and wells are too narrow for the shadow map
  #ifdef USE_CLEARCOAT
    clearcoatSpecularIndirect *= open;
  #endif
  reflectedLight.indirectSpecular *= computeSpecularOcclusion(saturate(dot(geometryNormal, geometryViewDir)), open, material.roughness);
}
`;

function edit(source, changes) {
  let s = source;
  for (const [from, to] of changes) {
    if (s.split(from).length !== 2) throw new Error(`hero material: ${from} changed`);
    s = s.replace(from, to);
  }
  return s;
}
export function patch(material, key, uniforms, vertex, fragment) {
  const opens = FOOT_EXITS_ON && fragment.length > 0 && vertex.some(([, to]) => to === RIG_POINT); // the door of an airframe can stand open (foot/exit/cut.js); its shadow is cast as if it were shut
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = edit(shader.vertexShader, vertex);
    shader.fragmentShader = edit(shader.fragmentShader, fragment);
    if (opens) shader.fragmentShader = edit(shader.fragmentShader, [['#include <common>', `#include <common>\n${/varying vec3[^;]*\bvHull\b/.test(shader.fragmentShader) ? '' : 'varying vec3 vHull;\n'}${HOLE_HEAD}`], ['#include <clipping_planes_fragment>', HOLE]]);
  };
  material.customProgramCacheKey = () => (opens ? `${key} opens` : key);
  return material;
}
/**
 * From the seat the airframe begins at arm's length, well inside the world's near plane. What is nearer than that is not
 * cut away: it keeps its order in a sliver of depth just behind the band that belongs to the cabin (finish/cockpit/scene-pass.js).
 */
const NEAR_HULL = /* glsl */ `
#include <project_vertex>
#ifdef USE_REVERSED_DEPTH_BUFFER
if (gl_Position.z > .969 * gl_Position.w) gl_Position.z = gl_Position.w * (.9696 - .00058 * gl_Position.w / projectionMatrix[3][2]);
#endif
`;
const POSE = [['#include <begin_vertex>', RIG_POINT], ['#include <beginnormal_vertex>', RIG_NORMAL], ['#include <project_vertex>', NEAR_HULL]];

/** Uniforms one aircraft shares between its materials. */
export function heroUniforms(model, matrices) {
  return {
    uPart: { value: matrices }, uUnit: { value: model.unit }, uPetals: { value: 1 }, uNozzle: { value: model.nozzle ? [model.nozzle[0], model.nozzle[1]] : [0, 0] }, uLeaves: { value: model.leaves ?? 0 },
    uBelow: { value: 0 }, // how much of the lacquer's mirror picture is taken away where it would show the land (hero.js)
    uFlex: { value: new Vector3(0, ...(model.flex ? [model.flex[0], model.flex[1] / model.flex[2] ** 2] : [0, 0])) },
    uOrm: { value: null }, uBare: { value: new Color().fromArray(model.metal) }, uPaint: { value: Array.from({ length: 8 }, () => new Color(1, 1, 1)) }, uPaintStyle: { value: new Vector4(0, 0, 1e6, model.lengthM / 20) }, uPaintFit: { value: [new Vector4(), new Vector4()] }, uPaintCover: { value: new Vector2(0, 0) }, uPlan: { value: Array.from({ length: 4 }, () => new Vector4()) }, uPlain: { value: null }, uPaintPlain: { value: new Vector2(0, 0) }, uPaintInk: { value: [new Color(1, 1, 1), new Color(1, 1, 1)] }, uPaintGlow: { value: 0 }, uWet: { value: new Vector2(0, 0) }, uSheet: { value: new Vector2(0, 0) },
    uPalette: { value: Float32Array.from(model.palette.flatMap(([r, g, b, rough, metal, emit, grain = 0]) => [r, g, b, rough, metal, emit, grain, 0])) },
    uHeat: { value: new Color(0, 0, 0) }, uLip: { value: model.nozzle ? [model.nozzle[2] + model.nozzle[3], 1 / model.nozzle[3]] : [1e3, 1] }, // where the nozzle ends, m, and 1 / its length
    uFan: { value: new Vector4(0, 0, 0, 1) }, uFanTurn: { value: new Vector2(0, 0) }, // middle and radius of the right fan; how far its trace has crept, and while it turns the number of its blades
    uMouth: { value: [0, 0] }, uSunHull: { value: new Vector3(0, 1, 0) }, // half width and height of a flat one; to the sun, in the axes of the aircraft
    uBeacon: { value: new Vector2(0, 0) }, // the red lamp on the back, the one below
    uLamp: { value: new Vector4(0, 0, 0, 0) }, // red and green, white, formation strips, sky light on the fan
    uCabin: { value: 0 }, // light behind the windows of a cabin; a share of it on the instruments
    uGlintDir: { value: new Vector3(0, 1, 0) }, uGlint: { value: new Vector3() }, uExposure: { value: 1 },
    uFire: { value: [new Vector4(), new Vector4()] }, uSheen: { value: 1e4 }, // the most the sun or the moon may shine back from it
    uRime: { value: 0 }, uFlash: { value: Array.from({ length: 4 }, () => new Vector4()) }, uFlashTint: { value: Array.from({ length: 4 }, () => new Vector3()) },
    ...BOUNCE, ...(FOOT_EXITS_ON && holeUniforms()),
  };
}

export function skinMaterial(u) {
  const m = new MeshPhysicalMaterial({ roughness: 0.4, metalness: 0, clearcoat: 0.3, clearcoatRoughness: 0.18 });
  m.name = 'hero-skin';
  return patch(m, 'hero-skin', u, [['#include <common>', `#include <common>\n${RIG_HEAD}`], ...POSE], [
    ['#include <common>', `#include <common>\n${PAINT_HEAD}${BOUNCE_HEAD}${FIRE_HEAD}`],
    ['#include <map_fragment>', PAINT],
    ['#include <roughnessmap_fragment>', 'float roughnessFactor = mix(orm.g * (1. - .45 * uWet.x), .6, rime);'],
    ['#include <clearcoat_normal_fragment_maps>', WET],
    ['#include <emissivemap_fragment>', 'totalEmissiveRadiance = glow * uPaintGlow;'],
    ['#include <metalnessmap_fragment>', 'float metalnessFactor = max(orm.b * .55, sheet * (1. - max(role.x, role.y)) * (1. - smoothstep(.04, .10, orm.b) * step(orm.b, .3)));'], // scorched and oxidised, never a mirror; a trace of it on sheet metal means paint
    ['#include <aomap_fragment>', bounce('orm.r') + FIRE + occlude('orm.r')],
  ]);
}

export function hardMaterial(u) {
  const m = new MeshStandardMaterial({ roughness: 0.5, metalness: 0 });
  m.name = 'hero-hard';
  return patch(m, 'hero-hard', u, [
    ['#include <common>', `#include <common>\n${RIG_HEAD}uniform vec4 uPalette[96];uniform vec3 uHeat;uniform vec2 uLip;uniform vec4 uLamp;uniform vec2 uBeacon;uniform float uCabin;varying vec4 vPaint;varying vec4 vGlow;varying vec3 vKind, vRight, vUp;`],
    ['#include <beginnormal_vertex>', `${RIG_NORMAL}
      vRight = normalize(normalMatrix * vec3(1., 0., 0.)); vUp = normalize(normalMatrix * vec3(0., 1., 0.)); // the axes of the aircraft as the eye has them
      int ink = int(RIG.y + .5) * 2; vec4 inkA = uPalette[ink], inkB = uPalette[ink + 1];
      vPaint = inkB.y < 6.5 ? inkA : vec4(inkA.rgb * .03, inkA.w); if (inkB.y > 1.5 && inkB.y < 4.5) vPaint = vec4(inkA.rgb * .34, .06); /* the glass of a lamp */ vKind = vec3(inkB.x, _rig.z, inkB.z); // a lit window is dark glass by day
      // Hot metal is hottest in the throat and black at the lip, where the outside air cools it (a colder place gives up its blue first, its red last).
      float hot = mix(.34, 1., smoothstep(.12, 1.25, (uLip.x - position.z * uUnit) * uLip.y)), hot4 = hot * hot * hot * hot;
      vGlow = inkB.y <= 1. ? vec4(uHeat * inkB.y * vec3(hot4, hot4 * hot * hot, hot4 * hot4 * hot), 0.) : vec4(inkA.rgb * (inkB.y < 2.5 && abs(position.x * uUnit) < .25 ? (position.y > 0. ? uBeacon.x : uBeacon.y) : inkB.y < 3.5 ? uLamp.x : inkB.y < 4.5 ? uLamp.y : inkB.y < 5.5 ? uLamp.z : inkB.y < 6.5 ? uLamp.w : inkB.y < 7.5 ? uCabin : uCabin * .12), inkB.y < 4.5 ? 2. : 1.);`],
    ['#include <begin_vertex>', RIG_POINT], ['#include <project_vertex>', NEAR_HULL],
  ], [
    ['#include <common>', `#include <common>\nvarying vec4 vPaint;varying vec4 vGlow;varying vec3 vKind;${PETAL_HEAD}${BOUNCE_HEAD}${FIRE_HEAD}`],
    ['#include <map_fragment>', PETAL],
    ['#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vPaint.w + scorched, .05, 1.);'],
    ['#include <metalnessmap_fragment>', 'float metalnessFactor = bared;'],
    ['#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (dot(fanned, fanned) > .5) normal = fanned;'],
    ['#include <emissivemap_fragment>', 'vec2 off = vPetal.xy * uLip.y * 1.7; totalEmissiveRadiance = vGlow.rgb * (vGlow.a > 1.5 ? .12 + 1.9 * pow(saturate(dot(normal, normalize(vViewPosition))), 14.) : vGlow.a > .5 ? 1. : exp(-2. * dot(off, off)) * (.55 + .9 * paintNoise(vec3(vPetal.xy * 11., 3.))));'],
    ['#include <aomap_fragment>', bounce('opened') + MOUTH + FIRE + occlude('opened', '\n  if (vKind.z > .5) slit = 1.; // the sun does look into a nozzle, and the shadow map holds it')],
  ]);
}

/**
 * Tinted glass in one blended draw: what it reflects is added, what stands behind it is dimmed.
 * In the air it is drawn after the clouds, where no lamp reaches, so it brings the sun's glint itself.
 */
export function glassMaterial(u) {
  const m = new MeshPhysicalMaterial({ color: 0x000000, roughness: 0.03, metalness: 0, transparent: true, depthWrite: false, premultipliedAlpha: true, ior: 2.1 }); // a canopy has a skin of metal, thinner than light is long: it mirrors the sky three times as strongly as plain glass
  m.name = 'hero-glass';
  return patch(m, 'hero-glass', u, [['#include <common>', `#include <common>\n${RIG_HEAD}`], ...POSE], [
    ['#include <common>', '#include <common>\nuniform vec3 uGlintDir, uGlint; uniform float uExposure;'],
    ['#include <opaque_fragment>', `
      float facing = saturate(dot(geometryNormal, geometryViewDir)), edge = pow(1. - facing, 5.);
      vec3 toSun = normalize((viewMatrix * vec4(uGlintDir, 0.)).xyz);
      float nh = saturate(dot(geometryNormal, normalize(toSun + geometryViewDir)));
      float lobe = 6e-4 / pow(nh * nh * (6e-4 - 1.) + 1., 2.) + .012 / pow(nh * nh * (.03 - 1.) + 1., 2.);
      vec3 shine = outgoingLight * vec3(1.05, 1., .90) + uGlint * min(lobe * (.04 + .96 * edge) * .08, 30.) * step(0., dot(geometryNormal, toSun));
      // Drawn once, at the size of the screen, with nothing to smooth its outline: the last pixel of the rim fades.
      gl_FragColor = vec4(shine * uExposure, 1. - .60 * (.96 - .96 * edge) * mix(.6, 1., facing)) * smoothstep(0., max(3. * fwidth(facing), 1e-4), facing);`],
    ['#include <premultiplied_alpha_fragment>', ''],
  ]);
}

export function shadowMaterial(u) {
  return patch(new MeshDepthMaterial(), 'hero-shadow', u, [['#include <common>', `#include <common>\n${RIG_HEAD}`], ['#include <begin_vertex>', RIG_POINT]], []);
}
