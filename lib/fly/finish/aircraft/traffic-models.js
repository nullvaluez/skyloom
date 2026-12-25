import { Box3, BufferAttribute, BufferGeometry, InterleavedBuffer, InterleavedBufferAttribute, Sphere, Vector3 } from 'three';
import { FINISH_AIRCRAFT_ON } from '../../finish-line.js';
import { airframeLayout } from '../../fleet-layout.js';
import { buildLiveAirframe } from '../../live-aircraft-geometry.js';
import { unpackTraffic } from './unpack.js';
import { unpacked } from './unpacked.js';

/**
 * The jets one meets, from art/finish/aircraft/traffic.py: the shape of the heroes, one file a family.
 *
 *   fleetAirframe(family, 'hero' | 'mid' | 'far')   what buildLiveAirframe() gives, in the new shape once its file is here,
 *                                                   null while it is still on the way; never null again after that
 *
 * Live traffic, parked aircraft (AIRPORTS) and the gallery all ask here. Families without a file, and the far
 * silhouettes, keep the old builder.
 */
export const JETS = new Set(['a320', 'b737', 'a330', 'a350', 'b777', 'b787', 'b747', 'a380', 'crj', 'ejet', 'business', 'b757', 'b767', 'a300', 'erj', 'md80', 'a220', 'k35r', 'md11', 'piston', 'lowwing-piston', 'helicopter', 'atr', 'dash8', 'twin', 'single-turboprop', 'twin-utility', 'c130', 'c17']);
const models = new Map(); // family id -> { levels } | 'waiting' | 'missing'

function build({ min, max, position, flex, normal, part, uv, levels, parts }) {
  const n = new InterleavedBuffer(normal, 4);
  const attributes = {
    position: new BufferAttribute(position, 3), normal: new InterleavedBufferAttribute(n, 3, 0, true), aFleetShade: new InterleavedBufferAttribute(n, 1, 3, true),
    aFleetPart: new BufferAttribute(part, 4), aFleetUv: new BufferAttribute(uv, 2, true), aFleetFlex: new BufferAttribute(flex, 1),
  };
  const sphere = new Box3(new Vector3().fromArray(min), new Vector3().fromArray(max)).getBoundingSphere(new Sphere());
  return { attributes, levels, sphere, parts: { panes: true, ...parts } };
}
/** At once and in place, for tools and checks. */
export const decodeTraffic = (bytes) => build(unpackTraffic(bytes));

function request(id) {
  models.set(id, 'waiting');
  unpacked('traffic', `/finish/aircraft/traffic/${id}.bin`).then((read) => models.set(id, build(read)), () => models.set(id, 'missing'));
}

export function fleetAirframe(f, lod = 'hero') {
  if (!FINISH_AIRCRAFT_ON || lod === 'far' || !JETS.has(f.id) || typeof window === 'undefined') return buildLiveAirframe(f, lod);
  const m = models.get(f.id);
  if (!m) { request(f.id); return null; }
  if (m === 'waiting') return null;
  if (m === 'missing') return buildLiveAirframe(f, lod);
  const hull = new BufferGeometry();
  for (const [name, a] of Object.entries(m.attributes)) hull.setAttribute(name, a);
  hull.setIndex(new BufferAttribute(m.levels[lod === 'hero' ? 0 : 1], 1));
  hull.boundingSphere = m.sphere.clone();
  const layout = airframeLayout(f);
  return { hull, parts: m.parts, layout, groundOffset: layout.groundOffset, triangles: hull.index.count / 3, lod, rotors: [] };
}
