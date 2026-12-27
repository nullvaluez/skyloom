import { BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial } from 'three';

/** What art/finish/rocket/build.py wrote: vehicle, pad, landing place. One paint for all of it: colour and roughness stand at the corners, so everything is one program. */
const PATH = '/finish/rocket/';
let paint = null;
const paintOf = () => (paint ??= Object.assign(new MeshStandardMaterial({ name: 'rocket-paint', vertexColors: true, metalness: 0.06, roughness: 1 }), {
  onBeforeCompile(s) {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float rough;varying float vRough;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRough=rough;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vRough;').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=clamp(vRough,.08,1.);');
  },
  customProgramCacheKey: () => 'rocket-paint-1',
}));

export function unpack(buffer) {
  const v = new DataView(buffer), out = {}; if (v.getUint32(0, true) !== 0x31544b52) throw Error('no rocket in this file'); let at = 8;
  for (let i = v.getUint32(4, true); i > 0; i--) {
    const name = String.fromCharCode(...new Uint8Array(buffer, at, 16)).replace(/\0+$/, ''), n = v.getUint32(at + 16, true), m = v.getUint32(at + 20, true), box = v.getFloat32(at + 24, true); at += 28;
    const q = new Int16Array(buffer.slice(at, at + n * 8)), pos = new Float32Array(n * 3); for (let j = 0; j < n; j++) for (let c = 0; c < 3; c++) pos[j * 3 + c] = (q[j * 4 + c] / 32767) * box; at += n * 8;
    const e = new Int8Array(buffer.slice(at, at + n * 4)), normal = new Int8Array(n * 3); for (let j = 0; j < n; j++) for (let c = 0; c < 3; c++) normal[j * 3 + c] = e[j * 4 + c]; at += n * 4;
    const p = new Uint8Array(buffer.slice(at, at + n * 4)), color = new Uint8Array(n * 3), rough = new Uint8Array(n); for (let j = 0; j < n; j++) { for (let c = 0; c < 3; c++) color[j * 3 + c] = p[j * 4 + c]; rough[j] = p[j * 4 + 3]; } at += n * 4;
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('normal', new BufferAttribute(normal, 3, true)); g.setAttribute('color', new BufferAttribute(color, 3, true)); g.setAttribute('rough', new BufferAttribute(rough, 1, true));
    g.setIndex(new BufferAttribute(new Uint32Array(buffer.slice(at, at + m * 4)), 1)); at += m * 4; out[name] = g;
  }
  return out;
}
const fetchParts = async (name, again = 3) => { try { const r = await fetch(PATH + name + '.bin'); if (!r.ok) throw Error(String(r.status)); return unpack(await r.arrayBuffer()); } catch (e) { if (!again) throw e; await new Promise((ok) => { setTimeout(ok, 4000); }); return fetchParts(name, again - 1); } };

/** { vehicle, pad, home }: groups that fill when their files have come. Metres, y up; the vehicle's nought is the plane of its engines. */
export function buildBodies() {
  const all = { vehicle: new Group(), pad: new Group(), home: new Group(), poses: null, posed: '', parts: {}, ready: false, lamps: new MeshBasicMaterial({ name: 'rocket-lamps', color: 0 }), red: new MeshBasicMaterial({ name: 'rocket-red', color: 0 }) };
  const put = (group, parts) => { if (parts.first3) { all.poses = [parts.first, parts.first1, parts.first2, parts.first3].map((g) => ({ at: g.attributes.position.array, n: g.attributes.normal.array, c: g.attributes.color.array })); for (const i of [1, 2, 3]) delete parts['first' + i]; const g = parts.first; for (const k of ['position', 'normal', 'color']) g.setAttribute(k, new BufferAttribute(g.attributes[k].array.slice(), 3, k !== 'position')); } for (const [name, g] of Object.entries(parts)) { const m = new Mesh(g, name === 'lamps' ? all.lamps : name === 'red' ? all.red : paintOf()); m.name = 'rocket-' + name; m.castShadow = m.receiveShadow = name !== 'lamps' && name !== 'red'; m.frustumCulled = false; all.parts[name] = m; group.add(m); } };
  all.loading = Promise.all([['vehicle', all.vehicle], ['pad', all.pad], ['home', all.home]].map(([n, g]) => fetchParts(n).then((p) => put(g, p)))).then(() => { all.ready = true; }).catch(() => {});
  all.dispose = () => { for (const m of Object.values(all.parts)) m.geometry.dispose(); all.lamps.dispose(); all.red.dispose(); };
  return all;
}
/** Fins and legs of the first stage: fins 0..1, legs 0..1, black from its fire or not. Three poses of the same points, and between them straight: nothing is done while nothing moves. */
export function pose(all, fins, legs, black) {
  const { poses, parts } = all; if (!poses) return; const name = `${fins.toFixed(3)} ${legs.toFixed(3)} ${black}`; if (name === all.posed) return; all.posed = name;
  const [a, b, f] = fins < 1 ? [poses[0], poses[1], fins] : legs < 0.5 ? [poses[1], poses[2], legs * 2] : [poses[2], poses[3], legs * 2 - 1], { position, normal, color } = parts.first.geometry.attributes;
  for (let i = 0; i < position.array.length; i++) { position.array[i] = a.at[i] + (b.at[i] - a.at[i]) * f; normal.array[i] = a.n[i] + (b.n[i] - a.n[i]) * f; } position.needsUpdate = normal.needsUpdate = true;
  const c = poses[black ? 3 : 0].c; if (color.array[7] !== c[7] || all.black !== black) { all.black = black; color.array.set(c); color.needsUpdate = true; }
}
const RED = new Color(1, 0.05, 0.03);
/** night 0..1; t: seconds, for what blinks. */
export function light(all, night, gain, t) { all.lamps.color.setRGB(1, 0.86, 0.62).multiplyScalar(0.25 + 26 * night * gain); all.red.color.copy(RED).multiplyScalar(0.1 + 30 * night * gain * (0.25 + 0.75 * Math.max(0, Math.sin(t * 2.4)))); }
