import { DynamicDrawUsage, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Sphere, Uint16BufferAttribute, Vector3 } from 'three';
import { CINEMA_UNIFORMS } from '../../../cinema-frame.js';
import { shareBendUniforms } from '../../../toy-world/world-bend.js';
import { toNative } from '../../image/api.js';
import { AIR_GLSL } from '../../landmarks/air.js';
import { CARRIER } from '../deck.js';
import { PART } from './plan.js';

const PARTS = Object.keys(PART).length;
/** What everything thin or shining on the ship shares: it is drawn after the sky, so it takes the air by itself. */
export const NATIVE_HEAD = /* glsl */ `
#include <common>
#include <fly_image>
uniform mat4 uPart[${PARTS}]; uniform vec2 uBendCenter; uniform float uBendK, uRows; uniform vec4 uWeather;
vec4 shipPlace(vec3 p, float part) { vec4 w = modelMatrix * (uPart[int(part + .5)] * vec4(p, 1.)); float d = distance(w.xz, uBendCenter); w.y -= d * d * uBendK; return w; }
float shipMetres(vec4 view) { return length(view.xyz) / length(viewMatrix[1].xyz); }
${AIR_GLSL}`;
export const nativeUniforms = (u) => shareBendUniforms({ ...CINEMA_UNIFORMS, uPart: u.uPart, uLamp: u.uLamp, uWeather: u.uWeather, uRows: u.uRows });

const WIRES = CARRIER.wires.length * 2 + 1; // both halves of each, and the shank of a hook
const HALF = CARRIER.strip.width / 2 + 2.6; // m from the middle to where a wire comes out of the deck

/**
 * Rails, aerials, ladders, stays and the four wires across the deck: ribbons that face the eye. One thinner than a pixel
 * stays a pixel wide and gives way in opacity instead, so that no railing crawls.
 */
export function shipThreads({ n, each, data }, uniforms) {
  const all = n + WIRES, a = new Float32Array(all * 4), b = new Float32Array(all * 4), tint = new Uint8Array(all * 4);
  for (let i = 0; i < n; i++) {
    const o = i * each, part = Math.floor(data[o + 6] / 10), rgb = data[o + 7];
    a.set([data[o], data[o + 1], data[o + 2], part], i * 4);
    b.set([data[o + 3], data[o + 4], data[o + 5], data[o + 6] - part * 10], i * 4);
    tint.set([(rgb >> 16) & 255, (rgb >> 8) & 255, rgb & 255, 255], i * 4);
  }
  const { strip, wires } = CARRIER, s = Math.sin(strip.turn), c = Math.cos(strip.turn), on = (d, off) => [strip.x - d * s + off * c, strip.z - d * c - off * s];
  /** Wire w (0 to 3) from the deck on both sides to a point: its middle, or the hook that has caught it. */
  const lay = (w, x, y, z) => {
    for (const [k, e] of [[0, -1], [1, 1]]) {
      const i = n + w * 2 + k, [px, pz] = on(wires[w], e * HALF);
      a.set([px, 0.03, pz, 0], i * 4); b.set([x, y, z, 0.021], i * 4); tint.set([74, 72, 68, 255], i * 4);
    }
  };
  /** The shank from the tail to the hook, or away with it. */
  const hang = (from, to) => { const i = all - 1; a.set(from ? [from.x, from.y, from.z, 0] : [0, -30, 0, 0], i * 4); b.set(from ? [to.x, Math.max(0.04, to.y), to.z, 0.05] : [0, -30, 0.01, 0.05], i * 4); tint.set([196, 192, 186, 255], i * 4); };
  hang(null);
  const rest = (w) => { const [x, z] = on(wires[w], 0); lay(w, x, 0.12, z); };
  for (let w = 0; w < wires.length; w++) rest(w);
  const g = new InstancedBufferGeometry(), A = new InstancedBufferAttribute(a, 4).setUsage(DynamicDrawUsage), B = new InstancedBufferAttribute(b, 4).setUsage(DynamicDrawUsage);
  g.setAttribute('position', new Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex(new Uint16BufferAttribute([0, 1, 2, 0, 2, 3], 1));
  g.setAttribute('aA', A); g.setAttribute('aB', B); g.setAttribute('aTint', new InstancedBufferAttribute(tint, 4, true));
  g.instanceCount = all; g.boundingSphere = new Sphere(new Vector3(), 230);
  const material = new ShaderMaterial({
    name: 'ship-threads', uniforms: nativeUniforms(uniforms), transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
${NATIVE_HEAD}
uniform vec3 uLamp; attribute vec4 aA, aB, aTint; varying vec3 vLight, vAir, vCross; // place across in pixels, half width, opacity
void main() {
  vec4 wa = shipPlace(aA.xyz, aA.w), wb = shipPlace(aB.xyz, aA.w), A = viewMatrix * wa, B = viewMatrix * wb;
  const float near = -.35; // both ends stay in front of the eye
  if (A.z > near && B.z > near) { gl_Position = vec4(2., 2., 2., 1.); return; }
  if (A.z > near) A = mix(A, B, (near - A.z) / (B.z - A.z)); else if (B.z > near) B = mix(B, A, (near - B.z) / (A.z - B.z));
  vec4 P = position.x > .5 ? B : A, ca = projectionMatrix * A, cb = projectionMatrix * B, cp = position.x > .5 ? cb : ca;
  float px = 2. / (projectionMatrix[1][1] * uRows), metres = shipMetres(P), wide = aB.w / max(metres * px, 1e-6), half_ = max(wide, .55);
  vec2 aspect = vec2(projectionMatrix[1][1] / projectionMatrix[0][0], 1.), d = (cb.xy / cb.w - ca.xy / ca.w) * aspect; d = length(d) > 1e-6 ? normalize(d) : vec2(0., 1.);
  float reach = half_ + .7; gl_Position = cp; gl_Position.xy += vec2(-d.y, d.x) / aspect * position.y * reach * 2. / uRows * cp.w;
  vCross = vec3(position.y * reach, half_, min(1., wide / .55) * smoothstep(2600., 1400., metres));
  if (vCross.z < .004) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float k0 = length(viewMatrix[1].xyz); vec3 along = normalize((wb.xyz - wa.xyz) * vec3(1., k0, 1.)), eye = normalize((mix(wa.xyz, wb.xyz, position.x) - cameraPosition) * vec3(1., k0, 1.));
  vec3 paint = aTint.rgb * aTint.rgb, sky = .5 * cinemaSky(vec3(0., 1., 0.)) + .5 * cinemaSky(normalize(vec3(eye.x, .2, eye.z)));
  vec3 lit = paint * (uCinemaKeyColor * uCinemaAir.w * sqrt(max(0., 1. - pow(dot(along, uCinemaKey), 2.))) * .16 * step(0., uCinemaKey.y) + sky * .8 + uLamp * .06), through;
  lmAir(eye, metres, vAir, through); vLight = lit * through;
}`,
    fragmentShader: /* glsl */ `
varying vec3 vLight, vAir, vCross;
void main() {
  float edge = clamp(vCross.y + .5 - abs(vCross.x), 0., 1.), round = sqrt(max(0., 1. - pow(min(1., abs(vCross.x) / (vCross.y + .3)), 2.)));
  gl_FragColor = vec4(vLight * mix(1., .55 + .62 * round, smoothstep(.8, 2.5, vCross.y)) + vAir, edge * vCross.z);
}`,
  });
  const mesh = new Mesh(g, material), release = toNative(mesh);
  mesh.name = 'ship-threads'; mesh.matrixAutoUpdate = false;
  let held = 0;
  let hangs = false;
  return {
    mesh,
    /** wire: 1 to 4 while the hook at `hook` (deck axes) holds one, else 0; shank: where it hangs from, or null. */
    update(wire, hook, shank) {
      if (!wire && !held && !shank && !hangs) return;
      if (shank || hangs) hang(shank, hook);
      hangs = !!shank;
      if (held && held !== wire) rest(held - 1);
      if (wire) lay(wire - 1, hook.x, Math.max(0.05, hook.y), hook.z);
      held = wire;
      for (const at of [A, B]) { at.clearUpdateRanges(); at.addUpdateRange(n * 4, WIRES * 4); at.needsUpdate = true; }
    },
    dispose() { release(); g.dispose(); material.dispose(); },
  };
}
