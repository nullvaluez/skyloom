import { AdditiveBlending, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Sphere, Uint16BufferAttribute, Vector3 } from 'three';
import { toNative } from '../image/api.js';
import { AIR_GLSL, NATIVE_VERTEX, nativeUniforms } from './air.js';
import { SHOW_FRAGMENT, SHOW_VERTEX } from './shows.js';

/**
 * Lamps one sees: necklaces, street lamps, beacons, sparkle. Round, at least a pixel and a half wide; further away
 * they dim more slowly than the square of the distance, as a camera exposed for the night sees them.
 * kind 0 steady, 1 red beacon, 2 white flash, 3 sparkle (only while `uSparkle` is on), 4 steady in the colour of the
 * landmark's accent group (night.js), its own where that is dark, 5 steady while the accent group is lit, 8 the lamp of
 * two searchlights, which flashes when one of them meets the eye. 6, 7 and 9 to 12 move or show pictures (shows.js).
 */
export function createLights(place, read) {
  const rows = place.items.flatMap((it) => (it.mark.points[0] ? [[it, read(place.file, it.mark, it.mark.points.slice(1))]] : []));
  const n = rows.reduce((s, [, f]) => s + f.length / 8, 0);
  if (!n) return { update() {}, dispose() {} };
  const at = new Float32Array(n * 4), look = new Float32Array(n * 4), tint = new Uint8Array(n * 4);
  let i = 0;
  for (const [it, f] of rows) for (let r = 0; r < f.length; r += 8, i++) {
    at.set([f[r], f[r + 1], f[r + 2], it.n * 3], i * 4);
    look.set([f[r + 3], f[r + 4], f[r + 5], (i * 0.618034) % 1], i * 4);
    tint.set([(f[r + 7] >> 16) & 255, (f[r + 7] >> 8) & 255, f[r + 7] & 255, 255], i * 4);
  }
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geometry.setIndex(new Uint16BufferAttribute([0, 1, 2, 0, 2, 3], 1));
  geometry.setAttribute('aAt', new InstancedBufferAttribute(at, 4));
  geometry.setAttribute('aLook', new InstancedBufferAttribute(look, 4));
  geometry.setAttribute('aTint', new InstancedBufferAttribute(tint, 4, true));
  geometry.instanceCount = n;
  geometry.boundingSphere = new Sphere(new Vector3(), Infinity);
  const uniforms = { ...nativeUniforms(place), uRows: { value: 1440 }, uSparkle: { value: 0 }, uMonth: { value: 1 } };
  const material = new ShaderMaterial({
    name: 'landmark-lamps', uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: /* glsl */ `
${NATIVE_VERTEX}${AIR_GLSL}
uniform float uRows, uSparkle;
attribute vec4 aAt, aLook, aTint; // look: size, power, kind, own phase
varying vec3 vGlow; varying vec3 vSpot;
${SHOW_VERTEX}
void main() {
  int base = int(aAt.w + .5);
  float kind = floor(aLook.z + .5), on = uNight;
  if (kind > .5 && kind < 1.5) on = mix(.25, 1., uNight) * (.12 + .88 * smoothstep(.0, .12, sin(uTime * 3.14159 + aLook.w * .6) ));
  else if (kind > 1.5 && kind < 2.5) on = mix(.5, 1., uNight) * step(.96, fract(uTime * .75 + aLook.w));
  else if (kind > 4.5 && kind < 5.5) on *= step(.001, dot(uLmLamp[base + 2].rgb, vec3(1.)));
  else if (kind > 2.5 && kind < 3.5) on = uSparkle * uNight * step(.90, fract(sin(floor(uTime * 9. + aLook.w * 17.) * 12.9898 + aLook.w * 78.233) * 43758.5453));
  vec4 world = lmPlace(aAt.xyz, base), view = viewMatrix * world;
  on *= uLmLamp[base + 1].w;
  float px = 2. / (projectionMatrix[1][1] * uRows);
  if (kind > 5.5 && (kind < 7.5 || kind > 8.5)) { show(kind, world, base, on, px); return; }
  vKind = 0.;
  if (kind > 7.5) on *= .2 + 7. * pow(abs(dot(vec2(cos(uTime * .42), sin(uTime * .42)), normalize(cameraPosition.xz - world.xz))), 220.);
  if (on < .004 || view.z > -.5) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec3 light, through; float metres = lmMetres(view), wide = aLook.x / max(metres * px, 1e-6), core = max(wide, .8);
  float glow = core * 3.2 + 1.; // the soft rim, in pixels
  gl_Position = projectionMatrix * view;
  gl_Position.xy += position.xy * glow * 2. / uRows * vec2(projectionMatrix[0][0] / projectionMatrix[1][1], 1.) * gl_Position.w;
  vSpot = vec3(position.xy * glow, core);
  lmAir(normalize((world.xyz - cameraPosition) * vec3(1., length(viewMatrix[1].xyz), 1.)), metres, light, through);
  vec3 tint = aTint.rgb * aTint.rgb, accent = uLmLamp[base + 2].rgb;
  if (kind > 3.5 && kind < 4.5 && dot(accent, vec3(1.)) > 0.) tint = accent;
  vGlow = tint * through * flyVeil(projectionMatrix * view, metres) * aLook.y * on * 9. * pow(min(1., wide / .8), 1.15);
}`,
    fragmentShader: /* glsl */ `
varying vec3 vGlow; varying vec3 vSpot;
${SHOW_FRAGMENT}
void main() {
  if (vKind > .5) { gl_FragColor = shown(); return; }
  float r = length(vSpot.xy), core = clamp(vSpot.z + .5 - r, 0., 1.), rim = exp(-pow(r / (vSpot.z * 1.35 + .5), 2.) * 1.3) * .16;
  gl_FragColor = vec4(vGlow * (core + rim), 1.);
}`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = `landmarks-${place.id}-lamps`;
  mesh.frustumCulled = false;
  place.group.add(mesh);
  const release = toNative(mesh);
  return {
    mesh,
    update(eye, night, clock, runtime) {
      uniforms.uNight.value = night;
      uniforms.uTime.value = clock.seconds % 3600;
      uniforms.uSparkle.value = clock.sparkle; uniforms.uMonth.value = clock.month;
      uniforms.uRows.value = runtime.nativeRows || (typeof window === 'undefined' ? 1440 : window.innerHeight * (window.devicePixelRatio || 1));
    },
    dispose() { release?.(); geometry.dispose(); material.dispose(); },
  };
}
