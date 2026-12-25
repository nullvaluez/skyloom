import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { fetchAgain } from '../fetch-again.js';

/**
 * Our model files as plain arrays, ready for the card. Runs in unpack.worker.js: a large aircraft takes 40 ms,
 * and in flight every family of live traffic would cost a frame.
 */
const LANES = { 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array };
const NAMES = { POSITION: ['position', 3], NORMAL: ['normal', 3], TEXCOORD_0: ['uv', 2], _RIG: ['_rig', 4] };

/** A hero's GLB: meshopt streams, one vertex buffer a mesh, one scene a level of detail. All levels share one index: levels = [[start, count] | null, ...]. */
export function unpackHero(bytes) {
  const size = new DataView(bytes).getUint32(12, true);
  const g = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, size)));
  const bin = new Uint8Array(bytes, 28 + size);
  const read = (i) => {
    const a = g.accessors[i];
    const e = g.bufferViews[a.bufferView].extensions.EXT_meshopt_compression;
    const out = new Uint8Array(e.count * e.byteStride);
    MeshoptDecoder.decodeGltfBuffer(out, e.count, e.byteStride, bin.subarray(e.byteOffset, e.byteOffset + e.byteLength), e.mode, e.filter);
    return { a, out, stride: e.byteStride };
  };
  const meshes = {};
  g.scenes.forEach((scene, level) => scene.nodes.forEach((n) => {
    const { name, primitives: [p] } = g.meshes[g.nodes[n].mesh];
    let m = meshes[name];
    if (!m) {
      m = meshes[name] = { attributes: {}, lists: [], levels: [] };
      for (const [key, [attribute, itemSize]] of Object.entries(NAMES)) {
        if (p.attributes[key] === undefined) continue;
        const { a, out, stride } = read(p.attributes[key]);
        const T = LANES[a.componentType];
        m.attributes[attribute] = { array: new T(out.buffer), itemSize, stride: stride / T.BYTES_PER_ELEMENT, normalized: !!a.normalized || key === '_RIG' };
      }
      const { min, max } = g.accessors[p.attributes.POSITION];
      Object.assign(m, { min, max });
    }
    m.lists[level] = new Uint32Array(read(p.indices).out.buffer);
  }));
  for (const m of Object.values(meshes)) {
    m.index = new Uint32Array(m.lists.reduce((n, l) => n + l.length, 0));
    let at = 0;
    for (let k = 0; k < 3; k++) {
      const l = m.lists[k];
      m.levels[k] = l ? [at, l.length] : null;
      if (l) { m.index.set(l, at); at += l.length; }
    }
    delete m.lists;
  }
  return meshes;
}

/** A family of live traffic (art/finish/aircraft/pack-traffic.mjs): two levels over the same vertices, metres. */
export function unpackTraffic(bytes) {
  const size = new DataView(bytes).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, size)));
  let at = 4 + size;
  const next = (i) => { const s = new Uint8Array(bytes, at, head.sizes[i]); at += head.sizes[i]; return s; };
  const n = head.vertices;
  const stream = (i, stride) => { const out = new Uint8Array(n * stride); MeshoptDecoder.decodeVertexBuffer(out, n, stride, next(i)); return out.buffer; };
  const place = new Int16Array(stream(0, 8));
  const k = head.unit / 32767;
  const position = new Float32Array(n * 3);
  const flex = new Float32Array(n);
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < 3; j++) { const v = position[i * 3 + j] = place[i * 4 + j] * k; if (v < min[j]) min[j] = v; if (v > max[j]) max[j] = v; }
    flex[i] = place[i * 4 + 3] * k;
  }
  const normal = new Int8Array(stream(1, 4));
  const part = Float32Array.from(new Int8Array(stream(2, 4))); // as floats: a card that reads bytes as whole numbers has the program built twice
  const uv = new Uint16Array(stream(3, 4));
  const levels = head.triangles.map((count, i) => {
    const index = new Uint32Array(count * 3);
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(index.buffer), count * 3, 4, next(4 + i));
    return index;
  });
  const { A, B, C } = head.parts;
  return { min, max, position, flex, normal, part, uv, levels, parts: { A: Float32Array.from(A.flat()), B: Float32Array.from(B.flat()), C: Float32Array.from(C.flat()) } };
}

/** The same family from one's own wing (near.py): one finer level with normals of two bytes, its panes apart, and what the painter must know of the shape. */
export function unpackNear(bytes) {
  const size = new DataView(bytes).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, size))), k = head.unit / 32767;
  let at = 4 + size, i = 0;
  const next = () => { const part = new Uint8Array(bytes, at, head.sizes[i]); at += head.sizes[i++]; return part; };
  const points = (n, stride) => { const out = new Uint8Array(n * stride); MeshoptDecoder.decodeVertexBuffer(out, n, stride, next()); return out.buffer; };
  const faces = (n) => { const index = new Uint32Array(n * 3); MeshoptDecoder.decodeIndexBuffer(new Uint8Array(index.buffer), n * 3, 4, next()); return index; };
  const place = (n) => { const raw = new Int16Array(points(n, 8)), position = new Float32Array(n * 3), flex = new Float32Array(n); for (let j = 0; j < n; j++) { for (let c = 0; c < 3; c++) position[j * 3 + c] = raw[j * 4 + c] * k; flex[j] = raw[j * 4 + 3] * k; } return { position, flex }; };
  const hull = { ...place(head.vertices), normal: new Int16Array(points(head.vertices, 8)), part: Float32Array.from(new Int8Array(points(head.vertices, 4))), uv: new Uint16Array(points(head.vertices, 4)), index: faces(head.triangles) };
  const panes = { position: place(head.glass[0]).position, normal: new Int16Array(points(head.glass[0], 8)), index: faces(head.glass[1]) };
  const { A, B, C } = head.parts;
  return { hull, panes, reach: head.unit, nose: head.nose, coat: head.coat, parts: { A: Float32Array.from(A.flat()), B: Float32Array.from(B.flat()), C: Float32Array.from(C.flat()) } };
}

const READ = { hero: unpackHero, traffic: unpackTraffic, near: unpackNear };
/** kind: 'hero', 'traffic' or 'near' */
export async function unpack(kind, url) {
  const [bytes] = await Promise.all([fetchAgain(url, 'arrayBuffer'), MeshoptDecoder.ready]);
  return READ[kind](bytes);
}

/** Every array of an answer, so that the worker hands them over instead of copying them. */
export function buffersOf(v, out = new Set()) {
  if (ArrayBuffer.isView(v)) out.add(v.buffer);
  else if (v && typeof v === 'object') for (const x of Object.values(v)) buffersOf(x, out);
  return out;
}
