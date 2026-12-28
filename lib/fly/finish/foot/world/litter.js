import { DoubleSide, Float32BufferAttribute, InstancedBufferGeometry, Mesh, MeshStandardMaterial, Vector4 } from 'three';
import { getTrueScaleK } from '../../../true-scale.js';
import { asPicture, linked } from '../../pace/when-linked.js';
import { clamp, lag, mix, smooth } from '../calc.js';
import { leafy } from './heard.js';

/**
 * Last autumn's leaves round one's feet: they lie till a gust takes them, hop and turn along the ground for some metres, and lie again. The gust is
 * the one that is heard and that bends the twigs (wind.js). In a circle of a dozen metres; one draw.
 */
const MOST = 96, ROUND = 13, ASKS = 6; // leaves; m; how many may ask for the ground under them in a picture: those first that come to rest, a leaf in the air knows it well enough
/** How many lie about here, 0..1: under and after the trees that lose them, most in November, a rest till April; none under snow or where nobody planted a tree. */
export const littered = ({ lat, date, wood, town, dense, trees, snow, roof }) => { if (Math.abs(lat) < 27 || Math.abs(lat) > 63) return 0; const d = (date + (lat < 0 ? 182.5 : 0)) % 365.25, year = Math.max(smooth(285, 318, d) * (d > 285 ? 1 : 0), d < 130 ? mix(0.75, 0, smooth(20, 125, d)) : 0, 0.04); return clamp(year * Math.max(wood, 0.75 * town * (1 - dense), trees) * (1 - 0.95 * snow) * (1 - roof) * (1 - 0.55 * leafy(date, lat)), 0, 1); };

export function createLitter({ gl, runtime, scene, foot, dice = Math.random }) {
  const data = Array.from({ length: MOST * 2 }, () => new Vector4()), uniforms = { uLeaf: { value: data }, uLeafMetre: { value: 1 } }, material = new MeshStandardMaterial({ roughness: 0.9, metalness: 0, side: DoubleSide }), list = []; let mesh = null, ready = false, turn = 0, much = 0;
  material.name = 'foot-litter'; material.defines.FLY_MOVES = '';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n#include <fly_image>\nuniform vec4 uLeaf[${MOST * 2}]; uniform float uLeafMetre; varying vec3 vLeaf; vec3 leafTurn(vec3 v, float a, float b) { float s = sin(b), c = cos(b); v = vec3(v.x, c * v.y - s * v.z, s * v.y + c * v.z); s = sin(a); c = cos(a); return vec3(c * v.x - s * v.z, v.y, s * v.x + c * v.z); }`)
      .replace('#include <beginnormal_vertex>', `vec4 l0 = uLeaf[gl_InstanceID * 2], l1 = uLeaf[gl_InstanceID * 2 + 1]; float curl = .25 + .5 * fract(l1.w * 7.3); vec3 q = vec3(position.x, curl * (position.x * position.x * .55 + position.z * position.z * .3), position.z), objectNormal = leafTurn(normalize(vec3(-curl * 1.1 * position.x, 1., -curl * .6 * position.z)), l0.w, l1.x);`)
      .replace('#include <begin_vertex>', 'vec3 transformed = l1.z > 0. ? l0.xyz + leafTurn(q * l1.y, l0.w, l1.x) * vec3(uLeafMetre, 1., uLeafMetre) : vec3(0., -1e6, 0.); vLeaf = vec3(position.xz, l1.w);').replace('#include <project_vertex>', '#include <project_vertex>\nflyMoved(vec3(0.));');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\n#include <fly_image>\nvarying vec3 vLeaf;')
      // An oak's lobes or a maple's points, by lot.
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n{ float a = atan(vLeaf.x, vLeaf.y), oak = step(.5, fract(vLeaf.z * 3.7)), r = length(vLeaf.xy * vec2(mix(1.05, 1.55, oak), 1.)); flyAlphaClip(mix(.62 + .34 * abs(cos(a * 2.5)), .80 + .16 * cos(vLeaf.y * 17.), oak) - r + .5, .5); }')
      .replace('#include <color_fragment>', '#include <color_fragment>\n{ float k = fract(vLeaf.z * 11.7); vec3 c = k < .45 ? vec3(.155, .082, .038) : k < .75 ? vec3(.245, .150, .070) : k < .9 ? vec3(.095, .052, .028) : vec3(.33, .19, .055); float rib = smoothstep(.05, .0, abs(vLeaf.x)) + .5 * smoothstep(.06, .0, abs(fract((vLeaf.y + abs(vLeaf.x)) * 3.5) - .5) * .4); diffuseColor.rgb = c * (.82 + .3 * rib); }');
  };
  material.customProgramCacheKey = () => 'foot-litter-1';
  /** True when they can be drawn. */
  function made(camera) {
    if (!mesh) { const g = new InstancedBufferGeometry(), v = [], N = 4; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const p = (a, b) => [(a / N) * 2 - 1, 0, (b / N) * 2 - 1]; v.push(...p(i, j), ...p(i, j + 1), ...p(i + 1, j + 1), ...p(i, j), ...p(i + 1, j + 1), ...p(i + 1, j)); } g.setAttribute('position', new Float32BufferAttribute(v, 3)); g.setAttribute('normal', new Float32BufferAttribute(v.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.instanceCount = MOST; mesh = new Mesh(g, material); Object.assign(mesh, { name: 'foot-litter-life', frustumCulled: false, matrixAutoUpdate: false, visible: false, receiveShadow: true }); scene.add(mesh); }
    return (ready ||= linked(gl, mesh, camera, asPicture(), scene));
  }
  const rest = () => { list.length = 0; if (mesh) mesh.visible = false; };
  return {
    rest, ahead: [made],
    /** lands: his feet touch now: those round them run away. */
    update({ camera, place, wind, down, dt, lands = false }) {
      much = place.known ? lag(much, littered(place), 1, dt) : 0; if (!(down > 0.3) || much < 0.03) { if (list.length) rest(); return; }
      if (!made(camera)) return; const k = foot.k ?? 1, anchor = runtime.origin?.anchor; if (!anchor) return; uniforms.uLeafMetre.value = getTrueScaleK();
      const want = Math.round(MOST * much); while (list.length < want) { const a = 2 * Math.PI * dice(), d = ROUND * Math.sqrt(dice()); list.push({ x: foot.pos.x + Math.sin(a) * d * k, z: foot.pos.z - Math.cos(a) * d * k, y: null, yaw: 6.3 * dice(), roll: 0, size: 0.028 + 0.030 * dice(), dice: dice(), light: 0.42 + 0.5 * dice(), v: 0, hop: 0, there: 0 }); }
      let asks = ASKS; for (let i = 0; i < MOST; i++) {
        const l = list[(i + turn) % MOST], o = ((i + turn) % MOST) * 2; if (!l) { data[o + 1].z = 0; continue; }
        const dx = (l.x - foot.pos.x) / k, dz = (l.z - foot.pos.z) / k, far = Math.hypot(dx, dz); if (far > ROUND + 1.5) { // it has been left behind: one ahead takes its place
          l.x -= dx * 1.9 * k; l.z -= dz * 1.9 * k; l.y = null; l.there = 0; }
        const takes = wind.gust > l.light && wind.speed > 2.2 ? 0.55 * wind.speed : 0; if (lands && far < 4.2) { l.push = (4.2 - far) * (0.5 + 0.6 * l.dice); l.px = dx / Math.max(far, 0.2); l.pz = dz / Math.max(far, 0.2); l.moved = 9; } if (l.push > 0.05) { l.push = lag(l.push, 0, 2.4, dt); l.x += l.px * l.push * dt * k; l.z += l.pz * l.push * dt * k; l.hop += l.push * dt * 3; l.roll += l.push * dt * 9; l.yaw += l.push * dt * (l.dice - 0.5) * 9; l.moved = (l.moved ?? 0) + l.push * dt; }
        l.v = lag(l.v, takes, takes ? 1.6 : 2.6, dt); if (l.v > 0.05) { const w = Math.sin(l.dice * 40 + 3 * l.hop) * 0.35; l.x += (wind.dir.x + wind.dir.z * w) * l.v * dt * k; l.z += (wind.dir.z - wind.dir.x * w) * l.v * dt * k; l.hop += l.v * dt * (2.2 + 2 * l.dice); l.roll += l.v * dt * 7; l.yaw += l.v * dt * (l.dice - 0.5) * 6; l.moved = (l.moved ?? 0) + l.v * dt; } else l.roll = lag(l.roll, Math.PI * Math.round(l.roll / Math.PI), 6, dt);
        if (asks > 0 && (l.y === null || l.moved > (l.v < 0.3 ? 0.02 : 0.5))) { asks--; l.moved = 0; const y = foot.stands?.(l.x, l.z)?.y ?? foot.pos.y; l.to = Math.abs(y - foot.pos.y) > 2.5 ? null : y; l.y ??= l.to; } if (l.y === null || l.to === null) { data[o + 1].z = 0; continue; }
        l.y = lag(l.y, l.to, 10, dt); l.there = Math.min(1, l.there + dt * 1.5); const rim = smooth(ROUND + 1, ROUND - 2.5, far);
        data[o].set(l.x - anchor.x, l.y + 0.012 + Math.abs(Math.sin(l.hop * 2.2)) * Math.min(0.3, 0.07 * l.v + 0.14 * (l.push ?? 0)), l.z - anchor.z, l.yaw); data[o + 1].set(l.roll + 0.25 * (l.dice - 0.5), l.size * l.there * rim, 1, l.dice);
      }
      turn = (turn + 7) % MOST; mesh.visible = list.length > 0;
    },
    dispose() { rest(); if (mesh) { mesh.removeFromParent(); mesh.geometry.dispose(); } material.dispose(); },
  };
}
