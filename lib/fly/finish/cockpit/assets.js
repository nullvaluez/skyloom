import { BufferAttribute, BufferGeometry, DataTexture, LinearFilter, RedFormat, Sphere, Vector3 } from 'three';
import { fetchAgain } from '../fetch-again.js';
import { openTexturePack } from '../texture-pack.js';
import { FONT } from './font.js';
import { LAYOUT } from './unpack.js';

/** An unpacked interior as geometries: every kind of thing is a range of the same buffers. */
export function geometriesOf({ info, arrays, index }) {
  const attributes = LAYOUT.map(([name, , size]) => [name, new BufferAttribute(arrays[name], size, true)]);
  const list = new BufferAttribute(index, 1);
  let start = 0;
  const out = {};
  for (const [name, count] of [['solid', info.opaque], ['labels', info.labels], ['glass', info.glass], ['canopy', info.canopy], ['caster', info.caster]]) {
    const g = (out[name] = new BufferGeometry());
    for (const [key, attribute] of attributes) g.setAttribute(key, attribute);
    g.setIndex(list);
    g.setDrawRange(start, count);
    g.boundingSphere = new Sphere(new Vector3(), 10);
    start += count;
  }
  return out;
}

const readInterior = (name) => new Promise((resolve, reject) => {
  const worker = new Worker(new URL('./interior.worker.js', import.meta.url), { type: 'module' });
  const done = (settle, value) => { worker.terminate(); settle(value); };
  worker.onmessage = ({ data }) => (data.error ? done(reject, new Error(`cockpit file ${data.error}`)) : done(resolve, data));
  worker.onerror = (e) => done(reject, new Error(`cockpit file ${name}: ${e.message}`));
  worker.postMessage(new URL(`/finish/cockpit/${name}.bin`, window.location.href).href);
});

let font = null;
export async function loadFont() {
  font ??= fetchAgain('/finish/cockpit/font.bin', 'arrayBuffer');
  const field = new DataTexture(new Uint8Array(await font), FONT.cols * FONT.cell, FONT.rows * FONT.cell, RedFormat);
  field.minFilter = field.magFilter = LinearFilter;
  field.unpackAlignment = 1;
  field.needsUpdate = true;
  return field;
}

/** An interior with its light picture, and the close-up surfaces all interiors share. laps: when each of them had arrived, for review. */
export async function loadInterior(name, gl, laps = {}) {
  const t = performance.now();
  const timed = (key, job) => job.then((it) => { laps[key] = Math.round(performance.now() - t); return it; });
  // Nothing is drawn before all of it is there, so no picture needs its average colour first.
  const pack = (path) => openTexturePack(`/finish/cockpit/${path}/pack.json`, gl, { whole: true }).then((p) => p.request().then(() => p));
  const [file, field, detail, light] = await Promise.all([timed('mesh', readInterior(name)), loadFont(), timed('surfaces', pack('detail')), timed('light', pack(`${name}-map`))]);
  return { info: file.info, ...geometriesOf(file), field, detail: detail.maps, light };
}
