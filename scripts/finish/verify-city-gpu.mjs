/** FINISH LINE, CITY: every variant of the city's shaders compiles and links on WebGL2 (software renderer). A production build says nothing when one does not: the city is then simply missing. */
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { chromium } from 'playwright';
register('../_node-resolve.mjs', import.meta.url);
globalThis.window = { __flyFinishCityOverride: { enabled: true }, __flyFinishLightOverride: { enabled: true, glass: false }, location: { search: '' }, localStorage: { getItem: () => null } }; // a desktop at Ultra: the far boxes ask the switch; LIGHT's glass needs IMAGE's gate, which this bare page has not (it is compiled in the game)
const THREE = await import('three');
const { createCityMaterial } = await import('../../lib/fly/finish/city/material.js');
const { createKitMaterial, createKitDepth } = await import('../../lib/fly/finish/city/kit-layer.js');
const { createStandInMaterial, createStandInUniforms } = await import('../../lib/fly/sat-stand-in-material.js');

const text = (material, lib = 'standard') => { const s = { vertexShader: THREE.ShaderLib[lib].vertexShader, fragmentShader: THREE.ShaderLib[lib].fragmentShader, uniforms: {} }; material.onBeforeCompile(s, { capabilities: {} }); return { vs: s.vertexShader, fs: s.fragmentShader, depth: lib === 'depth' }; };
const boxes = (cfg, o = {}) => text(createStandInMaterial({ uniforms: createStandInUniforms(cfg), ...o }));
const variants = {
  near: text(createCityMaterial()), far: text(createCityMaterial({ distant: true })), boxes: boxes({}), 'boxes by district': boxes({ distantCity: true }),
  horizon: boxes({ distantCity: true }, { distantCity: true, nearHole: { value: new THREE.Vector2(0, 1) } }), 'roof pieces': text(createKitMaterial()), 'their shadows': text(createKitDepth(), 'depth'),
};
for (const [name, { vs }] of Object.entries(variants)) if (!/kit|iPos|vCityUv/.test(vs)) throw Error(`${name}: not the city's text`);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0;
try {
  const page = await browser.newPage();
  await page.route('http://city.test/**', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', headers: { 'Access-Control-Allow-Origin': '*' }, body: readFileSync(new URL(/feeder/.test(route.request().url()) ? '../../lib/fly/finish/city/feeder.js' : `../../node_modules/three/build/${new URL(route.request().url()).pathname.slice(1)}`, import.meta.url), 'utf8') }));
  await page.setContent('<canvas width="16" height="16"></canvas>');
  const result = await page.evaluate(async ({ variants, chunks }) => {
    const T = await import('http://city.test/three.module.js'), out = {};
    Object.assign(T.ShaderChunk, chunks);
    const renderer = new T.WebGLRenderer({ canvas: document.querySelector('canvas') }), camera = new T.PerspectiveCamera();
    renderer.shadowMap.enabled = true;
    let said = '';
    renderer.debug.onShaderError = (gl, program, v, f) => { said = [v, f].map((s) => gl.getShaderInfoLog(s) || '').join(' ').trim() || gl.getProgramInfoLog(program) || 'does not link'; };
    for (const [name, { vs, fs, depth }] of Object.entries(variants)) {
      const m = depth ? new T.MeshDepthMaterial() : new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide }), sun = new T.DirectionalLight(), scene = new T.Scene();
      m.onBeforeCompile = (s) => { s.vertexShader = vs; s.fragmentShader = fs; };
      m.customProgramCacheKey = () => name;
      const g = new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, -3, 1, -1, -3, 0, 1, -3]), 3)).setAttribute('normal', new T.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), 3));
      const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = sun.castShadow = true;
      scene.add(sun, new T.HemisphereLight(), mesh);
      said = '';
      try { renderer.render(scene, camera); } catch (e) { said ||= e.message; }
      out[name] = said;
    }
    // The feeder on a real context: a large geometry sent in slices between frames that draw something else gives the same picture as one three has sent itself.
    const { feederOf } = await import('http://city.test/feeder.js'), feeder = feederOf(renderer), gl = renderer.getContext(), scene = new T.Scene(), flat = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }), wrong = [];
    const patch = (n, seed) => { let r = seed; const random = () => (r = (r * 16807) % 2147483647) / 2147483647, at = new Int16Array(n * 4), color = new Uint8Array(n * 3), index = new Uint32Array(n);
      for (let i = 0; i < n; i++) { at.set([random() * 4000 - 2000, random() * 4000 - 2000, -3000, 1], i * 4); color.set([random() * 255, random() * 255, random() * 255], i * 3); index[i] = n - 1 - i; }
      const g = new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(at, 4)).setAttribute('color', new T.BufferAttribute(color, 3, true)).setIndex(new T.BufferAttribute(index, 1)), m = new T.Mesh(g, flat); m.frustumCulled = false; scene.add(m); return m; };
    const picture = (shown) => { for (const m of scene.children) m.visible = m === shown; renderer.setSize(64, 64, false); renderer.render(scene, camera); const p = new Uint8Array(64 * 64 * 4); gl.readPixels(0, 0, 64, 64, gl.RGBA, gl.UNSIGNED_BYTE, p); return p.join(); };
    camera.far = 9000; camera.updateProjectionMatrix();
    const other = patch(3000, 7), before = picture(other), own = patch(300000, 11), fed = patch(300000, 11);
    let frames = 0; gl.getError(); // what the variants above have left
    for (let ready = false; !ready && frames < 40; frames++) { feeder.begin(0.5); ready = feeder.send(fed.geometry); if (picture(other) !== before) wrong.push(`frame ${frames} draws something else`); }
    if (frames < 8) wrong.push(`sent within ${frames} frames`);
    if (picture(fed) !== picture(own) || picture(fed) === before) wrong.push('the picture is another one');
    const error = gl.getError(); if (error) wrong.push(`GL error ${error}`);
    out['a tile sent in slices'] = wrong.slice(0, 3).join('; ');
    return out;
  }, { variants, chunks: { ...THREE.ShaderChunk } });
  for (const [name, said] of Object.entries(result)) { if (said) bad++; console.log(`${said ? 'FAIL' : 'PASS'}  ${name} ${/slices/.test(name) ? 'gives the same picture' : 'compiles'}${said ? `: ${said.slice(0, 400)}` : ''}`); }
} finally { await browser.close(); }
console.log(bad ? `city shaders: ${bad} FAILED` : 'city shaders: all compile');
process.exit(bad ? 1 : 0);
