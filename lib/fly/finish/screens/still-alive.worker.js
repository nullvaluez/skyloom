import { crept, moved } from './still-way.js';

/** Draws the photograph as the eye goes forward (still-way.js). In a worker, for while it is on the screen the page itself has its hands full with the world. */
const VERT = '#version 300 es\nout vec2 p;void main(){p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0.,1.);}';
const FRAG = `#version 300 es
precision highp float;in vec2 p;out vec4 o;
uniform sampler2D uLand,uFar,uCraft;uniform vec4 uCut;uniform vec3 uMove;uniform mat3 uTurn;uniform vec3 uLens; // tangent of half the lens, how wide the screen and the photograph are to their height
uniform float uNear;
vec2 onto(vec2 q){return vec2(q.x*uLens.y/uLens.z*.5+.5,.5-q.y*.5);}
void main(){
  vec3 u=uTurn*vec3(p.x*uLens.y*uLens.x,p.y*uLens.x,-1.);vec2 q=u.xy/(-u.z*uLens.x);
  // Where on the photograph lies what one sees here now? Its distance is known there, so: guess, look, guess better.
  for(int i=0;i<7;i++){float iz=textureLod(uFar,vec2(q.x/uLens.z*.5+.5,.5-q.y*.5),0.).r;iz*=iz*uNear;float k=(1.+uMove.z*iz)/(-u.z);q=(u.xy*k+uMove.xy*iz)/uLens.x;}
  vec3 c=textureLod(uLand,vec2(q.x/uLens.z*.5+.5,.5-q.y*.5),0.).rgb;
  vec2 a=(onto(p)-uCut.xy)/uCut.zw;if(uCut.z>0.&&all(greaterThanEqual(a,vec2(0.)))&&all(lessThanEqual(a,vec2(1.)))){vec4 f=textureLod(uCraft,a,0.);c=c*(1.-f.a)+f.rgb;}
  o=vec4(c,1.);
}`;
let gl = null, own = null, began = 0, held = false, size = [1, 1];

const picture = async (url, more) => { const r = await fetch(url, { priority: 'low' }); if (!r.ok) throw new Error(`${url} ${r.status}`); return createImageBitmap(await r.blob(), more); };
function texture(unit, image, format) {
  const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, format, format, gl.UNSIGNED_BYTE, image);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
}
async function begin({ canvas, land, far, craft, cut, shot, near, aspect }) {
  const [a, b, c] = await Promise.all([picture(land), picture(far), craft ? picture(craft, { premultiplyAlpha: 'premultiply' }) : null]);
  gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' }); if (!gl) throw new Error('no webgl2');
  const p = gl.createProgram(); for (const [kind, text] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) { const s = gl.createShader(kind); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s); }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); gl.useProgram(p); gl.bindVertexArray(gl.createVertexArray());
  texture(0, a, gl.RGB); texture(1, b, gl.RGB); if (c) texture(2, c, gl.RGBA); // its colours come multiplied by how much of it there is
  own = { canvas, shot, aspect, u: Object.fromEntries(['uLand', 'uFar', 'uCraft', 'uCut', 'uMove', 'uTurn', 'uLens', 'uNear'].map((n) => [n, gl.getUniformLocation(p, n)])) };
  gl.uniform1i(own.u.uLand, 0); gl.uniform1i(own.u.uFar, 1); gl.uniform1i(own.u.uCraft, 2); gl.uniform4fv(own.u.uCut, c ? cut : [0, 0, 0, 0]); gl.uniform1f(own.u.uNear, near);
  draw(0); // the photograph itself: whoever lies under it sees no change when it comes
  began = performance.now(); postMessage({ began: performance.timeOrigin + began }); requestAnimationFrame(tick);
}
const out = { move: new Float32Array(3), turn: new Float32Array(9) };
function draw(s) {
  const { canvas, u, shot, aspect } = own; if (canvas.width !== size[0] || canvas.height !== size[1]) { canvas.width = size[0]; canvas.height = size[1]; }
  gl.viewport(0, 0, canvas.width, canvas.height); moved(shot, s, out); gl.uniform3fv(u.uMove, out.move); gl.uniformMatrix3fv(u.uTurn, false, out.turn); gl.uniform3f(u.uLens, Math.tan((shot.fov * Math.PI) / 360), canvas.width / canvas.height, aspect);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}
function tick() { if (held) return; draw(crept((performance.now() - began) / 1000)); requestAnimationFrame(tick); }
onmessage = ({ data }) => {
  if (data.size) size = data.size;
  if (data.canvas) begin(data).catch((error) => postMessage({ error: String(error?.message ?? error) }));
  if (data.stop) { held = true; close(); }
};
