/**
 * The player's aircraft for the fall to Earth (lib/fly/finish/arrival/): our own heroes, small. The coarsest level of each, wheels, seats
 * and pilots left out, simplified once more, its skin at 768 pixels. One file each, public/finish/arrival/<slug>.bin:
 * u32 vertices, u32 indices, f32 metres of one unit, f32 span, f32 length; then per vertex i16 x y z + i16 0, i8 normal + i8 metal,
 * u16 u v, u8 r g b (linear, square root) + a (0: the skin's picture, 255: this colour); then u16 indices. Beside it <slug>.webp.
 *   node --no-warnings art/finish/arrival/build-craft.mjs [slug ...]
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { MeshoptSimplifier } from 'meshoptimizer';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { unpackHero } from '../../../lib/fly/finish/aircraft/unpack.js';
const from = 'public/finish/aircraft', to = 'public/finish/arrival', GONE = /^(gear|wheel|leg|cabin|neck|head|hook)/;
await MeshoptSimplifier.ready; await MeshoptDecoder.ready;
const slugs = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync(from).filter((s) => fs.existsSync(path.join(from, s, `${s}.glb`)));
fs.mkdirSync(to, { recursive: true });
for (const slug of slugs) {
  const file = fs.readFileSync(path.join(from, slug, `${slug}.glb`)), { meshes } = await Promise.resolve(unpackHero(file.buffer.slice(file.byteOffset, file.byteOffset + file.length))).then((r) => (r.meshes ? r : { meshes: r }));
  const facts = JSON.parse(fs.readFileSync(path.join(from, slug, `${slug}.json`))), { unit, parts, palette } = facts, vertices = [], indices = [];
  for (const [name, want] of [['skin', 5200], ['hard', 1500], ['glass', 260]]) {
    const m = meshes[name]; if (!m) continue; const [at, n] = m.levels[2] ?? m.levels[1] ?? m.levels[0], { position: p, normal: nn, uv, _rig: rig } = m.attributes, read = (a, i, k, max) => a.array[i * a.stride + k] / max;
    let list = Array.from(m.index.subarray(at, at + n)); const keep = [];
    for (let i = 0; i < list.length; i += 3) if (!GONE.test(parts[rig.array[list[i] * rig.stride]]?.name ?? '')) keep.push(list[i], list[i + 1], list[i + 2]);
    // One corner for all that share a place and a direction, or the seams would stand open.
    const ids = new Map(), own = [], remap = keep.map((v) => { if (!ids.has(v)) { ids.set(v, own.length); own.push(v); } return ids.get(v); });
    const pos = new Float32Array(own.length * 3), attr = new Float32Array(own.length * 5); own.forEach((v, i) => { for (let k = 0; k < 3; k++) { pos[i * 3 + k] = read(p, v, k, 32767); attr[i * 5 + k] = read(nn, v, k, nn.array instanceof Int8Array ? 127 : 32767); } if (uv) { attr[i * 5 + 3] = read(uv, v, 0, 65535); attr[i * 5 + 4] = read(uv, v, 1, 65535); } });
    let [small] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(remap), pos, 3, attr, 5, [0.3, 0.3, 0.3, 0.6, 0.6], null, want * 3, 0.02, []);
    if (small.length > want * 3 * 1.35) [small] = MeshoptSimplifier.simplifySloppy(new Uint32Array(remap), pos, 3, null, want * 3, 0.05);
    const used = new Map(), base = vertices.length;
    for (const i of small) { if (!used.has(i)) { used.set(i, base + used.size); const v = own[i], paint = palette[rig.array[v * rig.stride + 1]] ?? [0.4, 0.4, 0.42, 0.4, 0]; vertices.push({ p: [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], n: [attr[i * 5], attr[i * 5 + 1], attr[i * 5 + 2]], uv: [attr[i * 5 + 3], attr[i * 5 + 4]], c: name === 'skin' ? [1, 1, 1] : name === 'glass' ? [0.012, 0.016, 0.02] : paint.slice(0, 3), a: name === 'skin' ? 0 : 1, metal: name === 'glass' ? 1 : paint[4] ?? 0 }); } indices.push(used.get(i)); }
  }
  if (vertices.length > 65535) throw new Error(`${slug}: too many corners`);
  const lo = [9, 9, 9], hi = [-9, -9, -9]; for (const { p } of vertices) p.forEach((x, k) => { lo[k] = Math.min(lo[k], x); hi[k] = Math.max(hi[k], x); });
  const out = Buffer.alloc(20 + vertices.length * 20 + indices.length * 2); out.writeUInt32LE(vertices.length, 0); out.writeUInt32LE(indices.length, 4); out.writeFloatLE(unit, 8); out.writeFloatLE((hi[0] - lo[0]) * unit, 12); out.writeFloatLE((hi[2] - lo[2]) * unit, 16);
  const byte = (x, m) => Math.max(-m, Math.min(m, Math.round(x * m)));
  vertices.forEach(({ p, n, uv, c, a, metal }, i) => { const o = 20 + i * 20, l = Math.hypot(...n) || 1; p.forEach((x, k) => out.writeInt16LE(byte(x, 32767), o + k * 2)); n.forEach((x, k) => out.writeInt8(byte(x / l, 127), o + 8 + k)); out.writeInt8(byte(Math.min(1, metal), 127), o + 11); uv.forEach((x, k) => out.writeUInt16LE(Math.round(Math.min(1, Math.max(0, x)) * 65535), o + 12 + k * 2)); c.forEach((x, k) => out.writeUInt8(Math.round(Math.sqrt(Math.min(1, x)) * 255), o + 16 + k)); out.writeUInt8(a * 255, o + 19); });
  indices.forEach((v, i) => out.writeUInt16LE(v, 20 + vertices.length * 20 + i * 2)); fs.writeFileSync(path.join(to, `${slug}.bin`), out);
  const skin = path.join(from, slug, 'skin-2k'), col = JSON.parse(fs.readFileSync(path.join(skin, 'pack.json'))).maps.col.files[0]; await sharp(path.join(skin, col)).removeAlpha().resize(768, 768).webp({ quality: 74 }).toFile(path.join(to, `${slug}.webp`));
  console.log(slug, vertices.length, 'corners', indices.length / 3, 'triangles', (out.length / 1024) | 0, 'KB', (fs.statSync(path.join(to, `${slug}.webp`)).size / 1024) | 0, 'KB skin');
}
