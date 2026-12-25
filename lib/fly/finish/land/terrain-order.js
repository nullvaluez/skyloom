import { Vector3 } from 'three';
import { gatherTerrainMeshes } from '../../terrain-shadow.js';

const _v = new Vector3();
/**
 * Terrain is opaque and drawn near to far, after everything that stands on it,
 * so hidden slopes are not shaded. three sorts opaque objects by material
 * before depth and every tile has its own, hence the explicit order. With a
 * reversed depth buffer three draws the largest renderOrder first.
 */
export class TerrainOrder {
  constructor() { this.gathered = { meshes: [], parked: [] }; this.at = -Infinity; }
  /** Eight times a second: a step of the order is a fifth of the distance. */
  update(map, camera, now) {
    if (!map || now - this.at < 0.12) return;
    this.at = now; gatherTerrainMeshes(map, this.gathered);
    for (const m of this.gathered.meshes) {
      const s = m.geometry.boundingSphere;
      if (!s) { m.geometry.computeBoundingSphere(); continue; }
      const d = Math.max(1, _v.copy(s.center).applyMatrix4(m.matrixWorld).distanceTo(camera.position) - s.radius * m.matrixWorld.getMaxScaleOnAxis());
      m.renderOrder = -1 - Math.min(40, Math.max(0, Math.round(4 * Math.log2(d / 200))));
    }
  }
}
