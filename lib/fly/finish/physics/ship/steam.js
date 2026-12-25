import { Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Sphere, Uint16BufferAttribute, Vector2, Vector3, Vector4 } from 'three';
import { toNative } from '../../image/api.js';
import { CARRIER } from '../deck.js';
import { NATIVE_HEAD, nativeUniforms } from './threads.js';

const PUFFS = 96;
const LIFE = 2.4; // s

/** Steam out of the slots of the catapults: a wisp while they wait, a white wall behind the shuttle, torn aft by the wind over the deck. */
export function shipSteam(uniforms) {
  const at = new Float32Array(PUFFS * 4), [one, two] = CARRIER.cats;
  for (let i = 0; i < PUFFS; i++) { const r = (n) => { const v = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453; return v - Math.floor(v); }; at.set([i % 2, ((i >> 1) + r(1)) / (PUFFS / 2), r(2), r(3)], i * 4); }
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex(new Uint16BufferAttribute([0, 1, 2, 0, 2, 3], 1));
  g.setAttribute('aPuff', new InstancedBufferAttribute(at, 4)); g.instanceCount = PUFFS; g.boundingSphere = new Sphere(new Vector3(), 230);
  const own = { uSteam: { value: new Vector4() }, uAir: { value: new Vector2() }, uGrit: uniforms.uGrit }; // how much and how far along the slot, each catapult; the wind over the deck, m/s to starboard and aft
  const material = new ShaderMaterial({
    name: 'ship-steam', uniforms: { ...nativeUniforms(uniforms), ...own }, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
${NATIVE_HEAD}
uniform vec4 uSteam; uniform vec2 uAir; uniform vec3 uLamp; attribute vec4 aPuff; varying vec4 vSteam; varying vec3 vLight; // place in the puff, seed, opacity
void main() {
  bool first = aPuff.x < .5; vec2 much = first ? uSteam.xy : uSteam.zw; float k = fract(uWeather.z / ${LIFE.toFixed(1)} + aPuff.z), age = k * ${LIFE.toFixed(1)}, along = aPuff.y * ${one.length.toFixed(1)};
  float a = much.x * smoothstep(0., .08, k) * pow(1. - k, 1.4) * step(along, much.y + 3.) * (.6 + .4 * aPuff.w);
  vec2 slot = first ? vec2(${one.x.toFixed(2)}, ${one.z.toFixed(2)}) - along * vec2(${Math.sin(one.turn).toFixed(5)}, ${Math.cos(one.turn).toFixed(5)}) : vec2(${two.x.toFixed(2)}, ${two.z.toFixed(2)}) - along * vec2(${Math.sin(two.turn).toFixed(5)}, ${Math.cos(two.turn).toFixed(5)});
  float size = (.5 + 1.5 * age) * (.8 + .5 * aPuff.w); vec2 drift = uAir * (age - .35 * (1. - exp(-age / .35))) * .8;
  vec4 w = shipPlace(vec3(slot.x + drift.x + (aPuff.w - .5) * .6 * age, size * .55 + .55 * age, slot.y + drift.y), 0.), v = viewMatrix * w; float metres = shipMetres(v), k0 = length(viewMatrix[1].xyz);
  a *= smoothstep(.8, 4., metres); if (a < .004) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float turn = 6.28 * aPuff.w + .5 * age; vec2 q = position.xy; vSteam = vec4(q, aPuff.w * 17. + aPuff.y, a); q = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * q; q.y *= .75;
  v.xy += q * size * k0; gl_Position = projectionMatrix * v;
  vec3 ray = normalize((w.xyz - cameraPosition) * vec3(1., k0, 1.)); float toward = max(0., dot(ray, uCinemaKey));
  vLight = uCinemaKeyColor * uCinemaAir.w * step(0., uCinemaKey.y) * (.10 + .30 * pow(toward, 5.)) + .55 * cinemaSky(vec3(0., 1., 0.)) + .35 * cinemaSky(normalize(vec3(ray.x, .15, ray.z))) + uLamp * .10;
}`,
    fragmentShader: /* glsl */ `
uniform sampler2D uGrit; varying vec4 vSteam; varying vec3 vLight;
void main() {
  float r = dot(vSteam.xy, vSteam.xy), torn = texture2D(uGrit, vSteam.xy * .16 + vSteam.zz * vec2(.37, .71)).r, a = smoothstep(1., .1, r + 1.1 * (torn - .45)) * smoothstep(1., .55, r) * vSteam.w; // nothing left where the square ends
  if (a < .003) discard;
  gl_FragColor = vec4(vLight * (.85 + .3 * torn), a * .62);
}`,
  });
  const mesh = new Mesh(g, material), release = toNative(mesh);
  mesh.name = 'ship-steam'; mesh.matrixAutoUpdate = false; mesh.visible = false;
  const much = [0, 0], front = [95, 95];
  return {
    mesh,
    /** shuttles: m along each slot; firing: which catapult is at it (-1 none); air: wind over the deck [starboard, aft]; near: is anybody close enough to see it. */
    update(dt, shuttles, firing, air, near) {
      for (const i of [0, 1]) {
        const shot = shuttles[i] > 0.5 && firing === i;
        much[i] = shot ? Math.min(1, much[i] + dt * 5) : Math.max(0.09, much[i] - dt / 7);
        front[i] = shot ? shuttles[i] : 95;
      }
      own.uSteam.value.set(much[0], front[0], much[1], front[1]); own.uAir.value.set(...air); mesh.visible = near;
    },
    dispose() { release(); g.dispose(); material.dispose(); },
  };
}
