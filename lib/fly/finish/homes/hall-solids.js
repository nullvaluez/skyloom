import { BufferAttribute, BufferGeometry, Matrix4 } from 'three';
import { placedBuilding } from '../../building-contact.js';
import { FINE, SURF } from './hall-kit.js';

/**
 * Halls and playing fields for feet: the very faces that are drawn (hall-store.js), site by site, so that whoever is out of the aircraft
 * meets the wall of a school, the back of a dugout and the wire round a tennis court where he sees them. Everybody else goes on meeting
 * the round columns of halls.js, which know nothing of fields. Metres round a site's own middle, x east, y up from its floor, z south.
 */
const SEEN_THROUGH = new Set([SURF.glyph]); // letters stand a hand before their wall

/** The sites in a tile's stretch of the store: { u, v: place in the tile 0..1, size: m, as the shader has it for the floor, from, to: in the index, r: m from the middle to the farthest corner }. stand: what HallStore.add() gave back. */
export function sitesOf(geometry, { from, count }) {
  const { index: { array: index }, attributes: { position: { array: at }, aSite: { array: site }, aPaint2: { array: paint } } } = geometry, out = [];
  let now = null;
  for (let i = from; i < from + count; i++) {
    const v = index[i], a = site[v * 2], b = site[v * 2 + 1];
    if (!now || now.a !== a || now.b !== b) out.push(now = { a, b, u: a / 65535, v: b / 65535, size: paint[v * 4 + 3], from: i, to: i, r: 0 });
    now.to = i + 1; now.r = Math.max(now.r, Math.hypot(at[v * 4], at[v * 4 + 2]) / FINE);
  }
  return out;
}

/** One site as a model of its own, in metres. */
export function siteModel(geometry, { from, to }) {
  const { index: { array: index }, attributes: { position: { array: at }, aSkin: { array: skin } } } = geometry, known = new Map(), xyz = [], idx = [];
  for (let i = from; i < to; i += 3) {
    if (SEEN_THROUGH.has(skin[index[i] * 4])) continue;
    for (let j = i; j < i + 3; j++) { const v = index[j]; let n = known.get(v); if (n === undefined) { known.set(v, n = xyz.length / 3); xyz.push(at[v * 4] / FINE, at[v * 4 + 1] / FINE, at[v * 4 + 2] / FINE); } idx.push(n); }
  }
  if (!idx.length) return null;
  return new BufferGeometry().setAttribute('position', new BufferAttribute(Float32Array.from(xyz), 3)).setIndex(new BufferAttribute(Uint32Array.from(idx), 1));
}

/** m over the sea of a site's floor, as hlVertex in hall-shader.js has it: as high as the higher side of the ground under it. at(right, down): the land so many metres off. */
export function siteFloor(size, at) {
  const y = at(0, 0), e = size * 0.55, up = Math.max(at(e, 0), at(-e, 0), at(0, e), at(0, -e));
  return y + 0.8 * Math.max(0, Math.min(up - y, 2.4));
}

const placed = new Matrix4();
/** The same as a column of building-contact.js. x, z: its middle on the map, y: its floor, k: map units a true metre. */
export const siteColumn = (model, x, y, z, k) => placedBuilding(model, placed.makeScale(k, 1, k).setPosition(x, y, z), 0, 0);
