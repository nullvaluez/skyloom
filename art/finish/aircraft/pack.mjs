/** One built aircraft for the game: node art/finish/aircraft/pack.mjs <slug> <work dir>
 *
 * raw.bin + model.json -> public/finish/aircraft/<slug>/<slug>.glb (meshopt; positions, normals and uv in 16 bit),
 * <slug>.json (rig, palette, places), skin-2k and skin-4k texture packs, and its row in lib/fly/finish/aircraft/facts.json.
 * An airliner of flown.py has no pictures: the game paints it (airliner-skin.js), and the json says of what shape it is.
 * Three levels share one vertex buffer: scene 0 is the full model, scenes 'chase' and 'shadow' the simpler index lists.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { packTextures } from '../../../scripts/finish/pack-textures.mjs';

const [slug, work] = process.argv.slice(2);
const root = path.resolve(import.meta.dirname, '../../..');
const shelf = process.env.SHELF ?? root; // a capture is still looking at public/: put the files elsewhere
const out = path.join(shelf, 'public/finish/aircraft', slug);
mkdirSync(out, { recursive: true });
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const model = JSON.parse(readFileSync(path.join(work, 'model.json')));
const raw = readFileSync(path.join(work, 'raw.bin'));
for (const p of model.parts) if (/^(gear|steer|oleo.*|wheel)$/.test(p.drive)) p.hide = 'folded'; else if (p.drive === 'blades') p.hide = 'blur'; else if (p.drive === 'fan') p.hide = 'spun'; else if (p.drive === 'whirl') p.show = 'spun'; else if (['cabin', 'canopy', 'look', 'nod'].includes(p.drive) || p.name === 'visor') p.hide = 'seat'; // COCKPIT: half of the Concorde's visor frame crossed its own windows
const petals = new Set(model.parts.flatMap((p, i) => (p.drive === 'nozzle' ? [i] : [])));
const TYPES = { '<f4': Float32Array, '<u4': Uint32Array, '|u1': Uint8Array };
const view = ([at, type, shape]) => new TYPES[type](raw.buffer.slice(raw.byteOffset + at, raw.byteOffset + at + shape.reduce((a, b) => a * b) * TYPES[type].BYTES_PER_ELEMENT));

let unit = 0;
for (const m of Object.values(model.meshes)) for (const v of view(m.position)) unit = Math.max(unit, Math.abs(v));
const SHARE = { skin: 0.66, hard: 0.33, glass: 0.01 }; // of the triangles a level may have
const size = Math.max(1, model.length / 20); // a big aircraft is looked at from further away
const LEVELS = [{ error: 0.0008 * Math.sqrt(size), turn: 30, tris: Infinity }, { error: 0.004 * size, turn: 12, tris: 60000 }, { error: 0.03 * size, turn: 12, tris: 18000 }]; // metres; a normal may turn by a radian / turn: a lamp along the hull shows less than that

function level(m, from, { error, turn, tris }, name) {
  const n = m.pos.length / 3;
  const skin = name === 'skin';
  // Normals and, on the skin, the painted surface (uv in metres) count too, so highlights and panel lines stay put.
  const attributes = new Float32Array(n * 5);
  for (let i = 0; i < n; i++) {
    attributes.set([m.nrm[i * 3], m.nrm[i * 3 + 1], m.nrm[i * 3 + 2]], i * 5);
    if (skin) attributes.set([m.uv[i * 2] * 4096 / model.ppm, m.uv[i * 2 + 1] * 4096 / model.ppm], i * 5 + 3);
  }
  const target = Math.min(from.length, Math.floor(tris * SHARE[name]) * 3 || 0);
  const w = error * turn;
  const goal = Number.isFinite(tris) ? target : 0;
  const keep = model.coat && !Number.isFinite(tris) ? Uint8Array.from({ length: n }, (_, i) => { const [, , , rough, metal] = model.palette[m.rig[i * 4 + 1]]; return name === 'hard' && metal === 1 && rough < 0.35 ? 1 : 0; }) : null; // polished metal shows every point that is missing: the lip of an engine stays whole
  return MeshoptSimplifier.simplifyWithAttributes(from, m.pos, 3, attributes, 5, [w, w, w, 1, 1].map((v, k) => (k < 3 || skin ? v : 0)), keep, goal, error, name !== 'skin' && error > 0.01 ? ['ErrorAbsolute', 'Prune'] : ['ErrorAbsolute'])[0];
}

const meshes = {};
for (const [name, r] of Object.entries(model.meshes)) {
  const src = { position: view(r.position), normal: view(r.normal), uv: view(r.uv), rig: view(r.rig), index: view(r.index) };
  // weld on what is stored
  const seen = new Map();
  const m = { pos: [], nrm: [], uv: [], rig: [] };
  const to = new Uint32Array(src.position.length / 3);
  for (let i = 0; i < to.length; i++) {
    const p = [0, 1, 2].map((k) => Math.round((src.position[i * 3 + k] / unit) * 32767));
    const q = [0, 1, 2].map((k) => Math.round(src.normal[i * 3 + k] * 2047));
    const t = name === 'skin' ? [0, 1].map((k) => Math.round(src.uv[i * 2 + k] * 65535)) : [0, 0];
    const key = [...p, ...q, ...t, src.rig[i * 4], src.rig[i * 4 + 1], src.rig[i * 4 + 2] >> 2].join();
    let j = seen.get(key);
    if (j === undefined) {
      j = seen.size;
      seen.set(key, j);
      m.pos.push(...p.map((v) => (v / 32767) * unit));
      m.nrm.push(src.normal[i * 3], src.normal[i * 3 + 1], src.normal[i * 3 + 2]);
      m.uv.push(t[0] / 65535, t[1] / 65535);
      const swing = petals.has(src.rig[i * 4]) ? Math.min(1, Math.max(0, (src.position[i * 3 + 2] - model.nozzle[2]) / model.nozzle[3])) : 0;
      m.rig.push(src.rig[i * 4], src.rig[i * 4 + 1], src.rig[i * 4 + 2], Math.round(swing * 255));
    }
    to[i] = j;
  }
  m.pos = Float32Array.from(m.pos); m.nrm = Float32Array.from(m.nrm); m.uv = Float32Array.from(m.uv);
  const welded = src.index.map((i) => to[i]).filter((_, i, a) => { const t = i - (i % 3); return a[t] !== a[t + 1] && a[t + 1] !== a[t + 2] && a[t] !== a[t + 2]; });
  const lods = [];
  for (const l of LEVELS) lods.push(level(m, lods.at(-1) ?? welded, l, name));
  if (name === 'glass') lods[2] = new Uint32Array(0); // glass casts no shadow
  const [order, count] = MeshoptEncoder.reorderMesh(lods[0], true, false);
  for (const l of lods.slice(1)) for (let i = 0; i < l.length; i++) l[i] = order[l[i]];
  const move = (a, k, T = Float32Array) => { const b = new T(count * k); for (let i = 0; i < order.length; i++) if (order[i] !== 0xffffffff) for (let c = 0; c < k; c++) b[order[i] * k + c] = a[i * k + c]; return b; };
  meshes[name] = { pos: move(m.pos, 3), nrm: move(m.nrm, 3), uv: move(m.uv, 2), rig: move(m.rig, 4, Uint8Array), lods, count };
  for (const l of lods) for (let i = 0; i < l.length; i += 3) if (meshes[name].rig[l[i] * 4] !== meshes[name].rig[l[i + 1] * 4] || meshes[name].rig[l[i] * 4] !== meshes[name].rig[l[i + 2] * 4]) throw new Error(`${name}: a triangle joins two moving parts`);
  console.log(name, `${welded.length / 3} ->`, lods.map((l) => l.length / 3).join(' / '), 'triangles,', count, 'vertices');
}

// ---------------------------------------------------------------- GLB
const g = {
  asset: { version: '2.0', generator: 'skyloom art/finish/aircraft' }, extensionsUsed: ['KHR_mesh_quantization', 'EXT_meshopt_compression'], extensionsRequired: ['KHR_mesh_quantization', 'EXT_meshopt_compression'],
  buffers: [{ byteLength: 0 }, { byteLength: 0, extensions: { EXT_meshopt_compression: { fallback: true } } }], bufferViews: [], accessors: [], materials: [], meshes: [], nodes: [], scenes: [{ name: slug, nodes: [] }, { name: 'chase', nodes: [] }, { name: 'shadow', nodes: [] }], scene: 0,
};
const blob = [];
let at = 0;
let plain = 0;
function add(bytes, count, stride, mode, accessor, filter) {
  const packed = MeshoptEncoder.encodeGltfBuffer(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength), count, stride, mode);
  g.bufferViews.push({ buffer: 1, byteOffset: plain, byteLength: count * stride, ...(mode === 'ATTRIBUTES' && { byteStride: stride }), target: mode === 'ATTRIBUTES' ? 34962 : 34963, extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: at, byteLength: packed.length, byteStride: stride, count, mode, ...(filter && { filter }) } } });
  const pad = (4 - (packed.length % 4)) % 4;
  blob.push(packed, new Uint8Array(pad));
  at += packed.length + pad;
  plain += Math.ceil((count * stride) / 4) * 4;
  g.accessors.push({ bufferView: g.bufferViews.length - 1, count, ...accessor });
  return g.accessors.length - 1;
}
for (const [name, m] of Object.entries(meshes)) {
  const pos = new Int16Array(m.count * 4);
  const nrm = new Float32Array(m.count * 4);
  const lo = [9, 9, 9], hi = [-9, -9, -9];
  for (let i = 0; i < m.count; i++) for (let k = 0; k < 3; k++) {
    const v = Math.round((m.pos[i * 3 + k] / unit) * 32767);
    pos[i * 4 + k] = v; nrm[i * 4 + k] = m.nrm[i * 3 + k]; lo[k] = Math.min(lo[k], v / 32767); hi[k] = Math.max(hi[k], v / 32767);
  }
  const attributes = {
    POSITION: add(pos, m.count, 8, 'ATTRIBUTES', { componentType: 5122, normalized: true, type: 'VEC3', min: lo, max: hi }),
    NORMAL: add(MeshoptEncoder.encodeFilterOct(nrm, m.count, 8, 12), m.count, 8, 'ATTRIBUTES', { componentType: 5122, normalized: true, type: 'VEC3' }, 'OCTAHEDRAL'),
    _RIG: add(m.rig, m.count, 4, 'ATTRIBUTES', { componentType: 5121, type: 'VEC4' }),
  };
  if (name === 'skin') attributes.TEXCOORD_0 = add(Uint16Array.from(m.uv, (v) => Math.round(v * 65535)), m.count, 4, 'ATTRIBUTES', { componentType: 5123, normalized: true, type: 'VEC2' });
  g.materials.push({ name, pbrMetallicRoughness: { baseColorFactor: name === 'hard' ? [0.3, 0.3, 0.3, 1] : [...(name === 'glass' ? [0.1, 0.1, 0.1] : model.house[0]), 1], metallicFactor: 0, roughnessFactor: 0.4 } });
  m.lods.forEach((l, k) => {
    if (!l.length) return;
    g.meshes.push({ name, primitives: [{ attributes, indices: add(l, l.length, 4, 'TRIANGLES', { componentType: 5125, type: 'SCALAR' }), material: g.materials.length - 1 }] });
    g.nodes.push({ name, mesh: g.meshes.length - 1, scale: [unit, unit, unit] });
    g.scenes[k].nodes.push(g.nodes.length - 1);
  });
}
g.buffers[0].byteLength = at; g.buffers[1].byteLength = plain;
const json = Buffer.from(JSON.stringify(g)); const jl = Math.ceil(json.length / 4) * 4;
const head = Buffer.alloc(20); head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + jl + at, 8); head.writeUInt32LE(jl, 12); head.write('JSON', 16);
const mid = Buffer.alloc(8); mid.writeUInt32LE(at, 0); mid.write('BIN\0', 4);
const glb = Buffer.concat([head, json, Buffer.alloc(jl - json.length, ' '), mid, ...blob]);
writeFileSync(path.join(out, `${slug}.glb`), glb);

// ---------------------------------------------------------------- numbers beside it
const round = (v) => (typeof v === 'number' ? Number(v.toFixed(5)) : Array.isArray(v) ? v.map(round) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, q]) => [k, round(q)])) : v);
const { parts, palette, house, metal, nozzle, leaves, lights, bare, prop } = model;
writeFileSync(path.join(out, `${slug}.json`), JSON.stringify(round({ unit, lengthM: model.length, ppm: model.ppm, fan: model.fan, house, metal, bare, flex: model.flex, nozzle, leaves, prop, lights, palette, parts, coat: model.coat })));
const facts = path.join(root, 'lib/fly/finish/aircraft/facts.js');
let all = {}; try { all = { ...(await import(pathToFileURL(facts))).default }; } catch { /* the first one */ }
all[slug] = round({ lengthM: model.length, spanM: model.span, heightM: model.height, clearanceM: model.clearance, eye: model.eye, engines: model.engines, tips: model.tips, lights: model.lights, gear: model.gear, prop: model.prop, tail: model.tail, axles: model.axles, wing: model.wing, body: model.body, outline: model.outline });
writeFileSync(facts, `// Written by art/finish/aircraft/pack.mjs. Metres, origin = flight.pos, nose -z, y up.\nexport default {\n${Object.keys(all).sort().map((k) => `  '${k}': ${JSON.stringify(all[k])},`).join('\n')}\n};\n`);

/** Half size, averaged by hand: the alpha channels are livery roles, not coverage, so no resizer may multiply them in. */
async function half(file, kind) {
  const { data, info: { width: w, height: h, channels: n } } = await sharp(path.join(work, file)).raw().toBuffer({ resolveWithObject: true });
  const W = w / 2; const b = Buffer.alloc(W * (h / 2) * n);
  const lin = Float32Array.from({ length: 256 }, (_, i) => (kind === 'color' ? (i / 255 <= 0.04045 ? i / 3294.6 : ((i / 255 + 0.055) / 1.055) ** 2.4) : i / 255));
  const enc = (v) => Math.round((kind === 'color' ? (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055) : v) * 255);
  for (let y = 0; y < h / 2; y++) for (let x = 0; x < W; x++) {
    const i = (y * 2 * w + x * 2) * n; const v = [];
    for (let c = 0; c < n; c++) { const t = kind === 'color' && c === 3 ? null : lin; const q = [i, i + n, i + w * n, i + w * n + n].map((j) => (t ? t[data[j + c]] : data[j + c] / 255)); v.push((q[0] + q[1] + q[2] + q[3]) / 4); }
    if (kind === 'normal') { const l = Math.hypot(...v.map((q) => q * 2 - 1)) || 1; for (let c = 0; c < 3; c++) v[c] = (v[c] * 2 - 1) / l * 0.5 + 0.5; }
    for (let c = 0; c < n; c++) b[(y * W + x) * n + c] = kind === 'color' && c === 3 ? Math.round(v[c] * 255) : enc(v[c]);
  }
  await sharp(b, { raw: { width: W, height: h / 2, channels: n } }).png({ compressionLevel: 1 }).toFile(path.join(work, `half-${file}`));
}
if (!existsSync(path.join(work, 'col.png'))) { console.log(`${slug}.glb ${(glb.length / 1e6).toFixed(2)} MB, unit ${unit.toFixed(3)} m`); process.exit(0); }
await Promise.all([half('col.png', 'color'), half('orm.png', 'data'), half('nrm.png', 'normal')]);
let mb = 0;
const { width: full } = await sharp(path.join(work, 'col.png')).metadata(); // 4096, or half of it for a quick look
for (const [set, size, pre] of [['2k', full / 2, 'half-'], ['4k', full, '']]) {
  const maps = { array: false, wrap: 'clamp', aniso: 16, size, raw: set === '2k' }; // the first picture is only decoded, not compressed: sooner there
  mb += (await packTextures({ root: shelf, out: `public/finish/aircraft/${slug}/skin-${set}`, maps: { col: { kind: 'color', alpha: true, quality: 80, ...maps }, orm: { kind: 'data', quality: 78, ...maps }, nrm: { kind: 'normal', quality: 84, ...maps } }, layers: [{ name: slug, col: `${pre}col.png`, orm: `${pre}orm.png`, nrm: `${pre}nrm.png` }] }, work)).downloadMB;
}
console.log(`${slug}.glb ${(glb.length / 1e6).toFixed(2)} MB, unit ${unit.toFixed(3)} m, maps ${mb.toFixed(2)} MB`);
