/** What the fire boat is made of, by the names of the materials in build-boat.py; the number stands in every corner of public/finish/encounters/boat.bin (art/finish/encounters/boat.mjs). */
export const KINDS = ['Marine paint', 'Satin metal', 'Bridge glass', 'Work lights', 'Starboard', 'Port', 'Blue flash'];

/** The three hulls out of the file, metres, x to the bow, z to starboard, the water at 0: position, normal (and which level), ink (and what it is made of), one index over all, levels [[first index, count], ...] from the finest on, anchors: where nozzles and mast head are. */
export function unpackBoat(bytes) {
  const n = new DataView(bytes).getUint32(0, true), { unit, vertices, levels, starts, anchors } = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, n))), from = 4 + n, count = levels.reduce((sum, [, c]) => sum + c, 0), end = from + vertices * 16;
  const places = new Int16Array(bytes, from, vertices * 8), raw = new Uint8Array(bytes, from, vertices * 16), read = new Uint16Array(bytes, end, count), position = new Float32Array(vertices * 3), normal = new Int8Array(vertices * 4), ink = new Uint8Array(vertices * 4), index = new Uint16Array(count);
  for (let i = 0; i < vertices; i++) { for (let k = 0; k < 3; k++) position[i * 3 + k] = (places[i * 8 + k] / 32767) * unit; for (let k = 0; k < 4; k++) { normal[i * 4 + k] = raw[i * 16 + 8 + k]; ink[i * 4 + k] = raw[i * 16 + 12 + k]; } }
  levels.forEach(([first, c], l) => { for (let i = first; i < first + c; i++) index[i] = read[i] + starts[l]; });
  return { position, normal, ink, index, levels, anchors };
}
