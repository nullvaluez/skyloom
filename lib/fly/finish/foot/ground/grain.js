import { KERB, TURF } from './lift.js';

const f = (v) => v.toFixed(4);
/**
 * What the sheet at one's feet is grained with, in a file of its own: whoever stands in its lawn has to meet the very blades it draws (kit/body-glsl.js) and needs nothing else of it.
 */
/** What grain there is, in the order of the pack, and the metres of a picture of it. */
export const STUFF = { asphalt: 0, concrete: 1, turf: 2 }, STUFF_SPAN = [1.28, 2, 1.2], PHASE = 1536; // PHASE: metres after which every picture and the noise begin again

/** Noise and grain, for the sheet and for what grows out of it. w: q + uFootPhase, a place of the world. */
export const FOOT_NOISE = /* glsl */ `
uniform vec2 uFootPhase;
float footHash(vec2 c) { uvec2 u = uvec2(ivec2(c)) * uvec2(0x9E3779B1u, 0x85EBCA77u); uint h = u.x ^ u.y; h ^= h >> 15; h *= 0x2C1B3C6Du; h ^= h >> 12; h *= 0x297A2D39u; return float((h ^ (h >> 15)) & 65535u) / 65535.; }
float footNoise(vec2 p) { vec2 i = floor(p), t = p - i; t = t * t * (3. - 2. * t); return mix(mix(footHash(i), footHash(i + vec2(1., 0.)), t.x), mix(footHash(i + vec2(0., 1.)), footHash(i + 1.), t.x), t.y); }
`;
/** A picture of a stuff lies twice, once turned; which of the two is seen at w. */
export const TURN = 'mat2(.8, .6, -.6, .8)', MIXED = 'smoothstep(.40, .60, footNoise(w * .83 + 3.) * .7 + footNoise(w * 2.3 + 7.) * .3)';
/** The shape of the ground, for the sheet and for the feet of what stands on it. */
export const SHAPE_GLSL = /* glsl */ `
float footPaved = -9., footCross = 0., footKerbed = 0.; // metres into what is paved beside the road; how far a drive has lowered the kerb; is there a kerb
/** How far the ground lies under the level of walks and drives at a place with these edges (near-canvas.js). */
float footLow(vec4 e) {
  float r = e.r, back = smoothstep(0., 1.25, -r), wide = e.b + .85 * (1. - back); // a drive opens like a trumpet where it goes down to the street
  footKerbed = r > -2.2 ? step(.1, e.a - r) : 0.; footCross = footKerbed * smoothstep(-.62, .02, wide); footPaved = max(e.g, footKerbed > .5 && r > -1.25 ? wide : -9.);
  float pan = ${f(KERB)} - .018 * smoothstep(.03, .45, r), foot = smoothstep(-.030, .018, r), kerb = mix(.009 * smoothstep(-.095, -.030, r), pan, foot);
  float ramp = mix((${f(KERB)} - .024) * (1. - back), pan, smoothstep(-.012, .012, r));
  return mix(${f(KERB)} * smoothstep(-.75, .10, r), mix(kerb, ramp, footCross), footKerbed);
}
/** Metres into the grass: below 0 on stone and road. */
float footGreen(vec4 e) { return -max(footPaved, footKerbed > .5 ? e.r + .155 : e.r); }
`;
/** m the blades of the lawn stand high at w, well inside it: what footProbe() in sheet-shader.js meets there. lod: halvings of the picture. */
export const LAWN_GLSL = /* glsl */ `
precision highp sampler2DArray; uniform sampler2DArray uFootTone; uniform vec4 uFootStuff[3];
float footLawn(vec2 w, float lod) { vec2 t = w * uFootStuff[${STUFF.turf}].x; return ${f(TURF)} * mix(textureLod(uFootTone, vec3(t, ${STUFF.turf}.), lod).a, textureLod(uFootTone, vec3(${TURN} * t + .37, ${STUFF.turf}.), lod).a, ${MIXED}); }
`;
