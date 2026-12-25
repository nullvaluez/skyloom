import { fetchAgain } from './fetch-again.js';
import { budgetK } from '../harness-budget.js';
import { ExternalTexture, NoColorSpace, RED_GREEN_RGTC2_Format, RED_RGTC1_Format, RGBAFormat, RGBA_BPTC_Format, SRGBColorSpace } from 'three';

/**
 * FINISH LINE texture packs: WebP on the wire, BC7 / BC5 / BC4 in video memory.
 *
 *   const pack = await openTexturePack('/finish/city/facades/pack.json', gl);
 *   material.uniforms.uAlbedo.value = pack.maps.albedo;     // sampler2DArray
 *   material.map = pack.maps.skin[0];                        // a map packed with array: false
 *   await pack.request([pack.layer('ny_masonry-shaft')]);    // on the GPU in every map
 *   pack.arrived[layer]                                      // performance.now() / 1000 of arrival, 0 before
 *
 * scripts/finish/pack-textures.mjs writes packs. Decoding, mips and block
 * compression run in workers (bcn.js); uploads run in slices from a frame
 * callback within `packBudget.ms`, so no caller has to pump anything and no
 * frame stalls. A layer that has not arrived shows its average colour.
 * One pack per URL and WebGL context, shared by all callers. Row 0 of the PNG is
 * v = 0, as in glTF, so a GLB's own uv coordinates fit unchanged.
 */
export const packBudget = { ms: 2 }; // times the pace of all streaming: more behind the loading curtain, less while frames run late

const SLICE = 262144;
const POOL = 3;
const packs = new WeakMap(); // renderer -> Map(url -> Promise(pack))
const uploads = []; // functions; each does one small upload and returns true when it is finished
let running = false;

function pump() {
  const t0 = performance.now();
  const ms = packBudget.ms * budgetK();
  while (uploads.length && performance.now() - t0 < ms) {
    // One upload that throws must not hold up everybody behind it.
    try { if (uploads[0]()) uploads.shift(); } catch (error) { uploads.shift().fail?.(error); }
  }
  if (uploads.length) requestAnimationFrame(pump);
  else running = false;
}
function queueUpload(step) {
  uploads.push(step);
  if (!running) {
    running = true;
    requestAnimationFrame(pump);
  }
}

const idle = [];
const waiting = [];
const jobs = new Map();
let workers = 0;
let nextJob = 0;
let resting = 0;
// A worker that has decoded a 4K layer holds a few hundred MB until it is closed.
const REST_MS = 3000;
function closeIdle() {
  for (const worker of idle.splice(0)) { worker.terminate(); workers--; }
}
const points = (job) => job.message.w * job.message.h;
function dispatch() {
  clearTimeout(resting);
  if (!waiting.length && idle.length) resting = setTimeout(closeIdle, REST_MS);
  while (waiting.length) {
    // A raw picture is only decoded, in a blink: it never waits behind the encoders of a 4K sheet.
    const raw = waiting.findIndex((job) => job.message.raw);
    // Then the smallest first: a facade is done in a blink too, and a 4K sheet only sharpens what its 2K one already shows.
    const next = raw >= 0 ? raw : waiting.reduce((best, job, i) => (points(job) < points(waiting[best]) ? i : best), 0);
    let worker = idle.pop();
    if (!worker && workers < (raw < 0 ? POOL : POOL + 1)) {
      workers++;
      worker = new Worker(new URL('./texture-pack.worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }) => {
        const job = jobs.get(data.id);
        clearTimeout(job.watch);
        jobs.delete(data.id);
        idle.push(worker);
        if (data.error) job.reject(new Error(data.error));
        else job.resolve(data.levels);
        dispatch();
      };
      // A worker that cannot start (memory) or dies takes its job along: give the job back, its caller asks again.
      worker.onerror = (event) => {
        event.preventDefault?.();
        worker.terminate();
        workers--;
        for (const [id, job] of jobs) if (job.worker === worker) { clearTimeout(job.watch); jobs.delete(id); job.reject(new Error(`texture worker: ${event.message || 'did not start'}`)); }
        setTimeout(dispatch, 500);
      };
    }
    if (!worker) return;
    const [job] = waiting.splice(next, 1);
    job.worker = worker;
    job.watch = setTimeout(() => worker.onerror({ message: 'no answer in a minute' }), 60000);
    jobs.set(job.message.id, job);
    worker.postMessage(job.message);
  }
}
const compress = (message) => new Promise((resolve, reject) => {
  waiting.push({ message: { ...message, id: ++nextJob }, resolve, reject });
  dispatch();
});

function formats(gl) {
  const bptc = gl.getExtension('EXT_texture_compression_bptc');
  const rgtc = gl.getExtension('EXT_texture_compression_rgtc');
  if (!bptc || !rgtc) return null;
  return {
    color: [bptc.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT, 16, RGBA_BPTC_Format],
    data: [bptc.COMPRESSED_RGBA_BPTC_UNORM_EXT, 16, RGBA_BPTC_Format],
    normal: [rgtc.COMPRESSED_RED_GREEN_RGTC2_EXT, 16, RED_GREEN_RGTC2_Format],
    mask: [rgtc.COMPRESSED_RED_RGTC1_EXT, 8, RED_RGTC1_Format],
  };
}
const RAW = { color: 'SRGB8_ALPHA8', data: 'RGBA8', normal: 'RGBA8', mask: 'RGBA8' };

/** One block that decodes to a flat colour, as four or two words. */
function flatBlock(kind, [r, g, b, a]) {
  if (kind === 'mask') return new Uint32Array([r | (r << 8), 0]);
  if (kind === 'normal') return new Uint32Array([r | (r << 8), 0, g | (g << 8), 0]);
  const q = [r, g, b, a].map((v) => v >> 1);
  return new Uint32Array([
    0x40 | (q[0] << 7) | (q[0] << 14) | (q[1] << 21) | (q[1] << 28),
    (q[1] >> 4) | (q[2] << 3) | (q[2] << 10) | (q[3] << 17) | (q[3] << 24) | (1 << 31),
    1, 0,
  ]);
}

async function create(url, renderer, whole) {
  const gl = renderer.getContext();
  const manifest = await fetchAgain(url, 'json');
  const base = url.slice(0, url.lastIndexOf('/') + 1);
  const table = formats(gl);
  const aniso = renderer.capabilities.getMaxAnisotropy();
  const layers = manifest.names.length;
  const maps = {};
  const stores = [];
  let gone = false; // what still waits in line of a pack that was disposed would land in somebody else's texture

  for (const [name, m] of Object.entries(manifest.maps)) {
    const target = m.array ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D;
    const levels = Math.floor(Math.log2(Math.max(m.w, m.h))) + 1;
    const [internal, blockBytes, format] = table && !m.raw ? table[m.kind] : [gl[RAW[m.kind]], 0, RGBAFormat];
    const textures = [];
    for (let i = 0; i < (m.array ? 1 : layers); i++) {
      const handle = gl.createTexture();
      renderer.state.bindTexture(target, handle);
      if (m.array) gl.texStorage3D(target, levels, internal, m.w, m.h, layers);
      else gl.texStorage2D(target, levels, internal, m.w, m.h);
      const wrap = m.wrap === 'clamp' ? gl.CLAMP_TO_EDGE : gl.REPEAT;
      gl.texParameteri(target, gl.TEXTURE_WRAP_S, wrap);
      gl.texParameteri(target, gl.TEXTURE_WRAP_T, wrap);
      gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      const ext = gl.getExtension('EXT_texture_filter_anisotropic');
      if (ext) gl.texParameterf(target, ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(aniso, m.aniso ?? 8));
      const texture = new ExternalTexture(handle);
      texture.name = `${url}#${name}${m.array ? '' : `[${manifest.names[i]}]`}`;
      texture.format = format;
      texture.colorSpace = m.kind === 'color' ? SRGBColorSpace : NoColorSpace;
      texture.flipY = false;
      texture.image = { width: m.w, height: m.h, depth: m.array ? layers : 1 };
      textures.push(texture);
    }
    renderer.state.unbindTexture();
    maps[name] = m.array ? textures[0] : textures;
    stores.push({ name, m, target, levels, internal, blockBytes, textures });
  }

  const put = (s, layer, level, w, h, y, rows, bytes) => {
    const handle = s.textures[s.m.array ? 0 : layer].sourceTexture;
    renderer.state.bindTexture(s.target, handle);
    if (s.blockBytes) {
      if (s.m.array) gl.compressedTexSubImage3D(s.target, level, 0, y, layer, w, rows, 1, s.internal, bytes);
      else gl.compressedTexSubImage2D(s.target, level, 0, y, w, rows, s.internal, bytes);
    } else {
      renderer.state.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      renderer.state.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      renderer.state.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      if (s.m.array) gl.texSubImage3D(s.target, level, 0, y, layer, w, rows, 1, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
      else gl.texSubImage2D(s.target, level, 0, y, w, rows, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    }
    renderer.state.unbindTexture();
  };

  /** Queue every level of one layer in slices of whole block rows; resolves when the last one is in. */
  const upload = (s, layer, chain) => new Promise((resolve, reject) => {
    let level = 0;
    let y = 0;
    const step = () => {
      if (gone) { resolve(); return true; }
      const { w, h, data } = chain[level];
      const rowBytes = s.blockBytes ? Math.max(1, (w + 3) >> 2) * s.blockBytes : w * 4;
      const unit = s.blockBytes ? 4 : 1;
      const n = Math.max(1, Math.floor(SLICE / rowBytes));
      const from = (y / unit) * rowBytes;
      const rows = Math.min(h - y, n * unit);
      put(s, layer, level, w, h, y, rows, data.subarray(from, from + Math.ceil(rows / unit) * rowBytes));
      y += rows;
      if (y >= h) {
        y = 0;
        level++;
      }
      if (level < chain.length) return false;
      resolve();
      return true;
    };
    step.fail = reject;
    queueUpload(step);
  });

  const flat = (s, layer) => {
    const mean = s.m.mean[layer];
    const chain = [];
    for (let l = 0, w = s.m.w, h = s.m.h; l < s.levels; l++, w = Math.max(1, w >> 1), h = Math.max(1, h >> 1)) {
      const block = s.blockBytes ? flatBlock(s.m.kind, mean) : new Uint32Array([(mean[0] | (mean[1] << 8) | (mean[2] << 16) | (mean[3] << 24)) >>> 0]);
      const count = s.blockBytes ? Math.max(1, (w + 3) >> 2) * Math.max(1, (h + 3) >> 2) : w * h;
      const words = new Uint32Array(count * block.length);
      words.set(block);
      for (let n = block.length; n < words.length; n *= 2) words.copyWithin(n, 0, Math.min(n, words.length - n));
      chain.push({ w, h, data: new Uint8Array(words.buffer) });
    }
    return upload(s, layer, chain);
  };
  if (!whole) for (let layer = 0; layer < layers; layer++) await Promise.all(stores.map((s) => flat(s, layer)));

  const asked = new Map();
  const arrived = new Float32Array(layers);
  const once = (layer) => Promise.all(stores.map(async (s) => {
    const { m } = s;
    const chain = await compress({
      kind: m.kind, w: m.w, h: m.h, planes: m.planes, cutout: m.cutout, raw: !s.blockBytes,
      file: new URL(base + m.files[layer], location.href).href,
      alpha: m.alpha ? new URL(base + m.alpha[layer], location.href).href : null,
    });
    await upload(s, layer, chain);
  })).then(() => { arrived[layer] = performance.now() / 1000; });
  /** Three tries: a busy PC loses a fetch or a worker now and then. */
  const load = async (layer) => {
    for (let n = 1; ; n++) {
      try { return await once(layer); } catch (error) { if (n === 3) throw error; await new Promise((resolve) => { setTimeout(resolve, 1000 * 2 ** n); }); }
    }
  };

  return {
    maps,
    names: manifest.names,
    arrived,
    layer: (name) => manifest.names.indexOf(name),
    mean: (map, layer) => manifest.maps[map].mean[layer],
    request(list = manifest.names.map((_, i) => i)) {
      return Promise.all(list.map((layer) => {
        if (!asked.has(layer)) asked.set(layer, load(layer).catch((error) => { asked.delete(layer); throw error; }));
        return asked.get(layer);
      }));
    },
    dispose() {
      gone = true;
      packs.get(renderer)?.delete(url);
      for (const s of stores) for (const t of s.textures) gl.deleteTexture(t.sourceTexture);
    },
  };
}

/**
 * The pack at `url` for this renderer. Resolves when its textures may be sampled.
 * whole: nobody samples a layer before request() has answered, so the average colours are left out.
 */
export function openTexturePack(url, renderer, { whole = false } = {}) {
  let byUrl = packs.get(renderer);
  if (!byUrl) packs.set(renderer, (byUrl = new Map()));
  let pack = byUrl.get(url);
  if (!pack) {
    pack = create(url, renderer, whole);
    byUrl.set(url, pack);
    pack.catch(() => byUrl.delete(url));
  }
  return pack;
}
