import { CustomBlending, DoubleSide, FrontSide, GLSL3, Matrix4, OneFactor, OneMinusSrcAlphaFactor, RawShaderMaterial, Vector3, Vector4, ZeroFactor } from 'three';
import { FONT } from './font.js';
import { PANES } from './panes.js';

/**
 * One material for a whole interior: painted metal, cloth, displays, lamps and moving parts in one draw.
 * Light arrives as numbers in cabin axes (light.js) and meets what was baked. Two editions of a file (docs/finish-line/
 * cockpit-v2.md): in the first the vertices carry the light and this shader wears the paint down by itself; in the
 * second (SKIN) five pictures say what a spot is made of and how much light gets there.
 */
export const PARTS = 24, BONES = 64; // parts that can move: in a first edition, and in a second, whose fingers bend
export const LAMPS_SEEN = 6; // lamps with a place of their own, for their highlights
export const partsOf = (info) => (info.v === 2 ? BONES : PARTS);
const HEAD = /* glsl */ `
precision highp float; precision highp int;
#ifndef PARTS
#define PARTS ${PARTS}
#endif
in vec4 position; in vec2 aNrm, aUv, aMap; in vec4 aAlb, aSky, aSun, aGrp;
uniform mat4 uViewProj; uniform vec3 uCentre, uHalf; uniform mat4 uPart[PARTS];
invariant gl_Position;
/** w: six bits of moving part, nine bits of how far the vertex follows it (a sleeve bends between arm and hand). */
int carried() { return int(position.w * 32767. + .5); }
#ifdef SKIN
/** What it follows for the rest: another bone, so that a joint is shared; 0 is the cabin. */
mat4 held() { return uPart[int(aAlb.r * 255. + .5) & 63]; }
#else
mat4 held() { return mat4(1.); }
#endif
vec3 cabin(out mat3 turn) {
  int w = carried(); mat4 m = uPart[w & 63], h = held(); float k = float(w >> 6) / 511.; vec4 p = vec4(uCentre + position.xyz * uHalf, 1.);
  turn = mat3(h) * (1. - k) + mat3(m) * k; return mix((h * p).xyz, (m * p).xyz, k);
}
`;
/** The world outside in a direction, soft: enough for the gloss of paint and glass. */
export const OUTSIDE = 'vec3 outside(vec3 d) { float h = dot(d, uUp); return h > 0. ? mix(uHorizon, uZenith, sqrt(min(h * 1.4, 1.))) : mix(uHorizon, uGround, min(-h * 6., 1.)); }\n';
/** What a mirrored ray meets: the live picture of the cabin, seen from its middle, and the sky where that is open. cabin: how much of the cabin's light counts. */
export const MIRROR = /* glsl */ `
vec4 within(vec3 p, vec3 r, float lod) {
  p = clamp(p, vec3(-.50, -.76, -1.03), vec3(.50, .32, .43)); // what stands outside the box of the cabin looks from its wall
  vec3 t = (mix(vec3(-.52, -.78, -1.05), vec3(.52, .34, .45), step(0., r)) - p) / (r + vec3(1e-5)); return textureLod(uCabin, p + r * max(min(t.x, min(t.y, t.z)), .02) - vec3(0., -.12, -.36), lod);
}
vec3 mirror(vec3 p, vec3 r, float rough, float sky, float cabin) { vec4 c = within(p, r, max(rough * 5., 1.6)); return c.rgb * cabin + max(0., 1. - c.a) * outside(r) * uCabinTone.y * sky; }`;
/** Looking through the aircraft (through.js): what lies ahead of the front is open. Below 0; the edge runs in small cells. */
export const OPENED = 'uniform float uFront; float opened(vec3 p) { return p.z - uFront + .08 * (fract(dot(fract(floor(p * 150.) * vec3(.1031, .1030, .0973)), vec3(27.13, 43.71, 35.29))) - .5); }\n';
/** Where the lit pages stand (panes.js). */
export const PANE = `uniform int uPanes; uniform vec3 uPaneAt[${PANES}], uPaneU[${PANES}], uPaneV[${PANES}]; uniform vec4 uPaneUv[${PANES}];`;
/** The lit pages as lamps: the colour of what reaches a spot from them, each by how large it stands over it. How much gets there at all was baked. */
const PAGELIGHT = /* glsl */ `
${PANE} uniform float uPaneLod[${PANES}];
vec3 pageLight(vec3 p, vec3 n) {
  vec3 sum = vec3(0.); float all = 1e-5;
  for (int i = 0; i < uPanes; i++) {
    vec3 d = uPaneAt[i] - p; float r2 = dot(d, d) + .003; d /= sqrt(r2); float w = max(-dot(cross(uPaneU[i], uPaneV[i]), d), 0.) * (.3 + .7 * max(dot(n, d), 0.)) / r2;
    vec3 c = textureLod(uPages, uPaneUv[i].xy, uPaneLod[i]).rgb; sum += w * c * sqrt(c); all += w;
  }
  return sum / all;
}`;
const UNFOLD = 'vec3 n = vec3(aNrm.x, 1. - abs(aNrm.x) - abs(aNrm.y), aNrm.y); float t = max(-n.y, 0.); n.xz -= vec2(n.x >= 0. ? t : -t, n.z >= 0. ? t : -t);';
/** Only where a point stands and which way it looks. */
export const PLACE_VERT = HEAD + `out vec3 vPos, vNrm; flat out int vMat; void main() { mat3 turn; vPos = cabin(turn); ${UNFOLD} vNrm = turn * n; vMat = int(aAlb.a * 255. + .5); gl_Position = uViewProj * vec4(vPos, 1.); }`;
export const VERT = HEAD + /* glsl */ `
uniform vec4 uScale; // bounced sun, then the three lamp groups
uniform vec3 uPartLit[PARTS]; // caution lamps: what a part sends out by itself
uniform float uPartNew[PARTS]; // how fast a part moves this moment, 0..1
out vec3 vPos, vNrm, vAlb, vT1, vB1; out vec2 vUv, vMap, vT; out vec4 vGrp; out float vNew; flat out int vMat; flat out vec3 vLit;
void main() {
  int part = carried(); vLit = uPartLit[part & 63]; vNew = uPartNew[part & 63] * float(part >> 6) / 511.;
  mat3 turn; vPos = cabin(turn);
  ${UNFOLD}
  vNrm = turn * normalize(n); vUv = aUv; vMap = aMap; vMat = int(aAlb.a * 255. + .5); vAlb = aAlb.rgb * aAlb.rgb;
  vT = vec2(aSky.a * aSky.a, aSun.a * aSun.a * uScale.x); vT1 = aSky.rgb * 2. - 1.; vB1 = aSun.rgb * 2. - 1.;
  vGrp = vec4(aGrp.rgb * aGrp.rgb * uScale.yzw, aGrp.a);
  gl_Position = uViewProj * vec4(vPos, 1.);
}`;

/** Sunlight on a spot, 0..1, past bow, helmet and hands. The sun is half a degree wide: the farther off what stands before it, the softer its edge. */
const SUN = /* glsl */ `
uniform mat4 uShadowMat; uniform sampler2DShadow uShadow; uniform sampler2D uShadowFar; uniform float uShadowM; uniform int uOne; // uShadowM: metres a step of its depth, with the sign that means nearer to the sun
vec2 disc(int i, float n, float turn) { float a = float(i) * 2.39996 + turn; return vec2(cos(a), sin(a)) * sqrt((float(i) + .5) / n); }
float sun(vec3 p, vec3 n) {
  vec3 s = (uShadowMat * vec4(p + n * .0018, 1.)).xyz; if (any(greaterThan(abs(s - .5), vec3(.499)))) return 1.;
  // The surface itself slopes under a wide sample: its own depth goes along.
  mat3 L = transpose(mat3(uShadowMat)); vec2 slope = clamp(-vec2(dot(L[0], n), dot(L[1], n)) * dot(L[2], L[2]) / (dot(L[2], n) * dot(L[0], L[0]) + 1e-7), -3., 3.);
  float turn = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), gap = 0., got = 0.; const float reach = .0046;
  for (int i = 0; i < 12 * uOne; i++) { vec2 o = disc(i, 12., turn) * reach; float far = (textureLod(uShadowFar, s.xy + o, 0.).r - s.z - dot(slope, o)) * uShadowM; if (far > .003) { gap += far; got += 1.; } }
  float wide = got > 0. ? clamp(gap / got * .0021, .0005, reach) : .0005, a = 0.; // half the sun's width, over the 2.4 m of the picture
  for (int i = 0; i < 14 * uOne; i++) { vec2 o = disc(i, 14., turn) * wide; a += texture(uShadow, vec3(s.xy + o, s.z + dot(slope, o))); }
  return a / 14.;
}`;

const FRAG = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray; precision highp samplerCube; precision highp sampler2DShadow;
in vec3 vPos, vNrm, vAlb, vT1, vB1; in vec2 vUv, vMap, vT; in vec4 vGrp; in float vNew; flat in int vMat; flat in vec3 vLit;
uniform vec4 uMat[32], uWear[32], uPlate; uniform float uGlowKind[32]; // uPlate: middle of the mirror on the bow, one over its radius
uniform vec3 uKeyDir, uKey, uL0, uLx, uLy, uLz, uZenith, uHorizon, uGround, uUp, uEye, uFlood, uGlow, uConsole, uLamp, uCabinTone, uLegend, uDome, uDomeAt, uLip;
uniform float uKeyRun[8]; // sunlight of the last quarter second against now, newest first: it reaches the windscreen before the seat
float keyRan(float z) { float k = clamp((z - uEye.z + .9) * 4.375, 0., 6.99); int i = int(k); return mix(uKeyRun[i], uKeyRun[i + 1], k - float(i)); }
uniform sampler2D uPages, uFont; uniform sampler2DArray uDetailN, uDetailD; uniform samplerCube uCabin; uniform float uDisplay, uInk, uPagesNew;
uniform int uSeen; uniform vec4 uSeenAt[${LAMPS_SEEN}], uSeenTo[${LAMPS_SEEN}]; // lamps one can see: place and radius, way and the cosine of half their cone
#ifdef SKIN
uniform sampler2D uCol, uNrm, uOrm, uSkyMap, uLampMap;
#else
uniform sampler2D uLight;
#endif
out vec4 outColor;
${SUN}
${OUTSIDE}${MIRROR}${PAGELIGHT}
#ifdef THROUGH
uniform vec3 uFresh; ${OPENED}
#endif
/** A soft lamp under the roof of a deck. What lies under the lip of the glareshield is in its shade: the light comes down past that edge. */
vec3 dome(vec3 p, vec3 n) {
  vec3 d = uDomeAt - p; float r2 = dot(d, d); d *= inversesqrt(r2);
  float edge = p.z + (uLip.x - p.y) * d.z / max(d.y, .05), past = p.y < uLip.x ? smoothstep(uLip.y - .06, uLip.y + .10, edge) : 1.;
  return uDome * (max(.28 + .72 * dot(n, d), 0.) * past / (.36 + r2));
}
/** The two ways of a picture on the surface, cabin axes, made one long by its own scale. */
mat2x3 across(vec3 G, vec2 at) {
  vec3 px = dFdx(vPos), py = dFdy(vPos), r1 = cross(py, G), r2 = cross(G, px); vec2 ux = dFdx(at), uy = dFdy(at); vec3 T = r1 * ux.x + r2 * uy.x, B = r1 * ux.y + r2 * uy.y;
  return mat2x3(T, B) / sqrt(max(max(dot(T, T), dot(B, B)), 1e-20));
}
void main() {
#ifdef THROUGH
  float edge = opened(vPos); if (edge < 0.) discard;
#endif
  vec3 G = normalize(vNrm), N = G, V = normalize(uEye - vPos), alb = vAlb; float rough = .6, metal = 0., ink = 1., halo = 0., glow = 0., t0 = vT.x, b0 = vT.y, crease = 1., brush = 0., nap = 0., thin = 0., lit_ = 0., own = 1., hide = 0.; vec3 lamps = vGrp.rgb, alb_ = vAlb; mat2x3 grain = mat2x3(0.); bool plate = false, hull = false, page = false;
#ifdef LABELS
  vec2 texel = fwidth(vUv) * vec2(textureSize(uFont, 0)); float unit = max(texel.x, texel.y) * ${(FONT.span / FONT.cell).toFixed(5)}; // units of the font a pixel covers
  float f = texture(uFont, vUv).r; float hw = .40;
  ink = vMat < 43 ? clamp((hw - (1. - f) * ${FONT.reach.toFixed(1)}) / unit + .5, 0., 1.) * min(1., 2. * hw / unit) : clamp((f * 2. - 1.) * ${FONT.printReach.toFixed(1)} / unit + .5, 0., 1.) * min(1., 1.6 / unit);
  if (vMat == 40 && uInk > 0.) { float off = max((1. - f) * ${FONT.reach.toFixed(1)} - hw, 0.); halo = uInk * (.42 * exp(-off * 5.) + .10) * smoothstep(.62, .1, off) * (1. - ink); } // the plate is clear underneath: the light of a letter spreads in it
  if (max(ink, halo) < .01) discard;
  glow = vMat == 40 ? uInk : 0.;
#else
  vec4 m = uMat[vMat]; glow = uGlowKind[vMat]; page = glow > 2.5; hull = m.z == 9. && !page && glow + max(m.y, 0.) < .5; // a flying wing's own back outside the window, the edge of a glass: they mirror the sky and never the cabin
  float layer = min(m.z, 9.);
#ifdef SKIN
  t0 *= pow(texture(uSkyMap, vMap).r, 2.); vec4 lamp = texture(uLampMap, vMap); lamp *= lamp; lamps *= lamp.rgb; b0 *= lamp.a; thin = vGrp.a;
  if (page) {
    alb = vec3(.012); rough = m.x;
    if (vAlb.b > .5) { own = uInk; vec3 p = texture(uPages, vUv, -.5).rgb; alb = mix(p * p, alb, own); rough = mix(.62, rough, own); } // a painted dial: by day it lies in the same sun and shade as the panel round it
  }
  else {
    vec4 c = texture(uCol, vMap, -.5), o = texture(uOrm, vMap, -.5); vec2 h = texture(uNrm, vMap, -.5).xy * 2. - 1.; mat2x3 way = across(G, vMap);
    alb = alb_ = c.rgb; lit_ = c.a; crease = o.r; rough = o.g; metal = o.b; N = normalize(G * sqrt(max(1. - dot(h, h), 0.)) + way * h);
    if (layer == 3. || layer == 4. || layer == 7.) { // what is worn and padded. Its dull olive was mixed under Blender's calm picture; the game's draws colours apart and cools the shade, and it came out as mint
      float y = dot(alb, vec3(.2126, .7152, .0722)); if (layer == 3. && rough < .76) { layer = 7.; hide = 1.; alb = mix(vec3(y), alb, .5) * vec3(.62, .60, .58); rough = mix(rough, .70, .6); N = normalize(mix(G, N, .7)); } // the smooth part of a glove is leather, worn dull
      else alb = mix(vec3(y), alb, .66) * mix(vec3(.72, .645, .555), vec3(.90, .89, .87), smoothstep(.12, .45, y));
    }
    if (m.y < 0.) alb = mix(vec3(dot(alb, vec3(.2126, .7152, .0722))), alb, .70) * .86; // skin for the same reason: it came out orange
    if (m.y == 0.) { alb *= 1. - .5 * metal; rough = mix(rough, .56, metal); } // where paint is worn off, the metal is dull and dark: bright, it lay along every edge like salt
    if (m.z != 9.) { // 9: smooth. 10: skin, the last layer of the pack
      vec2 q = vUv * ${(8 / 0.1024).toFixed(4)}; float most = o.a * m.w; vec4 d = texture(uDetailD, vec3(q, layer)); grain = across(G, vUv); N = normalize(N + grain * ((texture(uDetailN, vec3(q, layer)).xy * 2. - 1.) * most));
      rough += (d.r - .5) * min(most, 1.); alb *= mix(1., d.g, clamp(most * .22, 0., .5));
      if (m.y < 0.) alb = mix(alb, vec3(.028, .016, .010), d.b * most * .5); // hairs on an arm
    }
    if (glow > .5) alb *= glow > 1.5 ? .16 : 1.;
  }
#else
  vec4 w = uWear[vMat]; rough = m.x; metal = max(m.y, 0.);
  vec3 baked = texture(uLight, vMap).rgb; t0 = pow(baked.r, 1.75); crease = baked.b; // stored as a root; a little less than its square, or low corners fall into black
  if (m.z != 9.) { // 9: smooth. 10: skin, the last layer of the pack
    vec2 q = vUv * ${(8 / 0.1024).toFixed(4)}; vec4 d = texture(uDetailD, vec3(q, layer)), big = texture(uDetailD, vec3(q * .117 + .31, 1.));
        grain = across(G, vUv); N = normalize(G + grain * ((texture(uDetailN, vec3(q, layer)).xy * 2. - 1.) * m.w));
    rough += (d.r - .5) + (big.a - .5) * .14; alb *= .93 + .14 * big.a; alb *= mix(1., d.g, clamp(m.w * .22, 0., .5));
    if (m.y < 0.) { // skin: blood shows through in patches and in the folds, hairs lie along the arm; the edge channel says how thick they stand, 1 is a nail
      float nail = step(.95, vGrp.a); alb *= mix(vec3(1.), vec3(1.08, .82, .78), smoothstep(.40, .85, d.a * .55 + big.a * .45) * .75 * (1. - nail)); alb *= mix(vec3(1.), vec3(.66, .38, .32), clamp((1. - crease) * .9, 0., 1.));
      alb = mix(alb, vec3(.028, .016, .010), d.b * vGrp.a * (1. - nail) * .85); rough = mix(rough, .24, nail);
    } else {
    // Paint goes first where an edge is sharp and hands pass: a pale rim of worn coat, then metal inside it.
    float use = vGrp.a * w.a, chip = baked.g * (.30 + 1.1 * use) + (d.a - .5) * .62 + (big.a - .5) * 1.1 - .86, rim = smoothstep(.0, .05, chip), bare = smoothstep(.10, .15, chip);
    alb = mix(alb, mix(alb, w.rgb, .45), rim); alb = mix(alb, w.rgb, bare); rough = mix(rough, .38, bare); metal = max(metal, bare * step(.2, w.r) * .7);
    float line = d.b * (.10 + .9 * use); alb = mix(alb, alb * 1.5 + .02, line); rough -= line * .18; rough -= use * .10;
    // Dust settles on what faces up, grease and dirt stay in the corners.
    float dirt = (1. - crease) * (.45 + .9 * big.a); alb *= mix(vec3(1.), vec3(.46, .42, .37), clamp(dirt, 0., 1.)); rough += dirt * .15;
    float dust = pow(max(G.y, 0.), 4.) * smoothstep(.35, .9, big.a + (d.a - .5) * .3) * (1. - use) * t0; alb = mix(alb, vec3(.20, .19, .17), dust * .10); rough += dust * .12;
    }
  } else if (page) { vec2 q = vPos.xy * 9.77; rough = .17 + .07 * smoothstep(.3, .9, texture(uDetailD, vec3(q * .7, 7.)).g * .4 + texture(uDetailD, vec3(q * .21 + .2, 1.)).a * .6); } // finger marks on the glass
  else if (glow > 1.5) alb *= .16; // a lamp that is off is dark glass: three greens only with the wheels down
#endif
  rough = clamp(rough, .10, 1.); if (metal > .5 && layer == 5.) brush = .62; if (layer == 3. || layer == 4. || layer == 7.) { nap = layer == 3. ? .5 : .32 - .22 * hide; lamps.y *= 3.; } // drawn metal, cloth, webbing, gloves: hands are held before the pages and take their light
  plate = uPlate.w > 0. && metal > .9 && distance(vPos, uPlate.xyz) < .09; if (plate) N = normalize(G + vec3((vPos.xy - uPlate.xy) * uPlate.w * vec2(1., 2.2) - vec2(0., .235), 0.)); // a little convex, and set to show the tail
#endif
  vec3 bend = vT1 * t0; bend *= 1. + .6 * dot(N - G, vT1);
  vec3 E = max(vec3(0.), t0 * uL0 + bend.x * uLx + bend.y * uLy + bend.z * uLz);
  float NL = max(dot(N, uKeyDir), 0.), lit = NL > 0. && dot(G, uKeyDir) > 0. ? sun(vPos, G) : 0., shut = mix(.45, 1., crease);
  vec3 room = textureLod(uCabin, N, 6.).rgb; room = mix(vec3(1.), (room + 1e-4) / (dot(room, vec3(.2126, .7152, .0722)) + 1e-4), .75); // light between the walls has the colour of what it touched last
  E += uKey * room * (b0 * max(0., 1. + 3. * dot(vB1, uKeyDir)) / 12.566 * uCabinTone.x * shut);
  if (hull) E *= uCabinTone.z; // out there nothing is lifted for the eye
  vec3 beam = uKey * keyRan(vPos.z), direct = beam * NL * lit;
#ifndef LABELS
  if (uMat[vMat].y < 0.) { vec3 wrap = vec3(.42, .14, .08); direct = beam * lit * max(dot(N, uKeyDir) + wrap, vec3(0.)) / (1. + wrap); } // light runs on under skin, red the farthest
  if (thin > .01) direct += alb * beam * (thin * .8 * max(-dot(G, uKeyDir), 0.) * sun(vPos + uKeyDir * .014, uKeyDir)); // and through a strap, a curtain, the web between two fingers
#endif
  if (nap > 0.) lamps.x += .52 * max(.30 + .70 * N.y, 0.); // the strip under the lip falls on the upper side of the gloves
  E += (lamps.x * uFlood + lamps.y * uGlow * pageLight(vPos, N) + lamps.z * uConsole) * shut; if (uDome.r + uDome.g > 0. && !hull) E += dome(vPos, N) * shut;
  float NV = max(dot(N, V), .02);
  vec3 col = alb * (1. - metal) * ((E + direct / 3.14159) * (1. + nap * 1.6 * pow(1. - NV, 3.))); // the nap of cloth stands bright against the light
  // gloss: the key through GGX, drawn out along the grain of brushed metal, and the surroundings where the baked sky transfer says the mirrored ray gets out
  vec3 f0 = mix(vec3(.04), alb, metal), H = normalize(uKeyDir + V), R = reflect(-V, N); float a = max(rough * rough, page ? .004 : .02), NH = max(dot(N, H), 0.);
  vec2 aa = a * vec2(1. + brush, 1. - brush), th = vec2(0.); if (brush > 0.) th = vec2(dot(normalize(grain[0]), H), dot(normalize(grain[1]), H)) / aa;
  float q = brush > 0. ? dot(th, th) + NH * NH : (1. - NH * NH) / (a * a) + NH * NH, D = 1. / (3.14159 * aa.x * aa.y * q * q), vis = .5 / (mix(2. * NL * NV, NL + NV, a) + 1e-4); vec3 F = f0 + max(vec3((1. - rough) * (1. - rough)) - f0, 0.) * pow(1. - max(dot(V, H), 0.), 5.); // rough things shade themselves against the light
  col += direct * min(D * vis, 40. * (1.05 - rough)) * F * (page ? .35 * own : 1.); // displays are coated, and dials lie under a glass of their own
  for (int i = 0; i < uSeen; i++) { // the lamps under the lip stand as small lights in whatever is smooth
    vec3 d = uSeenAt[i].xyz - vPos; float r = length(d); d /= r; vec3 h = normalize(d + V); float nh = max(dot(N, h), 0.), wide = min(a + uSeenAt[i].w / (2. * r), 1.), k = nh * nh * (wide * wide - 1.) + 1.;
    col += uFlood * f0 * (max(dot(N, d), 0.) * smoothstep(uSeenTo[i].w, uSeenTo[i].w + .12, -dot(d, uSeenTo[i].xyz)) * uSeenAt[i].w * uSeenAt[i].w * 14. / (r * r) * a * a / (3.14159 * k * k * wide * wide * 4.));
  }
  float open = clamp(t0 + 1.5 * dot(vT1 * t0, R) - .10, 0., 1.); vec3 around = mix(mirror(vPos, R, rough, clamp(open * 1.7, 0., 1.), 1.) * shut, E * .10, rough * .55);
  if (hull) around = outside(normalize(R + uUp * .45)) * .9;
  if (plate) { // behind the seat: the cabin, and where that is open the horizon with the tail against it
    vec4 c = within(vPos, R, .7); vec2 q = R.xy / max(R.z, .2); vec3 tail = uGround * .5 + uZenith * .25;
    float x = abs(q.x), fin = max(smoothstep(.007, 0., x - .022 + .035 * q.y) * smoothstep(.44, .42, q.y), smoothstep(.25, .24, x) * smoothstep(.008, .001, abs(q.y - .27 - .05 * x) - .008 + .02 * x));
    around = c.rgb + max(0., 1. - c.a) * mix(outside(R), tail, fin); f0 = vec3(.86);
  }
  vec2 ab = vec2(-1.04, 1.04) * (min((1. - rough) * (1. - rough), exp2(-9.28 * NV)) * (1. - rough) + .0425 - .0275 * rough) + vec2(-.572 * rough + 1.04, .022 * rough - .04);
  col += around * max(f0 * ab.x + ab.y, 0.) + alb_ * vLit;
#ifdef THROUGH
  col += uFresh * (.7 * exp(-edge * 110.) + .07 * exp(-edge * 12.)); // the front glows as it runs
#endif
#ifdef LABELS
  outColor = vec4((col * (1. - .7 * glow) + glow * uLegend) * ink + uLegend * halo, ink);
#else
  if (page) { vec3 p = texture(uPages, vUv, -.5).rgb, q = textureLod(uPages, vUv, 2.6).rgb * .6 + textureLod(uPages, vUv, 4.2).rgb * .4; col = col * mix(1., .35, own) + (p * p + q * q * uInk * .30) * (uDisplay * own); } // coated glass: glare never hides a page
  else if (glow > 1.5) col += alb_ * uLamp;
  else if (glow > .5) col += alb_ * uFlood * 1.3;
  col += uLegend * (lit_ * lit_ * uInk);
  outColor = vec4(col, 1. + .98 * max(vNew, page ? uPagesNew : 0.)); // above 1: how little of the last frames this pixel may keep (IMAGE, resolve.js)
#endif
}`;
/** The combiner: a coated plate. It tints what stands behind it, holds a pale sheen of the sky and shows its dust when the sun is ahead. */
const GLASS_FRAG = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2DArray;
in vec3 vPos, vNrm; in vec2 vUv; uniform vec3 uKeyDir, uKey, uZenith, uHorizon, uGround, uUp, uEye, uGlow; uniform sampler2DArray uDetailD; out vec4 outColor;
${OUTSIDE}
#ifdef THROUGH
${OPENED}
#endif
void main() {
#ifdef THROUGH
  if (opened(vPos) < 0.) discard;
#endif
  vec3 N = normalize(vNrm), V = normalize(uEye - vPos), R = reflect(-V, N); vec2 q = vUv * ${(8 / 0.1024).toFixed(4)};
  float film = texture(uDetailD, vec3(q * .23, 1.)).a, line = texture(uDetailD, vec3(q * .8, 5.)).b, edge = pow(1. - max(dot(N, V), 0.), 5.);
  vec3 sheen = outside(vec3(R.x, abs(R.y) + .25, R.z)) * vec3(.55, 1., .80) * (.008 + .10 * edge); // the coating sends green back
  float ahead = pow(max(dot(-V, uKeyDir), 0.), 6.); vec3 dust = uKey * ahead * (.0035 * smoothstep(.35, .95, film) + .030 * line);
  outColor = vec4(sheen + dust, .13 + .02 * smoothstep(.5, 1., film)); // a real combiner takes an eighth of the light
}`;
/** The cover glass of a dial, a display, a warning lamp: what it mirrors, a glint of the sun, and the dust and fingers that lie on it. */
const COVER_FRAG = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray; precision highp samplerCube; precision highp sampler2DShadow;
in vec3 vPos, vNrm, vT1; in vec2 vUv, vMap, vT; uniform vec3 uKeyDir, uKey, uL0, uZenith, uHorizon, uGround, uUp, uEye, uCabinTone; uniform sampler2D uSkyMap; uniform sampler2DArray uDetailD; uniform samplerCube uCabin; out vec4 outColor;
${SUN}
${OUTSIDE}${MIRROR}
#ifdef THROUGH
${OPENED}
#endif
void main() {
#ifdef THROUGH
  if (opened(vPos) < 0.) discard;
#endif
  vec3 N = normalize(vNrm), V = normalize(uEye - vPos), R = reflect(-V, N); vec2 q = vUv * ${(8 / 0.1024).toFixed(4)}; float NV = max(dot(N, V), .02), F = .043 + .957 * pow(1. - NV, 5.), both = 1. - (1. - F) * (1. - F);
  float t0 = vT.x * pow(texture(uSkyMap, vMap).r, 2.), open = clamp(t0 + 1.5 * dot(vT1 * t0, R) - .10, 0., 1.), film = texture(uDetailD, vec3(q * .21 + .2, 1.)).a, touch = smoothstep(.35, .9, texture(uDetailD, vec3(q * .7, 7.)).g), line = texture(uDetailD, vec3(q * .8, 5.)).b;
  float NL = max(dot(N, uKeyDir), 0.), lit = NL > 0. ? sun(vPos, N) : 0., rough = .09 + .10 * film + .08 * touch, a = rough * rough, nh = max(dot(N, normalize(uKeyDir + V)), 0.), k = nh * nh * (a * a - 1.) + 1.;
  vec3 col = mirror(vPos, R, rough * .5, clamp(open * 1.7, 0., 1.), 1.) * both + uKey * (lit * NL * min(a * a / (12.566 * k * k), 30.) * F * .5) + (uL0 * t0 + uKey * (NL * lit * .318)) * (.010 * film + .012 * touch + .020 * line);
  outColor = vec4(col, both * .8 + .02 * film + .03 * touch);
}`;
const DEPTH_VERT = HEAD + 'void main() { mat3 turn; gl_Position = uViewProj * vec4(cabin(turn), 1.); }';
const DEPTH_FRAG = 'precision highp float; out vec4 c; void main() { c = vec4(1.); }';
const FAR_FRAG = 'precision highp float; out vec4 c; void main() { c = vec4(gl_FragCoord.z); }'; // the sun's view keeps its depth twice: once to compare with, once to read how far off a thing stands
const OPEN_DEPTH_FRAG = `precision highp float; in vec3 vPos; out vec4 c; ${OPENED}void main() { if (opened(vPos) < 0.) discard; c = vec4(1.); }`;

const v3 = () => ({ value: new Vector3() });
const list = (make, n = PANES) => ({ value: Array.from({ length: n }, make) });
/** through: also the programs of an aircraft one is just beginning to look through. */
export function createInteriorMaterials(info, { font, pages, maps, detail }, through = false) {
  const v4 = (a) => Float32Array.from(a), parts = partsOf(info), second = info.v === 2;
  const shared = {
    uViewProj: { value: new Matrix4() }, uCentre: { value: new Vector3(...info.centre) }, uHalf: { value: new Vector3(...info.half) }, uPart: list(() => new Matrix4(), parts), uFront: { value: -9 },
  };
  const uniforms = {
    ...shared, uScale: { value: v4([info.sunScale, ...info.groupScale]) }, uMat: { value: v4(info.mat) }, uWear: { value: v4(info.wear) }, uGlowKind: { value: v4(info.glow) },
    uKeyDir: v3(), uKey: v3(), uKeyRun: { value: new Float32Array(8).fill(1) }, uL0: v3(), uLx: v3(), uLy: v3(), uLz: v3(), uZenith: v3(), uHorizon: v3(), uGround: v3(), uUp: v3(), uEye: v3(), uFresh: v3(), uFlood: v3(), uGlow: v3(), uConsole: v3(), uLamp: v3(), uLegend: v3(), uDome: v3(), uDomeAt: v3(), uLip: v3(),
    uPanes: { value: 0 }, uPaneAt: list(() => new Vector3()), uPaneU: list(() => new Vector3()), uPaneV: list(() => new Vector3()), uPaneUv: list(() => new Vector4()), uPaneLod: { value: new Float32Array(PANES) },
    uPartLit: list(() => new Vector3(), parts), uPartNew: { value: new Float32Array(parts) }, uPagesNew: { value: 0 }, uPlate: { value: v4([0, 0, 0, 0]) }, uCabinTone: { value: new Vector3(1, 1, 1) }, uShadowMat: { value: new Matrix4() }, uShadow: { value: null }, uShadowFar: { value: null }, uShadowM: { value: 0 }, uOne: { value: 1 }, uSeen: { value: 0 }, uSeenAt: list(() => new Vector4(), LAMPS_SEEN), uSeenTo: list(() => new Vector4(), LAMPS_SEEN), uPages: { value: pages }, uFont: { value: font }, uDisplay: { value: 1 }, uInk: { value: 0 },
    ...(second ? { uCol: { value: maps.col[0] }, uNrm: { value: maps.nrm[0] }, uOrm: { value: maps.orm[0] }, uSkyMap: { value: maps.sky[0] }, uLampMap: { value: maps.lamp[0] } } : { uLight: { value: maps.light[0] } }), uCabin: { value: null }, uDetailN: { value: detail.normal }, uDetailD: { value: detail.data },
  };
  // Letters and glass keep their colour where the solid parts of a second edition name their second bone.
  const make = (name, vertexShader, fragmentShader, { defines, solid = false, ...more }) => new RawShaderMaterial({ name, glslVersion: GLSL3, vertexShader, fragmentShader, side: FrontSide, defines: { PARTS: parts, ...(second && solid ? { SKIN: 1 } : null), ...defines }, ...more });
  // The same program draws the cabin into its own mirror, from the mirror's place and without looking into it.
  const reflected = { ...uniforms, uViewProj: { value: new Matrix4() }, uEye: v3(), uCabin: { value: null } };
  // The picture's alpha says which body a pixel belongs to (IMAGE): what is laid over it leaves that alone.
  const over = { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor };
  const LABELS = { ...over, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -8 };
  return {
    uniforms,
    open: through ? {
      solid: make('cockpit-open', VERT, FRAG, { uniforms, solid: true, defines: { THROUGH: 1 } }),
      labels: make('cockpit-open-labels', VERT, FRAG, { uniforms, defines: { THROUGH: 1, LABELS: 1 }, ...LABELS }),
      glass: make('cockpit-open-combiner', VERT, GLASS_FRAG, { uniforms, defines: { THROUGH: 1 }, ...over, side: DoubleSide }),
      cover: info.pane ? make('cockpit-open-cover', VERT, COVER_FRAG, { uniforms, defines: { THROUGH: 1 }, ...over }) : null,
      depth: make('cockpit-open-depth', PLACE_VERT, OPEN_DEPTH_FRAG, { uniforms: shared, solid: true, colorWrite: false }),
    } : null,
    mirror: make('cockpit', VERT, FRAG, { uniforms: reflected, solid: true }),
    solid: make('cockpit', VERT, FRAG, { uniforms, solid: true }),
    cover: info.pane ? make('cockpit-cover', VERT, COVER_FRAG, { uniforms, ...over }) : null,
    labels: make('cockpit-labels', VERT, FRAG, { uniforms, defines: { LABELS: 1 }, ...LABELS }),
    glass: make('cockpit-combiner', VERT, GLASS_FRAG, { uniforms, ...over, side: DoubleSide }),
    depth: make('cockpit-depth', DEPTH_VERT, DEPTH_FRAG, { uniforms: shared, solid: true, colorWrite: false }),
    shadow: make('cockpit-shadow', DEPTH_VERT, FAR_FRAG, { uniforms: { ...shared, uViewProj: { value: new Matrix4() } }, solid: true, side: DoubleSide }),
  };
}
