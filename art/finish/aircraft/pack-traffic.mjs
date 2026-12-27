/** The jets of traffic.py for the game: node art/finish/aircraft/pack-traffic.mjs <dir of traffic.py>
 *
 * <id>.bin + <id>.json -> public/finish/aircraft/traffic/<id>.bin: a JSON head (length first, 4 bytes), then meshopt streams.
 * Two levels share one vertex buffer; lib/fly/finish/aircraft/traffic-models.js reads it.
 * What near.py wrote goes to near/<id>.bin: one level, finer normals (a glossy tube shows every step of a byte), and the panes on their own.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const work = process.argv[2];
const out = path.join(path.resolve(import.meta.dirname, '../../..'), 'public/finish/aircraft/traffic');
mkdirSync(path.join(out, 'near'), { recursive: true });
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const TYPES = { '<f4': Float32Array, '<u4': Uint32Array, '<i2': Int16Array };
let total = 0;
const pack = (a, stride, count) => MeshoptEncoder.encodeVertexBuffer(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), count, stride);
const i16 = (v) => Math.max(-32767, Math.min(32767, Math.round(v * 32767)));

/** Points that say the same become one; `rows(i)` gives what a point says, as whole numbers. */
function weld(count, rows) {
  const seen = new Map(), to = new Uint32Array(count), kept = [];
  for (let i = 0; i < count; i++) {
    const key = rows(i).flat().join();
    let j = seen.get(key);
    if (j === undefined) { seen.set(key, (j = kept.length)); kept.push(i); }
    to[i] = j;
  }
  return { to, kept };
}
const faces = (index, to) => index.map((i) => to[i]).filter((_, i, a) => { const t = i - (i % 3); return a[t] !== a[t + 1] && a[t + 1] !== a[t + 2] && a[t] !== a[t + 2]; });

function near(model, src) {
  const unit = src.position.reduce((m, v) => Math.max(m, Math.abs(v)), 0) * 1.0001;
  const mesh = (name, extra, error, most) => {
    const p = src[`${name}position`], n = src[`${name}normal`];
    const { to, kept } = weld(p.length / 3, (i) => [[0, 1, 2].map((k) => Math.round((p[i * 3 + k] / unit) * 32767)), [0, 1, 2].map((k) => i16(n[i * 3 + k]) >> 7), ...extra(i)]);
    let index = faces(src[`${name}index`], to);
    const before = index.length / 3, w = error * 8;
    if (error) {
      const pos = Float32Array.from(kept.flatMap((i) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]])), shape = Float32Array.from(kept.flatMap((i) => [n[i * 3], n[i * 3 + 1], n[i * 3 + 2], src.shade[i]]));
      index = MeshoptSimplifier.simplifyWithAttributes(index, pos, 3, shape, 4, [w, w, w, w * 0.7], null, Math.min(index.length, most * 3), error, ['ErrorAbsolute'])[0];
    }
    const [order, used] = MeshoptEncoder.reorderMesh(index, true, false);
    const lay = (T, size, row) => { const b = new T(used * size); kept.forEach((i, j) => { if (order[j] !== 0xffffffff) row(i).forEach((v, c) => { b[order[j] * size + c] = v; }); }); return b; };
    return { index, used, before, lay };
  };
  const place = (name, i, last) => [...[0, 1, 2].map((k) => Math.round((src[`${name}position`][i * 3 + k] / unit) * 32767)), last];
  const way = (name, i, last) => { const n = [0, 1, 2].map((k) => i16(src[`${name}normal`][i * 3 + k])); return [...(Math.hypot(...n) > 9000 ? n : [0, 32767, 0]), last]; }; // where an edge runs into a point the sum of its sides is nothing
  const part = (i) => [0, 1, 2, 3].map((k) => src.part[i * 4 + k]);
  const flex = (i) => Math.round((src.flex[i] / unit) * 32767);
  const hull = mesh('', (i) => [[flex(i), Math.round(src.shade[i] * 64)], part(i), [0, 1].map((k) => Math.round(src.uv[i * 2 + k] * 2048))], 0.0035 * Math.max(0.7, model.length / 40), 90000);
  const glass = mesh('glass_', () => [], 0, 0);
  const lines = ({ index }) => MeshoptEncoder.encodeIndexBuffer(new Uint8Array(index.buffer, index.byteOffset, index.byteLength), index.length, 4);
  const streams = [
    pack(hull.lay(Int16Array, 4, (i) => place('', i, flex(i))), 8, hull.used),
    pack(hull.lay(Int16Array, 4, (i) => way('', i, i16(src.shade[i]))), 8, hull.used),
    pack(hull.lay(Int8Array, 4, part), 4, hull.used),
    pack(hull.lay(Uint16Array, 2, (i) => [0, 1].map((k) => Math.max(0, Math.min(65535, Math.round(src.uv[i * 2 + k] * 65535))))), 4, hull.used),
    lines(hull),
    pack(glass.lay(Int16Array, 4, (i) => place('glass_', i, 0)), 8, glass.used),
    pack(glass.lay(Int16Array, 4, (i) => way('glass_', i, 0)), 8, glass.used),
    lines(glass),
  ];
  console.log(model.id, 'near', hull.before, '->', hull.index.length / 3, 'triangles,', hull.used, 'vertices, glass', glass.index.length / 3);
  return write(path.join('near', `${model.id}.bin`), { id: model.id, unit, vertices: hull.used, triangles: hull.index.length / 3, glass: [glass.used, glass.index.length / 3], sizes: streams.map((s) => s.length), parts: model.parts, nose: model.nose, coat: model.coat }, streams);
}
function write(name, head, streams) {
  const text = Buffer.from(JSON.stringify(head)), first = Buffer.alloc(4);
  first.writeUInt32LE(text.length);
  const file = Buffer.concat([first, text, ...streams]);
  writeFileSync(path.join(out, name), file);
  return file.length;
}

for (const name of readdirSync(work).filter((n) => n.endsWith('.json'))) {
  const model = JSON.parse(readFileSync(path.join(work, name)));
  const raw = readFileSync(path.join(work, `${model.id}.bin`));
  const get = ([at, type, shape]) => new TYPES[type](raw.buffer.slice(raw.byteOffset + at, raw.byteOffset + at + shape.reduce((a, b) => a * b) * TYPES[type].BYTES_PER_ELEMENT));
  const src = Object.fromEntries(Object.entries(model.arrays).map(([k, a]) => [k, get(a)]));
  if (model.near) { total += near(model, src); continue; }
  const unit = src.position.reduce((m, v) => Math.max(m, Math.abs(v)), 0) * 1.0001;
  const count0 = src.position.length / 3;
  const q = { a: [], n: [], p: [], u: [] };
  const seen = new Map();
  const to = new Uint32Array(count0);
  const i8 = (v) => Math.max(-127, Math.min(127, Math.round(v * 127)));
  for (let i = 0; i < count0; i++) {
    const a = [0, 1, 2].map((k) => Math.round((src.position[i * 3 + k] / unit) * 32767)).concat(Math.round((src.flex[i] / unit) * 32767));
    const n = [0, 1, 2].map((k) => i8(src.normal[i * 3 + k])).concat(i8(src.shade[i]));
    const p = [0, 1, 2, 3].map((k) => src.part[i * 4 + k]);
    const u = [0, 1].map((k) => Math.max(0, Math.min(65535, Math.round(src.uv[i * 2 + k] * 65535))));
    const key = [...a, ...n.slice(0, 3).map((v) => v >> 2), ...p, u[0] >> 6, u[1] >> 6].join();
    let j = seen.get(key);
    if (j === undefined) { j = seen.size; seen.set(key, j); q.a.push(...a); q.n.push(...n); q.p.push(...p); q.u.push(...u); }
    to[i] = j;
  }
  const n = seen.size;
  const pos = Float32Array.from({ length: n * 3 }, (_, i) => (q.a[Math.floor(i / 3) * 4 + (i % 3)] / 32767) * unit);
  const attributes = Float32Array.from(q.n, (v) => v / 127); // normal and shade
  const welded = src.index.map((i) => to[i]).filter((_, i, a) => { const t = i - (i % 3); return a[t] !== a[t + 1] && a[t + 1] !== a[t + 2] && a[t] !== a[t + 2]; });
  const size = Math.max(0.6, model.length / 40);
  const levels = [];
  for (const [error, tris] of [[(model.id === 'b747' ? 0.024 : 0.016) * size, 30000], [(model.id === 'b747' ? 0.15 : 0.12) * size, 7000]]) {
    const w = error * 8;
    levels.push(MeshoptSimplifier.simplifyWithAttributes(levels.at(-1) ?? welded, pos, 3, attributes, 4, [w, w, w, w * 0.7], null, Math.min(welded.length, tris * 3), error, error > 0.02 ? ['ErrorAbsolute', 'Prune'] : ['ErrorAbsolute'])[0]);
  }
  for (const l of levels) for (let i = 0; i < l.length; i += 3) for (const k of [0, 1, 2]) if (q.p[l[i] * 4 + k] !== q.p[l[i + 1] * 4 + k] || q.p[l[i] * 4 + k] !== q.p[l[i + 2] * 4 + k]) throw new Error(`${model.id}: a triangle joins two parts`);
  const [order, used] = MeshoptEncoder.reorderMesh(levels[0], true, false);
  for (let i = 0; i < levels[1].length; i++) levels[1][i] = order[levels[1][i]];
  const move = (list, T) => { const b = new T(used * (list.length / n)); const k = list.length / n; for (let i = 0; i < n; i++) if (order[i] !== 0xffffffff) for (let c = 0; c < k; c++) b[order[i] * k + c] = list[i * k + c]; return b; };
  const streams = [[move(q.a, Int16Array), 8], [move(q.n, Int8Array), 4], [move(q.p, Int8Array), 4], [move(q.u, Uint16Array), 4]].map(([a, stride]) => MeshoptEncoder.encodeVertexBuffer(new Uint8Array(a.buffer), used, stride));
  levels.forEach((l) => streams.push(MeshoptEncoder.encodeIndexBuffer(new Uint8Array(l.buffer, l.byteOffset, l.byteLength), l.length, 4)));
  const bytes = write(`${model.id}.bin`, { id: model.id, unit, vertices: used, triangles: levels.map((l) => l.length / 3), sizes: streams.map((s) => s.length), parts: model.parts }, streams);
  total += bytes;
  console.log(model.id, welded.length / 3, '->', levels.map((l) => l.length / 3).join(' / '), 'triangles,', used, 'vertices,', (bytes / 1024).toFixed(0), 'KB');
}
console.log((total / 1e6).toFixed(2), 'MB');
