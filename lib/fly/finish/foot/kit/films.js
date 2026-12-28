/**
 * public/finish/foot/canopy.bin -> the films of the wing. In the file every film is a mean, a few shapes and how much of each a picture holds
 * (art/finish/foot/pack.py); here it becomes Int16 of 1/1600 m, so that a pose is a weighted sum of a few rows (pose.js). Pure: runs beside the page (wing.jobs.js).
 */
const MAGIC = 0x4b495431;

async function inflate(zipped) {
  return new Uint8Array(await new Response(new Blob([zipped]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

/** -> { nodes, films: { name: { hz, loop, n, data } } } */
export async function unpackFilms(zipped) {
  const raw = await inflate(zipped), view = new DataView(raw.buffer);
  if (view.getUint32(0, true) !== MAGIC) throw new Error('not a file of films');
  let at = 8 + view.getUint32(4, true);
  const { unit, nodes, films: heads } = JSON.parse(new TextDecoder().decode(raw.subarray(8, at))), row = nodes * 3, films = {};
  /** n numbers of 16 bits: low bytes, then high bytes, the sign in the lowest bit. */
  const read = (n) => {
    const out = new Int16Array(n);
    for (let i = 0; i < n; i++) { const z = raw[at + i] | (raw[at + n + i] << 8); out[i] = (z >>> 1) ^ -(z & 1); }
    at += 2 * n;
    return out;
  };
  for (const [name, { hz, loop, n, k, scale }] of Object.entries(heads)) {
    const mean = read(row), planes = read(k * row), steps = read(n * k); // a shape has x of all nodes, then y, then z; a share is told as the step from the picture before
    const shapes = new Float32Array(k * row), share = new Float64Array(k), sum = new Float32Array(row), data = new Int16Array(n * row);
    for (let s = 0; s < k; s++) for (let a = 0; a < 3; a++) for (let i = 0; i < nodes; i++) shapes[s * row + i * 3 + a] = (planes[s * row + a * nodes + i] * scale[s]) / unit;
    for (let p = 0; p < n; p++) {
      sum.set(mean);
      for (let s = 0; s < k; s++) {
        const w = (share[s] += steps[s * n + p]);
        for (let o = 0, b = s * row; o < row; o++, b++) sum[o] += shapes[b] * w;
      }
      for (let o = 0, b = p * row; o < row; o++, b++) data[b] = Math.round(sum[o]);
    }
    films[name] = { hz, loop, n, data };
  }
  return { nodes, films };
}
