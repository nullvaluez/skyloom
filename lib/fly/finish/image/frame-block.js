import { HEIGHT_FIELDS, SUN_FIELDS } from '../light/sun-glsl.js';

/**
 * The one uniform block every program of the main canvas reads: `flyF`.
 * Uploaded once, bound once a frame. WebGL links every block to binding 0
 * unless told otherwise, and nothing else in the game uses uniform buffers,
 * so no program needs a set-up call.
 */
const FIELDS = {
  time: 1, // s, frame (0..1023), dt, mip bias
  dither: 1, // xy whole-pixel shift of screen patterns this frame
  res: 1, // render px, output px
  jitter: 1, // this frame's, last frame's, in render px
  eye: 1, // camera in scene coordinates, scene units a true metre
  anchor: 1, // floating origin modulo 45056 (x, z)
  bend: 1, // eye minus bend centre (x, z), bend k
  sunDir: 1, // toward the key light, true space
  sunE: 1, // its irradiance, exposure
  amb: 5, // ambient irradiance: up (w: gain of a mover), down, toward the sun, away, side
  ...SUN_FIELDS, // sunAt, sunTile, sunInfo, sunTop: the sun maps
  ...HEIGHT_FIELDS, // fieldAt, fieldUp: heights of what stands round the eye
  wet: 1, // rain, wetness, snow, wind m/s
  mist: 1, // the light round an eye inside a cloud, as irradiance on what flies there; how far it is inside, 0..1
  flags: 1, // x: share of the environment map's own diffuse light (0 where amb takes its place), y: metres a pixel at 1 m, z: what derivatives are scaled by
};

export const FRAME_GLSL = `layout(std140) uniform FlyFrame{${Object.entries(FIELDS).map(([k, n]) => `vec4 ${k}${n > 1 ? `[${n}]` : ''};`).join('')}} flyF;`;

const size = Object.values(FIELDS).reduce((a, n) => a + n * 4, 0);
const data = new Float32Array(size), sent = new Float32Array(size);
/** Views into the block by field name: frameData.time[3] is the mip bias. */
export const frameData = {};
let at = 0;
for (const [k, n] of Object.entries(FIELDS)) { frameData[k] = data.subarray(at, at + n * 4); at += n * 4; }
frameData.flags[0] = frameData.flags[2] = 1;

let ctx = null, buffer = null;
export function createFrameBlock(gl) {
  ctx = gl;
  buffer = gl.createBuffer();
  gl.bindBuffer(gl.UNIFORM_BUFFER, buffer);
  gl.bufferData(gl.UNIFORM_BUFFER, data, gl.DYNAMIC_DRAW);
  gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, buffer);
  sent.set(data);
}

/** Send what changed since the last call. Cheap enough before every render. */
export function flushFrameBlock() {
  if (!buffer) return;
  for (let i = 0; i < size; i++) {
    if (data[i] === sent[i]) continue;
    ctx.bindBufferBase(ctx.UNIFORM_BUFFER, 0, buffer);
    ctx.bufferSubData(ctx.UNIFORM_BUFFER, 0, data);
    sent.set(data);
    return;
  }
}
