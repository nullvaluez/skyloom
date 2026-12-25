import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { BLOCK, POSITION_UNIT, STRIDE } from './surfaces.js';

/**
 * A place as art/finish/landmarks/bake.mjs writes it, deflated: 'LMK1', the length of a JSON head, the head, then one block a
 * landmark at its `base`. head[i] = { id, base, box, levels: [{ vertices, indices, v, i }], solids, wires, points },
 * every i as [offset, bytes] in it, v a list of these, BLOCK vertices each.
 */
export async function openPlace(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(45000) }); // a line that hangs counts as a failure
  if (!res.ok) throw new Error(`landmarks ${url}: ${res.status}`);
  const [bytes] = await Promise.all([new Response(res.body.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer(), MeshoptDecoder.ready]);
  if (new TextDecoder().decode(new Uint8Array(bytes, 0, 4)) !== 'LMK1') throw new Error(`landmarks ${url}: not a place`);
  const n = new Uint32Array(bytes, 4, 1)[0];
  return { bytes, start: 8 + n, landmarks: JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 8, n))) };
}
/** Block b of a level's vertices as the card reads them: positions in metres, the other 24 bytes as they are, `slot` in byte 30. */
export function readVertices(place, landmark, level, b, slot) {
  const l = landmark.levels[level], n = Math.min(BLOCK, l.vertices - b * BLOCK), raw = new Uint8Array(n * STRIDE), words = new Int32Array(raw.buffer);
  MeshoptDecoder.decodeVertexBuffer(raw, n, STRIDE, new Uint8Array(place.bytes, place.start + landmark.base + l.v[b][0], l.v[b][1]));
  const position = new Float32Array(n * 3), rest = new Int32Array(n * 6), step = STRIDE / 4;
  for (let v = 0, w = 0, p = 0, r = 0; v < n; v++, w += step, p += 3, r += 6) {
    raw[v * STRIDE + 30] = slot;
    for (let c = 0; c < 3; c++) position[p + c] = words[w + c] * POSITION_UNIT;
    for (let c = 0; c < 6; c++) rest[r + c] = words[w + 3 + c];
  }
  return [position, rest];
}
/** The triangles of a level, its vertices counted from `first` up. */
export function readTriangles(place, landmark, level, first) {
  const l = landmark.levels[level], list = new Uint32Array(l.indices);
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(list.buffer), l.indices, 4, new Uint8Array(place.bytes, place.start + landmark.base + l.i[0], l.i[1]));
  for (let i = 0; i < l.indices; i++) list[i] += first;
  return list;
}
/** A plain array of the block: wires, points, solids. */
export const readFloats = (place, landmark, [from, bytes]) => new Float32Array(place.bytes.slice(place.start + landmark.base + from, place.start + landmark.base + from + bytes));
export const readWords = (place, landmark, [from, bytes]) => new Uint32Array(place.bytes.slice(place.start + landmark.base + from, place.start + landmark.base + from + bytes));
