import { Matrix4, MeshDepthMaterial, MeshStandardMaterial, RGBADepthPacking, Vector3, Vector4 } from 'three';
import '../../image/api.js';
import { applyBend, shareBendUniforms } from '../../../toy-world/world-bend.js';
import { CARRIER } from '../deck.js';
import { HALF, KIND, PART, SHEET } from './plan.js';

const PARTS = Object.keys(PART).length;
const f = (v) => v.toFixed(6);

/** Shared by the solid material, its shadow, and what is lit by the lamps of the deck (crew.js). */
export const shipUniforms = () => ({
  uPart: { value: Array.from({ length: PARTS }, () => new Matrix4()) },
  uShow: { value: new Vector3(1, 1, 1) }, // how much of each level one sees: 1 all, 0 to 1 coming, -1 to 0 going
  uPaint: { value: null }, uWear: { value: null }, uGrit: { value: null }, uSteel: { value: null }, uJets: { value: null },
  uLamp: { value: new Vector3() }, uHall: { value: new Vector3() }, // what the lamps on the deck and in the hangar send, irradiance
  uWeather: { value: new Vector4() }, // night, water on the deck, seconds, 0
});

const VERTEX_HEAD = /* glsl */ `
attribute vec4 aTint, aShip, aGlow; attribute vec2 aSheet;
uniform mat4 uPart[${PARTS}];
varying vec4 vTint, vShip, vGlow; varying vec3 vDeck, vStand, vEast, vSouth; varying vec2 vSheet; varying float vLevel;
`;
const CARRY = 'vTint = aTint; vShip = aShip; vGlow = aGlow; vDeck = position; vStand = transformed; vSheet = aSheet; vLevel = float(shipCode >> 4); vEast = normalMatrix * vec3(1., 0., 0.); vSouth = normalMatrix * vec3(0., 0., 1.);';
const FRAGMENT_HEAD = /* glsl */ `
#include <fly_image>
uniform highp sampler2DArray uPaint; uniform sampler2D uWear, uGrit, uSteel, uJets; uniform vec3 uLamp, uHall, uShow; uniform vec4 uWeather;
varying vec4 vTint, vShip, vGlow; varying vec3 vDeck, vStand, vEast, vSouth; varying vec2 vSheet; varying float vLevel;
float shipRough = .6, shipMetal = 0., shipOpen = 1.; vec3 shipGlow = vec3(0.); vec2 shipSlope = vec2(0.);
`;
const [CAT_A, CAT_B] = CARRIER.cats;
/** The two catapults: from the cockpit nothing else says so. A slot with rubbed edges between two rows of greased steel plates, drawn at the size of a pixel, because the sheet has 8 cm of steel a texel. */
const TRACK = /* glsl */ `
float shipBand(float off, float half_, float px) { return clamp((half_ - off) / px + .5, 0., 1.) * min(1., 2. * half_ / px); }
void shipTrack(vec4 grit, float footprint, inout vec3 tone) {
  bool first = vDeck.x > 2.; vec2 q = vDeck.xz - (first ? vec2(${f(CAT_A.x)}, ${f(CAT_A.z)}) : vec2(${f(CAT_B.x)}, ${f(CAT_B.z)})), t = first ? vec2(${f(Math.sin(CAT_A.turn))}, ${f(Math.cos(CAT_A.turn))}) : vec2(${f(Math.sin(CAT_B.turn))}, ${f(Math.cos(CAT_B.turn))});
  float off = abs(q.x * t.y - q.y * t.x), run = -dot(q, t); // m beside the slot, m ahead of where the shuttle waits
  float px = max(.0015, length(vec2(dFdx(off), dFdy(off)))), pz = max(.0015, length(vec2(dFdx(run), dFdy(run))));
  float plate = shipBand(off, .95, px) * step(-3.5, run) * step(run, ${f(CAT_A.length + 2)});
  if (plate <= 0. || vDeck.y < -.03) return;
  float smear = texture2D(uGrit, vec2(run * .021, off * .31)).r, streak = texture2D(uGrit, vec2(run * .0043 + .2, off * .9 + .4)).a, joint = shipBand(abs(fract(run / 2.44) - .5) * 2.44, .008, pz), edge = shipBand(abs(off - .93), .014, px);
  float bolts = shipBand(length(vec2(abs(off - .52) - .33, (fract(run / .305) - .5) * .305)), .016, max(px, pz)), rubbed = shipBand(abs(off - .21), .16, max(px, .12)), grease = smoothstep(.46, .72, smear + .12 * grit.r) * (1. - .6 * rubbed);
  vec3 steel = vec3(.40, .385, .365) * (.62 + .5 * streak + .28 * rubbed) * (1. - .72 * grease);
  steel *= (1. - .85 * joint) * (1. - .7 * bolts) * (1. - .75 * edge);
  float slot = shipBand(off, .024, px), lip = shipBand(abs(off - .036), .010, px);
  steel = mix(mix(steel, vec3(.62, .60, .57), lip), vec3(.004), slot);
  tone = mix(tone, steel, plate); shipRough = mix(shipRough, mix(mix(.46, .30, rubbed), .22, grease) + .25 * joint, plate); shipMetal = mix(0., .82 * (1. - slot) * (1. - .55 * grease), plate);
  shipOpen = mix(shipOpen, 1. - .8 * slot, plate); shipSlope *= 1. - plate;
}`;
/** Lamps of the island on something that stands on the deck: as much light as the deck gets there, from up there. */
export const LAMP_GLSL = /* glsl */ `
float deckLamp(vec3 at, vec3 n) {
  float k = textureLod(uWear, vec2((at.z - ${f(SHEET.z0)}) * ${f(1 / (SHEET.z1 - SHEET.z0))}, (at.x - ${f(SHEET.x0)}) * ${f(1 / (SHEET.x1 - SHEET.x0))}), 4.5).a;
  return 4. * k * k * (.25 + 1.1 * max(0., dot(n, normalize(vec3(25., 16., 28.) - at))));
}`;
const PAINT = /* glsl */ `
int kind = int(vShip.x * 255. + .5);
float own = vShip.w, deckLight = 4. * vGlow.x * vGlow.x, hallLight = 4. * vGlow.y * vGlow.y, footprint = max(length(dFdx(vDeck)), length(dFdy(vDeck))), wet = uWeather.y * step(-1., vDeck.y);
vec3 tone = vTint.rgb * vTint.rgb; shipRough = vShip.y; shipMetal = vShip.z; shipOpen = vTint.a;
if (kind == ${KIND.deck}) {
  vec2 run = vec2(${f(1 / HALF.long)}, ${f(1 / (SHEET.x1 - SHEET.x0))}), dx = dFdx(vDeck.zx) * run * flyMipScale(), dy = dFdy(vDeck.zx) * run * flyMipScale(); float aft = step(0., vDeck.z);
  vec4 ink = textureGrad(uPaint, vec3((vDeck.zx - vec2(aft > .5 ? ${f(HALF.from[1])} : ${f(HALF.from[0])}, ${f(SHEET.x0)})) * run, aft), dx, dy);
  vec4 under = texture2D(uWear, vec2((vDeck.z - ${f(SHEET.z0)}) * ${f(1 / (SHEET.z1 - SHEET.z0))}, (vDeck.x - ${f(SHEET.x0)}) * run.y)), grit = texture2D(uGrit, vDeck.zx * .3333), wide = texture2D(uGrit, vDeck.xz * .0471 + .31);
  // The edge of the paint is drawn again where a texel is larger than a pixel.
  float crisp = clamp(1.4 * ${f(HALF.long / 4096)} / max(footprint, .008), 1., 4.), near = smoothstep(.05, .006, footprint), ridge = smoothstep(.016, .004, footprint), trod = clamp(1.5 - under.g * 13., 0., 1.);
  tone = under.rgb * (1. + .8 * (wide.r - .5) + near * (.7 * grit.a - .35)) * (1. - .25 * ridge * grit.b) + .05 * near * grit.g; shipRough = mix(.60, .92, smoothstep(.015, .06, tone.g));
  // Paint goes where everybody drives, in flakes; what stays is rubbed dark.
  float left = 1. - smoothstep(-.10, .10, grit.r * .55 + wide.r * .6 - .92 + .22 * trod) * .92; vec3 inks = clamp((ink.rgb - .5) * crisp + .5, 0., 1.) * left * (.80 + .2 * grit.a);
  float dirt = mix(.62, 1.04, clamp(under.g / .085, 0., 1.)) * (.86 + .28 * wide.r);
  tone = mix(tone, vec3(.60, .60, .56) * dirt, .95 * inks.r); tone = mix(tone, vec3(.53, .34, .045) * dirt, .95 * inks.g); tone = mix(tone, vec3(.36, .04, .028) * dirt, .95 * inks.b);
  tone *= .12 + .88 * smoothstep(.06, .19, ink.a); shipOpen = min(shipOpen, ink.a); deckLight = vDeck.y > -.03 ? 4. * under.a * under.a : 0.;
  shipSlope = ridge * .35 * vec2(grit.b - texture2D(uGrit, (vDeck.zx + vec2(0., .006)) * .3333).b, grit.b - texture2D(uGrit, (vDeck.zx + vec2(.006, 0.)) * .3333).b);
  shipTrack(grit, footprint, tone);
  float pool = wet * smoothstep(.40, .62, wide.b * .3 + wide.r * .6 + .3 * wet); tone *= 1. - .45 * wet; shipRough = mix(mix(shipRough, .42, wet), .05, pool); shipSlope *= 1. - pool;
} else if (kind == ${KIND.steel}) {
  vec4 q = texture2D(uSteel, vSheet), low = texture2D(uSteel, vSheet * .23 + vec2(.37, .11));
  float foot = clamp((-15.5 - vDeck.y) * .25, 0., 1.) * own, rust = clamp((.35 + 1.5 * low.b) * q.r * own, 0., 1.), streak = clamp((1.2 * low.r + .55 * foot * (.4 + low.b)) * own, 0., 1.);
  tone *= (.62 + .76 * low.b) * (.74 + .52 * q.b) * (.7 + .3 * q.g); tone *= mix(vec3(1.), vec3(.66, .44, .30), rust) * mix(vec3(1.), vec3(.72, .66, .60), streak);
  shipRough = mix(shipRough, .92, rust) * (1. - .3 * wet); tone *= 1. - .2 * wet;
} else if (kind == ${KIND.jet}) { tone = texture2D(uJets, vSheet).rgb; shipRough = .42; }
else if (kind == ${KIND.glass}) shipGlow = vec3(.16, .23, .19) * own * uWeather.x;
else if (kind == ${KIND.lamp}) shipGlow = tone * own * mix(5., 12., uWeather.x);
if (vGlow.z > .5) deckLight = deckLamp(vStand, normalize(cross(dFdx(vStand), dFdy(vStand))));
shipGlow += tone * (1. - .6 * shipMetal) * RECIPROCAL_PI * (uLamp * deckLight + uHall * hallLight);
diffuseColor.rgb = kind == ${KIND.lamp} ? vec3(.02) : tone; flySkyShare = shipOpen;
`;
const LEVEL = /* glsl */ `
#include <clipping_planes_fragment>
{ int level = int(vLevel + .5); float show = level == 0 ? uShow.x : level == 1 ? uShow.y : uShow.z; if (show < 0.) flyFadeOut(-show); else if (show < .999) flyFadeIn(show); }
`;
const BUMP = /* glsl */ `
#include <normal_fragment_maps>
if (shipSlope != vec2(0.)) normal = normalize(normal - shipSlope.x * normalize(vEast) - shipSlope.y * normalize(vSouth)); // grit under a low sun
`;

const once = (text, from, to) => { if (text.split(from).length !== 2) throw new Error(`ship material: ${from} changed`); return text.replace(from, () => to); };
/** Puts every vertex where its moving part is. */
const stand = (s, uniforms, head, more = '') => {
  Object.assign(s.uniforms, uniforms);
  s.vertexShader = once(once(s.vertexShader, '#include <common>', `#include <common>\n${head}`), '#include <begin_vertex>', `int shipCode = int(aGlow.w * 255. + .5); vec3 transformed = (uPart[shipCode & 15] * vec4(position, 1.)).xyz; ${more}`);
};

export function shipMaterial(uniforms) {
  const m = new MeshStandardMaterial({ roughness: 0.6, metalness: 0 });
  m.name = 'ship';
  applyBend(m);
  const bend = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    bend(s, r);
    stand(s, uniforms, VERTEX_HEAD, CARRY);
    s.vertexShader = once(s.vertexShader, '#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = mat3(uPart[int(aGlow.w * 255. + .5) & 15]) * objectNormal;');
    let g = s.fragmentShader;
    g = once(g, '#include <common>', `#include <common>\n${FRAGMENT_HEAD}${LAMP_GLSL}${TRACK}`);
    g = once(g, '#include <clipping_planes_fragment>', LEVEL);
    g = once(g, '#include <map_fragment>', PAINT);
    g = once(g, '#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(shipRough, .05, 1.);');
    g = once(g, '#include <metalnessmap_fragment>', 'float metalnessFactor = shipMetal;');
    g = once(g, '#include <normal_fragment_maps>', BUMP);
    g = once(g, '#include <emissivemap_fragment>', 'totalEmissiveRadiance += shipGlow;');
    g = once(g, '#include <aomap_fragment>', 'reflectedLight.indirectSpecular *= mix(.25, 1., shipOpen);');
    s.fragmentShader = g;
  };
  m.customProgramCacheKey = () => `finish-ship-2|${key}`;
  return m;
}

export function shipShadow(uniforms) {
  const m = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  m.onBeforeCompile = (s) => {
    stand(s, { uPart: uniforms.uPart }, `attribute vec4 aGlow; uniform mat4 uPart[${PARTS}]; uniform vec2 uBendCenter; uniform float uBendK;`);
    shareBendUniforms(s.uniforms);
    s.vertexShader = once(s.vertexShader, '#include <project_vertex>', `vec4 shipAt = modelMatrix * vec4(transformed, 1.); float shipFar = distance(shipAt.xz, uBendCenter); shipAt.y -= shipFar * shipFar * uBendK;
vec4 mvPosition = viewMatrix * shipAt; gl_Position = projectionMatrix * mvPosition;`);
  };
  m.customProgramCacheKey = () => 'finish-ship-shadow-1';
  return m;
}
