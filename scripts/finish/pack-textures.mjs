/**
 * Write a texture pack for lib/fly/finish/texture-pack.js.
 *
 *   node scripts/finish/pack-textures.mjs spec.json
 *
 * {
 *   "out": "public/finish/city/facades",
 *   "maps": {
 *     "albedo": { "kind": "color", "size": 1024, "quality": 82, "alpha": true },
 *     "normal": { "kind": "normal", "size": 1024, "quality": 90 },
 *     "orm":    { "kind": "data", "size": 512, "quality": 86 }
 *   },
 *   "layers": [ { "name": "ny_masonry-shaft", "albedo": "a.png", "normal": "n.png", "orm": { "r": "ao.png", "g": "rough.png", "b": "metal.png" } } ]
 * }
 *
 * kind     color   sRGB picture, BC7. `alpha: true` keeps the PNG's alpha as its own image.
 *          normal  tangent normals, +Y up, BC5 (x and y; the shader rebuilds z).
 *          data    two to four linear channels, BC7: one RGBA PNG, or a grey file per channel.
 *          mask    one linear channel, BC4.
 * size     number or [w, h], powers of two.     quality  1..100, "near" (near lossless) or "lossless"
 * raw      true: plain RGBA8 in video memory (four times BC7), for channels that must not share a block.
 * array    true (default): one sampler2DArray. false: one sampler2D per layer, for built-in three materials.
 * wrap     "repeat" (default) or "clamp"        aniso    default 8
 * cutout   alpha-tested colour: mips keep the covered share.
 * Paths are relative to the spec. A file name carries its content hash.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';

sharp.cache(false); // Windows keeps cached files locked

const webp = (q) => (q === 'lossless' ? { lossless: true, effort: 5 } : q === 'near' ? { nearLossless: true, quality: 60, effort: 5 } : { quality: q ?? 85, smartSubsample: true, effort: 5 });

export async function packTextures(spec, dir = process.cwd()) {
  const out = path.resolve(spec.root ?? process.cwd(), spec.out);
  mkdirSync(out, { recursive: true });
  const kept = new Set(['pack.json']);
  let bytes = 0;
  const write = (stem, buffer) => {
    const name = `${stem}-${createHash('sha256').update(buffer).digest('hex').slice(0, 8)}.webp`;
    writeFileSync(path.join(out, name), buffer);
    kept.add(name);
    bytes += buffer.length;
    return name;
  };
  const raw = async (file, w, h, channels) => {
    let s = sharp(path.resolve(dir, file)).resize(w, h, { fit: 'fill', kernel: 'lanczos3' });
    s = channels === 1 ? s.removeAlpha().extractChannel(0) : channels === 3 ? s.removeAlpha().toColourspace('srgb') : s.ensureAlpha().toColourspace('srgb');
    const { data, info } = await s.raw().toBuffer({ resolveWithObject: true });
    if (info.channels !== channels) throw new Error(`${file}: ${info.channels} channels, expected ${channels}`);
    return data;
  };
  const manifest = { v: 1, names: spec.layers.map((l) => l.name), maps: {} };
  if (new Set(manifest.names).size !== manifest.names.length) throw new Error('layer names must differ');
  let memory = 0;
  for (const [name, m] of Object.entries(spec.maps)) {
    const [w, h] = Array.isArray(m.size) ? m.size : [m.size, m.size];
    if (![w, h].every((n) => n >= 4 && (n & (n - 1)) === 0)) throw new Error(`${name}: size must be powers of two`);
    const map = { kind: m.kind, w, h, array: m.array !== false, wrap: m.wrap ?? 'repeat', aniso: m.aniso ?? 8, cutout: !!m.cutout, raw: !!m.raw, planes: 0, files: [], alpha: null, mean: [] };
    if (m.kind === 'color') {
      if (m.alpha) map.alpha = [];
    } else map.planes = m.kind === 'mask' ? 1 : m.kind === 'normal' ? 2 : 4;
    for (const [i, layer] of spec.layers.entries()) {
      const src = layer[name];
      if (!src) throw new Error(`layer ${layer.name} has no ${name}`);
      const stem = `${name}-${i}`;
      if (m.kind === 'color') {
        const data = await raw(src, w, h, m.alpha ? 4 : 3);
        const n = m.alpha ? 4 : 3;
        const rgb = Buffer.alloc(w * h * 3);
        const sum = [0, 0, 0, 0];
        for (let p = 0; p < w * h; p++) for (let c = 0; c < n; c++) {
          sum[c] += data[p * n + c];
          if (c < 3) rgb[p * 3 + c] = data[p * n + c];
        }
        if (!m.alpha) sum[3] = 255 * w * h;
        map.mean.push(sum.map((v) => Math.round(v / (w * h))));
        map.files.push(write(stem, await sharp(rgb, { raw: { width: w, height: h, channels: 3 } }).webp(webp(m.quality)).toBuffer()));
        if (m.alpha) {
          const a = Buffer.alloc(w * h);
          for (let p = 0; p < w * h; p++) a[p] = data[p * 4 + 3];
          map.alpha.push(write(`${stem}a`, await sharp(a, { raw: { width: w, height: h, channels: 1 } }).webp(webp(m.alphaQuality ?? m.quality)).toBuffer()));
        }
      } else {
        const count = map.planes;
        const planes = [];
        if (typeof src === 'string') {
          const n = m.kind === 'mask' ? 1 : m.kind === 'normal' ? 3 : 4;
          const data = await raw(src, w, h, n);
          for (let c = 0; c < count; c++) {
            const g = Buffer.alloc(w * h);
            for (let p = 0; p < w * h; p++) g[p] = data[p * n + c];
            planes.push(g);
          }
        } else for (const c of ['r', 'g', 'b', 'a'].slice(0, count)) planes.push(src[c] ? await raw(src[c], w, h, 1) : Buffer.alloc(w * h, c === 'a' ? 255 : 0));
        const mean = planes.map((g) => Math.round(g.reduce((a, b) => a + b, 0) / g.length));
        map.mean.push([mean[0], mean[1] ?? 0, mean[2] ?? 255, mean[3] ?? 255]);
        const W = count > 1 ? w * 2 : w;
        const H = count > 2 ? h * 2 : h;
        const sheet = Buffer.alloc(W * H);
        planes.forEach((g, p) => { for (let y = 0; y < h; y++) g.copy(sheet, ((p >> 1) * h + y) * W + (p & 1) * w, y * w, (y + 1) * w); });
        map.files.push(write(stem, await sharp(sheet, { raw: { width: W, height: H, channels: 1 } }).webp(webp(m.quality)).toBuffer()));
      }
      memory += w * h * (m.raw ? 4 : m.kind === 'mask' ? 0.5 : 1) * 4 / 3;
    }
    manifest.maps[name] = map;
  }
  writeFileSync(path.join(out, 'pack.json'), JSON.stringify(manifest));
  for (const f of readdirSync(out)) if (f.endsWith('.webp') && !kept.has(f)) rmSync(path.join(out, f)); // files of an earlier run
  return { layers: spec.layers.length, downloadMB: +(bytes / 1e6).toFixed(2), videoMB: +(memory / 1e6).toFixed(1), out };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const file = path.resolve(process.argv[2]);
  console.log(await packTextures(JSON.parse(readFileSync(file, 'utf8')), path.dirname(file)));
}
