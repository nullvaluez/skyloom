/**
 * The other half of shader-keeper.js: a tiny context of its own that links the
 * programs it is sent and, when told, asks whether they linked. It must never
 * enable KHR_parallel_shader_compile: that query is what loses them.
 */
import '../finish/pace/give-back.js';
let gl = null;
const linking = new Map();

function link({ id, vertex, fragment, extensions }) {
  gl ??= new OffscreenCanvas(1, 1).getContext('webgl2');
  if (!gl) return;
  for (const name of extensions) gl.getExtension(name);
  const program = gl.createProgram();
  for (const [kind, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, text); gl.compileShader(shader); gl.attachShader(program, shader); gl.deleteShader(shader);
  }
  // As three does (WebGLProgram): the slot is part of what the cache compares.
  gl.bindAttribLocation(program, 0, 'position');
  gl.linkProgram(program); gl.flush();
  linking.set(id, program);
}

onmessage = ({ data }) => {
  if (data.vertex) { link(data); return; }
  const program = linking.get(data.collect), t0 = performance.now();
  const ok = !!program && gl.getProgramParameter(program, gl.LINK_STATUS);
  if (program) gl.deleteProgram(program);
  linking.delete(data.collect);
  postMessage({ id: data.collect, ok, ms: performance.now() - t0 });
};
