import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/**
 * The models of what stands near the eye (art/finish/airports/kit.mjs), unpacked in the worker: corners as six numbers,
 * read by near.js straight from a texture, and triangles as places in a model's own list of corners.
 */
export const WIDE = 1024; // texels of four numbers in a row; a corner has six numbers
export async function readNearKit(bytes) {
  const size = new DataView(bytes).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, size)));
  await MeshoptDecoder.ready;
  const at = 4 + size, corners = new Uint8Array(Math.ceil((head.corners * 6) / 4 / WIDE + 1e-6) * WIDE * 16), raw = new Uint8Array(head.corners * head.stride), index = new Uint32Array(head.indices);
  MeshoptDecoder.decodeVertexBuffer(raw, head.corners, head.stride, new Uint8Array(bytes, at, head.sizes[0]));
  MeshoptDecoder.decodeIndexSequence(new Uint8Array(index.buffer), head.indices, 4, new Uint8Array(bytes, at + head.sizes[0], head.sizes[1]));
  corners.set(raw);
  return { corners: new Uint32Array(corners.buffer), rows: corners.length / 16 / WIDE, index: Uint16Array.from(index), models: head.models };
}
