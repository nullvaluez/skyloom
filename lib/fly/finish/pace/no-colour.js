/**
 * A shadow map has no colour.
 *
 * On Windows a program is compiled for the colours its text writes. One that
 * writes some is compiled a second time at its first draw into a target that
 * takes none, on the main thread of the graphics process, and everything waits
 * (one-target.js). So whatever casts shadows writes no colour here: its text
 * then fits the map as it was linked.
 */
const CASTER = '#define SHADER_TYPE MeshDepthMaterial\n';
const WRITES = /\bgl_FragColor = (?:vec4\( vec3\( 1\.0 - fragCoordZ \), opacity \)|packDepthToRGBA\( fragCoordZ \)|vec4\( packDepthTo\w+\( fragCoordZ \)[^;]*\));/g;

export const withoutColour = (text) => (text.includes(CASTER) ? text.replace(WRITES, '') : text);

export function installNoColour(renderer) {
  const gl = renderer.getContext(), source = gl.shaderSource.bind(gl);
  gl.shaderSource = (shader, text) => source(shader, withoutColour(text));
}
