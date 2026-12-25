/**
 * A picture of a landmark without the game: rays on the processor, the baked file, the drawn sheets, and the game's own
 * light and display curve (look.mjs). What it leaves out: rooms behind windows, clouds, the town around.
 *
 *   node art/finish/landmarks/view.mjs views.json out-folder
 *   views: [{ name, sites: ["one-wtc", ...], from: [e, up, s], to: [e, up, s], fov, w, h, sun: [azimuth, elevation], level, land,
 *             night: 1 (instead of sun), month, day, hour, sparkle, ground, lift: { id: metres }, city: 0..1, ss, gain, debug }]
 *   The first site is the origin; others stand where the map has them. level: 0, 1, 2. debug: back faces are magenta.
 *   A site may also be { id, lat, lon }: something that lies in the cache and not in sites.js, such as the town around.
 */
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import sharp from 'sharp';
import { BufferAttribute, BufferGeometry, DoubleSide, Ray, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { lampsOf, nightOf } from '../../../lib/fly/finish/landmarks/night.js';
import { BLOCK, FACADES, LIGHT_MAX, PLAIN, POSITION_UNIT, STRIDE, UV_UNIT } from '../../../lib/fly/finish/landmarks/surfaces.js';
import { SITES } from '../../../lib/fly/finish/landmarks/sites.js';
import { develop, hourLight } from './look.mjs';

const review = path.resolve(import.meta.dirname, '../../../../../../.graphics-review/finish'), cache = path.join(review, 'landmarks/cache');
await MeshoptDecoder.ready;
const RAD = Math.PI / 180, lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), LIN = Float32Array.from({ length: 256 }, (_, i) => lin(i / 255));
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const hash = (x, y, z) => { const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return s - Math.floor(s); };

const pictures = new Map();
/** A sheet of 512 and its halves down to one texel; `colour`: its first three channels turn linear. */
function halves(data, colour) {
  let n = 512, a = new Float32Array(n * n * 4); const levels = [];
  for (let i = 0; i < a.length; i++) a[i] = colour && (i & 3) < 3 ? LIN[data[i]] : data[i] / 255;
  for (;;) {
    levels.push([n, a]); if (n === 1) return levels;
    const m = n >> 1, b = new Float32Array(m * m * 4), row = n * 4;
    for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) { const from = 2 * y * row + 8 * x, to = (y * m + x) * 4; for (let c = 0; c < 4; c++) b[to + c] = (a[from + c] + a[from + 4 + c] + a[from + row + c] + a[from + row + 4 + c]) / 4; }
    n = m; a = b;
  }
}
async function picture(name) { // [mips of A linear + mask, mips of D]
  if (pictures.has(name)) return;
  const out = [];
  for (const map of ['A', 'D']) {
    const file = [path.join(review, 'landmarks/png'), path.join(review, 'city/png')].map((d) => path.join(d, `${name}-${map}.png`)).find((f) => existsSync(f)); if (!file) throw new Error(`no picture for ${name}`);
    out.push(halves(await sharp(file).ensureAlpha().raw().toBuffer(), map === 'A'));
  }
  pictures.set(name, out);
}
/** Between two sizes of a sheet, nearest texel: enough to judge, and quick. */
const texel = ([n, a], u, v) => { const i = ((Math.floor((v - Math.floor(v)) * n) % n) * n + (Math.floor((u - Math.floor(u)) * n) % n)) * 4; return [a[i], a[i + 1], a[i + 2], a[i + 3]]; };
const read = (levels, u, v, lod) => { const l = clamp(lod, 0, levels.length - 1), i = Math.floor(l), t = l - i, p = texel(levels[i], u, v); if (t < 0.02 || i + 1 >= levels.length) return p; const q = texel(levels[i + 1], u, v); return p.map((x, c) => mix(x, q[c], t)); };

const merc = (lat, lon) => [6378137 * lon * RAD, -6378137 * Math.asinh(Math.tan(lat * RAD))];
/** Everything of a view in one mesh, metres from its first site. */
function gather(view, sites) {
  const origin = merc(sites[0].lat, sites[0].lon), k = 1 / Math.cos(sites[0].lat * RAD), parts = [], wires = [], points = []; let nv = 0, ni = 0;
  for (const site of sites) {
    const meta = JSON.parse(readFileSync(path.join(cache, `${site.id}.json`))), bin = readFileSync(path.join(cache, `${site.id}.bin`)), l = meta.levels[view.level ?? 0], raw = new Uint8Array(l.vertices * STRIDE), idx = new Uint32Array(l.indices), at = merc(site.lat, site.lon), shift = [(at[0] - origin[0]) / k, view.lift?.[site.id] ?? 0, (at[1] - origin[1]) / k];
    l.v.forEach(([from, bytes], b) => MeshoptDecoder.decodeVertexBuffer(raw.subarray(b * BLOCK * STRIDE), Math.min(BLOCK, l.vertices - b * BLOCK), STRIDE, bin.subarray(from, from + bytes))); MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer), l.indices, 4, bin.subarray(l.i[0], l.i[0] + l.i[1]));
    parts.push({ raw, idx, shift, first: nv, n: l.vertices }); nv += l.vertices; ni += l.indices;
    const f = (m) => new Float32Array(bin.buffer.slice(bin.byteOffset + m[1], bin.byteOffset + m[1] + m[2])), W = f(meta.wires), P = f(meta.points), place = (a, i) => [a[i] + shift[0], a[i + 1] + shift[1], a[i + 2] + shift[2]];
    for (let i = 0; i < W.length; i += 8) wires.push([place(W, i), place(W, i + 3), W[i + 6], W[i + 7]]);
    for (let i = 0; i < P.length; i += 8) points.push([place(P, i), P[i + 3], P[i + 4], P[i + 5], P[i + 7]]);
  }
  const pos = new Float32Array(nv * 3), index = new Uint32Array(ni), bytes = new Uint8Array(nv * STRIDE), siteOf = new Uint8Array(nv); let q = 0;
  parts.forEach((p, s) => { const words = new Int32Array(p.raw.buffer); for (let v = 0; v < p.n; v++) { for (let c = 0; c < 3; c++) pos[(p.first + v) * 3 + c] = words[v * 9 + c] * POSITION_UNIT + p.shift[c]; siteOf[p.first + v] = s; } bytes.set(p.raw, p.first * STRIDE); for (const i of p.idx) index[q++] = i + p.first; });
  return { pos, index, bytes, siteOf, wires, points };
}

const [spec, outDir] = process.argv.slice(2); mkdirSync(outDir, { recursive: true });
for (const view of JSON.parse(readFileSync(spec, 'utf8'))) {
  const t0 = performance.now(), { w = 1280, h = 720, fov = 45, level = 0, ss = 1, from: E, to: T, ground = 0 } = view, sites = view.sites.map((id) => (id.id ? id : SITES.find((s) => s.id === id)) ?? (() => { throw new Error(id); })());
  const { pos, index, bytes, siteOf, wires, points } = gather(view, sites), position = new BufferAttribute(pos, 3), used = new Set(), i8 = new Int8Array(bytes.buffer), i16 = new Int16Array(bytes.buffer), ray = new Ray(), sunRay = new Ray();
  const geo = new BufferGeometry(); geo.setAttribute('position', position); geo.setIndex(new BufferAttribute(index, 1)); const bvh = new MeshBVH(geo, { maxLeafTris: 5 }), ids = geo.index.array;
  for (let v = 0; v < bytes.length; v += STRIDE) used.add(bytes[v + 26] === 1 || bytes[v + 26] === 2 ? 256 + bytes[v + 24] : bytes[v + 24]);
  for (const u of used) for (const name of u < 256 ? [PLAIN[u].name] : ["shaft", "trim"].map((s) => `${FACADES[u - 256].like ?? FACADES[u - 256].name}-${s}`)) await picture(name);
  // Lattice sheets: a ray goes on through the holes, and they throw no shadow.
  const holes = (v) => bytes[v * STRIDE + 26] === 0 && PLAIN[bytes[v * STRIDE + 24]].holes, dense = []; for (let i = 0; i < ids.length; i += 3) if (!holes(ids[i])) dense.push(ids[i], ids[i + 1], ids[i + 2]);
  const shut = new BufferGeometry(); shut.setAttribute('position', position); shut.setIndex(new BufferAttribute(new Uint32Array(dense), 1)); const shade = new MeshBVH(shut, { maxLeafTris: 5 });
  const P3 = (v) => [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]], uvOf = (v) => [i16[v * 18 + 8] * UV_UNIT, i16[v * 18 + 9] * UV_UNIT];
  /** Where a hit lies in its triangle, and how many sheets a metre has there. */
  const inside = (hit) => {
    const f = hit.faceIndex * 3, [a, b, c] = [ids[f], ids[f + 1], ids[f + 2]], A = P3(a), e1 = P3(b).map((v, i) => v - A[i]), e2 = P3(c).map((v, i) => v - A[i]), ep = [hit.point.x - A[0], hit.point.y - A[1], hit.point.z - A[2]];
    const d00 = dot(e1, e1), d01 = dot(e1, e2), d11 = dot(e2, e2), d20 = dot(ep, e1), d21 = dot(ep, e2), den = d00 * d11 - d01 * d01 || 1e-12, wb = (d11 * d20 - d01 * d21) / den, wc = (d00 * d21 - d01 * d20) / den, wa = 1 - wb - wc;
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], l = Math.hypot(...n) || 1, [ua, ub, uc] = [uvOf(a), uvOf(b), uvOf(c)], span = Math.abs((ub[0] - ua[0]) * (uc[1] - ua[1]) - (ub[1] - ua[1]) * (uc[0] - ua[0]));
    return { a, b, c, wa, wb, wc, flat: n.map((v) => v / l), uv: [ua[0] * wa + ub[0] * wb + uc[0] * wc, ua[1] * wa + ub[1] * wb + uc[1] * wc], dense: Math.sqrt(span / Math.max(l, 1e-9)) };
  };
  const first = (r, chance, px) => {
    for (let from = 0, n = 0; n < 40; n++) {
      const hit = bvh.raycastFirst(r, DoubleSide, from); if (!hit) return null; const q = inside(hit); if (!holes(q.a)) return [hit, q];
      // Both faces of such a sheet lie in one place: either may be found first.
      if (read(pictures.get(PLAIN[bytes[q.a * STRIDE + 24]].name)[1], q.uv[0], q.uv[1], Math.log2(Math.max(1e-3, hit.distance * px * q.dense * 512)))[1] > chance) return [hit, q]; from = hit.distance + 0.004;
    }
    return null;
  };
  const fw = new Vector3(T[0] - E[0], T[1] - E[1], T[2] - E[2]).normalize(), rt = new Vector3().crossVectors(fw, new Vector3(0, 1, 0)).normalize(), up = new Vector3().crossVectors(rt, fw), th = Math.tan((fov * RAD) / 2), W = w * ss, H = h * ss, px = (2 * th) / H;
  const [az, el] = view.sun ?? (view.night ? [255, -14] : [225, 38]), light = hourLight({ az, el, forward: [fw.x, fw.y, fw.z], agl: E[1] - ground, city: view.city ?? 0.6 }), sun = light.keyDir, lamps01 = nightOf(Math.sin(el * RAD));
  const LAMPS = sites.map((site) => lampsOf(site, lamps01, { month: view.month ?? 12, day: view.day ?? 24, hour: view.hour ?? 19, weekday: view.weekday ?? 4, sparkle: view.sparkle ?? 0 }));
  const lit = (p, n) => { sunRay.origin.set(p[0] + n[0] * 0.08, p[1] + n[1] * 0.08, p[2] + n[2] * 0.08); sunRay.direction.set(...sun); return !shade.raycastFirst(sunRay, DoubleSide); };
  const mirror = (d) => (d[1] > 0 ? light.sky(d) : light.sky([d[0], 0.02, d[2]]).map((v, i) => v * 0.28 + light.sunE[i] * (0.02 + 0.06 * Math.max(0, sun[1]))));
  const buf = new Float32Array(W * H * 3), depth = new Float32Array(W * H).fill(1e9);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const sx = (2 * (x + 0.5) / W - 1) * th * W / H, sy = (1 - 2 * (y + 0.5) / H) * th;
    ray.origin.set(...E); ray.direction.set(fw.x + rt.x * sx + up.x * sy, fw.y + rt.y * sx + up.y * sy, fw.z + rt.z * sx + up.z * sy).normalize();
    const d = [ray.direction.x, ray.direction.y, ray.direction.z], found = first(ray, level ? hash(x, y, 1) : 0.5, px), g = d[1] < 0 ? (ground - E[1]) / d[1] : Infinity; let c, away;
    if (found && found[0].distance < g) {
      const [hit, q] = found, { a, b, c: e, wa, wb, wc, flat, uv } = q, bb = a * STRIDE, at = (off, i) => bytes[a * STRIDE + off + i] * wa + bytes[b * STRIDE + off + i] * wb + bytes[e * STRIDE + off + i] * wc; away = depth[y * W + x] = hit.distance;
      let n = [0, 1, 2].map((i) => i8[a * STRIDE + 12 + i] * wa + i8[b * STRIDE + 12 + i] * wb + i8[e * STRIDE + 12 + i] * wc); const nl = (Math.hypot(...n) || 1) * (holes(a) && dot(n, d) > 0 ? -1 : 1); n = n.map((v) => v / nl);
      const p = [hit.point.x, hit.point.y, hit.point.z], back = dot(flat, d) > 0, tint = [0, 1, 2].map((i) => LIN[bytes[bb + 20 + i]]), open = at(20, 3) / 255, flood = [0, 1, 2].map((i) => (at(32, i) / 255) ** 2 * LIGHT_MAX), layer = bytes[bb + 24], kind = bytes[bb + 26], wall = kind === 1 || kind === 2, lamp = LAMPS[siteOf[a]];
      const facing = Math.min(1, Math.abs(dot(n, d))), lod = Math.log2(Math.max(1e-3, (hit.distance * px * q.dense * 512 * (wall ? 0.25 : 1)) / Math.max(0.15, Math.abs(dot(flat, d))) ** 0.5)), F = FACADES[layer];
      let s, D, glass = 0, proud = 1, st = 0;
      if (wall) { const N = bytes[bb + 27]; st = clamp(Math.floor(uv[1]), 0, N - 1); const fy = clamp(uv[1] - st, 0.01, 0.99); let trim = 1; const row = kind === 1 && st === 0 ? 0 : kind === 1 && st === 1 && N > 4 ? 1 : st === N - 1 && N > 1 ? 2 : ((trim = 0), st % 3), pic = pictures.get(`${F.like ?? F.name}-${trim ? 'trim' : 'shaft'}`); s = read(pic[0], uv[0] / 4, (row + fy) / 4, lod); D = read(pic[1], uv[0] / 4, (row + fy) / 4, lod); glass = D[1]; proud = 0.1 + 1.05 * smooth(0.385, 0.5, D[3]); }
      else { const pic = pictures.get(PLAIN[layer].name); s = read(pic[0], uv[0], uv[1], lod); D = read(pic[1], uv[0], uv[1], lod); }
      const albedo = [0, 1, 2].map((i) => mix(s[i], s[i] * 2 * tint[i], s[3])), metal = wall ? 0 : (D[1] * bytes[bb + 28]) / 255, rough = wall ? D[0] : clamp((D[0] * bytes[bb + 29]) / 128, 0.05, 1), ao = D[2] * open;
      const nd = dot(n, sun), sunny = nd > 0 && dot(flat, sun) * (back ? -1 : 1) > 0 && lit(p, back ? flat.map((v) => -v) : flat) ? nd : 0, amb = light.ambient(n), R = d.map((v, i) => v - 2 * dot(d, n) * n[i]), seen = mirror(R);
      // The sun's glint on steel: GGX, as three does it.
      let glint = 0; if (sunny && metal > 0.02) { const half = sun.map((v, i) => v - d[i]), hl = Math.hypot(...half), nh = clamp(dot(n, half) / hl), a2 = rough ** 4; glint = Math.min(40, a2 / (Math.PI * (nh * nh * (a2 - 1) + 1) ** 2) * 0.25 / Math.max(0.05, facing)); }
      const f0 = wall ? F.glass[0] : 0, shine = wall ? glass * (f0 + (1 - f0) * (1 - facing) ** 5) : metal * (1 - 0.55 * rough), hue = wall && f0 > 0.2 ? tint.map((v) => mix(1, v / Math.max(...tint, 0.02), 0.55)) : [1, 1, 1];
      const flare = wall ? Math.max(0, dot(R, sun)) ** 420 * 2.5 * (sunny ? 1 : 0) : 0, room = wall && lamps01 > 0 && F.use && glass > 0.4 && hash(F.use === 2 ? Math.floor(uv[0] / 6) : Math.floor(uv[0]), st, layer + 3) < 0.4 ? (0.15 + 0.85 * hash(Math.floor(uv[0]), st, 9)) * lamps01 * glass : 0;
      c = albedo.map((v, i) => {
        let r = (v / Math.PI) * (1 - metal) * (1 - glass) * (light.sunE[i] * sunny * (1 + 0.35 * (ao - 1)) + amb[i] * mix(0.45, 1, ao));
        r += shine * (wall ? seen[i] * hue[i] : seen[i] * v * (1 + 0.6 * (1 - facing) ** 5)) * mix(0.35, 1, ao) + glint * v * metal * light.sunE[i] * nd + flare * light.sunE[i] * shine;
        r += v * (flood[0] * lamp[0][i] + flood[1] * lamp[1][i] + flood[2] * lamp[2][i]) * (1 - glass) * proud * mix(0.55, 1, ao) + room * [1, 0.8, 0.55][i];
        return kind === 3 ? r + (tint[i] * lamp[bytes[bb + 31]][i] * bytes[bb + 27] * D[2]) / 64 : r;
      });
      if (back && view.debug && !holes(a)) c = [1, 0, 1];
    } else if (g < 90000) {
      away = depth[y * W + x] = g; const p = [E[0] + d[0] * g, ground, E[2] + d[2] * g], clear = g < 8000 && sun[1] > 0 ? (lit(p, [0, 1, 0]) ? 1 : 0) : 1, amb = light.ambient([0, 1, 0]), fr = 0.02 + 0.98 * (1 - Math.min(1, -d[1])) ** 5, r = light.sky([d[0], -d[1], d[2]]);
      c = (view.land ? [0.13, 0.125, 0.11] : [0.012, 0.03, 0.04]).map((v, i) => (v / Math.PI) * (light.sunE[i] * Math.max(0, sun[1]) * clear + amb[i]) + (view.land ? 0 : r[i] * fr * 0.7));
    } else { c = light.sky(d); away = 0; }
    const air = Math.exp(-away * 0.000024), haze = light.sky([d[0], 0.01, d[2]]); for (let i = 0; i < 3; i++) buf[(y * W + x) * 3 + i] = c[i] * air + haze[i] * (1 - air) * 0.85;
  }
  // Cables and lamps over the picture, tested against the depth; the lamps by the formula of lights.js.
  const project = (p) => { const v = new Vector3(p[0] - E[0], p[1] - E[1], p[2] - E[2]), z = v.dot(fw); return [(v.dot(rt) / z / (th * W / H) * 0.5 + 0.5) * W, (0.5 - (v.dot(up) / z / th) * 0.5) * H, z]; };
  const put = (x, y, z, c, a) => { x = Math.floor(x); y = Math.floor(y); if (x < 0 || y < 0 || x >= W || y >= H || z > depth[y * W + x] + 0.05) return; const o = (y * W + x) * 3; for (let i = 0; i < 3; i++) buf[o + i] = a < 0 ? buf[o + i] - c[i] * a : mix(buf[o + i], c[i], a); };
  const side = light.ambient([0.7, 0, 0.7]);
  for (const [a, b, r, rgb] of wires) { const P = project(a), Q = project(b); if (P[2] < 1 || Q[2] < 1) continue; const L = Math.hypot(Q[0] - P[0], Q[1] - P[1]), n = Math.min(4000, Math.ceil(L)), col = [16, 8, 0].map((s, i) => (LIN[(rgb >> s) & 255] / Math.PI) * (light.sunE[i] * 0.45 + side[i])); for (let i = 0; i <= n; i++) { const t = i / Math.max(1, n), z = 1 / ((1 - t) / P[2] + t / Q[2]), wide = (2 * r) / (z * px), x = P[0] + (Q[0] - P[0]) * t, y = P[1] + (Q[1] - P[1]) * t; if (wide <= 1) put(x, y, z, col, Math.min(1, wide)); else for (let j = 0; j < wide; j++) put(x, y + j - wide / 2, z, col, 1); } }
  if (lamps01) for (const [p, size, power, kind, rgb] of points) { if (kind === 3 && !view.sparkle) continue; if (kind === 3 && hash(p[0], p[1], p[2]) > 0.1) continue; if (kind === 2 || kind === 6 || kind === 7 || (kind === 5 && !LAMPS[0][2].some((v) => v > 0))) continue; const Q = project(p); if (Q[2] < 1) continue; const wide = size / (Q[2] * px), core = Math.max(0.8, wide), R = Math.ceil(core * 3.2 + 1), tint = [16, 8, 0].map((s) => (((rgb >> s) & 255) / 255) ** 2 * power * 9 * lamps01 * Math.min(1, wide / 0.8) ** 1.15); for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const e = Math.hypot(i, j), a = clamp(core + 0.5 - e) + 0.16 * Math.exp(-((e / (core * 1.35 + 0.5)) ** 2) * 1.3); if (a > 0.002) put(Q[0] + i, Q[1] + j, Q[2], tint, -a); } }
  await sharp(develop(buf, W, H, light, view.gain), { raw: { width: W, height: H, channels: 3 } }).resize(w, h).jpeg({ quality: 92 }).toFile(path.join(outDir, `${view.name}.jpg`));
  console.log(`${view.name}: ${(index.length / 3000).toFixed(0)}k triangles, ${((performance.now() - t0) / 1000).toFixed(1)} s`);
}
