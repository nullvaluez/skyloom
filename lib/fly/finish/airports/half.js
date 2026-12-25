/** Half floats: a texture the card can filter, and one value of it read back. */
export function halves(a) {
  const f = new Float32Array(1), u = new Uint32Array(f.buffer), out = new Uint16Array(a.length);
  for (let i = 0; i < a.length; i++) {
    f[0] = a[i];
    const x = u[0], s = (x >>> 16) & 0x8000, e = ((x >>> 23) & 255) - 112, m = x & 0x7fffff;
    out[i] = e <= 0 ? s : s | (e << 10) | (m >>> 13);
  }
  return out;
}
export const fromHalf = (h) => { const e = (h >> 10) & 31, v = e ? (1 + (h & 1023) / 1024) * 2 ** (e - 15) : 0; return h & 0x8000 ? -v : v; };
