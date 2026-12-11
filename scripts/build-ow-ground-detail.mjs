/**
 * ONE WORLD GROUND: build the ground detail pack (offline, run by hand).
 *
 *   node scripts/build-ow-ground-detail.mjs [--out=<dir>] [--size=1024]
 *
 * Downloads Poly Haven scans (CC0 1.0, https://polyhaven.com/license) at 1k
 * (diffuse, OpenGL normal, displacement) and writes, per layer:
 *   <id>.alb.webp  RGB = the scan divided by its own blurred copy (per channel,
 *                  linear light), times RATIO_SCALE: structure finer than a
 *                  satellite pixel only, so the photo's colour stays the mean
 *   <id>.nrm.webp  R, G = tangent normal x (east), y (north), scaled by `bump`;
 *                  B = height (1st..99th percentile stretched to 0..1)
 * and manifest.json with every layer's source page, file URLs, author(s),
 * licence, real-world size and the stored ratio's mean per channel (the shader
 * divides by it, so the detail's mean is exactly 1 and the photo mean survives).
 *
 * Method: the reference's materials.rs (fableflight), ported.
 * Output default: public/materials/ow-ground-detail-v1/.
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const args = Object.fromEntries(process.argv.slice(2).map((s) => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.join('=') || true]; }));
const OUT = path.resolve(typeof args.out === 'string' ? args.out : path.join(import.meta.dirname, '..', 'public', 'materials', 'ow-ground-detail-v1'));
const N = Number(args.size || 1024);
const RATIO_SCALE = 0.35;

// layer, Poly Haven id, metres per repeat (a power of two, so every layer
// repeats an integer number of times over the shader's 32768 m period),
// normal strength, kept contrast, kept chroma, high-pass sigma in metres.
export const SPECS = [
  { layer: 0, id: 'leafy_grass', sizeM: 2, bump: 0.55, contrast: 0.9, chroma: 0.5, highPassM: 0.45, scale: 'near' },
  { layer: 1, id: 'brown_mud_dry', sizeM: 1, bump: 0.8, contrast: 0.9, chroma: 0.5, highPassM: 0.45, scale: 'near' },
  { layer: 2, id: 'rock_face_03', sizeM: 4, bump: 1.0, contrast: 0.9, chroma: 0.5, highPassM: 0.45, scale: 'near' },
  { layer: 3, id: 'sand_01', sizeM: 2, bump: 0.8, contrast: 0.8, chroma: 0.5, highPassM: 0.45, scale: 'near' },
  { layer: 4, id: 'asphalt_02', sizeM: 4, bump: 0.6, contrast: 0.8, chroma: 0.5, highPassM: 0.45, scale: 'near' },
  { layer: 5, id: 'forest_leaves_02', sizeM: 4, bump: 0.6, contrast: 0.8, chroma: 0.5, highPassM: 0.45, scale: 'near' },
  { layer: 6, id: 'snow_02', sizeM: 2, bump: 0.5, contrast: 0.7, chroma: 0.3, highPassM: 0.45, scale: 'near' },
  { layer: 7, id: 'aerial_grass_rock', sizeM: 16, bump: 0.7, contrast: 0.55, chroma: 0.3, highPassM: 1.0, scale: 'mid' },
  { layer: 8, id: 'aerial_ground_rock', sizeM: 16, bump: 0.7, contrast: 0.55, chroma: 0.3, highPassM: 1.0, scale: 'mid' },
  { layer: 9, id: 'aerial_rocks_02', sizeM: 64, bump: 1.0, contrast: 0.55, chroma: 0.3, highPassM: 1.5, scale: 'mid' },
  { layer: 10, id: 'aerial_asphalt_01', sizeM: 32, bump: 0.6, contrast: 0.55, chroma: 0.3, highPassM: 1.0, scale: 'mid' },
];

async function getJson(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: http ${r.status}`);
  return r.json();
}
async function getBytes(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: http ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}
const s2l = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const LUT = Float32Array.from({ length: 256 }, (_, i) => s2l(i / 255));

/** Approximate Gaussian blur of a periodic n x n plane: three box passes each way (materials.rs gauss_wrap). */
function gaussWrap(v, n, sigma) {
  const r = Math.max(1, Math.min(n / 2 - 1, Math.round((Math.sqrt(4 * sigma * sigma + 1) - 1) * 0.5)));
  const tmp = new Float32Array(n), line = new Float32Array(n);
  const w = 2 * r + 1;
  for (let it = 0; it < 3; it++) {
    for (let pass = 0; pass < 2; pass++) {
      for (let k = 0; k < n; k++) {
        const idx = (i) => (pass === 0 ? k * n + i : i * n + k);
        for (let i = 0; i < n; i++) line[i] = v[idx(i)];
        let s = 0;
        for (let j = 0; j <= 2 * r; j++) s += line[(j + n - r) % n];
        for (let i = 0; i < n; i++) {
          tmp[i] = s / w;
          s += line[(i + r + 1) % n] - line[(i + n - r) % n];
        }
        for (let i = 0; i < n; i++) v[idx(i)] = tmp[i];
      }
    }
  }
}

async function raw(buf, channels) {
  const img = sharp(buf).resize(N, N, { fit: 'fill', kernel: 'lanczos3' });
  const out = channels === 1 ? img.greyscale().raw({ depth: 'ushort' }) : img.removeAlpha().raw();
  const { data } = await out.toBuffer({ resolveWithObject: true });
  return data;
}

async function build(spec) {
  const files = await getJson(`https://api.polyhaven.com/files/${spec.id}`);
  const info = await getJson(`https://api.polyhaven.com/info/${spec.id}`);
  const urls = { diffuse: files.Diffuse['1k'].jpg.url, normal: files.nor_gl['1k'].jpg.url, displacement: (files.Displacement?.['1k']?.png ?? files.Displacement['1k'].jpg).url };
  const [dB, nB, hB] = await Promise.all([getBytes(urls.diffuse), getBytes(urls.normal), getBytes(urls.displacement)]);
  const diff = await raw(dB, 3), nor = await raw(nB, 3);
  const dispBuf = await raw(hB, 1);
  const disp = new Uint16Array(dispBuf.buffer, dispBuf.byteOffset, N * N);
  const n = N, nn = n * n;

  // Colour ratio.
  const sigma = (spec.highPassM / spec.sizeM) * n;
  const alb = Buffer.alloc(nn * 3);
  const sum = [0, 0, 0];
  for (let c = 0; c < 3; c++) {
    const plane = new Float32Array(nn);
    for (let i = 0; i < nn; i++) plane[i] = LUT[diff[i * 3 + c]];
    const low = Float32Array.from(plane);
    gaussWrap(low, n, sigma);
    for (let i = 0; i < nn; i++) {
      const r = plane[i] / Math.max(low[i], 1e-4);
      const q = Math.round(Math.min(1, Math.max(0, r * RATIO_SCALE)) * 255);
      alb[i * 3 + c] = q;
      sum[c] += q;
    }
  }

  // Height: mid-scale scans high-passed, then 1..99 % stretched.
  const h = new Float32Array(nn);
  for (let i = 0; i < nn; i++) h[i] = disp[i] / 65535;
  if (spec.scale === 'mid') {
    const low = Float32Array.from(h);
    gaussWrap(low, n, sigma * 2);
    for (let i = 0; i < nn; i++) h[i] -= low[i];
  }
  const sorted = Float32Array.from(h).sort();
  const lo = sorted[Math.floor(nn / 100)], hi = sorted[Math.floor((nn * 99) / 100)];
  const span = Math.max(hi - lo, 1e-4);
  const nrm = Buffer.alloc(nn * 3);
  for (let i = 0; i < nn; i++) {
    // OpenGL normal maps: +y toward the image top. Image rows run north in the
    // shader's detail coordinates, so north = -y.
    const x = (nor[i * 3] / 255) * 2 - 1;
    const y = -((nor[i * 3 + 1] / 255) * 2 - 1);
    const z = Math.max(0.05, (nor[i * 3 + 2] / 255) * 2 - 1);
    const bx = x * spec.bump, by = y * spec.bump;
    const l = Math.hypot(bx, by, z);
    nrm[i * 3] = Math.round((bx / l * 0.5 + 0.5) * 255);
    nrm[i * 3 + 1] = Math.round((by / l * 0.5 + 0.5) * 255);
    nrm[i * 3 + 2] = Math.round(Math.min(1, Math.max(0, (h[i] - lo) / span)) * 255);
  }
  const albFile = `${spec.id}.alb.webp`, nrmFile = `${spec.id}.nrm.webp`;
  await sharp(alb, { raw: { width: n, height: n, channels: 3 } }).webp({ quality: 88, alphaQuality: 100 }).toFile(path.join(OUT, albFile));
  await sharp(nrm, { raw: { width: n, height: n, channels: 3 } }).webp({ quality: 90 }).toFile(path.join(OUT, nrmFile));
  // The stored ratio's mean as it decodes (re-read the lossy file, so the shader divides by what it samples).
  const { data: back } = await sharp(path.join(OUT, albFile)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const mean = [0, 0, 0];
  for (let i = 0; i < nn; i++) for (let c = 0; c < 3; c++) mean[c] += back[i * 3 + c];
  return {
    layer: spec.layer, id: spec.id, scale: spec.scale, sizeM: spec.sizeM, bump: spec.bump, contrast: spec.contrast, chroma: spec.chroma, highPassM: spec.highPassM,
    files: { albedoRatio: albFile, normalHeight: nrmFile },
    ratioMean: mean.map((v) => +(v / nn / 255).toFixed(5)),
    source: { page: `https://polyhaven.com/a/${spec.id}`, files: urls, name: info.name, authors: info.authors, realSizeMm: info.dimensions },
    licence: 'CC0 1.0 (https://polyhaven.com/license)',
  };
}

fs.mkdirSync(OUT, { recursive: true });
const layers = [];
for (const spec of SPECS) {
  const t0 = Date.now();
  layers.push(await build(spec));
  console.log(`layer ${spec.layer} ${spec.id} ${(Date.now() - t0) / 1000}s`);
}
const manifest = {
  version: 1,
  size: N,
  ratioScale: RATIO_SCALE,
  periodM: 32768,
  built: new Date().toISOString().slice(0, 10),
  method: 'scripts/build-ow-ground-detail.mjs (port of the reference materials.rs): ratio = scan / blurred scan in linear light, x RATIO_SCALE',
  licence: 'Every layer: CC0 1.0 (Poly Haven, https://polyhaven.com/license). Source URLs and authors per layer.',
  layers,
};
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`wrote ${layers.length} layers to ${OUT}`);
