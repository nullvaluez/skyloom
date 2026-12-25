/** FINISH LINE texture packs: the encoders against a plain decoder, the mip rules, and a pack written and read back. */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { encodeChain, encodeLevel, halve, levelBytes } from '../lib/fly/finish/bcn.js';
import { packTextures } from './finish/pack-textures.mjs';

let bad = 0;
const check = (name, ok, detail) => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); };
const W4 = [0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64];

/** Decode BC7 mode 6 straight from the specification, bit by bit. */
function decode(data, w, h, kind) {
  const out = new Uint8Array(w * h * 4).fill(255);
  const step = kind === 'mask' ? 8 : 16;
  for (let by = 0, o = 0; by < h; by += 4) for (let bx = 0; bx < w; bx += 4, o += step) {
    const bit = (base, i, n) => { let v = 0; for (let k = 0; k < n; k++) v |= ((data[base + ((i + k) >> 3)] >> ((i + k) & 7)) & 1) << k; return v; };
    const put = (i, c, v) => { const x = bx + (i & 3); const y = by + (i >> 2); if (x < w && y < h) out[(y * w + x) * 4 + c] = v; };
    if (kind === 'mask' || kind === 'normal') {
      for (let c = 0; c < (kind === 'mask' ? 1 : 2); c++) {
        const b = o + c * 8;
        const [e0, e1] = [data[b], data[b + 1]];
        const pal = [e0, e1];
        if (e0 > e1) for (let k = 1; k < 7; k++) pal.push(((7 - k) * e0 + k * e1) / 7);
        else { for (let k = 1; k < 5; k++) pal.push(((5 - k) * e0 + k * e1) / 5); pal.push(0, 255); }
        for (let i = 0; i < 16; i++) put(i, c, Math.round(pal[bit(b, 16 + i * 3, 3)]));
      }
      continue;
    }
    if (bit(o, 0, 7) !== 64) throw new Error('not mode 6');
    const e = []; for (let c = 0; c < 4; c++) e.push([bit(o, 7 + c * 14, 7), bit(o, 14 + c * 14, 7)]);
    const p = [bit(o, 63, 1), bit(o, 64, 1)];
    for (let i = 0, at = 65; i < 16; i++) { const n = i ? 4 : 3; const k = W4[bit(o, at, n)]; at += n; for (let c = 0; c < 4; c++) put(i, c, ((64 - k) * (e[c][0] * 2 + p[0]) + k * (e[c][1] * 2 + p[1]) + 32) >> 6); }
  }
  return out;
}
const psnr = (a, b, channels) => { let s = 0; let n = 0; for (let i = 0; i < a.length; i += 4) for (let c = 0; c < channels; c++) { s += (a[i + c] - b[i + c]) ** 2; n++; } return 10 * Math.log10((255 * 255) / Math.max(s / n, 1e-9)); };

// Brick with mortar lines, noise and a mask that does not follow the colour: hard blocks on purpose.
const N = 512;
const image = new Uint8Array(N * N * 4);
let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4; const brick = (y >> 4) & 1 ? x + 16 : x; const mortar = (y & 15) < 2 || (brick & 31) < 2; const t = rnd() * 22; image[i] = mortar ? 190 : 150 + t + 30 * Math.sin(x / 60); image[i + 1] = mortar ? 184 : 84 + t; image[i + 2] = mortar ? 170 : 66 + t + 20 * Math.sin(y / 45); image[i + 3] = mortar ? 40 : 230; }
for (let i = 0; i < 3; i++) encodeLevel(image, N, N, 'color'); // warm
const t0 = performance.now();
const col = encodeLevel(image, N, N, 'color');
const ms = performance.now() - t0;
check('BC7 colour with an independent mask in alpha', psnr(image, decode(col, N, N, 'color'), 4) > 34, `${psnr(image, decode(col, N, N, 'color'), 4).toFixed(1)} dB, ${(N * N / 1000 / ms).toFixed(1)} Mpx/s`);
const opaque = image.slice(); for (let i = 3; i < opaque.length; i += 4) opaque[i] = 255;
const back = decode(encodeLevel(opaque, N, N, 'color'), N, N, 'color');
check('BC7 opaque colour', psnr(opaque, back, 3) > 36 && back.every((v, i) => (i & 3) !== 3 || v === 255), `${psnr(opaque, back, 3).toFixed(1)} dB, alpha exactly 255`);
const nrm = new Uint8Array(N * N * 4).fill(255);
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = 0.5 * Math.sin(x / 7); const b = 0.4 * Math.cos(y / 11); const l = Math.hypot(a, b, 1); nrm[(y * N + x) * 4] = Math.round((a / l + 1) * 127.5); nrm[(y * N + x) * 4 + 1] = Math.round((b / l + 1) * 127.5); }
check('BC5 normals', psnr(nrm, decode(encodeLevel(nrm, N, N, 'normal'), N, N, 'normal'), 2) > 44, `${psnr(nrm, decode(encodeLevel(nrm, N, N, 'normal'), N, N, 'normal'), 2).toFixed(1)} dB`);
check('BC4 mask', psnr(image, decode(encodeLevel(image, N, N, 'mask'), N, N, 'mask'), 1) > 36, `${psnr(image, decode(encodeLevel(image, N, N, 'mask'), N, N, 'mask'), 1).toFixed(1)} dB`);

const checker = new Uint8Array(64 * 64 * 4).fill(255); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) for (let c = 0; c < 3; c++) checker[(y * 64 + x) * 4 + c] = (x + y) & 1 ? 255 : 0;
check('colour mips average light, not code values', Math.abs(halve(checker, 64, 64, 'color')[0] - 188) <= 1, `black and white give ${halve(checker, 64, 64, 'color')[0]}, expected 188`);
const chain = encodeChain(image, N, N, 'color');
check('the chain ends at one texel and has the sizes GL expects', chain.length === 10 && chain.every((l) => l.data.length === levelBytes(l.w, l.h, 'color')), `${chain.length} levels`);

const plain = encodeChain(image, N, N, 'data', { raw: true });
check('an uncompressed map keeps its bytes and mips', plain.length === 10 && plain[0].data.length === N * N * 4 && plain[0].data.every((v, i) => v === image[i]), `${plain.length} levels`);

const dir = mkdtempSync(path.join(tmpdir(), 'pack-'));
try {
  const png = async (f, d) => { await sharp(d, { raw: { width: N, height: N, channels: 4 } }).png().toFile(path.join(dir, f)); return f; };
  const spec = { root: dir, out: 'pack', maps: { albedo: { kind: 'color', size: 512, quality: 90, alpha: true }, normal: { kind: 'normal', size: 512, quality: 92 }, skin: { kind: 'color', size: 256, array: false } }, layers: [{ name: 'a', albedo: await png('a.png', image), normal: await png('n.png', nrm), skin: 'a.png' }] };
  const r = await packTextures(spec, dir);
  const m = JSON.parse(readFileSync(path.join(r.out, 'pack.json'), 'utf8'));
  const sheet = await sharp(path.join(r.out, m.maps.normal.files[0])).raw().toBuffer({ resolveWithObject: true });
  const got = new Uint8Array(N * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (let p = 0; p < 2; p++) got[(y * N + x) * 4 + p] = sheet.data[(y * N * 2 + x + p * N) * sheet.info.channels];
  check('a packed normal map reads back', psnr(nrm, got, 2) > 38 && sheet.info.width === 1024, `${psnr(nrm, got, 2).toFixed(1)} dB, ${r.downloadMB} MB download, ${r.videoMB} MB video memory`);
} finally { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
process.exitCode = bad ? 1 : 0;
