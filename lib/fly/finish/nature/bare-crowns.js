/**
 * NATURE: woods in winter. A bare crown is mostly air: it is laid over what
 * stands behind it by the share of each pixel its wood covers, so houses behind
 * stay whole and nothing is there in one pixel and gone in the next.
 *
 * Far crowns are pictures (BARE_BOOK, tree-bake.js), one at a time with a short
 * dissolve into the next: three laid over each other showed three crowns' boughs,
 * and that was felt. They go from far to near, block by block. A second draw
 * writes only the depth of what is mostly wood, for the rebuild over time, the
 * air and the lens: those must follow the crown, not the ground behind it.
 */
import { DoubleSide, MeshDepthMaterial, MeshStandardMaterial, RGBADepthPacking, Vector4 } from 'three';
import { EARTH_UNIFORMS } from '../../earth-surface-material.js';
import { STAND } from './species.js';
import { BARE_BOOK, OCT_GLSL, viewGlsl } from './tree-bake.js';
import { FLAT_IN, FLAT_OUT, GLOOM, HIDE, SNOW, TO_VIEW, patch, setFlat } from './tree-material.js';

/** From this share on a pixel belongs to the crown. */
const MOSTLY = 0.25;

const PARS = 'varying vec2 vWfA, vWfB; flat varying vec3 vWfL; flat varying vec4 vWfTurn; varying vec4 vWfAt; varying vec3 vWfIn; flat varying vec3 vWfTo; flat varying vec2 vWfOn;'; // On: where it stands, metres in the ground's own phase | L: two pictures and how much of the second; at: height within the tree, how closed the wood is, how much of the tree is there
const vertex = (mask) => ({
  pars: `${viewGlsl(BARE_BOOK)}\n${PARS}\nuniform vec2 uEarthMaterialPhase;\n${mask ? '' : FLAT_OUT}`,
  main: `{
  int corner = gl_VertexID % 6; vec2 q = vec2(corner == 1 || corner == 2 || corner == 4 ? 1. : -1., corner == 2 || corner == 4 || corner == 5 ? 1. : -1.);
  float s = wfTree(gl_VertexID / 6); float part = wfForm >= ${STAND} ? 1. : smoothstep(uNatBare.x, uNatBare.y, wfBand);
  if (s <= .004 || part <= 0. || NAT_HAZE[wfForm] == 0) { ${HIDE} }
  vec3 mid = wfRoot; mid.y += wfH * .5 - wfBent(wfRoot.xz);
  vec3 v = wfTurn(wfToEye(mid), -wfYaw), side, up; wfBasis(v, side, up);
  vec2 hf = wfViewHalf(vec3(v.x, abs(v.y), v.z), wfR, wfH);
  vec3 P = side * q.x * hf.x + up * q.y * hf.y, S = wfSurface(P, v, wfR, wfH);
  vWfL = wfPick(v, S, wfR, wfH, vWfA, vWfB); vWfL.xy += float(NAT_HAZE[wfForm] - 1) * ${(BARE_BOOK.frames ** 2).toFixed(1)};
  vWfOn = wfRoot.xz / wfK + uEarthMaterialPhase; vWfTurn = vec4(cos(wfYaw), sin(wfYaw), wfForm >= ${STAND} ? wfR : 0., wfDist); // which way it is turned, how wide a stand is, how far off (m)
  P = wfTurn(P, wfYaw); wfLocal = vec3(P.x * wfK, P.y + wfH * .5, P.z * wfK);
  // Where in the crown the ray passes, in its own radii.
  float half1 = wfH * (1. - NAT_LOW[wfForm]) * .5; vec3 axes = vec3(wfR, half1, wfR);
  vWfIn = vec3(side * q.x * hf.x + up * q.y * hf.y) + vec3(0., wfH * .5 - (wfH - half1), 0.); vWfIn /= axes; vWfTo = normalize(v / axes); vWfIn -= vWfTo * dot(vWfIn, vWfTo);
  // The picture holds the boughs. From two kilometres on a crown that stands alone against a lawn is also its thousand twigs: a wood is dark without them.
  vWfAt = vec4(clamp((P.y + wfH * .5) / wfH, 0., 1.), wfClosed, part, 1. + 1.5 * (1. - wfClosed) * smoothstep(600., 2600., wfDist) + (wfForm >= ${STAND} ? 1.1 : 0.)); // and a stand has its undergrowth
  // It stands where the crown's front is, not at its middle: there it would lie in its neighbours' shadows.
  vec3 front = wfToEye(mid) * mix(wfR * .45, wfH * .32, v.y * v.y); wfLocal += vec3(front.x * wfK, front.y, front.z * wfK);
  ${mask ? '' : `${setFlat('part, wfCalm')}
  vNatState = vec4(wfLit * wfShaded(), 1. - wfUncast(), wfSnow, 0.);`}
}`,
});

const TAKE = `
  vec2 kA = step(vec2(0.), vWfA) * step(vWfA, vec2(1.)), kB = step(vec2(0.), vWfB) * step(vWfB, vec2(1.));
  vec4 a = texture(uWfBook, vec3(vWfA, vWfL.x), flyMipBias() * .7), b = texture(uWfBook, vec3(vWfB, vWfL.y), flyMipBias() * .7);
  vec2 w = vec2((1. - vWfL.z) * a.a * kA.x * kA.y, vWfL.z * b.a * kB.x * kB.y); float cover = w.x + w.y; w /= max(cover, 1e-3); float there = (1. - pow(1. - min(cover, .999), vWfAt.w)) * vWfAt.z;`;

/**
 * Round wood, thinner than a pixel: the way it runs decides how much sun it
 * takes, and the angle between the sun and the eye how much of its lit side one
 * sees. All of it with the sun behind the eye; against the sun its rims shine.
 */
const LIGHT = /* glsl */ `
#define FLY_SUN_THROUGH // light/sun-glsl.js: what turns its back to the sun is lit too
vec3 natOpen = vec3(0., 1., 0.), natOpenW = vec3(0., 1., 0.), natLeafN = vec3(0., 1., 0.), natWay = vec3(0., 1., 0.); float natShare = 1., natSun = 1., natRime = 0.;
flat varying float vNatNeedle; flat varying vec2 vNatFloor;
void RE_Direct_Wood(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  vec3 L = directLight.direction, V = geometryViewDir;
  float tl = dot(natWay, L), tv = dot(natWay, V), across = sqrt(max(0., 1. - tl * tl)), seen = sqrt(max(0., 1. - tv * tv));
  float face = pow(clamp(.5 + .5 * (dot(L, V) - tl * tv) / max(.05, across * seen), 0., 1.), 1.7), into = max(0., -dot(L, V)); into *= into;
  float through = pow(max(natShare, .01), 1. - .8 * dot(natOpen, L)), sun = mix(.8, across, .7); // a spray holds twigs that run every way
  reflectedLight.directDiffuse += RECIPROCAL_PI * directLight.color * natSun * through * sun * (material.diffuseContribution * (1.02 * face + .16) + vec3(.16, .13, .095) * (1. + 2.5 * natRime) * into * into * into);
}
void RE_IndirectDiffuse_Wood(const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  vec3 light = irradiance * min(1., 1.9 * natShare);
#ifdef FLY_IMAGE
  light += flyF.sunE.rgb * vec3(.085, .072, .054) * natShare * (.25 + .75 * natShare);
  light += (flyF.sunE.rgb * vNatFloor.x + flyF.amb[0].rgb * vNatFloor.y) * (.62 - .38 * natOpenW.y) * (.45 + .55 * natShare); // over snow it is full of light from below
#endif
  reflectedLight.indirectDiffuse += light * RECIPROCAL_PI * material.diffuseContribution * 1.8; // from all round
}
#undef RE_Direct
#define RE_Direct RE_Direct_Wood
#undef RE_IndirectDiffuse
#define RE_IndirectDiffuse RE_IndirectDiffuse_Wood
`;

/**
 * A stand is ten trees in one picture, a few pixels wide: lit as one ball it was a cobblestone, and a wood of
 * them a pavement. So its crowns are found again where they stand. They lie in one field over the whole land, eight metres from
 * one to the next: two stands that overlap show the same crowns, and none of a stand's own width is left to see. Each has a tone
 * of its own, a side to the sun, and one looks into the dark between it and the next: from four miles off a wood is a pelt of dots.
 * p: place in that field; turn: how the stand is turned (the normal comes back in the stand's own frame).
 */
const CROWNS = /* glsl */ `
uniform vec4 uNatFar; // what a far wood keeps: warmth at five kilometres, grain of its twigs, groves of a tone of their own, crowns that hold their leaves
vec4 natSpot(vec2 i) { vec4 q = fract(vec4(i.xyx, i.x + i.y) * vec4(.1031, .1030, .0973, .1099)); q += dot(q, q.wzxy + 33.33); return fract((q.xxyz + q.yzzw) * q.zywx); }
float natRuff(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); vec4 q = vec4(natSpot(i).x, natSpot(i + vec2(1., 0.)).x, natSpot(i + vec2(0., 1.)).x, natSpot(i + 1.).x); return mix(mix(q.x, q.y, f.x), mix(q.z, q.w, f.x), f.y) - .5; }
vec3 natCrowns(vec2 p, vec2 turn, vec3 whole, float clear, float far_, out float open_, out vec2 own, out float held) {
  float ruff = natRuff(p * 2.9), twigs = natRuff(p * 6.3 + 17.) * (1. - smoothstep(1500., 3600., far_)), top = 0.; held = 0.; p += .34 * vec2(ruff, natRuff(p.yx * 3.3 + 40.)); vec2 i = floor(p), f = p - i, lean = vec2(0.); float sum = 0.; own = vec2(0.);
  // Six metres wide to fourteen, and they run into each other: where two meet neither has a rim.
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(x, y); vec4 r = natSpot(mod(i + o, 512.)); vec2 c = o + .5 + .9 * (r.xy - .5) - f; float R = mix(.38, .90, r.z * r.z), w = exp2(3. * (1. - dot(c, c) / (R * R) + .5 * r.z)); sum += w; lean -= w * c / R; own += w * r.zw; if (w > top) { top = w; held = r.w; } }
  lean /= sum; own /= sum; held = step(.93, held) * smoothstep(.30, .62, top / sum) * sqrt(clear); open_ = mix(1.05, mix(.90, 1.26, smoothstep(-.25, 1.1, log2(sum) / 3. + .30 * ruff)), clear) * (1. + uNatFar.y * twigs); own = mix(vec2(.5), own, clear); lean = vec2(lean.x * turn.x - lean.y * turn.y, lean.x * turn.y + lean.y * turn.x);
  return normalize(mix(whole, normalize(vec3(lean.x * .8, .62, lean.y * .8) + .35 * whole), clear));
}`;

const fragment = (mask) => ({
  pars: `precision highp sampler2DArray; uniform sampler2DArray uWfBook; ${PARS}\n${mask ? '' : `${FLAT_IN}\n${OCT_GLSL}${TO_VIEW}${GLOOM}${SNOW}${CROWNS}`}`,
  main: mask ? `{${TAKE}\n  if (there < ${MOSTLY.toFixed(2)}) discard;\n}` : `{${TAKE}
  if (there < .012) discard;
  vec3 way = wfOctDecode(a.rg) * w.x + wfOctDecode(b.rg) * w.y + vec3(0., 1e-3, 0.), o = normalize(vWfIn + vWfTo * sqrt(max(0., 1. - dot(vWfIn, vWfIn))) + vec3(0., .22, 0.));
  float open_ = 1., clear = mix(1., .52, smoothstep(2900., 4300., vWfTurn.w)) * mix(1., .34, smoothstep(4800., 8000., vWfTurn.w)); /* half as strong from four kilometres, a grain at eight */ vec2 own = fract(vec2(7.31, 3.17) * vNatFade.z); float held = 0., grove = 0.; if (vWfTurn.z > 0.) { vec2 at = (vWfOn + vWfTurn.z * vec2(o.x * vWfTurn.x + o.z * vWfTurn.y, o.z * vWfTurn.x - o.x * vWfTurn.y)) / 8.; grove = uNatFar.z * natRuff(at * .09 + 5.3); o = natCrowns(at, vWfTurn.xy, normalize(mix(o, normalize(vWfTo * .6 + vec3(0., .8, 0.)), .85)), clear, vWfTurn.w, open_, own, held); }
  natWay = natToView(vec3(way.x * vWfTurn.x + way.z * vWfTurn.y, way.y, -way.x * vWfTurn.y + way.z * vWfTurn.x));
  natOpenW = vec3(o.x * vWfTurn.x + o.z * vWfTurn.y, o.y, -o.x * vWfTurn.y + o.z * vWfTurn.x); natLeafN = natOpen = natToView(natOpenW);
  float many = step(.01, vWfTurn.z), feet = mix(.52, .36, vWfAt.y) + mix(.48, .64, vWfAt.y) * smoothstep(-.10, mix(mix(.62, .82, vWfAt.y), .50, many), vWfAt.x);
  feet = mix(feet, .76 + .24 * smoothstep(-.1, .9, vWfAt.x), many); // a stand has no foot and no top of its own: it is a piece of one roof
  natSun = vNatState.x; natRime = vNatFrost;
  natShare = mix(a.b * w.x + b.b * w.y, .52 + .24 * sqrt(a.b * w.x + b.b * w.y), many) * mix(1., feet, natGloom(vWfAt.y, 1.) * (1. - .6 * vNatFade.y)) * open_; // among ten trees each stands in the others' shade: the picture's own is of the heap, not of a crown
#ifdef FLY_IMAGE
  natShare *= mix(1., .69 + .60 * max(0., dot(normalize(natOpenW), normalize(flyF.sunDir.xyz))), many * clear); // each has a side to the sun
#endif
  float limb = smoothstep(.80, .99, cover) * (1. - many); vec3 tone = natFrosted(mix(vNatTint * mix(vec3(1.10, 1.02, .90), vec3(.92, .97, 1.01), own.x) * mix(.56 + .34 * own.y, .50 + .38 * own.y, many) * mix(.86 + .28 * vNatFade.z, 1., .85 * many) * mix(vec3(1.), own.x > .90 ? vec3(1.75, 1.02, .62) : vec3(1.55, 1.62, 1.66), step(.94, abs(own.x - .48) * 2.) * (1. - .35 * many)), vNatBark * .70, limb), mix(.40, .16, limb)); // here an oak that keeps its brown leaves, there a white sycamore
  // What the eye keeps of a wood in winter: brown, not grey, five kilometres off too; groves of oak and groves of maple; and one crown in ten that holds its tan leaves till spring.
  tone *= mix(vec3(1.), vec3(1.17, 1.08, .55), uNatFar.x * many * smoothstep(1700., 5000., vWfTurn.w)) * vec3(1. + 1.25 * grove, 1. + .95 * grove, 1. + .55 * grove);
  tone = mix(tone, vNatTint * vec3(1.50, 1.20, .82) * mix(vec3(1.), vec3(1.10, 1., .86), own.x), held * uNatFar.w);
  diffuseColor = vec4(natSnowed(tone, natOpenW.y, vNatState.z * .26, mix(natNoise(vWfIn.xy * 3. + vNatFade.z * 91.), vNatFade.z, .8)), there);
}`,
});

export const FAR_UNIFORMS = { uNatFar: { value: new Vector4(0.3, 0.5, 0.34, 0.9) } }; // warmth .3: at 1 the woods over Ohio were olive, at 0 a shade too blue (judged side by side in the game)
export function createBareMaterials(forest) {
  const uniforms = { ...forest, uEarthMaterialPhase: EARTH_UNIFORMS.uEarthMaterialPhase, uNatFar: FAR_UNIFORMS.uNatFar };
  const color = new MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, envMapIntensity: 1, side: DoubleSide, transparent: true, depthWrite: false }); color.name = 'nature-bare';
  const mask = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, side: DoubleSide, transparent: true }); mask.name = 'nature-bare-mask'; mask.colorWrite = false;
  patch(color, 'bare', vertex(false), fragment(false), { depth: false, uniforms, light: LIGHT });
  patch(mask, 'bare-mask', vertex(true), fragment(true), { depth: true, eye: true, uniforms });
  return { color, mask };
}
