import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshStandardMaterial } from 'three';

/** The leash between a hand and a collar: a thin band that hangs as deep as it is longer than the way. */
const LINKS = 12, WIDE = 0.011, LONG = 1.75; // m
const quat = (r, i) => [r[i] / 32000, r[i + 1] / 32000, r[i + 2] / 32000, r[i + 3] / 32000], turn = (q, v) => { const t = [2 * (q[1] * v[2] - q[2] * v[1]), 2 * (q[2] * v[0] - q[0] * v[2]), 2 * (q[0] * v[1] - q[1] * v[0])]; return [v[0] + q[3] * t[0] + q[1] * t[2] - q[2] * t[1], v[1] + q[3] * t[1] + q[2] * t[0] - q[0] * t[2], v[2] + q[3] * t[2] + q[0] * t[1] - q[1] * t[0]]; };
/** Where a point of the figure at rest is at this step of a clip: the film people.js plays, read here. told: unpackPeople(). */
export function pointOf(told, clip, step, bone, rest) { const r = told.tex.films.image.data, f = (((step % 1) + 1) % 1) * clip.frames, at = (k) => { const i = ((clip.row + (k % clip.frames)) * told.bones + bone) * 8, p = turn(quat(r, i), rest); return [p[0] + r[i + 4] * 1e-4, p[1] + r[i + 5] * 1e-4, p[2] + r[i + 6] * 1e-4]; }, a = at(Math.floor(f)), b = at(Math.floor(f) + 1), k = f - Math.floor(f); return a.map((v, i) => v + (b[i] - v) * k); }

export function createLeash() {
  const g = new BufferGeometry(), at = new Float32Array((LINKS + 1) * 6), n = new Float32Array((LINKS + 1) * 6), index = []; for (let i = 0; i < LINKS; i++) index.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
  for (let i = 0; i <= LINKS; i++) n.set([0, 1, 0, 0, 1, 0], i * 6); g.setIndex(index); g.setAttribute('position', new BufferAttribute(at, 3)); g.setAttribute('normal', new BufferAttribute(n, 3));
  const mesh = new Mesh(g, new MeshStandardMaterial({ color: 0x2a0d0b, roughness: 0.7, side: DoubleSide })); Object.assign(mesh, { name: 'foot-leash-life', frustumCulled: false, visible: false });
  return {
    mesh,
    /** a, b: hand and collar, scene; k: scene units a metre; eye: the camera's place, to show its width to. */
    hang(a, b, k, eye) {
      const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], flat = Math.hypot(dx / k, dz / k), way = Math.hypot(flat, dy), sag = 0.42 * Math.sqrt(Math.max(0, LONG * LONG - way * way)) * Math.min(1, way), low = Math.min(a[1], b[1]) - 0.32;
      for (let i = 0; i <= LINKS; i++) {
        const t = i / LINKS, x = a[0] + dx * t, z = a[2] + dz * t, y = Math.max(low, a[1] + dy * t - 4 * sag * t * (1 - t)), ex = (eye.x - x) / k, ey = eye.y - y, ez = (eye.z - z) / k, tx = dx / k, ty = dy - 4 * sag * (1 - 2 * t), tz = dz / k; let sx = ty * ez - tz * ey, sy = tz * ex - tx * ez, sz = tx * ey - ty * ex; const l = Math.hypot(sx, sy, sz) || 1; sx *= WIDE / l; sy *= WIDE / l; sz *= WIDE / l;
        at.set([x - (sx * k) / 2, y - sy / 2, z - (sz * k) / 2, x + (sx * k) / 2, y + sy / 2, z + (sz * k) / 2], i * 6);
      }
      g.attributes.position.needsUpdate = true;
    },
    dispose() { mesh.removeFromParent(); g.dispose(); mesh.material.dispose(); },
  };
}
