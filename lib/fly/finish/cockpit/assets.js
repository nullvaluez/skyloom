import { BufferAttribute, BufferGeometry, DataTexture, LinearFilter, RedFormat, Sphere, Vector3 } from 'three';
import { fetchAgain } from '../fetch-again.js';
import { openTexturePack } from '../texture-pack.js';
import { FONT } from './font.js';
import { openSkin } from './skin.js';
import { LAYOUT } from './unpack.js';
import { steady } from '../pace/steady.js';
import { workshop } from '../pace/workshop.js';

/** An unpacked interior as geometries: every kind of thing is a range of the same buffers. */
export function geometriesOf({ info, arrays, index }) {
  const attributes = LAYOUT.map(([name, , size]) => [name, new BufferAttribute(arrays[name], size, true)]);
  const list = new BufferAttribute(index, 1);
  let start = 0;
  const out = {};
  for (const [name, count] of [['solid', info.opaque], ['labels', info.labels], ['glass', info.glass], ['canopy', info.canopy], ['caster', info.caster], ['pane', info.pane ?? 0]]) {
    const g = (out[name] = new BufferGeometry());
    for (const [key, attribute] of attributes) g.setAttribute(key, attribute);
    g.setIndex(list);
    g.setDrawRange(start, count);
    g.boundingSphere = new Sphere(new Vector3(), 10);
    start += count;
  }
  return out;
}

const readInterior = (name, pages) => (steady.workshop ? workshop.kind('cockpit file', { once: true, most: 2, open: () => new Worker(new URL('./interior.hand.js', import.meta.url), { type: 'module' }) }).ask('cockpit file', 'interior', { url: new URL(`/finish/cockpit/${name}.bin`, window.location.href).href, pages }) : new Promise((resolve, reject) => {
  const worker = new Worker(new URL('./interior.worker.js', import.meta.url), { type: 'module' });
  const done = (settle, value) => { worker.terminate(); settle(value); };
  worker.onmessage = ({ data }) => (data.error ? done(reject, new Error(`cockpit file ${data.error}`)) : done(resolve, data));
  worker.onerror = (e) => done(reject, new Error(`cockpit file ${name}: ${e.message}`));
  worker.postMessage({ url: new URL(`/finish/cockpit/${name}.bin`, window.location.href).href, pages });
}));

let font = null;
export async function loadFont() {
  font ??= fetchAgain('/finish/cockpit/font.bin', 'arrayBuffer');
  const field = new DataTexture(new Uint8Array(await font), FONT.cols * FONT.cell, FONT.rows * FONT.cell, RedFormat);
  field.minFilter = field.magFilter = LinearFilter;
  field.unpackAlignment = 1;
  field.needsUpdate = true;
  return field;
}

/** Which edition a file is, by its name: `talon2` beside `talon`. The header says the same (info.v). */
export const isSecond = (name) => /2$/.test(name) || name === 'grey';

/** An interior with its light picture, and the close-up surfaces all interiors share. pages: what its displays show. laps: when each of them had arrived, for review. */
export async function loadInterior(name, pages, gl, laps = {}) {
  const t = performance.now();
  const timed = (key, job) => job.then((it) => { laps[key] = Math.round(performance.now() - t); return it; });
  // Nothing is drawn before all of it is there, so no picture needs its average colour first.
  const pack = (path) => openTexturePack(`/finish/cockpit/${path}/pack.json`, gl, { whole: true }).then((p) => p.request().then(() => p));
  // A second edition brings five pictures of its surface, a first one only its light; both are asked for beside the mesh.
  const mesh = timed('mesh', readInterior(name, pages)), picture = timed('light', openSkin(`/finish/cockpit/${name}${isSecond(name) ? '-skin' : '-map'}/pack.json`, gl));
  const [file, field, detail, light] = await Promise.all([mesh, loadFont(), timed('surfaces', pack('detail')), picture]);
  return { info: file.info, panes: file.panes, ...geometriesOf(file), field, detail: detail.maps, light };
}
