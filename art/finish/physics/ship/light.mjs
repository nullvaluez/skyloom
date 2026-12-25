/** Light by ray for the ship: how open every corner lies, and what the lamps of the deck and of the hangar send there. */
import { BufferAttribute, BufferGeometry, DoubleSide, Ray, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { KIND } from '../../../../lib/fly/finish/physics/ship/plan.js';

const REACH = 16; // m within which things shade each other
export const FLOOD_MAX = 4;

export function tracer(shape) {
  const geo = new BufferGeometry(), solid = [], { I, K, P } = shape;
  for (let i = 0; i < I.length; i += 3) if (K[I[i] * 5] !== KIND.lamp) solid.push(I[i], I[i + 1], I[i + 2]);
  geo.setAttribute('position', new BufferAttribute(new Float32Array(P), 3)); geo.setIndex(new BufferAttribute(new Uint32Array(solid), 1));
  const bvh = new MeshBVH(geo, { maxLeafTris: 6 }), ray = new Ray(), to = new Vector3();
  const set = (p, n, d) => { ray.origin.set(p[0] + n[0] * 0.05, p[1] + n[1] * 0.05, p[2] + n[2] * 0.05); ray.direction.copy(d); };
  return {
    bvh,
    /** Share of the light from all round that reaches a point, cosine weighted. */
    open(p, n, rays) {
      const a = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], t = new Vector3(...a).cross(to.set(...n)).normalize(), b = new Vector3(...n).cross(t); let sum = 0;
      for (const q of rays) {
        to.set(t.x * q[0] + b.x * q[1] + n[0] * q[2], t.y * q[0] + b.y * q[1] + n[1] * q[2], t.z * q[0] + b.z * q[1] + n[2] * q[2]).normalize(); set(p, n, to);
        const hit = bvh.raycastFirst(ray, DoubleSide, 0, REACH); sum += hit ? (hit.distance / REACH) ** 0.7 : 1;
      }
      return sum / rays.length;
    },
    /** Irradiance of the lamps of one group. */
    lamps(p, n, floods, group) {
      let sum = 0;
      for (const l of floods) {
        if (l.group !== group) continue;
        to.set(l.p[0] - p[0], l.p[1] - p[1], l.p[2] - p[2]); const far = to.length(); if (far > 120 || far < 0.05) continue;
        to.divideScalar(far); const facing = to.x * n[0] + to.y * n[1] + to.z * n[2]; if (facing <= 0.01) continue;
        const beam = -(to.x * l.d[0] + to.y * l.d[1] + to.z * l.d[2]), edge = Math.min(1, Math.max(0, ((beam - l.cos) / (1 - l.cos)) * 2)); if (edge <= 0) continue;
        const e = (l.power * 100 * facing * edge * edge * (3 - 2 * edge)) / (far * far + 2); if (e < 0.003) continue;
        set(p, n, to); if (bvh.raycastFirst(ray, DoubleSide, 0, far - 0.4)) continue;
        sum += e;
      }
      return sum;
    },
  };
}
/** Directions of a half sphere weighted to its axis. */
export const hemisphere = (n) => Array.from({ length: n }, (_, i) => { const u = (i + 0.5) / n, r = Math.sqrt(u), t = i * 2.399963; return [r * Math.cos(t), r * Math.sin(t), Math.sqrt(1 - u)]; });

/** For every vertex: [open, lamps of the deck, lamps inside], 0 to 255. */
export function lightVertices(shape, trace, count = 40) {
  const rays = hemisphere(count), n = shape.P.length / 3, out = new Uint8Array(n * 3), seen = new Map();
  for (const [first, open] of shape.given ?? []) open.forEach((o, i) => { out[(first + i) * 3] = Math.round(255 * o); }); // the jets bring their own
  for (let v = 0; v < (shape.own ?? n); v++) {
    const p = shape.P.slice(v * 3, v * 3 + 3), m = shape.N.slice(v * 3, v * 3 + 3), key = `${p.map((q) => Math.round(q * 25))},${m.map((q) => Math.round(q * 12))}`; let r = seen.get(key);
    if (!r) {
      const root = (e) => Math.round(255 * Math.sqrt(Math.min(1, e / FLOOD_MAX)));
      r = [Math.round(255 * trace.open(p, m, rays)), root(trace.lamps(p, m, shape.floods, 0)), root(trace.lamps(p, m, shape.floods, 1))];
      seen.set(key, r);
    }
    out.set(r, v * 3);
  }
  return out;
}
