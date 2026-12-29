/** One's own cockpit (lib/fly/finish/cockpit/) as whoever leaves it sees it, in numbers: its file as triangles in body metres, and a small picture drawn by the processor that knows how far away everything in it is. */
import { readFileSync } from 'node:fs';
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { imp } from './_physics-world.mjs';

const { unpackInterior } = await imp('finish/cockpit/unpack.js'), { MODELLED, SEATS } = await imp('finish/cockpit/seats.js'), { unpackHero } = await imp('finish/aircraft/unpack.js'), { heroSlug } = await imp('finish/aircraft/models.js');
const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js'); await MeshoptDecoder.ready;
const file = (p) => readFileSync(new URL(`../../public/finish/${p}`, import.meta.url));

/** The cockpit of a type: at (body metres), cabin (its own metres), stuff (by number in kit.py) and part of every corner; index; ranges: { solid, canopy, ... } as [from, count]. */
export async function cabinOf(id) {
  const { info, arrays, index } = await unpackInterior(file(`cockpit/${MODELLED[id]}.bin`)), { centre: c, half: h, vertices: n, eye = [0, 0, 0] } = info, cabin = new Float32Array(3 * n), at = new Float32Array(3 * n), stuff = new Uint8Array(n), part = new Uint8Array(n), ranges = {}; let from = 0;
  for (let i = 0; i < n; i++) { for (let a = 0; a < 3; a++) { cabin[3 * i + a] = c[a] + (arrays.position[4 * i + a] / 32767) * h[a]; at[3 * i + a] = cabin[3 * i + a] - eye[a] + SEATS[id].eye[a]; } stuff[i] = arrays.aAlb[4 * i + 3]; part[i] = arrays.position[4 * i + 3] & 63; }
  for (const [name, count] of [['solid', info.opaque], ['labels', info.labels], ['glass', info.glass], ['canopy', info.canopy]]) { ranges[name] = [from, count]; from += count; }
  return { info, at, cabin, stuff, part, index, ranges, names: Object.keys(info.parts) };
}
/** Of the aircraft's model at its finest: want(part's name, mesh) -> corners in body metres. */
export function modelOf(id, want) {
  const slug = heroSlug(id), info = JSON.parse(file(`aircraft/${slug}/${slug}.json`)), raw = file(`aircraft/${slug}/${slug}.glb`), out = [];
  for (const [mesh, m] of Object.entries(unpackHero(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)))) { const { position: p, _rig: r } = m.attributes, l = m.levels[0]; if (!l || !p) continue; const s = p.normalized ? info.unit / 32767 : info.unit; for (let i = l[0]; i < l[0] + l[1]; i += 3) if (want(r ? info.parts[r.array[m.index[i] * r.stride]].name : '', mesh)) for (let q = 0; q < 3; q++) for (let j = 0; j < 3; j++) out.push(p.array[m.index[i + q] * p.stride + j] * s); }
  return { at: new Float32Array(out), parts: info.parts };
}
const v = new Vector3(), e = new Euler(), q = new Quaternion();
/** What an eye in the body's frame sees. eye: body metres; look: [turn, up, over] in degrees; answers draw(at, index | null, from, count, layer, both): nearest depth (m along the look) and triangle of every pixel, one layer for whatever has a slice of depth of its own. */
export function picture({ eye, look, fov, aspect = 32 / 9, high = 180 }) {
  const w = Math.round(high * aspect), f = 1 / Math.tan((fov * Math.PI) / 360), D = Math.PI / 180, to = new Matrix4().makeRotationFromQuaternion(q.setFromEuler(e.set(look[1] * D, -look[0] * D, -(look[2] ?? 0) * D, 'YXZ'))).invert().elements, layers = {}, X = [0, 0, 0], Y = [0, 0, 0], Z = [0, 0, 0];
  const layer = (n) => (layers[n] ??= { near: new Float32Array(w * high).fill(Infinity), tri: new Int32Array(w * high).fill(-1) });
  return { w, h: high, layer, draw(at, index, from, count, name, { both = false, keep = null, tag = null } = {}) {
    const { near, tri } = layer(name);
    for (let i = from; i < from + count; i += 3) {
      if (keep && !keep(i)) continue; let cut = false;
      for (let k = 0; k < 3; k++) { const j = 3 * (index ? index[i + k] : i + k), x = at[j] - eye[0], y = at[j + 1] - eye[1], z = at[j + 2] - eye[2], d = -(to[2] * x + to[6] * y + to[10] * z); if (d < 0.03) { cut = true; break; } Z[k] = d; X[k] = (((to[0] * x + to[4] * y + to[8] * z) * f) / aspect / d + 1) * 0.5 * w; Y[k] = (((to[1] * x + to[5] * y + to[9] * z) * f) / d + 1) * 0.5 * high; }
      if (cut) continue; const area = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]); if (!(both ? area !== 0 : area > 0)) continue;
      const x0 = Math.max(0, Math.ceil(Math.min(...X) - 0.5)), x1 = Math.min(w - 1, Math.floor(Math.max(...X) - 0.5)), y0 = Math.max(0, Math.ceil(Math.min(...Y) - 0.5)), y1 = Math.min(high - 1, Math.floor(Math.max(...Y) - 0.5));
      for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) {
        const x = px + 0.5, y = py + 0.5, a = ((X[1] - x) * (Y[2] - y) - (X[2] - x) * (Y[1] - y)) / area, b = ((X[2] - x) * (Y[0] - y) - (X[0] - x) * (Y[2] - y)) / area, c = 1 - a - b; if (a < 0 || b < 0 || c < 0) continue;
        const d = 1 / (a / Z[0] + b / Z[1] + c / Z[2]), p = py * w + px; if (d < near[p]) { near[p] = d; tri[p] = tag ?? i; }
      }
    }
  } };
}
export { v };
