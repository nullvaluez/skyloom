import { Box3, BufferGeometry, Sphere } from 'three';
import { steady } from './steady.js';

/**
 * How large is a new shape? three asks its points one by one, through three calls and a vector each, twice over for a ball. New ground, houses and
 * streets bring some ten thousand points a picture while a town streams in: a quarter of a millisecond in every picture, half of one in the long ones.
 * For plain points it is read off the numbers themselves, with three's own arithmetic: the same box and the same ball to the last bit. What is not
 * plain, or holds something that is no number, goes three's way.
 */
export function installBounds() {
  const P = BufferGeometry.prototype, { computeBoundingBox, computeBoundingSphere } = P, b = new Float64Array(6);
  const plain = ({ attributes: { position: p }, morphAttributes }) => (steady.bounds && p !== undefined && p.isBufferAttribute === true && p.itemSize === 3 && p.normalized === false && p.array instanceof Float32Array && !morphAttributes.position && p.count > 0 ? p : null);
  const measure = ({ array: a, count }) => {
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity, sum = 0;
    for (let i = 0, n = count * 3; i < n; i += 3) { const x = a[i], y = a[i + 1], z = a[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; sum += x + y + z; }
    b[0] = x0; b[1] = y0; b[2] = z0; b[3] = x1; b[4] = y1; b[5] = z1; return Math.abs(sum) < Infinity;
  };
  P.computeBoundingBox = function () { const p = plain(this); if (p === null || !measure(p)) { computeBoundingBox.call(this); return; } this.boundingBox ??= new Box3(); this.boundingBox.min.set(b[0], b[1], b[2]); this.boundingBox.max.set(b[3], b[4], b[5]); };
  P.computeBoundingSphere = function () {
    const p = plain(this); if (p === null || !measure(p)) { computeBoundingSphere.call(this); return; }
    const a = p.array, x = (b[0] + b[3]) * 0.5, y = (b[1] + b[4]) * 0.5, z = (b[2] + b[5]) * 0.5; let most = 0;
    for (let i = 0, n = p.count * 3; i < n; i += 3) { const u = x - a[i], v = y - a[i + 1], w = z - a[i + 2], d = u * u + v * v + w * w; if (d > most) most = d; }
    this.boundingSphere ??= new Sphere(); this.boundingSphere.center.set(x, y, z); this.boundingSphere.radius = Math.sqrt(most);
  };
  return () => Object.assign(P, { computeBoundingBox, computeBoundingSphere });
}
