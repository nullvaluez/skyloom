/**
 * public/finish/foot/body.bin -> what the card gets: glove, sleeves, trousers, boots and all that is worn (art/finish/foot/body/skin.py). In the file is the left side and
 * the trunk; the right side is the same corners on the bones of the other side, its triangles turned round. Pure: runs beside the page (wing.jobs.js).
 */
const MAGIC = 0x4b495432;
const inflate = async (zipped) => new Uint8Array(await new Response(new Blob([zipped]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());

/** -> { corners, unit, bones: names of one side and the trunk, aPos, aWay, aWay2, aLean, aLean2, aUv, aBone, index } */
export async function unpackBody(zipped) {
  const raw = await inflate(zipped), view = new DataView(raw.buffer);
  if (view.getUint32(0, true) !== MAGIC) throw new Error('not a body');
  const at = 8 + view.getUint32(4, true), { unit, bones, corners, both, pair, tables } = JSON.parse(new TextDecoder().decode(raw.subarray(8, at)));
  /** Column c of a table: steps from one corner to the next, one after the other, those of two bytes with all the low ones first. */
  const read = ({ type, n, per, at: from }) => {
    const size = n * per, two = type.endsWith('2'), signed = type[0] === 'i', out = new (two ? (signed ? Int16Array : Uint16Array) : signed ? Int8Array : Uint8Array)(size), p = at + from;
    for (let c = 0; c < per; c++) for (let i = 0, sum = 0; i < n; i++) { const k = c * n + i, step = two ? raw[p + k] | (raw[p + size + k] << 8) : raw[p + k]; sum += (step >> 1) ^ -(step & 1); out[i * per + c] = sum; } // the array cuts it to its own size, as the packer did
    return out;
  };
  const t = Object.fromEntries(Object.entries(tables).map(([name, table]) => [name, read(table)])), all = corners + both, trunk = bones.length - 1, side = bones.length - 1;
  const aPos = new Int16Array(all * 4), aWay = new Int16Array(all * 4), aWay2 = new Int16Array(all * 4), aLean = new Int8Array(all * 4), aLean2 = new Int8Array(all * 4), aUv = new Uint16Array(all * 2), aBone = new Uint8Array(all * 4);
  for (let i = 0; i < all; i++) {
    const s = i < corners ? i : i - corners, right = i >= corners, a = t.bone[s * 4], b = t.bone[s * 4 + 1], on = (j) => (j === trunk ? 2 * side : right ? j + side : j);
    for (let c = 0; c < 3; c++) { aPos[i * 4 + c] = t.pos[s * 3 + c]; aWay[i * 4 + c] = t.way1[s * 3 + c]; aWay2[i * 4 + c] = t.way2[s * 3 + c]; }
    aPos[i * 4 + 3] = t.tone[s]; aWay[i * 4 + 3] = t.more[s * 2]; aWay2[i * 4 + 3] = t.more[s * 2 + 1]; // of a glove: m round it and along it; else whether it is only there while the toggles are in their keepers
    const way = (c) => (t.n[s * 7 + c] === -128 ? 0 : c); // -128: as in the first shape
    aLean.set([t.n[s * 7], t.n[s * 7 + 1], t.n[s * 7 + way(2)], t.n[s * 7 + way(2) + 1]], i * 4); aLean2.set([t.n[s * 7 + way(4)], t.n[s * 7 + way(4) + 1], t.n[s * 7 + 6], 0], i * 4); // two ways out in the other shapes, and how wide a strap is there
    aUv.set([t.uv[s * 2], t.uv[s * 2 + 1]], i * 2); aBone.set([on(a), on(b), t.bone[s * 4 + 2], t.bone[s * 4 + 3]], i * 4);
  }
  const index = new Uint16Array(t.index.length + pair); index.set(t.index);
  for (let i = 0; i < pair; i += 3) { const o = t.index.length + i; index[o] = t.index[i] + corners; index[o + 1] = t.index[i + 2] + corners; index[o + 2] = t.index[i + 1] + corners; }
  return { corners: all, unit, bones, aPos, aWay, aWay2, aLean, aLean2, aUv, aBone, index };
}
