/**
 * Turns the shape scripts into what the game loads: public/finish/landmarks/<place>-<hash>.bin and places.json.
 *
 *   node art/finish/landmarks/bake.mjs newyork [landmark id ...] [--quick] [--cache] [--out=folder]
 *
 * With ids only those are made again, the rest of the place comes from the cache. --cache stops there: view.mjs reads it,
 * and a server that runs keeps its file. --out writes the place to another folder, for the lab. For every level of detail:
 * light from the open sky and from the floodlights per vertex, by ray; equal vertices joined; positions in 5 mm
 * steps; packed with meshopt. See lib/fly/finish/landmarks/file.js for the layout.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { deflateRawSync } from 'node:zlib';
import { MeshoptEncoder } from 'meshoptimizer';
import { BufferAttribute, BufferGeometry, DoubleSide, Ray, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { BLOCK, FACADES, KIND, LIGHT_MAX, PLAIN, POSITION_UNIT, STRIDE, UV_UNIT, facadeIndex, plainIndex } from '../../../lib/fly/finish/landmarks/surfaces.js';
import { PLACES, SITES } from '../../../lib/fly/finish/landmarks/sites.js';
import { Kit } from './kit.mjs';
import { studioModel } from './studio/lighting.mjs';
import { groundAt } from './measure.mjs';

const here = import.meta.dirname, aside = process.argv.find((a) => a.startsWith('--out='))?.slice(6), out = aside ?? path.resolve(here, '../../../public/finish/landmarks'), cache = path.resolve(here, '../../../../../../.graphics-review/finish/landmarks/cache');
const [place, ...rest] = process.argv.slice(2), quick = rest.includes('--quick'), only = rest.filter((a) => !a.startsWith('--'));
await MeshoptEncoder.ready;

/** Directions of a hemisphere, evenly spread and weighted to the normal. */
const RAYS = quick ? 16 : 48;
const SKY = Array.from({ length: RAYS }, (_, i) => { const u = (i + 0.5) / RAYS, r = Math.sqrt(u), t = i * 2.399963; return [r * Math.cos(t), r * Math.sin(t), Math.sqrt(1 - u)]; });

/** How strong a surface shines or is lit at height y: a number, or [amount, height it is counted from, metres upwards in which it falls to a third; below 0: downwards]. */
const strength = (v, y) => (Array.isArray(v) ? v[0] * Math.exp(-Math.max(0, (y - v[1]) * Math.sign(v[2])) / Math.abs(v[2])) : v ?? 0);

function light(k, { reach = 24, ground = null }) {
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(k.P), 3));
  // A sheet full of holes shades nothing by itself.
  const open_ = k.surfaces.map((s) => s.sheet !== undefined && !!PLAIN[plainIndex[s.sheet]]?.holes), solid = []; for (let i = 0; i < k.I.length; i += 3) if (!open_[k.S[k.I[i]]]) solid.push(k.I[i], k.I[i + 1], k.I[i + 2]);
  geo.setIndex(new BufferAttribute(new Uint32Array(solid), 1));
  const bvh = new MeshBVH(geo, { maxLeafTris: 6 }), ray = new Ray(), count = k.P.length / 3, seen = new Map(), sky = new Uint8Array(count), glow = new Uint8Array(count * 3);
  const o = ray.origin, d = ray.direction, to = new Vector3();
  for (let v = 0; v < count; v++) {
    const p = k.P.slice(v * 3, v * 3 + 3), n = k.N.slice(v * 3, v * 3 + 3), s = k.surfaces[k.S[v]], own = [strength(s.lit, p[1]), strength(s.crown, p[1])], key = `${p.map((q) => Math.round(q * 50))},${n.map((q) => Math.round(q * 20))},${own}`;
    let r = seen.get(key);
    if (!r) {
      o.set(p[0] + n[0] * 0.06, p[1] + n[1] * 0.06, p[2] + n[2] * 0.06);
      const a = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], t = new Vector3(...a).cross(to.set(...n)).normalize(), b = new Vector3(...n).cross(t);
      let open = 0;
      for (const q of SKY) {
        d.set(t.x * q[0] + b.x * q[1] + n[0] * q[2], t.y * q[0] + b.y * q[1] + n[1] * q[2], t.z * q[0] + b.z * q[1] + n[2] * q[2]).normalize();
        const hit = bvh.raycastFirst(ray, DoubleSide, 0, reach);
        let far = hit ? hit.distance : reach;
        if (ground !== null && d.y < -1e-3) far = Math.min(far, Math.max(0, (o.y - ground) / -d.y) * 1.6); // the ground sends light back
        open += Math.min(1, far / reach) ** 0.6;
      }
      const lit = [...own, 0]; // steel lit from inside glows on every side
      for (const l of k.lamps) {
        to.set(l.p[0] - o.x, l.p[1] - o.y, l.p[2] - o.z); const far = to.length(); if (far > 170 || far < 1e-3) continue;
        d.copy(to).divideScalar(far); const facing = d.x * n[0] + d.y * n[1] + d.z * n[2]; if (facing <= 0.01) continue;
        const beam = -(d.x * l.d[0] + d.y * l.d[1] + d.z * l.d[2]), edge = Math.min(1, Math.max(0, (beam - l.cos) / (1 - l.cos) * 2.2)); if (edge <= 0) continue;
        const e = (l.power * 100 * facing * edge * edge * (3 - 2 * edge)) / (far * far + l.size * l.size * 9); if (e < 0.004) continue;
        if (bvh.raycastFirst(ray, DoubleSide, 0, far - 0.35)) continue;
        lit[l.group] += e;
      }
      seen.set(key, r = [Math.round((open / SKY.length) * 255), ...lit.map((e) => Math.round(Math.sqrt(Math.min(1, e / LIGHT_MAX)) * 255))]);
    }
    sky[v] = r[0]; glow.set(r.slice(1), v * 3);
  }
  return { sky, glow };
}

const clampByte = (v) => Math.max(0, Math.min(255, Math.round(v)));
/** One level as interleaved vertices of 36 bytes and an index. */
function pack(k, lit, wobble) {
  const count = k.P.length / 3, buf = new ArrayBuffer(count * STRIDE), i32 = new Int32Array(buf), i16 = new Int16Array(buf), i8 = new Int8Array(buf), u8 = new Uint8Array(buf);
  for (let v = 0; v < count; v++) {
    const s = k.surfaces[k.S[v]], b = v * STRIDE, facade = s.facade !== undefined, w = k.W.slice(v * 4, v * 4 + 4);
    const layer = facade ? facadeIndex[s.facade] : plainIndex[s.sheet]; if (layer === undefined) throw new Error(`unknown surface ${JSON.stringify(s)}`);
    for (let c = 0; c < 3; c++) { i32[b / 4 + c] = Math.round(k.P[v * 3 + c] / POSITION_UNIT); i8[b + 12 + c] = Math.round(k.N[v * 3 + c] * 127); }
    for (let c = 0; c < 2; c++) { const q = Math.round(k.U[v * 2 + c] / UV_UNIT); if (Math.abs(q) > 32767) throw new Error(`uv out of range: ${k.U[v * 2 + c]} on ${JSON.stringify(s)}`); i16[(b + 16) / 2 + c] = q; }
    u8.set([k.C[v * 3], k.C[v * 3 + 1], k.C[v * 3 + 2], lit.sky[v]], b + 20);
    u8.set([layer, s.seed ?? 0, facade ? w[3] : s.glow !== undefined ? KIND.glow : KIND.plain, facade ? w[0] : clampByte(strength(s.glow, k.P[v * 3 + 1]) * 64)], b + 24);
    u8.set([facade ? clampByte(w[1] * 32) : clampByte((s.metal ?? 1) * 255), facade ? clampByte(w[2] * 32) : clampByte((s.rough ?? 1) * 128), wobble ? 1 : 0, s.group ?? 0], b + 28);
    u8.set([lit.glow[v * 3], lit.glow[v * 3 + 1], lit.glow[v * 3 + 2], 0], b + 32);
  }
  // Equal vertices joined, then ordered for the card.
  const map = new Map(), remap = new Uint32Array(count), keep = [], words = new Uint32Array(buf);
  for (let v = 0; v < count; v++) { const key = words.slice(v * 9, v * 9 + 9).join(); let i = map.get(key); if (i === undefined) { map.set(key, i = keep.length); keep.push(v); } remap[v] = i; }
  const vertices = new Uint8Array(keep.length * STRIDE); keep.forEach((v, i) => vertices.set(u8.subarray(v * STRIDE, (v + 1) * STRIDE), i * STRIDE));
  const index = new Uint32Array(k.I.length); let n = 0;
  for (let i = 0; i < k.I.length; i += 3) { const [a, b, c] = [remap[k.I[i]], remap[k.I[i + 1]], remap[k.I[i + 2]]]; if (a !== b && b !== c && a !== c) { index[n++] = a; index[n++] = b; index[n++] = c; } }
  const [order, used] = MeshoptEncoder.reorderMesh(index.subarray(0, n), true, true), sorted = new Uint8Array(used * STRIDE), done = index.slice(0, n);
  for (let v = 0; v < keep.length; v++) if (order[v] !== 0xffffffff) sorted.set(vertices.subarray(v * STRIDE, (v + 1) * STRIDE), order[v] * STRIDE);
  return { vertices: sorted, index: done, count: used };
}

/** Where a bridge leaves room: its lowest underside and its road every 20 m, and the spans between its piers (lines.js, bridge-line.js). */
function clearances(k, { yaw, line }) {
  const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(new Float32Array(k.P), 3)); geo.setIndex(new BufferAttribute(new Uint32Array(k.I), 1));
  const bvh = new MeshBVH(geo, { maxLeafTris: 6 }), ray = new Ray(), c = Math.cos((yaw * Math.PI) / 180), s = Math.sin((yaw * Math.PI) / 180), along = line.points.map(([e, z]) => e * c + z * s), wide = line.half - 6;
  const cast = (x, z, y, up) => { ray.origin.set(x * c - z * s, y, x * s + z * c); ray.direction.set(0, up, 0); return bvh.raycastFirst(ray, DoubleSide)?.point.y; };
  const under = (x) => { let low = Infinity; for (let z = -wide; z <= wide; z += 2) low = Math.min(low, cast(x, z, 3, 1) ?? Infinity); return low; };
  // Does anything stand between x and x + 2 at the height one flies: a pier, a column, an anchorage?
  const stands = (x) => { const high = under(x) - 9; for (let z = -wide; z <= wide; z += 0.9) for (const y of [7, 14, 21, high]) { ray.origin.set(x * c - z * s, y, x * s + z * c); ray.direction.set(c, 0, s); if (bvh.raycastFirst(ray, DoubleSide, 0, 2)) return true; } return false; };
  const free = (y) => y > 22 && y < 1e3, step = 20, from = Math.ceil(along[0] / step) * step, soffit = [], road = [], spans = [];
  for (let x = from; x <= along[along.length - 1]; x += step) { const y = stands(x - 2) || stands(x) ? 0 : under(x); soffit.push(free(y) ? Math.floor(y * 10) / 10 : 0); road.push(Math.round((cast(x, line.lane ?? 6, 400, -1) ?? 0) * 10) / 10); }
  for (let x = along[0], start = null, low = Infinity; x <= along[along.length - 1] + 2; x += 2) {
    const y = x > along[along.length - 1] || stands(x) ? 0 : under(x);
    if (free(y)) { start ??= x; low = Math.min(low, y); } else if (start !== null) { if (x - start >= 40) spans.push([Math.round(start), Math.round(x - 2), Math.floor(low * 10) / 10]); start = null; low = Infinity; }
  }
  return { from, step, soffit, road, spans: spans.sort((a, b) => b[1] - b[0] - (a[1] - a[0])) };
}

async function make(site) {
  const file = path.join(cache, `${site.id}.json`), bin = path.join(cache, `${site.id}.bin`);
  if (only.length && !only.includes(site.id) && existsSync(file)) return { meta: JSON.parse(readFileSync(file)), blob: readFileSync(bin) };
  const t0 = performance.now(), blobs = [], meta = { id: site.id, levels: [], solids: [] };
  const build = site.make === 'blender' ? await studioModel(site)
    : (await import(pathToFileURL(path.join(here, place, `${site.make ?? site.id}.mjs`)).href)).default;
  let at = 0; const push = (bytes) => { const from = at; blobs.push(bytes); at += bytes.byteLength; const pad = (4 - (at % 4)) % 4; if (pad) { blobs.push(new Uint8Array(pad)); at += pad; } return [from, bytes.byteLength]; };
  const kits = [0, 1, 2].map((lod) => { const k = new Kit(lod); k.at([0, 0, 0], site.yaw ?? 0, () => build(k, site)); if (site.foot === 'ground' && lod < 2 && !site.hand && !site.turn) k.skirt(6); return k; }), box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const k of kits) {
    k.lamps = kits[0].lamps;
    const p = pack(k, light(k, site.light ?? {}), site.bend === 'line');
    for (let i = 0; i < k.P.length; i++) { box[i % 3] = Math.min(box[i % 3], k.P[i]); box[3 + (i % 3)] = Math.max(box[3 + (i % 3)], k.P[i]); }
    const blocks = Array.from({ length: Math.ceil(p.count / BLOCK) }, (_, b) => p.vertices.subarray(b * BLOCK * STRIDE, Math.min(p.count, (b + 1) * BLOCK) * STRIDE));
    meta.levels.push({ vertices: p.count, indices: p.index.length, v: blocks.map((b) => push(MeshoptEncoder.encodeVertexBuffer(b, b.length / STRIDE, STRIDE))), i: push(MeshoptEncoder.encodeIndexBuffer(new Uint8Array(p.index.buffer, p.index.byteOffset, p.index.byteLength), p.index.length, 4)) });
  }
  meta.box = box.map((v) => Math.round(v * 10) / 10);
  // What one can hit: the middle level, piece by piece.
  const c = kits[site.solid ?? 1], solids = [...(c.solids.length ? c.solids : [{ name: site.id, first: 0, last: c.I.length }]).map((s) => ({ name: s.name, P: c.P, I: c.I.slice(s.first, s.last) })), ...c.hidden];
  for (const s of solids) {
    const map = new Map(), pos = [], idx = []; for (const v of s.I) { const q = s.P.slice(v * 3, v * 3 + 3).map((x) => Math.round(x * 50) / 50), key = q.join(); let j = map.get(key); if (j === undefined) { map.set(key, j = pos.length / 3); pos.push(...q); } idx.push(j); }
    const box = [0, 1, 2].flatMap((a) => { const v = pos.filter((_, i) => i % 3 === a); return [v.reduce((m, x) => Math.min(m, x), Infinity), v.reduce((m, x) => Math.max(m, x), -Infinity)]; });
    meta.solids.push({ name: s.name, box, vertices: pos.length / 3, indices: idx.length, v: push(new Uint8Array(new Float32Array(pos).buffer)), i: push(new Uint8Array(new Uint32Array(idx).buffer)) });
  }
  const near = kits[0], wires = new Float32Array(near.wires.flatMap((w) => [...w.a, ...w.b, w.r, (w.rgb[0] << 16) | (w.rgb[1] << 8) | w.rgb[2]])), hex = (c) => parseInt(c.slice(1), 16);
  meta.wires = [near.wires.length, ...push(new Uint8Array(wires.buffer))];
  meta.points = [near.points.length, ...push(new Uint8Array(new Float32Array(near.points.flatMap((p) => [...p.p, p.size, p.power, p.kind, p.group, hex(p.color)])).buffer))];
  if (site.line) meta.line = clearances(kits[1], site);
  const blob = Buffer.concat(blobs);
  mkdirSync(cache, { recursive: true }); writeFileSync(file, JSON.stringify(meta)); writeFileSync(bin, blob);
  console.log(`${site.id}: ${meta.levels.map((l) => `${(l.indices / 3 / 1000).toFixed(1)}k`).join(' / ')} triangles, ${meta.solids.length} solids, ${meta.wires[0]} wires, ${meta.points[0]} lamps, ${(blob.length / 1024).toFixed(0)} KB, ${((performance.now() - t0) / 1000).toFixed(1)} s`);
  return { meta, blob };
}

const sites = SITES.filter((s) => s.place === place && (PLACES[place].off || s.enabled !== false)); if (!sites.length) throw new Error(`no sites for ${place}`);
const parts = []; let base = 0;
for (const site of sites) { const { meta, blob } = await make(site); meta.base = base; base += blob.length; parts.push([meta, blob]); if (site.foot === 'ground') meta.ground = Math.round((await groundAt(site.lat, site.lon)) * 10) / 10; }
if (rest.includes('--cache')) process.exit(0);
const head = Buffer.from(JSON.stringify(parts.map(([m]) => m))), pad = Buffer.alloc((4 - (head.length % 4)) % 4, 32);
const plain = Buffer.concat([Buffer.from('LMK1'), Buffer.from(new Uint32Array([head.length + pad.length]).buffer), head, pad, ...parts.map(([, b]) => b)]);
const file = deflateRawSync(plain, { level: 9 });
mkdirSync(out, { recursive: true });
const name = `${place}-${createHash('sha256').update(file).digest('hex').slice(0, 8)}.bin`;
const list = path.join(out, 'places.json'), index = existsSync(list) ? JSON.parse(readFileSync(list)) : {}, before = index[place];
writeFileSync(path.join(out, name), file);
index[place] = name;
writeFileSync(list, JSON.stringify(index));
if (before && before !== name) rmSync(path.join(out, before), { force: true });
if (aside) process.exit(0);
const table = path.resolve(here, '../../../lib/fly/finish/landmarks/lines.js'), { LINES } = await import(pathToFileURL(table).href);
for (const [m] of parts) if (m.line) LINES[m.id] = m.line;
writeFileSync(table, `/** Written by art/finish/landmarks/bake.mjs, read by bridge-line.js. */\nexport const LINES = {\n${Object.keys(LINES).sort().map((id) => `  '${id}': ${JSON.stringify(LINES[id])},`).join('\n')}\n};\n`);
console.log(`${name}: ${(plain.length / 1024).toFixed(0)} KB, ${(file.length / 1024).toFixed(0)} on the wire, ${parts.length} landmarks`);
