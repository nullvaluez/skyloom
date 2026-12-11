/**
 * ONE WORLD GROUND: compile and link the ground material's real program in
 * headless Chromium (WebGL2, SwiftShader), every variant (plain / LOD crossfade,
 * with and without the SCENERY colour-reference form), and fail on any shader
 * or link error. Seconds instead of a scene capture. Draws one lit frame per
 * variant and checks it is not black.
 *
 *   node scripts/verify-ow-ground-compile.mjs
 *
 * Serves three and lib/fly/ground/ from disk on a fake origin (no dev server).
 */
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ORIGIN = 'http://ow-ground.local';
const exe = process.env.CHROMIUM_PATH || (fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);

const PAGE = `<!doctype html><html><body><canvas id="c" width="64" height="64"></canvas>
<script type="importmap">{"imports":{"three":"${ORIGIN}/node_modules/three/build/three.module.js"}}</script>
<script type="module">
import * as THREE from 'three';
import { editGroundShader } from '${ORIGIN}/lib/fly/ground/material-glsl.js';
const out = { variants: [], errors: [] };
const origError = console.error;
console.error = (...a) => { out.errors.push(a.map(String).join(' ').slice(0, 4000)); origError(...a); };
try {
  const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: false, preserveDrawingBuffer: true });
  renderer.debug.checkShaderErrors = true;
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1000);
  camera.position.set(0, 3, 3); camera.lookAt(0, 0, 0);
  const px = (r, g, b, a = 255) => new Uint8Array([r, g, b, a]);
  const tex = (d) => { const t = new THREE.DataTexture(d, 1, 1); t.needsUpdate = true; return t; };
  const photo = new THREE.DataTexture(new Uint8Array(16 * 16 * 4).fill(150), 16, 16); photo.generateMipmaps = true; photo.minFilter = THREE.LinearMipmapLinearFilter; photo.colorSpace = THREE.SRGBColorSpace; photo.needsUpdate = true;
  const arr = (n) => { const t = new THREE.DataArrayTexture(new Uint8Array(4 * 4 * 4 * n).fill(128), 4, 4, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t; };
  const V4 = (...a) => new THREE.Vector4(...a);
  for (const lod of [false, true]) for (const scenery of [false, true]) {
    const scene = new THREE.Scene();
    scene.add(new THREE.AmbientLight(0xffffff, 0.3));
    const sun = new THREE.DirectionalLight(0xffffff, 2.5); sun.position.set(1, 2, 1); scene.add(sun);
    const m = new THREE.MeshStandardMaterial({ map: photo });
    const lodSlot = lod ? { chunk: THREE.ShaderChunk.map_fragment, mix: { value: 0.5 }, uv: { value: V4(0.5, 0.5, 0, 0) }, map: { value: photo } } : null;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, {
        uGroundMask: { value: tex(px(128, 64 + 10, 3, 0)) }, uGroundMaskOn: { value: 1 },
        uGroundNmap: { value: tex(px(140, 120, 0, 255)) }, uGroundNmapOn: { value: 1 },
        uGroundTile: { value: V4(1000, 0.8, 24, 0) }, uGroundOrigin: { value: V4(3, -7, 1234, -88) }, uGroundRefXf: { value: V4(0.125, 10, 20, 3) },
        uGroundRef: { value: tex(px(120, 140, 100)) }, uGroundRefWin: { value: V4(0, 0, 8, 0.5) }, uGroundRefGain: { value: 1 }, uGroundRefLimits: { value: new THREE.Vector2(0.5, 2) },
        uGroundWater: { value: V4(0.04, 6, 0.2, 12.6) }, uGroundSigma: { value: new THREE.Vector3(0.49, 0.17, 0.2) }, uGroundDeepSea: { value: new THREE.Vector3(0.0045, 0.017, 0.029) }, uGroundDeepLake: { value: new THREE.Vector3(0.006, 0.02, 0.022) }, uGroundWave: { value: V4(12.5, 0.6, 0.45, 0) }, uGroundWaveFade: { value: new THREE.Vector2(2, 5) }, uGroundWaveO: { value: new THREE.Vector2(1500, -900) }, uGroundShoreStep: { value: 1 },
        uGroundAlb: { value: arr(11) }, uGroundNrm: { value: arr(11) }, uGroundDetailOn: { value: 1 },
        uGroundLayer: { value: Array.from({ length: 11 }, () => V4(0.5, 0.8, 0.5, 32)) }, uGroundLayerMean: { value: Array.from({ length: 11 }, () => new THREE.Vector3(2, 2, 2)) },
        uGroundBands: { value: V4(120, 180, 450, 1000) }, uGroundSteep: { value: V4(-0.04, 0.14, 0.04, 0.22) }, uGroundSteepK: { value: V4(0.7, 0.5, 6000, 0) },
        uGroundCanopy: { value: V4(1600, 2000, 6000, 9000) }, uGroundCanopyK: { value: new THREE.Vector2(6, 0.45) },
        ...(scenery ? { uGroundRefBorn: { value: new Float32Array(64) }, uGroundRefTime: { value: 10 } } : {}),
        ...(lod ? { uLodFadeMix: lodSlot.mix, uLodFadeUV: lodSlot.uv, uLodFadeMap: lodSlot.map } : {}),
      });
      editGroundShader(sh, lodSlot, { scenery, refN: 64, refZoom: 11, refSlotPx: 64 });
    };
    m.customProgramCacheKey = () => 'ow-ground-compile-' + lod + scenery;
    const g = new THREE.PlaneGeometry(4, 4, 4, 4);
    g.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(g, m);
    scene.add(mesh);
    const before = out.errors.length;
    renderer.render(scene, camera);
    const gl = renderer.getContext();
    const pix = new Uint8Array(4);
    gl.readPixels(32, 20, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pix);
    const progs = renderer.info.programs || [];
    const prog = progs.find((p) => p.cacheKey && p.cacheKey.includes('ow-ground-compile-' + lod + scenery));
    let linked = null;
    if (prog) linked = gl.getProgramParameter(prog.program, gl.LINK_STATUS);
    out.variants.push({ lod, scenery, linked, pixel: [...pix], newErrors: out.errors.length - before });
  }
} catch (e) { out.errors.push('exception: ' + (e && e.stack || e)); }
window.__out = out;
</script></body></html>`;

let failed = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
  if (!ok) failed++;
};

const browser = await chromium.launch({ headless: true, executablePath: exe, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage();
  await page.route(`${ORIGIN}/**`, async (route) => {
    const u = new URL(route.request().url());
    if (u.pathname === '/') return route.fulfill({ status: 200, contentType: 'text/html', body: PAGE });
    const f = path.join(ROOT, decodeURIComponent(u.pathname));
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) return route.fulfill({ status: 404, body: 'missing' });
    return route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(f) });
  });
  await page.goto(`${ORIGIN}/`);
  await page.waitForFunction(() => window.__out, null, { timeout: 120000 });
  const out = await page.evaluate(() => window.__out);
  for (const v of out.variants) {
    const tag = `${v.lod ? 'lod' : 'plain'}${v.scenery ? '+scenery' : ''}`;
    check(`[${tag}] program links with no shader error`, v.linked === true && v.newErrors === 0, `linked=${v.linked} errors=${v.newErrors}`);
    check(`[${tag}] one lit frame is not black`, v.pixel[0] + v.pixel[1] + v.pixel[2] > 30, v.pixel.join(','));
  }
  check('four variants compiled', out.variants.length === 4, String(out.variants.length));
  if (out.errors.length) console.log(out.errors.slice(0, 2).join('\n---\n').slice(0, 6000));
} finally {
  await browser.close();
}
console.log(`\n${failed ? 'FAILED' : 'OK'}`);
process.exit(failed ? 1 : 0);
