/**
 * Writes what the game loads of the ship: public/finish/physics/ship-<hash>.bin, its sheets, and the name of the file.
 *
 *   node art/finish/physics/ship/jets.mjs && node art/finish/physics/ship/sheets.mjs     once, and after a change of theirs
 *   node art/finish/physics/ship/bake.mjs [--quick] [--no-sheets]
 *
 * The file, deflated: 'SHP1', the length of a JSON head, the head, then blocks. head.levels = [{ vertices, indices, v, i }],
 * near to far; head.jets = { type: { clear, vertices, v, levels: [{ indices, i }] } }; head.parked; lines and lamps as
 * floats. Every v, i as [offset, bytes], packed with meshopt. lib/fly/finish/physics/ship/file.js reads it.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { MeshoptEncoder } from 'meshoptimizer';
import { HEAD, KIND, POSITION_UNIT, STRIDE, UV_UNIT } from '../../../../lib/fly/finish/physics/ship/plan.js';
import { packTextures } from '../../../../scripts/finish/pack-textures.mjs';
import { jet, PARKED, TYPES } from './jets.mjs';
import { lightVertices, tracer } from './light.mjs';
import { OUT } from './sheets.mjs';
import { ship } from './ship.mjs';

// --stage: beside the pictures instead of into public/, while a server films there.
const root = path.resolve(import.meta.dirname, '../../../..'), stage = process.argv.includes('--stage'), out = stage ? path.join(OUT, 'public/physics') : path.join(root, 'public/finish/physics'), quick = process.argv.includes('--quick');
await MeshoptEncoder.ready;
const byte = (v) => Math.max(0, Math.min(255, Math.round(v)));

/** Vertices of 28 bytes: place 3 x int16, spare; normal 3 x int8, part; colour (root of linear) and how open; uv 2 x int16; kind, rough, metal, wear; light of the deck, light inside, spare. */
function pack({ P, N, U, C, K }, light, count, lists) {
  const buf = new ArrayBuffer(count * STRIDE), i16 = new Int16Array(buf), i8 = new Int8Array(buf), u8 = new Uint8Array(buf);
  for (let v = 0; v < count; v++) {
    const b = v * STRIDE, [kind, part, rough, metal, wear] = K.slice(v * 5, v * 5 + 5), unit = kind === KIND.jet ? UV_UNIT.jet : UV_UNIT.steel;
    for (let c = 0; c < 3; c++) { const q = Math.round(P[v * 3 + c] / POSITION_UNIT); if (Math.abs(q) > 32767) throw new Error(`too far out: ${P.slice(v * 3, v * 3 + 3)}`); i16[b / 2 + c] = q; i8[b + 8 + c] = Math.round(N[v * 3 + c] * 127); u8[b + 12 + c] = byte(255 * Math.sqrt(C[v * 3 + c])); }
    i8[b + 11] = part; u8[b + 15] = light[v * 3];
    if (kind === KIND.steel || kind === KIND.jet) for (let c = 0; c < 2; c++) { const q = Math.round(U[v * 2 + c] / unit); if (Math.abs(q) > 32767) throw new Error(`uv ${U[v * 2 + c]}`); i16[(b + 16) / 2 + c] = q; }
    u8.set([kind, byte(rough * 255), byte(metal * 255), byte(wear * 255), light[v * 3 + 1], light[v * 3 + 2], 0, 0], b + 20);
  }
  // Equal vertices joined, those nobody names dropped, the rest in the order the card likes.
  const words = new Uint32Array(buf), step = STRIDE / 4, map = new Map(), keep = [], indices = lists.map((list) => { const a = []; for (let i = 0; i < list.length; i += 3) { const t = [0, 1, 2].map((q) => { const v = list[i + q], key = words.slice(v * step, (v + 1) * step).join(); let j = map.get(key); if (j === undefined) { map.set(key, j = keep.length); keep.push(v); } return j; }); if (t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) a.push(...t); } return Uint32Array.from(a); });
  const vertices = new Uint8Array(keep.length * STRIDE); keep.forEach((v, i) => vertices.set(u8.subarray(v * STRIDE, (v + 1) * STRIDE), i * STRIDE));
  if (indices.length > 1) return { vertices, indices, count: keep.length };
  const [order, used] = MeshoptEncoder.reorderMesh(indices[0], true, true), sorted = new Uint8Array(used * STRIDE);
  for (let v = 0; v < keep.length; v++) if (order[v] !== 0xffffffff) sorted.set(vertices.subarray(v * STRIDE, (v + 1) * STRIDE), order[v] * STRIDE);
  return { vertices: sorted, indices, count: used };
}

const blobs = []; let at = 0;
const push = (bytes) => { const from = at, pad = (4 - (bytes.byteLength % 4)) % 4; blobs.push(bytes, new Uint8Array(pad)); at += bytes.byteLength + pad; return [from, bytes.byteLength]; };
const vertices = (p) => push(MeshoptEncoder.encodeVertexBuffer(p.vertices, p.count, STRIDE)), list = (i) => ({ indices: i.length, i: push(MeshoptEncoder.encodeIndexBuffer(new Uint8Array(i.buffer, i.byteOffset, i.byteLength), i.length, 4)) });

const head = { levels: [], jets: {}, parked: PARKED };
for (const lod of [0, 1, 2]) {
  const t0 = performance.now(), s = ship(lod), light = lightVertices(s, tracer(s), quick ? 12 : 64), own = s.I.filter((_, i) => s.I[i - (i % 3)] < s.own), p = pack(s, light, s.own, [own]);
  head.levels.push({ vertices: p.count, v: vertices(p), ...list(p.indices[0]) });
  console.log(`level ${lod}: ${(own.length / 3000).toFixed(1)}k triangles, ${p.count} vertices, ${((performance.now() - t0) / 1000).toFixed(1)} s`);
  if (lod) continue;
  const rgb = (c) => c.reduce((n, v) => n * 256 + byte(255 * Math.sqrt(v)), 0);
  head.lines = [s.lines.length, ...push(new Uint8Array(new Float32Array(s.lines.flatMap((l) => [...l.a, ...l.b, l.part * 10 + l.r, rgb(l.rgb)])).buffer))];
  head.lamps = [s.lamps.length, ...push(new Uint8Array(new Float32Array(s.lamps.flatMap((l) => [...l.p, l.size, l.power, l.kind, rgb(l.rgb), l.part])).buffer))];
}
for (const type of TYPES) {
  const j = jet(type), light = new Uint8Array(j.P.length); j.open.forEach((o, i) => { light[i * 3] = byte(o * 255); });
  const p = pack(j, light, j.P.length / 3, j.levels); head.jets[type] = { clear: j.clear, vertices: p.count, v: vertices(p), levels: p.indices.map(list) };
}
const json = Buffer.from(JSON.stringify(head)), pad = Buffer.alloc((4 - (json.length % 4)) % 4, 32), plain = Buffer.concat([Buffer.from(HEAD), Buffer.from(new Uint32Array([json.length + pad.length]).buffer), json, pad, ...blobs]), file = deflateRawSync(plain, { level: 9 }), name = `ship-${createHash('sha256').update(file).digest('hex').slice(0, 8)}.bin`;
mkdirSync(out, { recursive: true }); for (const f of readdirSync(out)) if (/^ship-.*\.bin$/.test(f)) rmSync(path.join(out, f));
writeFileSync(path.join(out, name), file);
// For whoever flies there: what stands on the deck, length and span, place and heading.
const stand = PARKED.filter(([, , y]) => y === 0).map(([type, x, y, z, yaw]) => [...{ talon: [16.6, 12], f35: [15.4, 9.6] }[type], x, y, z, yaw]);
writeFileSync(path.join(root, 'lib/fly/finish/physics/ship/name.js'), `/** Written by art/finish/physics/ship/bake.mjs. */\nexport const SHIP_FILE = '/finish/physics/${name}';\n/** The jets on the deck: length, span, x, y, z (m), nose in degrees clockwise from the bow. */\nexport const SHIP_JETS = ${JSON.stringify(stand)};\n`);
console.log(`${name}: ${(plain.length / 1024).toFixed(0)} KB, ${(file.length / 1024).toFixed(0)} on the wire; ${head.lines[0]} lines, ${head.lamps[0]} lamps`);

if (!process.argv.includes('--no-sheets')) {
  const png = (n) => path.join(OUT, `${n}.png`), one = { array: false, aniso: 16 };
  console.log(await packTextures({
    out: path.join(out, 'ship'), root, layers: [{ name: 'ship', wear: png('wear'), steel: png('steel'), jets: png('jets'), grit: png('grit') }],
    maps: { grit: { ...one, kind: 'data', size: 1024, quality: 80 }, wear: { ...one, kind: 'color', size: [4096, 1024], quality: 92, alpha: true, wrap: 'clamp' }, steel: { ...one, kind: 'data', size: 1024, quality: 84 }, jets: { ...one, kind: 'color', size: [2048, 1024], quality: 84, wrap: 'clamp' } },
  }), await packTextures({ out: path.join(out, 'paint'), root, layers: [0, 1].map((n) => ({ name: ['fore', 'aft'][n], paint: png(`paint-${n}`) })), maps: { paint: { kind: 'data', size: [4096, 2048], quality: 'near', wrap: 'clamp', aniso: 16 } } }));
}
