// Optional worker RPC, independent of the persistent vector-tile bundle.
// Offsets refer to the submitted index AFTER guard/partition, in scan order.
export const CONTACT_REVISION = 1;
export function buildContactOffsets({ revision, job, index, ranges }) {
  if (revision !== CONTACT_REVISION || !(ranges instanceof Uint32Array) || !ranges.length ||
      ranges.length % 2 || !(index instanceof Uint32Array || index instanceof Uint16Array) ||
      !index.length || index.length % 3) return null;
  const runs = ranges.length / 2, vertices = ranges[ranges.length - 1];
  // Fail closed on malformed input before allocating a vertex ownership map.
  if (vertices > 2_000_000 || runs > 65536 || index.length > 3_000_000) return null;
  const owner = new Uint32Array(vertices);
  const starts = new Uint32Array(runs + 1);
  for (let r = 0; r < runs; r++) {
    const first = ranges[r * 2], last = ranges[r * 2 + 1];
    if (first >= last || last > vertices || (r && first < ranges[r * 2 - 1])) return null;
    owner.fill(r + 1, first, last);
  }
  // A triangle belongs to the range containing its first index. A gap in
  // ranges is allowed and is ignored exactly as in the synchronous test.
  for (let i = 0; i < index.length; i += 3) {
    const id = owner[index[i]];
    if (id) starts[id]++;
  }
  for (let i = 0; i < runs; i++) starts[i + 1] += starts[i];
  const offsets = new Uint32Array(starts[runs]), next = starts.slice();
  for (let i = 0; i < index.length; i += 3) {
    const id = owner[index[i]];
    if (id) offsets[next[id - 1]++] = i;
  }
  return { revision, job, starts, offsets };
}
