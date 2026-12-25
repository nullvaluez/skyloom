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
import { DoubleSide, MeshDepthMaterial, MeshStandardMaterial, RGBADepthPacking } from 'three';
import { STAND } from './species.js';
import { BARE_BOOK, OCT_GLSL, viewGlsl } from './tree-bake.js';
import { FLAT_IN, FLAT_OUT, GLOOM, HIDE, SNOW, TO_VIEW, patch, setFlat } from './tree-material.js';

/** From this share on a pixel belongs to the crown. */
const MOSTLY = 0.25;

const PARS = 'varying vec2 vWfA, vWfB; flat varying vec3 vWfL; flat varying vec2 vWfTurn; varying vec4 vWfAt; varying vec3 vWfIn; flat varying vec3 vWfTo;'; // L: two pictures and how much of the second; at: height within the tree, how closed the wood is, how much of the tree is there
const vertex = (mask) => ({
  pars: `${viewGlsl(BARE_BOOK)}\n${PARS}\n${mask ? '' : FLAT_OUT}`,
  main: `{
  int corner = gl_VertexID % 6; vec2 q = vec2(corner == 1 || corner == 2 || corner == 4 ? 1. : -1., corner == 2 || corner == 4 || corner == 5 ? 1. : -1.);
  float s = wfTree(gl_VertexID / 6); float part = wfForm >= ${STAND} ? 1. : smoothstep(uNatBare.x, uNatBare.y, wfBand);
  if (s <= .004 || part <= 0. || NAT_HAZE[wfForm] == 0) { ${HIDE} }
  vec3 mid = wfRoot; mid.y += wfH * .5 - wfBent(wfRoot.xz);
  vec3 v = wfTurn(wfToEye(mid), -wfYaw), side, up; wfBasis(v, side, up);
  vec2 hf = wfViewHalf(vec3(v.x, abs(v.y), v.z), wfR, wfH);
  vec3 P = side * q.x * hf.x + up * q.y * hf.y, S = wfSurface(P, v, wfR, wfH);
  vec2 g = wfViewGrid(normalize(vec3(v.x, max(v.y, .0), v.z))), c0 = floor(min(g, vec2(WF_FRAMES - 1.001))), t = g - c0;
  vec2 c1 = c0 + (t.x > t.y ? vec2(1., 0.) : vec2(0., 1.)), c2 = c0 + 1.;
  vec3 w = t.x > t.y ? vec3(1. - t.x, t.x - t.y, t.y) : vec3(1. - t.y, t.y - t.x, t.x);
  // The nearest of the three, and the one that comes after it.
  vec3 A = vec3(c0, w.x), B = vec3(c1, w.y), C = vec3(c2, w.z), D; if (B.z > A.z) { D = A; A = B; B = D; } if (C.z > A.z) { D = A; A = C; C = D; } if (C.z > B.z) B = C;
  vWfL = vec3(A.x + A.y * WF_FRAMES, B.x + B.y * WF_FRAMES, .5 * smoothstep(.74, 1., B.z / A.z)); vWfL.xy += float(NAT_HAZE[wfForm] - 1) * ${(BARE_BOOK.frames ** 2).toFixed(1)};
  vec3 n0 = wfViewDir(A.xy), n1 = wfViewDir(B.xy), x, y;
  wfBasis(n0, x, y); vWfA = vec2(dot(S, x), dot(S, y)) / wfViewHalf(n0, wfR, wfH) * .5 + .5;
  wfBasis(n1, x, y); vWfB = vec2(dot(S, x), dot(S, y)) / wfViewHalf(n1, wfR, wfH) * .5 + .5;
  vWfTurn = vec2(cos(wfYaw), sin(wfYaw));
  P = wfTurn(P, wfYaw); wfLocal = vec3(P.x * wfK, P.y + wfH * .5, P.z * wfK);
  // Where in the crown the ray passes, in its own radii.
  float half1 = wfH * (1. - NAT_LOW[wfForm]) * .5; vec3 axes = vec3(wfR, half1, wfR);
  vWfIn = vec3(side * q.x * hf.x + up * q.y * hf.y) + vec3(0., wfH * .5 - (wfH - half1), 0.); vWfIn /= axes; vWfTo = normalize(v / axes); vWfIn -= vWfTo * dot(vWfIn, vWfTo);
  vWfAt = vec4(clamp((P.y + wfH * .5) / wfH, 0., 1.), wfClosed, part, 0.);
  // It stands where the crown's front is, not at its middle: there it would lie in its neighbours' shadows.
  vec3 front = wfToEye(mid) * mix(wfR * .45, wfH * .32, v.y * v.y); wfLocal += vec3(front.x * wfK, front.y, front.z * wfK);
  ${mask ? '' : `${setFlat('part, wfCalm')}
  vNatState = vec4(wfLit * wfShaded(), 1. - wfUncast(), wfSnow, 0.);`}
}`,
});

const TAKE = `
  vec2 kA = step(vec2(0.), vWfA) * step(vWfA, vec2(1.)), kB = step(vec2(0.), vWfB) * step(vWfB, vec2(1.));
  vec4 a = texture(uWfBook, vec3(vWfA, vWfL.x), flyMipBias() * .7), b = texture(uWfBook, vec3(vWfB, vWfL.y), flyMipBias() * .7);
  vec2 w = vec2((1. - vWfL.z) * a.a * kA.x * kA.y, vWfL.z * b.a * kB.x * kB.y); float cover = w.x + w.y; w /= max(cover, 1e-3); float there = cover * vWfAt.z;`;

/**
 * Round wood, thinner than a pixel: the way it runs decides how much sun it
 * takes, and the angle between the sun and the eye how much of its lit side one
 * sees. All of it with the sun behind the eye; against the sun its rims shine.
 */
const LIGHT = /* glsl */ `
#define FLY_SUN_THROUGH // light/sun-glsl.js: what turns its back to the sun is lit too
vec3 natOpen = vec3(0., 1., 0.), natOpenW = vec3(0., 1., 0.), natLeafN = vec3(0., 1., 0.), natWay = vec3(0., 1., 0.); float natShare = 1., natSun = 1.;
flat varying float vNatNeedle; flat varying vec2 vNatFloor;
void RE_Direct_Wood(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  vec3 L = directLight.direction, V = geometryViewDir;
  float tl = dot(natWay, L), tv = dot(natWay, V), across = sqrt(max(0., 1. - tl * tl)), seen = sqrt(max(0., 1. - tv * tv));
  float face = pow(clamp(.5 + .5 * (dot(L, V) - tl * tv) / max(.05, across * seen), 0., 1.), 1.7), into = max(0., -dot(L, V)); into *= into;
  float through = pow(max(natShare, .01), 1. - .8 * dot(natOpen, L)), sun = mix(.8, across, .7); // a spray holds twigs that run every way
  reflectedLight.directDiffuse += RECIPROCAL_PI * directLight.color * natSun * through * sun * (material.diffuseContribution * (.95 * face + .16) + vec3(.16, .13, .095) * into * into * into);
}
void RE_IndirectDiffuse_Wood(const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  vec3 light = irradiance * min(1., 1.9 * natShare);
#ifdef FLY_IMAGE
  light += flyF.sunE.rgb * vec3(.075, .07, .06) * (.35 + .65 * natShare);
  light += (flyF.sunE.rgb * vNatFloor.x + flyF.amb[0].rgb * vNatFloor.y) * (.62 - .38 * natOpenW.y) * (.45 + .55 * natShare); // over snow it is full of light from below
#endif
  reflectedLight.indirectDiffuse += light * RECIPROCAL_PI * material.diffuseContribution * 2.2; // from all round
}
#undef RE_Direct
#define RE_Direct RE_Direct_Wood
#undef RE_IndirectDiffuse
#define RE_IndirectDiffuse RE_IndirectDiffuse_Wood
`;

const fragment = (mask) => ({
  pars: `precision highp sampler2DArray; uniform sampler2DArray uWfBook; ${PARS}\n${mask ? '' : `${FLAT_IN}\n${OCT_GLSL}${TO_VIEW}${GLOOM}${SNOW}`}`,
  main: mask ? `{${TAKE}\n  if (there < ${MOSTLY.toFixed(2)}) discard;\n}` : `{${TAKE}
  if (there < .012) discard;
  vec3 way = wfOctDecode(a.rg) * w.x + wfOctDecode(b.rg) * w.y + vec3(0., 1e-3, 0.), o = normalize(vWfIn + vWfTo * sqrt(max(0., 1. - dot(vWfIn, vWfIn))) + vec3(0., .22, 0.));
  natWay = natToView(vec3(way.x * vWfTurn.x + way.z * vWfTurn.y, way.y, -way.x * vWfTurn.y + way.z * vWfTurn.x));
  natOpenW = vec3(o.x * vWfTurn.x + o.z * vWfTurn.y, o.y, -o.x * vWfTurn.y + o.z * vWfTurn.x); natLeafN = natOpen = natToView(natOpenW);
  natShare = (a.b * w.x + b.b * w.y) * mix(1., .40 + .60 * smoothstep(.02, .62, vWfAt.x), natGloom(vWfAt.y, 1.) * (1. - .6 * vNatFade.y)); natSun = vNatState.x;
  float limb = smoothstep(.55, .95, cover); vec3 tone = mix(vNatTint, vNatBark * .70, limb);
  diffuseColor = vec4(natSnowed(tone, natOpenW.y, vNatState.z * .26, mix(natNoise(vWfIn.xy * 3. + vNatFade.z * 91.), vNatFade.z, .8)), there);
}`,
});

export function createBareMaterials(uniforms) {
  const color = new MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, envMapIntensity: 1, side: DoubleSide, transparent: true, depthWrite: false }); color.name = 'nature-bare';
  const mask = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, side: DoubleSide, transparent: true }); mask.name = 'nature-bare-mask'; mask.colorWrite = false;
  patch(color, 'bare', vertex(false), fragment(false), { depth: false, uniforms, light: LIGHT });
  patch(mask, 'bare-mask', vertex(true), fragment(true), { depth: true, eye: true, uniforms });
  return { color, mask };
}
