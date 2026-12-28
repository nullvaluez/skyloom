import { Group, Mesh, MeshStandardMaterial, Vector2, Vector3, Vector4 } from 'three';
import { STUFF, STUFF_SPAN, dressSheet } from './sheet-shader.js'; // before photo-pages.js: the terrain's program and the pages of the photograph import one another, and only this way round
import { gatherTerrainMeshes } from '../../../terrain-shadow.js';
import { hdrGuardSurface } from '../../../hdr-guard.js';
import { applyBendFade } from '../../../toy-world/world-bend.js';
import { fetchAgain } from '../../fetch-again.js';
import { openTexturePack } from '../../texture-pack.js';
import { LAMP_WAVE } from '../../land/lamp-wave.js';
import { LAND_UNIFORMS } from '../../land/canvas.js';
import { NATURE_PHOTO_UNIFORMS } from '../../nature/photo-pages.js';
import { FROST_UNIFORMS, SEASON_UNIFORMS } from '../../nature/season.js';
import { FOOT_LIFT } from './lift.js';
import { NEAR_UNIFORMS } from './near-uniforms.js';

const HOME = '/finish/foot/ground/';
/** What the sheet and the blades on it read. */
export const GROUND_UNIFORMS = {
  ...NEAR_UNIFORMS, uFootLift: FOOT_LIFT, uFootEye: { value: 0 }, uFootPhase: { value: new Vector2() }, uFootTone: { value: null }, uFootForm: { value: null }, uFootStuff: { value: STUFF_SPAN.map((m) => new Vector4(1 / m, 0, 0, 0)) },
  uFootKerb: { value: new Vector3(0.3, 0.29, 0.27) }, uFootRim: { value: new Vector4(82, 96, 1, 0) }, ...LAND_UNIFORMS, ...NATURE_PHOTO_UNIFORMS, uLampWave: LAMP_WAVE, uNatSeason: SEASON_UNIFORMS.uNatSeason, uNatFrost: FROST_UNIFORMS.uNatFrost,
};
/** The pictures of tar, stone and turf. */
export async function openStuffs(gl) {
  const [pack, heights] = await Promise.all([openTexturePack(`${HOME}pack.json`, gl, { whole: true }), fetchAgain(`${HOME}heights.json`, 'json')]); await pack.request();
  GROUND_UNIFORMS.uFootTone.value = pack.maps.tone; GROUND_UNIFORMS.uFootForm.value = pack.maps.form;
  for (const [name, i] of Object.entries(STUFF)) { if (pack.layer(name) !== i) throw new Error(`ground: ${name} is layer ${pack.layer(name)}`); GROUND_UNIFORMS.uFootStuff.value[i].set(1 / STUFF_SPAN[i], heights[name].low, heights[name].high, 1); }
}

export function createSheetMaterial() {
  const m = new MeshStandardMaterial({ roughness: 1, metalness: 0 }); applyBendFade(m); m.name = 'foot-sheet';
  const before = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (shader, renderer) => { before(shader, renderer); Object.assign(shader.uniforms, GROUND_UNIFORMS); dressSheet(shader); };
  m.customProgramCacheKey = () => `foot-sheet-2|${key}`;
  return hdrGuardSurface(m);
}

/** Lays the sheet over the tiles of the terrain round the eye: the same corners, the same place, a program of its own. */
export class GroundSheet {
  constructor() { this.group = new Group(); this.group.name = 'foot-ground'; this.group.matrixWorldAutoUpdate = false; this.material = createSheetMaterial(); this.found = { meshes: [], parked: [] }; this.used = 0; }
  /** Which tiles lie round the eye. map: the terrain; x z in the scene, reach in scene units. */
  gather(map, x, z, reach) {
    gatherTerrainMeshes(map, this.found); let n = 0; const all = this.group.children;
    for (const tile of this.found.meshes) {
      const g = tile.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); const e = tile.matrixWorld.elements, c = g.boundingSphere.center, at = [e[0] * c.x + e[4] * c.y + e[8] * c.z + e[12], e[2] * c.x + e[6] * c.y + e[10] * c.z + e[14]];
      if (Math.hypot(at[0] - x, at[1] - z) > reach + g.boundingSphere.radius * tile.matrixWorld.getMaxScaleOnAxis()) continue;
      let m = all[n]; if (!m) { m = new Mesh(g, this.material); Object.assign(m, { name: 'foot-sheet', matrixAutoUpdate: false, matrixWorldAutoUpdate: false, frustumCulled: true, receiveShadow: true, renderOrder: -0.5, raycast() {} }); m.userData.__terrainPreview = true; this.group.add(m); } n++; // before the terrain, which it hides, and after all that stands on it
      m.geometry = g; m.userData.tile = tile;
    }
    for (let i = n; i < all.length; i++) { all[i].visible = false; all[i].userData.tile = null; } this.used = n;
  }
  /** In every picture: where they are now. A tile that has gone from the terrain meanwhile takes its sheet with it. */
  follow() { for (let i = 0; i < this.used; i++) { const m = this.group.children[i], { tile } = m.userData; m.visible = tile.parent != null && tile.geometry === m.geometry; if (m.visible) m.matrixWorld.copy(tile.matrixWorld); } }
  hide() { for (const m of this.group.children) { m.visible = false; m.userData.tile = null; } this.used = 0; }
  dispose() { this.group.removeFromParent(); this.group.clear(); this.material.dispose(); }
}
