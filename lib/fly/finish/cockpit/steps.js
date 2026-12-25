/**
 * Integer arrays as steps between neighbours of the same component, one byte plane after another. Zips to about half.
 * pack.mjs writes them, assets.js reads them back. size: components a vertex.
 */
export function stepsOf(array, size) {
  const bytes = array.BYTES_PER_ELEMENT;
  const n = array.length;
  const out = new Uint8Array(n * bytes);
  const spare = 32 - 8 * bytes; // a step round the end of the number is short, too
  for (let i = 0, at = 0; i < size; i++) {
    for (let k = i, before = 0; k < n; k += size, at++) {
      let d = ((array[k] - before) << spare) >> spare;
      before = array[k];
      d = (d << 1) ^ (d >> 31); // small steps either way become small numbers
      for (let b = 0; b < bytes; b++) out[at + b * n] = (d >>> (8 * b)) & 255;
    }
  }
  return out;
}

export function fromSteps(Type, input, n, size) {
  const bytes = Type.BYTES_PER_ELEMENT;
  const array = new Type(n);
  for (let i = 0, at = 0; i < size; i++) {
    for (let k = i, before = 0; k < n; k += size, at++) {
      let d = input[at];
      for (let b = 1; b < bytes; b++) d |= input[at + b * n] << (8 * b);
      array[k] = before += (d >>> 1) ^ -(d & 1);
      before = array[k];
    }
  }
  return array;
}
