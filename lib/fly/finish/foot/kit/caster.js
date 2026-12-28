import { BufferAttribute, BufferGeometry, DoubleSide, GLSL3, Matrix4, Mesh, RawShaderMaterial, Scene, Vector3 } from 'three';
import { linked } from '../../pace/when-linked.js';
import { getTrueScaleK } from '../../../true-scale.js';
import { smooth } from '../calc.js';
import { DEPTH as BODY, VERTEX as BODY_AT } from './body-glsl.js';
import { camera0 } from './cloth.js';
import { DEPTH as CLOTH, VERTEX as CLOTH_AT } from './cloth-glsl.js';

/**
 * The shadow he throws and that of his wing. light/sun-rig.js asks runtime.foot.caster and draws it into a map of the sun of its own, so roofs, trees and lawns wear it like that of an aircraft. The same corners by
 * the same programs as he is seen with, only seen from the sun; what he never sees of himself, trunk, pack and head, is told in a few round shapes, for a shadow is all they are for.
 */
const SEEN = { wing: [390, 260], body: [130, 70], threads: 45 }; // m over the ground: higher up the sun, half a degree wide, has washed it away; lines only near by
const REACH = { body: 1.2, wing: 4.75, lies: 4.4 }; // m round the middle
const BESIDE = 6, LEFT = 90; // m from the cloth that lies: farther off he has a map for himself, and up to so far from the eye the cloth has one
const ROUND = [[[0, -0.14, 0], [0.185, 0.20, 0.125]], [[0, -0.42, 0], [0.165, 0.26, 0.12]], [[0, -0.01, 0], [0.21, 0.075, 0.085]], [[0, 0.07, -0.015], [0.06, 0.09, 0.06]], [[0, -0.20, 0.17], [0.155, 0.24, 0.085]], [[0, 0.215, -0.05], [0.115, 0.14, 0.135]]]; // chest, hips, shoulders, neck, pack, helmet: middle, half axes, m in the frame of the harness
const TOLD = 'uViewProj * vec4(vP, 1.)', FROM_SUN = 'projectionMatrix * modelViewMatrix * vec4(vP, 1.)', seenFromSun = (text) => { if (!text.includes(TOLD)) throw Error('the program of the kit puts its corners in other words'); return text.replace(TOLD, FROM_SUN).replace('uniform mat4 uViewProj;', 'uniform mat4 projectionMatrix, modelViewMatrix;'); };

/** Round shapes, twelve by eight. */
function rounds(list, across = 12, along = 8) {
  const at = [], index = [];
  for (const [[x, y, z], [a, b, c]] of list) { const first = at.length / 3; for (let j = 0; j <= along; j++) for (let i = 0; i <= across; i++) { const t = (Math.PI * j) / along, p = (2 * Math.PI * i) / across; at.push(x + a * Math.sin(t) * Math.cos(p), y + b * Math.cos(t), z + c * Math.sin(t) * Math.sin(p)); } for (let j = 0; j < along; j++) for (let i = 0; i < across; i++) { const o = first + j * (across + 1) + i, q = o + across + 1; index.push(o, q, o + 1, o + 1, q, q + 1); } }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); g.setIndex(index); return g;
}

export function createCaster({ gl, runtime, body, cloth }) {
  const gone = { value: new Vector3(0, 0, 1) }, wing = { ...cloth.u, uEye: { value: new Vector3(0, 1e3, 0) }, uWide: { value: 2e-6 }, uGone: gone }; // lines face the sun, and are never thinner than a few millimetres
  const make = (name, vertexShader, fragmentShader, uniforms) => new RawShaderMaterial({ name, glslVersion: GLSL3, vertexShader, fragmentShader, uniforms, side: DoubleSide, colorWrite: false });
  const mesh = (geometry, material) => { const m = Object.assign(new Mesh(geometry, material), { customDepthMaterial: material, castShadow: true, frustumCulled: false, matrixAutoUpdate: false, matrixWorldAutoUpdate: false }); m.name = material.name; return m; };
  const his = mesh(body.color.children[0].geometry, make('foot-body-caster', seenFromSun(BODY_AT), BODY, { ...body.u, uGone: gone }));
  const trunk = mesh(rounds(ROUND), make('foot-trunk-caster', 'precision highp float; uniform mat4 projectionMatrix, modelViewMatrix; in vec3 position; out vec3 vP; out vec4 vLand; void main() { vP = position; vLand = vec4(0., 0., 9., 0.); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', BODY, { uEye: body.u.uEye, uTime: body.u.uTime, uGone: gone, uInside: { value: 0 } }));
  const skins = mesh(cloth.color.children[0].geometry, make('foot-wing-caster', seenFromSun(CLOTH_AT), CLOTH, wing)), threads = mesh(cloth.lines.children[0].geometry, skins.material), all = new Scene().add(his, trunk, skins, threads); all.matrixWorldAutoUpdate = false;
  const group = () => ({ center: new Vector3(), radius: 1, meshes: [], beside: null }), one = group(), lying = group(), m4 = new Matrix4(), v = new Vector3(), mid = new Vector3();
  let there = false; const ahead = () => (there ||= linked(gl, all, camera0)); // linked while he still sits (kit.js ahead)

  /** x, y, z: scene; q: how it is turned, true metres. */
  const put = (list, x, y, z, q, k) => { const e = m4.makeRotationFromQuaternion(q).elements; for (const i of [0, 4, 8, 2, 6, 10]) e[i] *= k; e[12] = x; e[13] = y; e[14] = z; for (const m of list) m.matrixWorld.copy(m4); };
  return {
    meshes: { his, trunk, skins, threads }, ahead,
    /**
     * Once a picture, when everything of him is where it is. him: { x, y, z, turn } the shoulders in the scene, or null while he is not drawn; wing: { x, y, z, turn, middle, lies } where it hangs, scene, or null; agl: m over the ground;
     * shown: 0..1 of him. -> what runtime.foot.caster is: { center absolute, radius scene units, meshes, beside: the cloth that lies for itself, or null }, or null.
     */
    update({ him, wing: cloth_, agl, shown, count }) {
      const { anchor } = runtime.origin, k = getTrueScaleK(), flies = !!cloth_ && !cloth_.lies;
      his.geometry = body.color.children[0].geometry; skins.geometry = cloth.color.children[0].geometry; threads.geometry = cloth.lines.children[0].geometry; // they come after their programs
      if (!ahead()) return null;
      const share = cloth_?.lies ? 1 : flies ? smooth(...SEEN.wing, agl) : smooth(...SEEN.body, agl); if (!(share > 0) || (!him && !cloth_)) return null;
      gone.value.set(1 - share * (him && !cloth_ ? shown : 1), 5.588238 * (count % 64), 1); one.meshes.length = 0; one.beside = null;
      if (cloth_) { wing.uEye.value.copy(cloth.u.uToSun.value).multiplyScalar(1e3); put([skins, threads], cloth_.x, cloth_.y, cloth_.z, cloth_.turn, k); }
      if (him) { put([his, trunk], him.x, him.y, him.z, him.turn, k); one.meshes.push(his, trunk); }
      if (flies) { // one map for both: he hangs under it
        mid.copy(cloth_.middle).applyQuaternion(cloth_.turn).multiplyScalar(0.55); one.center.set(cloth_.x + anchor.x + mid.x * k, cloth_.y + mid.y, cloth_.z + anchor.z + mid.z * k); one.radius = REACH.wing * k; one.meshes.push(skins); if (agl < SEEN.threads) one.meshes.push(threads); return one;
      }
      if (him) { one.center.set(him.x + anchor.x, him.y - 0.55, him.z + anchor.z); one.radius = REACH.body * k; }
      if (!cloth_) return one;
      const far = him ? Math.hypot(cloth_.x - him.x, cloth_.z - him.z) / k : Infinity; v.copy(cloth_.middle).applyQuaternion(cloth_.turn); // where the heap lies, from where he landed
      lying.center.set(cloth_.x + anchor.x + v.x * k, cloth_.y + v.y, cloth_.z + anchor.z + v.z * k); lying.radius = REACH.lies * k; lying.meshes.length = 0; lying.meshes.push(skins, threads);
      if (!him) return lying;
      if (far < BESIDE) { const d = one.center.distanceTo(lying.center); one.center.lerp(lying.center, 0.5); one.radius = d / 2 + lying.radius; one.meshes.push(skins, threads); return one; }
      one.beside = far < LEFT ? lying : null; return one;
    },
    dispose() { for (const m of [his, trunk, skins]) m.material.dispose(); trunk.geometry.dispose(); },
  };
}
