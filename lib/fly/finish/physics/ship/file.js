import { BufferGeometry, GLBufferAttribute, Sphere, Vector3 } from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { fetchAgain } from '../../fetch-again.js';
import { SHIP_FILE } from './name.js';
import { HEAD, KIND, POSITION_UNIT, STRIDE, UV_UNIT } from './plan.js';

/** The ship as art/finish/physics/ship/bake.mjs writes it: { head, block(offset, bytes) }. */
export async function openShip() {
  const packed = await fetchAgain(SHIP_FILE, 'arrayBuffer');
  const [bytes] = await Promise.all([new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer(), MeshoptDecoder.ready]);
  const text = new TextDecoder();
  if (text.decode(new Uint8Array(bytes, 0, 4)) !== HEAD) throw new Error('not a ship');
  const size = new Uint32Array(bytes, 4, 1)[0];
  return { head: JSON.parse(text.decode(new Uint8Array(bytes, 8, size))), block: (from, n) => new Uint8Array(bytes, 8 + size + from, n) };
}
export const floats = (file, [n, from, bytes], each) => ({ n, each, data: new Float32Array(file.block(from, bytes).slice().buffer) });

const vertices = (file, { vertices: n, v }) => { const out = new Uint8Array(n * STRIDE); MeshoptDecoder.decodeVertexBuffer(out, n, STRIDE, file.block(...v)); return out; };
const list = (file, { indices: n, i }) => { const out = new Uint32Array(n); MeshoptDecoder.decodeIndexBuffer(new Uint8Array(out.buffer), n, 4, file.block(...i)); return out; };

const PIECE = 262144; // bytes that go to the card at once
/** An array to the card in pieces; nothing of it stays here. A list of indices belongs to the vertex array that is bound: none is, meanwhile. */
function* upload(gl, data, list = false) {
  const buffer = gl.createBuffer(), to = list ? gl.ELEMENT_ARRAY_BUFFER : gl.COPY_WRITE_BUFFER, bytes = new Uint8Array(data.buffer);
  for (let o = -PIECE; o < bytes.length; o += PIECE) {
    const vao = list ? gl.getParameter(gl.VERTEX_ARRAY_BINDING) : null;
    if (list) gl.bindVertexArray(null);
    gl.bindBuffer(to, buffer);
    if (o < 0) gl.bufferData(to, bytes.length, gl.STATIC_DRAW); else gl.bufferSubData(to, o, bytes, o, Math.min(PIECE, bytes.length - o));
    gl.bindBuffer(to, null);
    if (list) gl.bindVertexArray(vao);
    yield;
  }
  return buffer;
}

/**
 * Everything solid as one geometry: the three levels of the ship one behind the other, each with its parked jets.
 * A generator: it stops every few thousand vertices and after every piece it has sent, so that whoever runs it can spread
 * the work over many frames. Its answer: { geometry, ranges: [[first index, count] a level] }.
 */
export function* assemble(file, gl) {
  const { head } = file, jets = {}, parts = [];
  for (const [type, j] of Object.entries(head.jets)) { jets[type] = { clear: j.clear, raw: vertices(file, j), n: j.vertices, levels: j.levels.map((l) => list(file, l)) }; yield; }
  let nv = 0;
  let ni = 0;
  for (let level = 0; level < 3; level++) {
    const l = head.levels[level];
    parts.push({ level, raw: vertices(file, l), n: l.vertices, index: list(file, l), at: null });
    for (const [type, x, y, z, yaw] of head.parked) {
      const j = jets[type], source = j.levels[level], map = new Int32Array(j.n).fill(-1), from = [], index = new Uint32Array(source.length);
      for (let i = 0; i < source.length; i++) { if (map[source[i]] < 0) { map[source[i]] = from.length; from.push(source[i]); } index[i] = map[source[i]]; }
      const a = (yaw * Math.PI) / 180;
      parts.push({ level, raw: j.raw, n: from.length, from, index, at: [x, y + j.clear, z, Math.cos(a), Math.sin(a)] });
    }
    yield;
  }
  for (const p of parts) { nv += p.n; ni += p.index.length; }
  const position = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), normal = new Int8Array(nv * 4), tint = new Uint8Array(nv * 4), kind = new Uint8Array(nv * 4), glow = new Uint8Array(nv * 4), index = new Uint32Array(ni), ranges = [[0, 0], [0, 0], [0, 0]];
  let v = 0;
  let at = 0;
  for (const p of parts) {
    const i16 = new Int16Array(p.raw.buffer), i8 = new Int8Array(p.raw.buffer), u8 = p.raw, first = v, step = STRIDE / 2;
    for (let i = 0; i < p.n; i++, v++) {
      const s = p.from ? p.from[i] : i, b = s * STRIDE, w = s * step, jet = u8[b + 20] === KIND.jet;
      let x = i16[w] * POSITION_UNIT, z = i16[w + 2] * POSITION_UNIT, nx = i8[b + 8], nz = i8[b + 10], y = i16[w + 1] * POSITION_UNIT;
      if (p.at) { const [px, py, pz, c, q] = p.at; [x, z] = [px + x * c - z * q, pz + x * q + z * c]; [nx, nz] = [nx * c - nz * q, nx * q + nz * c]; y += py; }
      position[v * 3] = x; position[v * 3 + 1] = y; position[v * 3 + 2] = z;
      normal[v * 4] = nx; normal[v * 4 + 1] = i8[b + 9]; normal[v * 4 + 2] = nz;
      const unit = jet ? UV_UNIT.jet : UV_UNIT.steel;
      uv[v * 2] = i16[w + 8] * unit; uv[v * 2 + 1] = i16[w + 9] * unit;
      const o = v * 4;
      for (let k = 0; k < 4; k++) { tint[o + k] = u8[b + 12 + k]; kind[o + k] = u8[b + 20 + k]; }
      glow[o] = u8[b + 24]; glow[o + 1] = u8[b + 25]; glow[o + 2] = p.at && p.at[1] > -1 ? 255 : 0; glow[o + 3] = i8[b + 11] + 16 * p.level;
      if ((i & 4095) === 4095) yield;
    }
    if (!ranges[p.level][1]) ranges[p.level][0] = at;
    for (let i = 0; i < p.index.length; i++) index[at++] = p.index[i] + first;
    ranges[p.level][1] += p.index.length;
    yield;
  }
  const geometry = new BufferGeometry();
  for (const [name, data, type, size, normalized] of [['position', position, gl.FLOAT, 3], ['aSheet', uv, gl.FLOAT, 2], ['normal', normal, gl.BYTE, 4, true], ['aTint', tint, gl.UNSIGNED_BYTE, 4, true], ['aShip', kind, gl.UNSIGNED_BYTE, 4, true], ['aGlow', glow, gl.UNSIGNED_BYTE, 4, true]]) {
    geometry.setAttribute(name, new GLBufferAttribute(yield* upload(gl, data), type, size, data.BYTES_PER_ELEMENT, nv, normalized));
  }
  geometry.setIndex(Object.assign(new GLBufferAttribute(yield* upload(gl, index, true), gl.UNSIGNED_INT, 1, 4, ni), { array: new Uint32Array(0) })); // pace/submit.js reads its kind there
  geometry.boundingSphere = new Sphere(new Vector3(0, 0, 0), 230);
  return { geometry, ranges };
}
