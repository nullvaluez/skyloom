import { fromSteps } from './steps.js';

/** public/finish/cockpit/<id>.bin, written by art/finish/cockpit/pack.mjs: zipped: a JSON header, then the vertex and index arrays as steps (steps.js). */
// Read as shares of the type's range: whole numbers read as floats make the graphics process build every program a second time, in flight.
export const LAYOUT = [['position', Int16Array, 4], ['aNrm', Int16Array, 2], ['aUv', Uint16Array, 2], ['aMap', Uint16Array, 2], ['aAlb', Uint8Array, 4], ['aSky', Uint8Array, 4], ['aSun', Uint8Array, 4], ['aGrp', Uint8Array, 4]];

/** The file as plain arrays: { info, arrays: one a name of LAYOUT, index }. */
export async function unpackInterior(zipped) {
  const buffer = await new Response(new Blob([zipped]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const view = new DataView(buffer);
  if (view.getUint32(0) !== 0x46434b33) throw new Error('not a cockpit file');
  const length = view.getUint32(4, true);
  const info = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, length)));
  let at = 8 + length;
  const arrays = {};
  for (const [name, Type, size] of LAYOUT) {
    const n = info.vertices * size;
    arrays[name] = fromSteps(Type, new Uint8Array(buffer, at, n * Type.BYTES_PER_ELEMENT), n, size);
    at += arrays[name].byteLength;
  }
  const count = info.opaque + info.labels + info.glass + info.canopy + info.caster + (info.pane ?? 0);
  return { info, arrays, index: fromSteps(Uint32Array, new Uint8Array(buffer, at, count * 4), count, 1) };
}
