/** Packs the rendered foliage cells into the two atlas images the forest loads (2048 x 1024, 4 x 2 cells).
 *    node scripts/wild/pack-foliage-atlas.cjs <render dir> public/materials/wild-forest-v1
 *  leaves-color.webp  sRGB, each cell scaled so its covered mean is linear 0.5 grey: the shader multiplies
 *                     2 x texel by the tree's own tint. Uncovered texels are filled from their neighbours.
 *  leaves-mask.webp   linear: R coverage, G/B the leaf normal's x and y in the card's plane. */
const sharp = require('sharp'), path = require('node:path');
const [, , src, out] = process.argv, S = 512, W = S * 4, H = S * 2;
const enc = v => Math.round(255 * Math.min(1, Math.max(0, v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055)));
(async () => {
  const color = Buffer.alloc(W * H * 3), mask = Buffer.alloc(W * H * 3);
  for (let c = 0; c < 8; c++) {
    const read = async k => (await sharp(path.join(src, `cell${c}-${k}.png`)).toColourspace('rgb16').raw({ depth: 'ushort' }).toBuffer({ resolveWithObject: true }));
    const col = await read('color'), nor = await read('normal'), a = new Uint16Array(col.data.buffer, col.data.byteOffset, S * S * 4), n = new Uint16Array(nor.data.buffer, nor.data.byteOffset, S * S * 4);
    const rgb = new Float32Array(S * S * 3), cov = new Float32Array(S * S), wgt = new Float32Array(S * S);
    const parts = c === 7 ? [[0, S / 2], [S / 2, S]] : [[0, S]];
    for (const [x0, x1] of parts) {
      const m = [0, 0, 0]; let w = 0;
      for (let y = 0; y < S; y++) for (let x = x0; x < x1; x++) { const i = y * S + x, k = a[i * 4 + 3] / 65535; if (k < .5) continue; w += k; for (let j = 0; j < 3; j++) m[j] += k * a[i * 4 + j] / 65535; }
      for (let y = 0; y < S; y++) for (let x = x0; x < x1; x++) {
        const i = y * S + x, k = a[i * 4 + 3] / 65535; cov[i] = k; wgt[i] = k > .25 ? 1 : 0;
        for (let j = 0; j < 3; j++) rgb[i * 3 + j] = wgt[i] ? .5 * (a[i * 4 + j] / 65535) / (m[j] / w) : .5;
      }
    }
    for (let pass = 0; pass < 10; pass++) { // dilate colour under the soft edge
      const grow = [];
      for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) {
        const i = y * S + x; if (wgt[i]) continue; let k = 0; const m = [0, 0, 0];
        for (const q of [i - 1, i + 1, i - S, i + S]) if (wgt[q]) { k++; for (let j = 0; j < 3; j++) m[j] += rgb[q * 3 + j]; }
        if (k) grow.push([i, m.map(v => v / k)]);
      }
      for (const [i, m] of grow) { wgt[i] = 1; rgb.set(m, i * 3); }
    }
    const ox = (c % 4) * S, oy = (c >> 2) * S;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x, o = ((oy + y) * W + ox + x) * 3, k = a[i * 4 + 3] / 65535;
      for (let j = 0; j < 3; j++) color[o + j] = enc(rgb[i * 3 + j]);
      let nx = 0, ny = 0; if (k > .25) { nx = n[i * 4] / 65535 * 2 - 1; ny = n[i * 4 + 1] / 65535 * 2 - 1; if (n[i * 4 + 2] / 65535 < .5) { nx = -nx; ny = -ny; } }
      const edge = Math.min(x, S - 1 - x, S - 1 - y); // never let a spray touch its cell's side or top
      mask[o] = Math.round(255 * k * (c === 7 && x < S / 2 ? 1 : Math.min(1, edge / 6))); mask[o + 1] = Math.round(127.5 + 127 * nx); mask[o + 2] = Math.round(127.5 + 127 * ny);
    }
  }
  const raw = { raw: { width: W, height: H, channels: 3 } };
  const r = await Promise.all([sharp(color, raw).webp({ quality: 82, effort: 6 }).toFile(path.join(out, 'leaves-color.webp')), sharp(mask, raw).webp({ quality: 86, effort: 6, smartSubsample: true }).toFile(path.join(out, 'leaves-mask.webp'))]);
  console.log(r.map(x => x.size));
})();
