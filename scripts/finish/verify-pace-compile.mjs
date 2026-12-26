/**
 * PACE: no program may take long to compile. The first picture waits for the ground's light program and the clouds, and on a player's first
 * visit nothing is in any cache. Milliseconds are the compiler's own processor time, so a busy PC does not count into them.
 *
 *   node scripts/finish/verify-pace-compile.mjs                 the longest programs we have: the sky's and the ground's two
 *   node scripts/finish/verify-pace-compile.mjs FILE.json ...   programs a visit has saved (pace-visit.cjs writes raw/visit-shaders/*.json): run it over your own before a hand-in
 *
 * A page of 64 pixels in the real browser with the real compiler (Direct3D's, so only on Windows); no capture slot, a minute at most.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
register('../_node-resolve.mjs', import.meta.url);
if (process.platform !== 'win32') { console.log('PASS  compile: nothing to measure without Direct3D'); process.exit(0); }

// 25 December, 02:30, with the sea in a program of its own and NATURE's own main: light ground 2300, sea 3500, full ground 9600. The full one comes behind the others, in its own time.
const LIMIT = 6000, GROUND = 15000, WAIT_MS = 170000;
const programs = process.argv.length > 2 ? process.argv.slice(2).map((f) => { const p = JSON.parse(fs.readFileSync(f, 'utf8')); return { name: `${path.basename(f, '.json')} ${p.name}`, limit: LIMIT, texts: Object.fromEntries(p.texts) }; }) : await longest();

/** The final texts as the running game compiles them, made by three's own renderer over a recording context. */
async function longest() {
  const store = new Map([['fly-map-style-2', 'satellite'], ['fly-quality-tier', 'ultra'], ['fly-visuals', 'enhanced']]);
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem() {}, removeItem() {} };
  globalThis.window = Object.assign(globalThis, { location: { search: '', href: 'http://x/', origin: 'http://x' }, innerWidth: 1600, innerHeight: 900, devicePixelRatio: 1, matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }), addEventListener() {}, removeEventListener() {} });
  globalThis.document ??= { hidden: false, createElement: () => ({ getContext: () => null, style: {}, addEventListener() {} }), createElementNS: () => ({ style: {} }), addEventListener() {}, removeEventListener() {}, documentElement: { style: {} }, body: {} };
  const T = await import('three'), { recordingCanvas } = await import('./fixtures/recording-gl.mjs'), { useFlyStore } = await import('../../stores/fly-store.js');
  useFlyStore.setState({ mapStyle: 'satellite', visuals: 'enhanced', qualityTier: 'high', qualityPreset: 'ultra' });
  const { installImageRenderer } = await import('../../lib/fly/finish/image/shader-gate.js'), { buildR25TerrainTwin } = await import('../../lib/fly/r25-ground.js'), { groundTwin } = await import('../../lib/fly/finish/pace/ground-twin.js');
  const SKY = await import('../../lib/fly/finish/sky/pass-glsl.js');
  const canvas = recordingCanvas(1600, 900), gl = canvas.getContext('webgl2'), texts = [], source = gl.shaderSource; gl.shaderSource = (s, t) => { texts.push([s.type === gl.VERTEX_SHADER ? 'vertex' : 'fragment', t]); source(s, t); };
  const renderer = new T.WebGLRenderer({ canvas, context: gl, reversedDepthBuffer: true }); renderer.shadowMap.enabled = true; installImageRenderer(renderer);
  const scene = new T.Scene(), env = new T.WebGLRenderTarget(768, 1024, { type: T.HalfFloatType, depthBuffer: false }), geometry = new T.PlaneGeometry(1, 1);
  scene.fog = new T.FogExp2(0xffffff, 1e-5); scene.add(new T.HemisphereLight(), new T.DirectionalLight(), new T.AmbientLight()); env.texture.mapping = T.CubeUVReflectionMapping; scene.environment = env.texture;
  const read = (name, limit, material, target = null) => { const s = new T.Scene(), m = new T.Mesh(geometry, material); m.receiveShadow = true; s.add(m); texts.length = 0; renderer.setRenderTarget(target); renderer.compile(s, new T.PerspectiveCamera(), scene); return { name, limit, texts: Object.fromEntries(texts.slice(-2)) }; };
  const sky = (name, fragmentShader, glslVersion = T.GLSL3) => read(name, LIMIT, new T.ShaderMaterial({ name, glslVersion, vertexShader: SKY.SCREEN_VERTEX, fragmentShader, uniforms: {}, toneMapped: false }), env);
  const ground = buildR25TerrainTwin(), { buildSeaMaterial } = await import('../../lib/fly/finish/land/sea-drawing.js');
  return [sky('sky-march', SKY.MARCH_FRAGMENT), sky('sky-trace', SKY.TRACE_FRAGMENT), sky('sky-rebuild', SKY.REBUILD_FRAGMENT), sky('sky-composite', SKY.COMPOSITE_FRAGMENT, null), read('the light ground', LIMIT, groundTwin(ground), env), read('the sea over the ground', LIMIT, buildSeaMaterial(), env), read('rivers and lakes over the ground', LIMIT, buildSeaMaterial(true), env), read('the full ground', GROUND, ground, env)];
}

const { chromium } = await import('playwright'), browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
let events, broken;
try {
  const page = await browser.newPage({ viewport: { width: 64, height: 64 } }), cdp = await page.context().newCDPSession(page), done = new Promise((res) => cdp.once('Tracing.tracingComplete', res));
  await page.goto('about:blank'); await cdp.send('Tracing.start', { transferMode: 'ReturnAsStream', traceConfig: { includedCategories: ['gpu.angle'], excludedCategories: ['*'] } });
  broken = await page.evaluate(async ({ list, most }) => {
    const gl = document.createElement('canvas').getContext('webgl2'), ext = gl.getExtension('KHR_parallel_shader_compile'), salt = Math.floor(Math.random() * 1e6); gl.getExtension('WEBGL_multi_draw'); gl.getExtension('EXT_clip_control');
    // A line of its own in each text: no cache knows it, and the compiler's trace says whose it is.
    const mine = (t, i) => t.replace(/\nvoid main\s*\(\s*(void)?\s*\)\s*\{/, `\nfloat paceTag${i}End(){return ${salt}.;}\nvoid main() {if(paceTag${i}End()<0.)return;`);
    const jobs = list.map(({ texts }, i) => { const p = gl.createProgram(), shaders = [['vertex', gl.VERTEX_SHADER], ['fragment', gl.FRAGMENT_SHADER]].map(([k, type]) => { const s = gl.createShader(type); gl.shaderSource(s, mine(texts[k], i)); gl.compileShader(s); gl.attachShader(p, s); return s; }); gl.linkProgram(p); return { p, shaders }; }), t0 = performance.now();
    while (performance.now() - t0 < most && jobs.some(({ p }) => !gl.getProgramParameter(p, ext.COMPLETION_STATUS_KHR))) await new Promise((r) => setTimeout(r, 50));
    return jobs.map(({ p, shaders }) => (!gl.getProgramParameter(p, ext.COMPLETION_STATUS_KHR) ? 'not done' : gl.getProgramParameter(p, gl.LINK_STATUS) ? null : (shaders.map((s) => { const log = gl.getShaderInfoLog(s) || '', text = gl.getShaderSource(s).split('\n'); return [log.slice(0, 400), ...[...log.matchAll(/0:(\d+):/g)].slice(0, 3).map((m) => `line ${m[1]}: ${(text[m[1] - 1] ?? '').trim().slice(0, 300)}`)].join('\n        '); }).join('').trim() || gl.getProgramInfoLog(p))));
  }, { list: programs, most: WAIT_MS });
  await cdp.send('Tracing.end'); const { stream } = await done; let s = ''; for (;;) { const c = await cdp.send('IO.read', { handle: stream, size: 4 << 20 }); s += c.data; if (c.eof) break; } events = JSON.parse(s).traceEvents.filter((e) => e.name === 'D3DCompile');
} finally { await browser.close(); }
const faults = [];
programs.forEach(({ name, limit }, i) => {
  const ms = Math.round(events.filter((e) => e.args.source?.includes(`paceTag${i}End`)).reduce((n, e) => n + (e.tdur ?? e.dur) / 1000, 0)), why = broken[i] === 'not done' ? `not done after ${WAIT_MS / 1000} s` : broken[i] ? `does not link: ${broken[i]}` : ms > limit ? `may take ${limit} ms` : null;
  console.log(`${why ? 'FAIL' : 'PASS'}  ${String(ms).padStart(6)} ms  ${name}${why ? `  ${why}` : ''}`); if (why) faults.push(name);
});
assert.deepEqual(faults, [], 'programs that keep a player waiting');
process.exit(0);
