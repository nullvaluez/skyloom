import { Vector4 } from 'three';

/**
 * What every program reads that asks the near pages of the ground (near-canvas.js) where a road or a kerb is. A file of its own, so that whoever
 * only wants to know that, the traffic, does not load what paints them.
 */
export const ZOOMS = [22, 21, 20], NEAR = ZOOMS.length, SQUARES = 64, ACROSS = 8, NONE = -1e6, FAR = -9; // windows of 8 x 8 pages; FAR: no edge near
export const NEAR_UNIFORMS = {
  uFootPaint: { value: null }, uFootField: { value: null }, // colour and what it is made of; edges and places on the strip
  uFootAt: { value: new Vector4(0, 0, 1, 0) }, // the eye in the scene (x z), scene units a true metre, now: all places here are true metres from it
  uFootWin: { value: Array.from({ length: NEAR }, () => new Vector4()) }, // uv of the eye, uv a metre, metres a texel
  uFootRect: { value: Array.from({ length: NEAR }, () => new Vector4()) }, // middle of the window, half its width
  uFootPage: { value: Array.from({ length: (NEAR * SQUARES) / 4 }, () => new Vector4(NONE, NONE, NONE, NONE)) }, // when each page was painted, < 0: not there
};
export const NEAR_GLSL = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray uFootPaint, uFootField; uniform vec4 uFootAt, uFootWin[${NEAR}], uFootRect[${NEAR}], uFootPage[${(NEAR * SQUARES) / 4}];
/** The finest window that knows place q and rim metres round it, or -1. */
int footLevel(vec2 q, float rim) {
  for (int i = 0; i < ${NEAR}; i++) {
    vec2 e = abs(q - uFootRect[i].xy); if (max(e.x, e.y) > uFootRect[i].z - rim) continue;
    ivec2 g = ivec2(fract(uFootWin[i].xy + q * uFootWin[i].z) * ${ACROSS}.); int n = i * ${SQUARES} + g.y * ${ACROSS} + g.x; if (uFootPage[n >> 2][n & 3] >= 0.) return i;
  }
  return -1;
}
vec4 footEdges(vec2 q) { int i = footLevel(q, .2); return i < 0 ? vec4(${FAR.toFixed(1)}) : textureLod(uFootField, vec3(uFootWin[i].xy + q * uFootWin[i].z, float(i)), 0.); }
`;
