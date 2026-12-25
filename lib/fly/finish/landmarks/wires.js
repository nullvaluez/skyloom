import { InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Sphere, Uint16BufferAttribute, Float32BufferAttribute, Vector3 } from 'three';
import { toNative } from '../image/api.js';
import { AIR_GLSL, NATIVE_VERTEX, nativeUniforms } from './air.js';

/**
 * Cables, hangers and stays: ribbons that face the eye, as wide as the wire is. One thinner than a pixel stays a pixel
 * wide and gives way in opacity instead, so a net of hangers neither crawls nor thickens into a white bar.
 */
export function createWires(place, read) {
  const rows = place.items.flatMap((it) => (it.mark.wires[0] ? [[it, read(place.file, it.mark, it.mark.wires.slice(1))]] : []));
  const n = rows.reduce((s, [, f]) => s + f.length / 8, 0);
  if (!n) return { update() {}, dispose() {} };
  const a = new Float32Array(n * 4), b = new Float32Array(n * 4), tint = new Uint8Array(n * 4);
  let i = 0;
  for (const [it, f] of rows) for (let r = 0; r < f.length; r += 8, i++) {
    a.set([f[r], f[r + 1], f[r + 2], it.n * 3], i * 4);
    b.set([f[r + 3], f[r + 4], f[r + 5], f[r + 6]], i * 4);
    tint.set([(f[r + 7] >> 16) & 255, (f[r + 7] >> 8) & 255, f[r + 7] & 255, 255], i * 4);
  }
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3));
  geometry.setIndex(new Uint16BufferAttribute([0, 1, 2, 0, 2, 3], 1));
  geometry.setAttribute('aA', new InstancedBufferAttribute(a, 4));
  geometry.setAttribute('aB', new InstancedBufferAttribute(b, 4));
  geometry.setAttribute('aTint', new InstancedBufferAttribute(tint, 4, true));
  geometry.instanceCount = n;
  geometry.boundingSphere = new Sphere(new Vector3(), Infinity);
  const uniforms = nativeUniforms(place);
  const material = new ShaderMaterial({
    name: 'landmark-wires', uniforms, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
${NATIVE_VERTEX}${AIR_GLSL}
attribute vec4 aA, aB; attribute vec4 aTint;
varying vec3 vLight, vAir; varying vec3 vCross; // place across in pixels, half width, opacity
void main() {
  int base = int(aA.w + .5);
  vec4 A = viewMatrix * lmPlace(aA.xyz, base), B = viewMatrix * lmPlace(aB.xyz, base);
  float near = -.6; // keep both ends in front of the eye
  if (A.z > near && B.z > near) { gl_Position = vec4(2., 2., 2., 1.); return; }
  if (A.z > near) A = mix(A, B, (near - A.z) / (B.z - A.z)); else if (B.z > near) B = mix(B, A, (near - B.z) / (A.z - B.z));
  vec4 P = position.x > .5 ? B : A, ca = projectionMatrix * A, cb = projectionMatrix * B, cp = position.x > .5 ? cb : ca;
  float px = 2. / (projectionMatrix[1][1] * flyResolutionY());
  float metres = lmMetres(P), wide = aB.w / max(metres * px, 1e-6), half_ = max(wide, .55);
  vec2 aspect = vec2(projectionMatrix[1][1] / projectionMatrix[0][0], 1.), d = (cb.xy / cb.w - ca.xy / ca.w) * aspect;
  d = length(d) > 1e-6 ? normalize(d) : vec2(0., 1.);
  float reach = half_ + .7;
  gl_Position = cp;
  gl_Position.xy += vec2(-d.y, d.x) / aspect * position.y * reach * 2. / flyResolutionY() * cp.w;
  // A main cable is the bridge's outline: it stays a line of one pixel out to a few kilometres.
  vCross = vec3(position.y * reach, half_, max(min(1., wide / .55), aB.w > .15 ? .8 * smoothstep(9000., 2500., metres) : 0.) * flyVeil(cp, metres));
  // Light on a thin round wire: the sun's share falls with its angle to the wire, the sky's comes from all round.
  vec4 wa = lmPlace(aA.xyz, base), wb = lmPlace(aB.xyz, base);
  float k0 = length(viewMatrix[1].xyz);
  vec3 along = normalize((wb.xyz - wa.xyz) * vec3(1., k0, 1.)), eye = normalize((mix(wa.xyz, wb.xyz, position.x) - cameraPosition) * vec3(1., k0, 1.));
  float sun = sqrt(max(0., 1. - pow(dot(along, uCinemaKey), 2.)));
  vec3 paint = aTint.rgb * aTint.rgb, sky = .5 * cinemaSky(vec3(0., 1., 0.)) + .5 * cinemaSky(normalize(vec3(eye.x, .2, eye.z)));
  vec3 lit = paint * (uCinemaKeyColor * uCinemaAir.w * sun * .16 + sky * .8) + paint * uLmLamp[base].rgb * .035;
  vec3 through;
  lmAir(eye, metres, vAir, through);
  vLight = lit * through;
}`.replaceAll('flyResolutionY()', 'uRows'),
    fragmentShader: /* glsl */ `
varying vec3 vLight, vAir; varying vec3 vCross;
void main() {
  float edge = clamp(vCross.y + .5 - abs(vCross.x), 0., 1.), round = sqrt(max(0., 1. - pow(min(1., abs(vCross.x) / (vCross.y + .3)), 2.)));
  gl_FragColor = vec4((vLight * mix(1., .55 + .62 * round, smoothstep(.8, 2.5, vCross.y)) + vAir), edge * vCross.z);
}`,
  });
  uniforms.uRows = { value: 1440 };
  material.vertexShader = material.vertexShader.replace('attribute vec4 aA', 'uniform float uRows;\nattribute vec4 aA');
  const mesh = new Mesh(geometry, material);
  mesh.name = `landmarks-${place.id}-wires`;
  mesh.frustumCulled = false;
  place.group.add(mesh);
  const release = toNative(mesh);
  return {
    mesh,
    update(eye, night, runtime) {
      uniforms.uNight.value = night;
      uniforms.uRows.value = runtime.nativeRows || (typeof window === 'undefined' ? 1440 : window.innerHeight * (window.devicePixelRatio || 1));
    },
    dispose() { release?.(); geometry.dispose(); material.dispose(); },
  };
}
