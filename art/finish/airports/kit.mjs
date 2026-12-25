/**
 * node art/finish/airports/kit.mjs [name ...]   models (models.mjs) -> public/finish/airports/kit.bin, read by lib/fly/finish/airports/near-kit.js
 *
 * One stream of corners (24 bytes: place in millimetres, part and material, normal and open sky, colour and flags, roughness
 * and metal, place on the face in millimetres) and one of triangles for all models, packed by meshopt; a head in JSON.
 */
import fs from 'node:fs';
import path from 'node:path';
import { MeshoptEncoder } from 'meshoptimizer';
import { MODELS } from './models.mjs';
import { Shape } from './shape.mjs';

const STRIDE = 24, out = path.resolve(import.meta.dirname, '../../../public/finish/airports/kit.bin'), only = process.argv.slice(2);
await MeshoptEncoder.ready;
const head = { stride: STRIDE, models: {} }, corners = [], tris = [];
let base = 0, first = 0;
for (const [name, make] of Object.entries(MODELS)) {
  if (only.length && !only.includes(name)) continue;
  const t0 = performance.now(), S = new Shape(), info = make(S), clear = /bridge/.test(name);
  S.shade({ rays: 64, far: clear ? 2.0 : 1.6, ground: !clear, apart: clear });
  const n = S.p.length / 3, seen = new Map(), id = new Uint32Array(n), rows = [];
  const mm = (v) => Math.max(-32767, Math.min(32767, Math.round(v * 1000))), i8 = (v) => Math.round(Math.max(-1, Math.min(1, v)) * 127), u8 = (v) => Math.round(Math.max(0, Math.min(1, v)) * 255);
  for (let i = 0; i < n; i++) {
    const b = Buffer.alloc(STRIDE);
    for (let k = 0; k < 3; k++) { b.writeInt16LE(mm(S.p[i * 3 + k]), k * 2); b.writeInt8(i8(S.n[i * 3 + k]), 8 + k); b.writeUInt8(u8(Math.sqrt(S.c[i * 3 + k])), 12 + k); }
    b.writeUInt8(S.part[i], 6); b.writeUInt8(S.m[i * 3], 7); b.writeUInt8(u8(S.ao[i]), 11); b.writeUInt8(S.f[i], 15); b.writeUInt8(u8(S.m[i * 3 + 1]), 16); b.writeUInt8(u8(S.m[i * 3 + 2]), 17); b.writeInt16LE(mm(S.uv[i * 2]), 20); b.writeInt16LE(mm(S.uv[i * 2 + 1]), 22);
    const key = b.toString('latin1');
    if (!seen.has(key)) { seen.set(key, rows.length); rows.push(b); }
    id[i] = seen.get(key);
  }
  const keep = (list) => { const o = []; for (let i = 0; i < list.length; i += 3) { const [a, b, c] = [id[list[i]], id[list[i + 1]], id[list[i + 2]]]; if (a !== b && b !== c && a !== c) o.push(a, b, c); } return o; }, solid = keep(S.i), glass = keep(S.glass);
  const box = [0, 1, 2].map((k) => [Math.min(...rows.map((b) => b.readInt16LE(k * 2))), Math.max(...rows.map((b) => b.readInt16LE(k * 2)))].map((v) => v / 1000));
  head.models[name] = { base, corners: rows.length, first, solid: solid.length, glass: glass.length, box, ...info };
  corners.push(...rows); for (const i of [...solid, ...glass]) tris.push(i); base += rows.length; first += solid.length + glass.length;
  console.log(name.padEnd(15), String(rows.length).padStart(6), 'corners', String((solid.length + glass.length) / 3).padStart(6), 'triangles', `${Math.round(performance.now() - t0)} ms`, box.map(([a, b]) => (b - a).toFixed(2)).join(' x '));
}
head.corners = corners.length; head.indices = tris.length;
const vertices = Buffer.concat(corners), index = Uint32Array.from(tris), v = Buffer.from(MeshoptEncoder.encodeVertexBuffer(new Uint8Array(vertices), corners.length, STRIDE)), i = Buffer.from(MeshoptEncoder.encodeIndexSequence(new Uint8Array(index.buffer), index.length, 4));
head.sizes = [v.length, i.length];
let text = JSON.stringify(head, (k, q) => (typeof q === 'number' ? Math.round(q * 1e4) / 1e4 : q)); while ((text.length + 4) % 4) text += ' ';
const size = Buffer.alloc(4); size.writeUInt32LE(text.length);
if (!only.length) { fs.writeFileSync(out, Buffer.concat([size, Buffer.from(text), v, i])); console.log(out, `${((4 + text.length + v.length + i.length) / 1e6).toFixed(2)} MB, ${corners.length} corners, ${tris.length / 3} triangles`); }
