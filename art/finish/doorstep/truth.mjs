/** A house for truth.py, with its laps and battens as real boards: node art/finish/doorstep/truth.mjs SHEET.mjs OUT (writes OUT.bin and OUT.json). */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildHouse } from '../../../lib/fly/finish/doorstep/house.js';
import { readKit } from '../../../lib/fly/finish/doorstep/kit.js';
import { KIND, PAINTS, SLOT } from '../../../lib/fly/finish/doorstep/slots.js';
import { split, unit, wide } from '../../../lib/fly/finish/doorstep/solid.js';

const [sheetPath, out] = process.argv.slice(2), sheet = (await import(pathToFileURL(path.resolve(sheetPath)))).default, bin = new URL('../../../public/finish/doorstep/kit.bin', import.meta.url), b = fs.existsSync(bin) ? fs.readFileSync(bin) : null;
const house = buildHouse(sheet, b && readKit(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))), names = Object.entries(SLOT), paint = (slot) => { const name = names.find(([, s]) => s === slot)[0]; return sheet.paints?.[name] ?? PAINTS[name]; };
const at = [], nor = [], tag = [], aux = [], idx = [], M = house.mesh, corner = (p, n, t, a) => { at.push(...p); nor.push(...n); tag.push(t); aux.push(...a); return at.length / 3 - 1; };
const flat = new Set(); // the big faces of siding and battens come in again as boards
for (let i = 0; i < M.t; i += 3) {
  const slot = M.tag[M.idx[i]] & 31, kind = paint(slot)[0], k = [0, 1, 2].map((j) => { const o = M.idx[i + j]; return { p: [...M.at.subarray(o * 3, o * 3 + 3)], n: [...M.nor.subarray(o * 3, o * 3 + 3)], a: [...M.aux.subarray(o * 2, o * 2 + 2)] }; });
  if ((kind === 'siding' || kind === 'boards') && Math.abs(k[0].n[1]) < 0.02) { flat.add(slot); continue; }
  if (kind === 'leaf' && M.eye[M.idx[i] * 4 + 2]) continue; // a bush without its skins
  idx.push(...k.map((q) => corner(q.p, q.n, slot, q.a)));
}
for (const f of house.faces) if (flat.has(f.slot) && Math.abs(f.n[1]) < 0.02) {
  const [kind, , how] = paint(f.slot), n = f.n, T = [n[2], 0, -n[0]], poly = f.p.map((q) => q.map((v) => v / 1000)), fan = (p, m) => { const c = p.map((q) => corner(q, m, f.slot, [0, 0])); for (let i = 1; i < c.length - 1; i++) idx.push(c[0], c[i], c[i + 1]); }, put = (p, z, m = n) => fan(p.map((q) => q.map((v, i) => v + n[i] * z(q))), m);
  if (kind === 'siding') {
    const [e, t] = how ?? [0.178, 0.0085], ys = poly.map((q) => q[1]); for (let k = Math.floor(Math.min(...ys) / e); k * e < Math.max(...ys); k++) { let [p] = split(poly, [0, 1, 0, (k + 1) * e]); p = p && split(p, [0, 1, 0, k * e])[1]; if (!p || wide(p) < 1e-6) continue; const out_ = (q) => t * (1 - (q[1] - k * e) / e); put(p, out_, unit([n[0], t / e, n[2]])); const low = p.filter((q) => Math.abs(q[1] - k * e) < 1e-4); if (low.length > 1) { const x = (q) => q[0] * T[0] + q[2] * T[2], s = low.sort((a, c) => x(a) - x(c)), a = s[0], c = s[s.length - 1]; fan([a, c, c.map((v, i) => v + n[i] * t), a.map((v, i) => v + n[i] * t)], [0, -1, 0]); } }
  } else {
    const [e, w, t] = how ?? [0.406, 0.05, 0.019], x = (q) => q[0] * T[0] + q[2] * T[2], xs = poly.map(x); put(poly, () => 0); for (let k = Math.floor(Math.min(...xs) / e); k * e < Math.max(...xs) + e; k++) { let [p] = split(poly, [...T, k * e + w / 2]); p = p && split(p, [...T, k * e - w / 2])[1]; if (!p || wide(p) < 1e-6) continue; put(p, () => t); for (const s of [-1, 1]) { const g = p.filter((q) => Math.abs(x(q) - k * e - s * w / 2) < 1e-4).sort((a, c) => a[1] - c[1]); if (g.length > 1) { const a = g[0], c = g[g.length - 1], r = [a, c, c.map((v, i) => v + n[i] * t), a.map((v, i) => v + n[i] * t)]; fan(s > 0 ? r.reverse() : r, T.map((v) => v * s)); } } }
  }
}
const parts = { at: Float32Array.from(at), nor: Float32Array.from(nor), aux: Float32Array.from(aux), tag: Uint32Array.from(tag), idx: Uint32Array.from(idx) }, head = {}; let o = 0; const list = Object.entries(parts).map(([k, a]) => { head[k] = [o, a.length]; o += a.byteLength; return Buffer.from(a.buffer); });
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true }); fs.writeFileSync(`${out}.bin`, Buffer.concat(list)); fs.writeFileSync(`${out}.json`, JSON.stringify({ parts: head, paints: names.map(([name, slot]) => [slot, ...paint(slot), name]).map(([slot, kind, rgb, how, name]) => ({ slot, name: typeof how === 'string' ? how : name, kind, id: KIND[kind], rgb, how: Array.isArray(how) ? how : null })), seed: sheet.seed ?? 0.5 })); console.log(out, house.triangles, 'as drawn,', idx.length / 3, 'with every board');
