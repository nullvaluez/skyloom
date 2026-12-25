import { DynamicDrawUsage, InstancedInterleavedBuffer, InterleavedBufferAttribute } from 'three';

/** Rows of numbers a tile brings (t[key]), one instance each, as the attributes `fields` of four: write(tiles) copies whole tiles, for that happens in a frame of flight. */
export function instanceRows(g, key, words, fields) {
  let buffer = null;
  return (tiles) => {
    const all = tiles.reduce((s, t) => s + (t[key]?.length ?? 0), 0);
    if (!buffer || buffer.array.length < all) { g.dispose(); buffer = new InstancedInterleavedBuffer(new Float32Array(Math.ceil((all / words) * 1.3 + 64) * words), words).setUsage(DynamicDrawUsage); fields.forEach((f, k) => g.setAttribute(f, new InterleavedBufferAttribute(buffer, 4, k * 4))); }
    let o = 0; for (const t of tiles) if (t[key]) { buffer.array.set(t[key], o); o += t[key].length; }
    g.instanceCount = all / words; buffer.clearUpdateRanges(); buffer.addUpdateRange(0, all); buffer.needsUpdate = true;
  };
}
