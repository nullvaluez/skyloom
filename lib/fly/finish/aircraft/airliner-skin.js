import { DataTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RGBAFormat, RGFormat, SRGBColorSpace, UnsignedByteType } from 'three';
import { FAMILY_INDEX, FLEET_FAMILIES } from '../../fleet-types.js';
import { textureStep } from '../airports/slices.js';
import { AIRLINERS } from './airliners.js';
import { coatJob } from './near/job.js';
import SHEET from './near/sheet.json' with { type: 'json' };

/**
 * The skin of an airliner one flies: no picture is fetched, a worker paints it from the shape in the model's json (near/flown.js)
 * and the card takes it a megabyte a frame. It comes in the form of the heroes' texture packs: { maps, dispose }.
 */
const GREY = new Uint8Array(32).map((_, i) => (i < 28 ? 188 : 0)), NOTHING = new Uint8Array(0); // the mid grey that stands for "as the paint is"

/** The two halves as one list for the upload (slices.js), which takes whole rows of it: nobody has to lay them into one. */
class Halves {
  constructor(a, b) { this.parts = [a, b]; this.length = this.byteLength = a.length + b.length; }
  subarray(from, to) {
    const { parts: [a, b] } = this;
    if (from < a.length && to > a.length) throw new Error('a slice across the two halves of the sheet');
    return from < a.length ? a.subarray(from, to) : b.subarray(from - a.length, to - a.length);
  }
}

/** What the painter is told: plain numbers and names, for they travel into a worker. */
export function flownJob(id, model) {
  const row = AIRLINERS[id], f = FLEET_FAMILIES[FAMILY_INDEX[id]], spec = { plugF: 0, plugA: 0, variant: row.variant };
  return { ...coatJob(f, spec, { hex: id, meta: {} }, model.coat, { palette: { data: GREY, width: 8 }, row: 0, seed: 0 }), style: -1, mark: -1, line: null, design: row.design, reg: row.reg, zc: model.lengthM / 2 };
}
/** What it needs of the net: the places of the points on the sheet, and how open they stand. */
export function flownMesh({ skin: { attributes: { uv, _rig: rig }, index, levels: [[at, count]] } }) {
  return { uv: uv.array.slice(), rig: rig.array.slice(), index: index.slice(at, at + count) };
}

/** Two workers paint side by side, the hull (the upper half of the sheet) and all the rest: about as long as each other. */
function paint(job, mesh) {
  const one = (half) => new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./near/coat.worker.js', import.meta.url), { type: 'module' }), end = (fn, v) => { worker.terminate(); fn(v); };
    worker.onmessage = ({ data }) => (data.error ? end(reject, new Error(data.error)) : end(resolve, data));
    worker.onerror = (event) => { event.preventDefault?.(); end(reject, new Error('the painter did not start')); };
    worker.postMessage({ id: 1, job, mesh, half });
  });
  return Promise.all([one(0), one(1)]).then(([a, b]) => Object.fromEntries(['col', 'orm', 'nrm'].map((k) => [k, new Halves(a[k], b[k])])));
}

/** One step of the upload a frame; behind a hidden window there are no frames, so a clock helps out. */
const frame = () => new Promise((done) => { let t = 0; const go = () => { clearTimeout(t); cancelAnimationFrame(a); done(); }, a = requestAnimationFrame(go); t = setTimeout(go, 120); });

export async function paintedSkin(id, read, model, renderer, painter = paint) {
  const { col, orm, nrm } = await painter(flownJob(id, model), flownMesh(read)), maps = {};
  for (const [name, data, format, space] of [['col', col, RGBAFormat, SRGBColorSpace], ['orm', orm, RGBAFormat, NoColorSpace], ['nrm', nrm, RGFormat, NoColorSpace]]) {
    const t = new DataTexture(data, SHEET.wide, SHEET.high, format, UnsignedByteType);
    Object.assign(t, { name: `airliner:${id}:${name}`, colorSpace: space, magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 16, unpackAlignment: 1, needsUpdate: true });
    const step = textureStep(renderer, t); while (step()) await frame();
    const gl = renderer.getContext(); renderer.state.bindTexture(gl.TEXTURE_2D, renderer.properties.get(t).__webglTexture); gl.generateMipmap(gl.TEXTURE_2D); renderer.state.unbindTexture();
    t.image.data = NOTHING; maps[name] = [t]; await frame();
  }
  return { maps, dispose() { for (const [t] of Object.values(maps)) t.dispose(); } };
}
