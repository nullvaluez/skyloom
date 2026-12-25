import { BufferAttribute, BufferGeometry, Matrix4 } from 'three';
import { collectPlaced, placedBuilding } from '../../building-contact.js';
import { readFloats, readWords } from './file.js';

/**
 * What one can hit: each landmark's simple solids as columns with triangles, for crash, camera and courses. The nets of
 * the main cables (span.mjs) only for who asks for surfaces: they are neither a roof nor a wall in the wind.
 */
export function createContacts(place) {
  const matrix = new Matrix4(), sets = place.items.map((it) => ({
    it, y: NaN, placed: [], cables: [],
    parts: it.mark.solids.map((s) => {
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new BufferAttribute(readFloats(place.file, it.mark, s.v), 3));
      geometry.setIndex(new BufferAttribute(readWords(place.file, it.mark, s.i), 1));
      return { name: s.name, geometry };
    }),
  }));
  return {
    collect(columns, x, z, radius, bottom, surfaces = false) {
      for (const s of sets) {
        const { it } = s, [x0, , z0, x1, , z1] = it.mark.box, dx = (x - place.x - it.x) / place.k, dz = (z - place.z - it.z) / place.k, r = radius / place.k;
        if (it.level < 0 || dx < x0 - r || dx > x1 + r || dz < z0 - r || dz > z1 + r || (it.site.ride && it.distance > 200)) continue;
        if (!(Math.abs(s.y - it.y) < 0.05) || s.x !== it.x) { // the ground under it was corrected, or it rides
          s.y = it.y; s.x = it.x;
          matrix.makeScale(place.k, 1, place.k).setPosition(place.x + it.x, it.y, place.z + it.z);
          const placed = s.parts.map((p) => Object.assign(placedBuilding(p.geometry, matrix, 0, 0), { landmark: it.site.id, part: p.name }));
          s.placed = placed.filter((p) => p.part !== 'cable'); s.cables = placed.filter((p) => p.part === 'cable');
        }
        collectPlaced(columns, s.placed, x, z, radius, bottom);
        if (surfaces) collectPlaced(columns, s.cables, x, z, radius, bottom);
      }
    },
  };
}
