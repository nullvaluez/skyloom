import { AdditiveBlending, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Sphere, Uint16BufferAttribute, Vector3, Vector4 } from 'three';
import { toNative } from '../../image/api.js';
import { LAMP } from './plan.js';
import { NATIVE_HEAD, nativeUniforms } from './threads.js';

/**
 * The lamps one sees, and the lens: round, at least a pixel and a half wide, dimming more slowly with distance than the
 * square, as a camera exposed for the night sees them. The lens shines aft only, by day as well: its amber ball rises
 * and sinks between the green arms with the pilot's place on the slope.
 */
export function shipLamps({ n, each, data }, uniforms) {
  const at = new Float32Array(n * 4), look = new Float32Array(n * 4), tint = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const o = i * each, rgb = data[o + 6];
    at.set([data[o], data[o + 1], data[o + 2], data[o + 7]], i * 4); look.set([data[o + 3], data[o + 4], data[o + 5], (i * 0.618034) % 1], i * 4);
    tint.set([(rgb >> 16) & 255, (rgb >> 8) & 255, rgb & 255, 255], i * 4);
  }
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex(new Uint16BufferAttribute([0, 1, 2, 0, 2, 3], 1));
  g.setAttribute('aAt', new InstancedBufferAttribute(at, 4)); g.setAttribute('aLook', new InstancedBufferAttribute(look, 4)); g.setAttribute('aTint', new InstancedBufferAttribute(tint, 4, true));
  g.instanceCount = n; g.boundingSphere = new Sphere(new Vector3(), 230);
  const lens = { value: new Vector4(0, 0, 1, 0) }; // m the ball stands over the middle, 1: wave off, 1: the lens is lit
  const material = new ShaderMaterial({
    name: 'ship-lamps', uniforms: { ...nativeUniforms(uniforms), uLens: lens }, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: /* glsl */ `
${NATIVE_HEAD}
uniform vec4 uLens; attribute vec4 aAt, aLook, aTint; // look: size, power, kind, own phase
varying vec3 vGlow, vSpot;
void main() {
  int kind = int(aLook.z + .5); float night = uWeather.x, t = uWeather.z, on = night; vec3 p = aAt.xyz; bool ofLens = kind >= ${LAMP.ball};
  if (kind == ${LAMP.flash}) on *= .16 + 1.6 * smoothstep(.86, 1., 1. - abs(2. * fract(t * .9 + p.z * .0042) - 1.)); // runs forward, ahead of the pilot
  else if (kind == ${LAMP.mast}) on = max(night, .25) * (.12 + .88 * smoothstep(0., .12, sin(t * 3.14159 + aLook.w * .6)));
  else if (ofLens) {
    if (kind == ${LAMP.ball}) { p.y += uLens.x; on = (1. - uLens.y) * (uLens.x < -.72 ? step(.5, fract(t * 2.4)) : 1.); } // the lowest cells blink
    else on = kind == ${LAMP.cut} ? uLens.y * step(.5, fract(t * 1.6)) : 1. - uLens.y;
    on *= uLens.z;
  }
  vec4 world = shipPlace(p, aAt.w), view = viewMatrix * world; float k0 = length(viewMatrix[1].xyz);
  vec3 ray = normalize((world.xyz - cameraPosition) * vec3(1., k0, 1.));
  if (ofLens) { vec3 aft = normalize(mat3(modelMatrix) * vec3(0., 0., 1.) * vec3(1., k0, 1.)); on *= smoothstep(.55, .88, dot(-ray, aft)); }
  if (on < .004 || view.z > -.3) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float metres = shipMetres(view), px = 2. / (projectionMatrix[1][1] * uRows), wide = aLook.x / max(metres * px, 1e-6), core = max(wide, ofLens ? 1.5 : .8), glow = min(core * 3.2 + 1., core + 40.);
  gl_Position = projectionMatrix * view; gl_Position.xy += position.xy * glow * 2. / uRows * vec2(projectionMatrix[0][0] / projectionMatrix[1][1], 1.) * gl_Position.w;
  vSpot = vec3(position.xy * glow, core);
  vec3 light, through; lmAir(ray, metres, light, through);
  float dims = pow(min(1., wide / .8), 1.15);
  // The red one at the masthead is what one finds the ship by. The lens is for the last mile: further off its arms fall into one pixel.
  vGlow = aTint.rgb * aTint.rgb * through * aLook.y * on * 9. * (ofLens ? mix(2.2, 1., night) * max(.12, pow(min(1., wide / 1.5), .8)) : kind == ${LAMP.mast} ? max(dims, .45) : dims);
}`,
    fragmentShader: /* glsl */ `
varying vec3 vGlow, vSpot;
void main() {
  float r = length(vSpot.xy), core = clamp(vSpot.z + .5 - r, 0., 1.), rim = exp(-pow(r / (vSpot.z * 1.35 + .5), 2.) * 1.3) * .16;
  gl_FragColor = vec4(vGlow * (core + rim), 1.);
}`,
  });
  const mesh = new Mesh(g, material), release = toNative(mesh);
  mesh.name = 'ship-lamps'; mesh.matrixAutoUpdate = false;
  return { mesh, lens: lens.value, dispose() { release(); g.dispose(); material.dispose(); } };
}
