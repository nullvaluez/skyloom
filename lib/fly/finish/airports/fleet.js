import { BufferAttribute, BufferGeometry, Color, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Sphere, Vector3 } from 'three';
import '../image/api.js';
import { createFleetDepthMaterial, createFleetMaterial, createFleetShared } from '../../fleet-material.js';
import { FLEET_FAMILIES } from '../../fleet-types.js';
import { applyBend } from '../../toy-world/world-bend.js';
import { fleetAirframe, JETS } from '../aircraft/traffic-models.js';
import { MAST_GLSL } from './mast-light.js';

/**
 * Parked aircraft on a field's stands (fleet-bake.js makes the triangles). From afar they are one mesh with everybody's
 * paint in its vertices; near the stands the live traffic's own airframes take over, one draw a type.
 */
export const NEAR = 1700; // m from the nearest stand

/** All of them in one mesh, 600 to 800 triangles each. */
export function farFleet({ pos, nor, col, idx, sphere }, uFlood) {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('normal', new BufferAttribute(nor, 4, true)); g.setAttribute('color', new BufferAttribute(col, 4, true)); g.setIndex(new BufferAttribute(idx, 1)); g.boundingSphere = new Sphere(new Vector3().fromArray(sphere), sphere[3]);
  const mat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0 });
  applyBend(mat);
  const bend = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (s, r) => { bend(s, r); s.uniforms.uFlood = uFlood; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uFlood;').replace('#include <color_fragment>', 'diffuseColor.rgb = vColor.rgb * vColor.rgb;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * uFlood * vColor.a * vColor.a;'); };
  mat.customProgramCacheKey = () => `finish-airport-fleet-2|${key}`;
  const mesh = new Mesh(g, mat);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** One type's triangles: AIRCRAFT's file where there is one, null while it is on its way; undefined for the few without, whose old shape the worker makes. */
export function airframe(family, lod = 'mid') {
  const f = FLEET_FAMILIES[family];
  return JETS.has(f.id) ? fleetAirframe(f, lod) : undefined;
}
/** The worker's answer (fleet-bake.js bakeHull) in the same form. */
export function fromWorker({ attributes, index, parts }) {
  const hull = new BufferGeometry();
  for (const [name, [array, size]] of Object.entries(attributes)) hull.setAttribute(name, new BufferAttribute(array, size));
  hull.setIndex(new BufferAttribute(index, 1));
  return { hull, parts };
}

/** The apron's masts on a hull, in place of the traffic's own flat flood light. u: the field's uniforms (meshes.js). */
function underMasts(m, u) {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    before(s, r);
    for (const k of ['uTone', 'uBox', 'uBox2', 'uFlood', 'uWeather', 'uEye', 'uMastCells', 'uMasts', 'uMastBox']) s.uniforms[k] = u[k];
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMastAt, vMastN;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvMastAt = (instanceMatrix * vec4(transformed, 1.)).xyz; vMastN = mat3(instanceMatrix) * objectNormal;'); // the bend has taken <project_vertex>
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uTone; uniform vec4 uBox, uBox2, uWeather; uniform vec3 uFlood, uEye; varying vec3 vMastAt, vMastN;\n${MAST_GLSL}`)
      .replace('totalEmissiveRadiance += fleetEmit;', 'vec3 mastShine, mast = mastLight(vMastAt, normalize(vMastN), uEye, 1. - .8 * roughnessFactor, mastShine); totalEmissiveRadiance += fleetEmit + (diffuseColor.rgb * mast + mastShine * .05) * (1. - .85 * vFleetShade);');
  };
  m.customProgramCacheKey = () => `finish-airport-masts-1|${key}`;
  return m;
}
/** One type of a field as the live traffic draws it. */
export function nearFleet(plan, family, built, shared, u) {
  const f = FLEET_FAMILIES[family], mine = plan.filter((p) => p.family === family), material = underMasts(createFleetMaterial(f, built.parts, shared, {}), u), hull = new BufferGeometry(), m = new Matrix4();
  for (const [name, a] of Object.entries(built.hull.attributes)) hull.setAttribute(name, a);
  hull.setIndex(built.hull.index);
  const mesh = new InstancedMesh(hull, material, mine.length), A = new Float32Array(mine.length * 4), B = new Float32Array(mine.length * 4), white = new Color(1, 1, 1);
  mine.forEach((p, i) => { mesh.setMatrixAt(i, m.fromArray(p.matrix)); mesh.setColorAt(i, white); A.set([1, 0, 0, 0.12], i * 4); B.set([p.row + 256 * (p.spec.variant & 255), p.look, p.spec.plugF, p.spec.plugA], i * 4); });
  hull.setAttribute('aFleetA', new InstancedBufferAttribute(A, 4)); hull.setAttribute('aFleetB', new InstancedBufferAttribute(B, 4));
  mesh.customDepthMaterial = createFleetDepthMaterial(material);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}
/** The finest shape (30,000 triangles over the same corners) for a type of which one stands near the eye. */
export function finer(mesh, on) {
  const u = mesh.userData;
  if (on === !!u.finer) return;
  u.usual ??= mesh.geometry.index; u.finest ??= airframe(u.family, 'hero')?.hull.index;
  if (u.finest) mesh.geometry.setIndex(on ? u.finest : u.usual);
  u.finer = on;
}
export const fleetShared = () => createFleetShared(null);

/** Room for a few aircraft of one type that move (plays.js): the same hull, places set from outside. */
export function actorMesh(family, built, shared, u, room) {
  const mesh = nearFleet(Array.from({ length: room }, () => ({ family, matrix: new Matrix4().toArray(), row: 0, look: 0, spec: { variant: 0, plugF: 0, plugA: 0 } })), family, built, shared, u);
  mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false; mesh.userData.room = room; mesh.userData.keys = [];
  return mesh;
}
/** Hides or shows one parked aircraft of a type's mesh. */
export function parkedShown(mesh, plan, item, on) { const i = plan.filter((p) => p.family === item.family).indexOf(item); if (i < 0) return; mesh.setMatrixAt(i, on ? new Matrix4().fromArray(item.matrix) : new Matrix4().makeScale(0, 0, 0)); mesh.instanceMatrix.needsUpdate = true; }
