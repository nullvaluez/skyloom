import { fetchAgain } from '../fetch-again.js';
import { BufferAttribute, BufferGeometry, InterleavedBuffer, InterleavedBufferAttribute } from 'three';

const LEAF = /^(door|glass)-([rf])(\d)$/;

/** Several small meshes as one: `aLeaf` says which value of uLeaf moves a vertex along x. 17 stands still. */
function join(parts) {
  const vertices = parts.reduce((n, p) => n + p.vertices, 0);
  const position = new Float32Array(vertices * 3), normal = new Int8Array(vertices * 4), leaf = new Float32Array(vertices);
  const index = new Uint32Array(parts.reduce((n, p) => n + p.indices, 0));
  let v = 0, i = 0;
  for (const p of parts) {
    const [, , end, n] = p.name.match(LEAF) ?? [];
    for (let j = 0; j < p.vertices; j++) {
      position[3 * (v + j)] = p.floats[5 * j] + (end ? 0 : p.origin[0]);
      position[3 * (v + j) + 1] = p.floats[5 * j + 1] + p.origin[1];
      position[3 * (v + j) + 2] = p.floats[5 * j + 2] + p.origin[2];
      for (let c = 0; c < 4; c++) normal[4 * (v + j) + c] = p.bytes[20 * j + 12 + c];
    }
    leaf.fill(end ? Number(n) + (end === 'f' ? 8 : 0) : 17, v, v + p.vertices);
    for (let j = 0; j < p.indices; j++) index[i + j] = p.index[j] + v;
    v += p.vertices;
    i += p.indices;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('aNormal', new BufferAttribute(normal, 4, true));
  geometry.setAttribute('aLeaf', new BufferAttribute(leaf, 1));
  geometry.setIndex(new BufferAttribute(index, 1));
  return geometry;
}

/**
 * The hall's meshes as art/finish/screens/bake-hangar.py wrote them, in few draws: the shell, the steel, the props, all
 * sixteen door leaves, every pane, and the two hands of the clock. [{ name, light, leaf, glass, origin, geometry }]
 */
export async function loadHallMeshes(name, base = '/finish/screens/') {
  const [meta, bin] = await Promise.all([fetchAgain(`${base}${name}.json`, 'json'), fetchAgain(`${base}${name}.bin`, 'arrayBuffer')]);
  const files = meta.parts.map((p) => {
    const at = p.at + p.vertices * 20;
    return { ...p, floats: new Float32Array(bin, p.at, p.vertices * 5), bytes: new Int8Array(bin, p.at, p.vertices * 20), index: p.wide ? new Uint32Array(bin, at, p.indices) : new Uint16Array(bin, at, p.indices) };
  });
  const parts = files.filter((p) => !p.name.startsWith('glass') && !p.name.startsWith('door-')).map((p) => {
    const geometry = new BufferGeometry();
    const floats = new InterleavedBuffer(p.floats, 5);
    const bytes = new InterleavedBuffer(p.bytes, 20);
    geometry.setAttribute('position', new InterleavedBufferAttribute(floats, 3, 0));
    geometry.setAttribute('aNormal', new InterleavedBufferAttribute(bytes, 4, 12, true)); // the surface in w, times 127
    if (p.light === 'uv') geometry.setAttribute('aLightUv', new InterleavedBufferAttribute(new InterleavedBuffer(new Uint16Array(bin, p.at, p.vertices * 10), 10), 2, 8, true));
    if (p.light === 'light') geometry.setAttribute('aLight', new InterleavedBufferAttribute(new InterleavedBuffer(new Uint8Array(bin, p.at, p.vertices * 20), 20), 4, 16, true));
    geometry.setIndex(new BufferAttribute(p.index, 1));
    return { name: p.name, light: p.light, origin: p.origin, geometry };
  });
  const some = (word) => files.filter((p) => p.name.startsWith(word));
  parts.push({ name: 'doors', light: 'none', leaf: true, origin: [0, 0, 0], geometry: join(some('door-')) });
  parts.push({ name: 'glass', light: 'none', leaf: true, glass: true, origin: [0, 0, 0], geometry: join(some('glass')) });
  return { meta, parts };
}

const PACKS = ['hall-tiles', 'hall-s-light'];
let fetched = false;
/** The small hall into the browser's cache while the title is idle, so that its doors open at once. */
export function fetchHall(base = '/finish/screens/') {
  if (fetched) return;
  fetched = true;
  const get = (url) => fetch(base + url, { priority: 'low' });
  Promise.all([
    get('hall-s.json').then((r) => r.arrayBuffer()), get('hall-s.bin').then((r) => r.arrayBuffer()), get('silhouettes.json').then((r) => r.arrayBuffer()),
    ...PACKS.map((p) => get(`${p}/pack.json`).then((r) => r.json()).then(({ maps }) => Promise.all(Object.values(maps).flatMap((m) => [...m.files, ...(m.alpha ?? [])]).map((f) => get(`${p}/${f}`).then((r) => r.arrayBuffer()))))),
  ]).catch(() => { fetched = false; }); // the hall loads them itself then
}
