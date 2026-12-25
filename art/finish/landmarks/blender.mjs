// Offline only. Blender's Z-up -> glTF's Y-up is already east, up, south.
// One GLB per level so artists can inspect or re-export a single collection.
import { readFile } from 'node:fs/promises';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export async function model(id) {
  const levels = await Promise.all([0, 1, 2].map(async (level) => {
    const bytes = await readFile(new URL(`../../../.graphics-review/atlas/export/${id}-${level}.glb`, import.meta.url));
    const { scene } = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
    scene.updateMatrixWorld();
    const parts = [];
    scene.traverse((obj) => {
      if (!obj.isMesh) return;
      const geo = obj.geometry.clone().applyMatrix4(obj.matrixWorld);
      const { position, normal, uv } = geo.attributes;
      const surface = JSON.parse(obj.material.userData.surface);
      if (!geo.index || !position || !normal || !uv || !surface.sheet) throw Error(`${id}: incomplete export`);
      parts.push({ position, normal, uv, surface, index: geo.index.array });
    });
    if (!parts.length) throw Error(`${id}: empty level ${level}`);
    return parts;
  }));
  return (k) => {
    for (const { position: p, normal: n, uv, surface, index } of levels[k.lod]) {
      k.use(surface);
      const first = k.P.length / 3;
      // Towers carry the city's wall data in storeys and bays. Their bands
      // follow the true floor height even on a tilted curtain wall.
      const wall = surface.facade && [surface.floors, surface.bay, surface.storey, 2];
      for (let i = 0; i < p.count; i++) {
        const coords = wall ? [uv.getX(i) * surface.size / surface.bay, (p.getY(i) - surface.base) / surface.storey]
          : [uv.getX(i), 1 - uv.getY(i)];
        k.vertex([p.getX(i), p.getY(i), p.getZ(i)], [n.getX(i), n.getY(i), n.getZ(i)], coords, wall);
      }
      for (let i = 0; i < index.length; i += 3) k.tri(first + index[i], first + index[i + 1], first + index[i + 2]);
    }
  };
}
