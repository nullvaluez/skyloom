import { BufferAttribute, BufferGeometry, InstancedMesh, Matrix4, MeshBasicMaterial } from 'three';
import { CRANE } from './ports.js';
import { KIND_OF } from './traffic-lanes.js';
import { vehicleTexture } from './vehicle-models.js';

/**
 * The shadows of a port's cranes. The cranes themselves are drawn from the
 * card's own lists (traffic.js), which no shadow map can read; this mesh is
 * the same frame once more, seen by the sun alone.
 */
const MOST = 160, NEAR_M = 4200, A_FRAME = 3, R = 6378137;
const _m = new Matrix4();

export class CraneShadows {
  constructor() {
    const { texture, count } = vehicleTexture(1), all = texture.image.data, at = KIND_OF.crane * count * 4, p = [];
    for (let i = at; i < at + count * 4; i += 4) if (all[i + 3] || all[i] || all[i + 1] || all[i + 2]) p.push(all[i], all[i + 1], all[i + 2]);
    this.mesh = new InstancedMesh(new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(p), 3)), new MeshBasicMaterial({ name: 'land-crane-shadows', colorWrite: false, depthWrite: false }), MOST);
    Object.assign(this.mesh, { name: 'parked-cranes', frustumCulled: false, castShadow: true, count: 0, visible: false }); // too thin to stand in the way of the sky: `parked` is loose for LIGHT (light/casters.js)
    this.mesh.userData.flySunLimit = 4; this.list = []; this.next = 0;
  }

  /** berths: StreetKits.berths(); x, z: the eye on the map. */
  place(berths, x, z, k) {
    this.list = berths.filter((s) => s.kind === CRANE).map((s) => ({ ...s, d: Math.hypot(s.x - x, s.z - z) / k })).filter((s) => s.d < NEAR_M).sort((a, b) => a.d - b.d).slice(0, MOST);
    this.next = 0; this.mesh.count = 0; this.mesh.visible = false; this.x = x; this.z = z;
  }

  /** A few a frame: each asks how high its ground is. origin: of the group it hangs in. */
  update(engine, origin, k) {
    if (!this.list.length) return;
    this.mesh.position.set(this.x - origin.x, 0, this.z - origin.z); if (this.next >= this.list.length) return;
    for (let n = 0; n < A_FRAME && this.next < this.list.length; n++, this.next++) {
      const s = this.list[this.next], { x, z, dx, dz } = s;
      s.y ??= engine?.getGroundAt((x / R / Math.PI) * 180, (Math.atan(Math.sinh(-z / R)) * 180) / Math.PI)?.elev ?? 2.5;
      // The model looks along -z, its right is x (traffic-shaders.js, carTurn).
      this.mesh.setMatrixAt(this.next, _m.set(-dz * k, 0, -dx * k, x - this.x, 0, 1, 0, s.y, dx * k, 0, -dz * k, z - this.z, 0, 0, 0, 1));
    }
    this.mesh.count = Math.max(this.mesh.count, this.next); this.mesh.visible = true; this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); }
}
