/**
 * Packs the fire boat for the game: the three hulls that build-boat.py writes (near, mid, far) into one file with one draw a hull.
 *
 *   node art/finish/encounters/boat.mjs FOLDER       reads station09.glb, station09-mid.glb, station09-far.glb there, writes public/finish/encounters/boat.bin
 *
 * u32 length of the head, the head as JSON { unit, vertices, levels: [[first index, count], ...], starts, anchors: { name: [x, y, z] } }, then per vertex i16 x y z and 0, i8 normal and the level it
 * belongs to, u8 r g b (square root of linear light) and what it is made of (KINDS in lib/fly/finish/encounters/boat-file.js); then u16 indices, each level counted from its own first vertex (head.starts).
 */
import fs from 'node:fs';
import path from 'node:path';
import { KINDS } from '../../../lib/fly/finish/encounters/boat-file.js';

const from = process.argv[2], UNIT = 16, READ = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array }, WIDE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const vertices = [], indices = [], levels = [], starts = [], anchors = {};
for (const name of ['station09', 'station09-mid', 'station09-far']) {
  const file = fs.readFileSync(path.join(from, `${name}.glb`)), n = file.readUInt32LE(12), g = JSON.parse(file.subarray(20, 20 + n).toString('utf8')), bin = file.subarray(28 + n), first = indices.length, start = vertices.length, same = new Map();
  const read = (i) => { const a = g.accessors[i], v = g.bufferViews[a.bufferView], T = READ[a.componentType], at = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), out = new T(a.count * WIDE[a.type]), step = v.byteStride ?? T.BYTES_PER_ELEMENT * WIDE[a.type]; for (let k = 0; k < a.count; k++) for (let c = 0; c < WIDE[a.type]; c++) out[k * WIDE[a.type] + c] = new T(bin.buffer.slice(bin.byteOffset + at + k * step + c * T.BYTES_PER_ELEMENT, bin.byteOffset + at + k * step + (c + 1) * T.BYTES_PER_ELEMENT))[0]; return Object.assign(out, { wide: WIDE[a.type] }); };
  for (const n of g.nodes) if (n.translation) anchors[n.name] = n.translation.map((v) => +v.toFixed(3));
  for (const p of g.meshes[0].primitives) {
    const kind = KINDS.indexOf(g.materials[p.material].name), at = read(p.attributes.POSITION), way = read(p.attributes.NORMAL), ink = read(p.attributes.COLOR_0), index = read(p.indices); if (kind < 0) throw new Error(`${g.materials[p.material].name} is new`);
    for (const i of index) {
      const row = [0, 1, 2].map((k) => Math.round((at[i * 3 + k] / UNIT) * 32767)).concat(kind, [0, 1, 2].map((k) => Math.round(way[i * 3 + k] * 127)), [0, 1, 2].map((k) => Math.round(255 * Math.sqrt(Math.min(1, Math.max(0, ink[i * ink.wide + k])))))), key = row.join(); // corners that agree to the last bit are one
      if (!same.has(key)) { same.set(key, vertices.length - start); vertices.push(row); } indices.push(same.get(key));
    }
  }
  levels.push([first, indices.length - first]); starts.push(start); console.log(name.padEnd(16), (indices.length - first) / 3, 'triangles', vertices.length - start, 'corners'); if (vertices.length - start > 65535) throw new Error('too many corners');
}
const head = Buffer.from(JSON.stringify({ unit: UNIT, vertices: vertices.length, levels, starts, anchors })), pad = (4 - (head.length % 4)) % 4, out = Buffer.alloc(4 + head.length + pad + vertices.length * 16 + indices.length * 2, 32); out.writeUInt32LE(head.length + pad, 0); head.copy(out, 4); let o = 4 + head.length + pad;
vertices.forEach((r, i) => { for (let k = 0; k < 3; k++) { out.writeInt16LE(r[k], o + k * 2); out.writeInt8(r[4 + k], o + 8 + k); out.writeUInt8(r[7 + k], o + 12 + k); } out.writeInt16LE(0, o + 6); out.writeInt8(starts.findLastIndex((v) => i >= v), o + 11); out.writeUInt8(r[3], o + 15); o += 16; });
for (const i of indices) { out.writeUInt16LE(i, o); o += 2; }
const to = new URL('../../../public/finish/encounters/boat.bin', import.meta.url); fs.writeFileSync(to, out); console.log('boat.bin', out.length, 'bytes');
