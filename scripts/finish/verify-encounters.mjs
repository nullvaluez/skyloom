/**
 * ENCOUNTERS: what one meets on the way (lib/fly/finish/encounters/), each in a part of its own below. No card, no browser.
 *
 *   node scripts/finish/verify-encounters.mjs
 *
 * The first thing asked of each: with the switch off nothing of it is loaded. For that a page is started that has everything a launch asks for and
 * draws nothing (--page), once with ?flags=-FINISH_ENCOUNTERS and once with it on, and it says which files it read and what it would have drawn.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { register, registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
register('../_node-resolve.mjs', import.meta.url);
const ME = fileURLToPath(import.meta.url), ROOT = path.resolve(import.meta.dirname, '../..'), at = (f) => import(`../../${f}`), read = (f) => readFileSync(path.join(ROOT, f), 'utf8');

if (process.argv[2] === '--page') { console.log(`PAGE ${JSON.stringify(await page(process.argv[3] ?? ''))}`); process.exit(0); }
let bad = 0;
const check = (name, ok, detail = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || detail === '' ? '' : `: ${detail}`}`); };
const started = (flags) => { const r = spawnSync(process.execPath, [ME, '--page', flags], { encoding: 'utf8', env: { ...process.env, NODE_NO_WARNINGS: '1' } }), said = r.stdout.split('\n').find((l) => l.startsWith('PAGE ')); if (!said) throw new Error(`the page did not start: ${r.stderr.slice(0, 900)}`); return JSON.parse(said.slice(5)); };

// ---- The switch.
const { FINISH_ENCOUNTERS } = await at('lib/fly/fly-constants.js'), off = started('-FINISH_ENCOUNTERS'), on = started(''), early = started('-FINISH_ROCKET');
check('the switch is on in the source, and every part of it', FINISH_ENCOUNTERS.enabled === true && ['twilight', 'salute', 'parade', 'lights'].every((k) => FINISH_ENCOUNTERS[k] === true));
check('off: a whole launch reads no file of it', off.read.length === 0 && off.switched === false, off.read.join(' '));
check('on: it is read, and only when somebody stands before a launch', on.switched && on.before.length === 0 && on.read.some((f) => f.endsWith('encounters/twilight.js')), JSON.stringify(on.before));
check('and never without a launch', early.switched === false);

// ---- The second stage in the twilight.
check('off: a launch draws what it always drew', JSON.stringify(off.drawn[144]) === JSON.stringify(['rocket-smoke', 'rocket-lay', 'rocket-flame rocket-flame']), JSON.stringify(off.drawn[144]));
check('on: the bells come first, the smoke that stands before them is laid over', JSON.stringify(on.drawn[144]) === JSON.stringify(['rocket-dusk', ...off.drawn[144]]), JSON.stringify(on.drawn[144]));
check('before it is lit and after it is over nothing is drawn of it', JSON.stringify(on.drawn[108]) === JSON.stringify(off.drawn[108]) && JSON.stringify(on.drawn[187]) === JSON.stringify(off.drawn[187]), JSON.stringify([on.drawn[108], on.drawn[187]]));
check('who leaves takes it along, also while it is still on its way', on.given === 1 && on.late === null, `${on.given} ${on.late}`);
{
  const { Dusk, aloft } = await at('lib/fly/finish/encounters/twilight.js'), { ColumnView } = await at('lib/fly/finish/rocket/view.js'), { EVENTS } = await at('lib/fly/finish/rocket/ascent.js'), { BURNS, wayHome } = await at('lib/fly/finish/rocket/return.js'), way = wayHome({ x: 5830, z: 13620, y: 0 });
  const RAD = Math.PI / 180, view = new ColumnView({ noise: null, billows: null }), dusk = new Dusk({ view, way, noise: null }); view.bent = (x, z) => (x * x + z * z) / 12742000;
  const lit = (t, deg, azimuth = 245, wind = { x: 3, z: -1 }) => { view.light({ sun: [Math.sin(azimuth * RAD) * Math.cos(deg * RAD), Math.sin(deg * RAD), -Math.cos(azimuth * RAD) * Math.cos(deg * RAD)], deg, up: [0.1, 0.1, 0.1], down: [0, 0, 0] }); dusk.step({ t, wind, px: 0.0008 }); return dusk.mesh.visible ? dusk.glow : 0; };
  check('it begins with the engine and ends 77 seconds later', EVENTS.second === 109 && BURNS[0][0] === 109 && lit(108.9, -3.45) === 0 && lit(109, -3.45) === 0 && lit(110.5, -3.45) > 0 && lit(185, -3.45) > 0 && lit(186, -3.45) === 0);
  const full = lit(144, -3.45); check('by day it is not there', [60, 25, 5, 0.8].every((d) => lit(144, d) === 0) && lit(144, -1) > 0 && lit(144, -1) < 0.8 * full, `${lit(144, 2)} ${lit(144, -1)} of ${full}`);
  check('half an hour after sunset it stands in full light', [-6, -7, -8].every((d) => lit(144, d) > 0.6 * full), [-6, -7, -8].map((d) => (lit(144, d) / full).toFixed(2)).join(' '));
  check('later it climbs out of the shadow of the Earth on its way', lit(118, -10) === 0 && lit(160, -10) > 0.3 * full, `${lit(118, -10)} ${lit(160, -10)}`);
  check('and long after dark there is no sun up there either', [-14, -20, -50].every((d) => { for (let t = 109; t < 187; t += 3) if (lit(t, d) > 0) return false; return true; }));
  check('in the morning it flies toward the sun and has it earlier', lit(130, -9, 115) > lit(130, -9, 245) && aloft(24000, 109) === 24000 && aloft(31000, 160) > 120000);
  let whole = true, wide = true; for (const deg of [-1, -3.45, -8]) for (const wind of [{ x: 0, z: 0 }, { x: -14, z: 9 }]) for (let t = 109.02; t < 186; t += 1.7) { lit(t, deg, 245, wind); for (const v of dusk.data) if (!Number.isFinite(v)) whole = false; const { data } = dusk, R = data.length / 24; for (const row of [1, 4]) for (let j = 0; j < R; j++) { const o = 4 * (row * R + j); if (Math.abs(Math.hypot(data[o], data[o + 1], data[o + 2]) - 1) > 1e-3 || !(data[o + 3] > 0)) wide = false; } }
  check('every ring is a number and has a way it points', whole && wide);
  const first = (lit(170, -3.45), dusk.data.slice()); lit(110, -3.45); const again = (lit(170, -3.45), dusk.data); check('wound back from T+170 to T+110 and on again it is the same picture', first.every((v, i) => v === again[i]));
  // No leap: between two pictures no ring that is seen moves faster than a stage at 1,000 m/s and what its engine blows at 3,400, and no light jumps.
  let leap = 0, blink = 0, most = 0; const R = dusk.table.image.width; for (let t = 109.5; t < 186; t += 0.5) { lit(t, -7); const a = dusk.data.slice(); lit(t + 1 / 60, -7); const b = dusk.data; for (const row of [0, 3]) for (let j = 0; j < R; j++) { const o = 4 * (row * R + j); if (a[o + 8 * R] > 0.02) leap = Math.max(leap, 60 * Math.hypot(b[o] - a[o], b[o + 1] - a[o + 1], b[o + 2] - a[o + 2])); } for (const row of [2, 5]) for (let i = 4 * row * R; i < 4 * (row + 1) * R; i++) { most = Math.max(most, a[i]); blink = Math.max(blink, Math.abs(b[i] - a[i])); } }
  check('nothing leaps and nothing blinks from one picture to the next', leap < 4400 && blink < 0.03 * most, `${leap.toFixed(0)} m/s, ${((100 * blink) / most).toFixed(1)} % of the light`);

  // The text the card gets, asked in numbers: the way of the ray through the skin, the rim, a deck of clouds before it.
  const { glsl } = await import('./_glsl-run.mjs'), { Vector2 } = await import('three'), veiled = new Dusk({ view, way, noise: null, air: '#define AIR 1\nuniform sampler2D uFlyCloud,uFlyCloudAt;uniform float uFlyVeil;', uniforms: { uFlyVeil: { value: 1 } } });
  const text = `vec4 gl_FragColor;vec4 gl_FragCoord;\n${veiled.mesh.material.fragmentShader.replace(/precision\s+\w+\s+\w+;/g, '')}`, u = veiled.mesh.material.uniforms, g = glsl(text), four = (k) => u[k].value.map((v) => v.toArray());
  const ask = (layer, m, root, clouds = [0, 1e9, 1]) => { const far = 60000; g.set({ uNoise: () => [0.1, 0.5, 0.5, 0.5], uEyeAt: [0, 0, 0], uSize: new Vector2(100, 100).toArray(), gl_FragCoord: [50, 50, 0, 1], uFlyCloudAt: () => [clouds[0], clouds[1], 0, 0], uFlyCloud: () => [0, 0, 0, clouds[2]], uFlyVeil: 1, uLook: four('uLook'), uAges: four('uAges'), vP: [0, 0, -far], vN: [Math.sqrt(1 - m * m), 0, m], vLight: [1, 1, 1], vAt: [1, 0, root, 140 - root * root], vOf: [layer, 1, 1] }); g.call('main'); return g.get('gl_FragColor'); };
  const layers = u.uAges.value.map((_, i) => i), sum = (c) => c[0] + c[1] + c[2]; let sound = true; for (const l of layers) for (const m of [0, 1e-4, 0.03, 0.2, 0.6, 1]) for (const root of [0, 0.01, 0.4, 2, 5, 6.5]) if (!ask(l, m, root).every((v) => Number.isFinite(v) && v >= 0)) sound = false;
  check('no point of it is less than nothing or no number', sound); check('at its very rim a skin sends no light: no edge of the mesh is seen', layers.every((l) => sum(ask(l, 0.02, 1.5)) < 0.05 * Math.max(...[0.1, 0.2, 0.4, 0.7, 1].map((m) => sum(ask(l, m, 1.5))))));
  check('the outer skin is brightest near its rim and hollow in the middle', sum(ask(0, 0.2, 2)) > 2.5 * sum(ask(0, 1, 2)), `${sum(ask(0, 0.2, 2)).toFixed(2)} ${sum(ask(0, 1, 2)).toFixed(2)}`);
  check('a closed deck before it hides it, one behind it does not, half a cloud half', sum(ask(0, 0.3, 2, [2000, 3000, 0])) === 0 && sum(ask(0, 0.3, 2, [90000, 95000, 0])) === sum(ask(0, 0.3, 2)) && Math.abs(sum(ask(0, 0.3, 2, [2000, 3000, 0.5])) / sum(ask(0, 0.3, 2)) - 0.5) < 1e-6);
  { // the corners: a bell stands round the way of its gas, as wide as the root of its age says, its skin turned outward, and one pixel wide at the least
    lit(144, -3.45); const { data } = dusk, U = dusk.mesh.material.uniforms, v = glsl(`uniform mat4 projectionMatrix,viewMatrix;attribute vec3 position;vec4 gl_Position;\n${dusk.mesh.material.vertexShader.replace(/precision\s+\w+\s+\w+;/g, '')}`), one = { cols: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]] }, eye = [-8100, 300, 8700];
    v.set({ projectionMatrix: one, viewMatrix: one, uPath: (i, j) => Array.from(data.subarray(4 * (i + R * j), 4 * (i + R * j) + 4)), uNoise: () => [0.1, 0.5, 0.5, 0.5], uBase: [0, 0, 0], uEyeAt: eye, uSun: view.sun, uAside: U.uAside.value.toArray(), uK: 1, uPx: 0.0008, uNow: 144, uForm: U.uForm.value.map((x) => x.toArray()), uLook: U.uLook.value.map((x) => x.toArray()) });
    let stands = true, small = true; layers.forEach((l) => { const [from, wide, grows] = U.uForm.value[l].toArray(); for (const i of [1, 9, 30, 50, R - 1]) for (const turn of [0, 1.1, 2.9, 4.7]) { if (data[4 * (i + R * from) + 3] ** 2 > U.uAges.value[l].x) continue; /* too old to be seen */ v.set({ position: [i, turn, l] }); v.call('main'); const c = Array.from(data.subarray(4 * (i + R * from), 4 * (i + R * from) + 4)), ax = Array.from(data.subarray(4 * (i + R * (from + 1)), 4 * (i + R * (from + 1)) + 4)), p = v.get('vP'), n = v.get('vN'), out = p.map((x, k) => x - c[k]), r = Math.hypot(...out), far = Math.hypot(...c.slice(0, 3).map((x, k) => x - eye[k])), due = Math.max(wide * (c[3] * c[3] + 1e-6) ** grows * ax[3], 1.3 * 0.0008 * far);
      if (Math.abs(r / due - 1) > 1e-3 || Math.abs(out.reduce((m, x, k) => m + x * ax[k], 0)) > 1e-3 * r || Math.abs(Math.hypot(...n) - 1) > 1e-6 || out.reduce((m, x, k) => m + (x * n[k]) / r, 0) < 0.02 || !v.get('gl_Position').every(Number.isFinite) || !v.get('vLight').every((x) => x >= 0)) stands = false; if (r < 0.0008 * far) small = false; } });
    check('every ring stands round the way of its gas, as wide as its age, its skin turned outward', stands); check('and is never thinner than a pixel', small);
  }
  const m = dusk.mesh.material; check('it only adds light, never writes what a pixel belongs to, and stands behind what has depth', m.depthTest && !m.depthWrite && m.transparent && m.blendSrc === m.blendDst && m.blendSrcAlpha !== m.blendDstAlpha && m.forceSinglePass && dusk.mesh.geometry.index.count / 3 < 60000, `${dusk.mesh.geometry.index.count / 3} triangles`);
}
console.log(bad ? `verify-encounters: ${bad} FAILED` : 'verify-encounters: all good'); process.exit(bad ? 1 : 0);

/** A page with a pad and nothing drawn: which files of the encounters it read, and the programs of every scene in the order they were asked for. */
async function page(flags) {
  const files = []; registerHooks({ resolve(name, context, next) { const r = next(name, context); if (/finish\/encounters\//.test(r.url) || /encounters\//.test(name)) files.push(r.url ?? name); return r; } });
  const nothing = () => {}, ink = new Proxy({}, { get: () => nothing, set: () => true }), canvas = () => ({ getContext: () => ink, addEventListener: nothing, width: 0, height: 1440 });
  Object.assign(globalThis, { window: globalThis, location: { search: flags ? `?flags=${flags}` : '', href: 'http://localhost/' }, localStorage: { getItem: () => null, setItem: nothing }, document: { createElement: canvas, body: {}, addEventListener: nothing }, addEventListener: nothing, removeEventListener: nothing, getComputedStyle: () => ({ fontFamily: 'sans-serif' }), matchMedia: () => ({ matches: false, addEventListener: nothing }) });
  globalThis.fetch = async (url) => { const b = readFileSync(path.join(ROOT, 'public', String(url).replace(/^.*?\/finish\//, 'finish/'))); return { ok: true, status: 200, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
  const { TWILIGHT_ON } = await at('lib/fly/finish-line.js'), { Launch } = await at('lib/fly/finish/rocket/show.js'), { SITES } = await at('lib/fly/finish/rocket/sites.js'), { PerspectiveCamera, WebGLRenderTarget } = await import('three'), before = [...files];
  let target = null, list = []; const gl = { autoClear: true, domElement: canvas(), state: { buffers: { depth: { getReversed: () => true } } }, initRenderTarget: nothing, compileAsync: async () => {}, getRenderTarget: () => target, setRenderTarget: (t) => { target = t; }, getClearAlpha: () => 0, getClearColor: nothing, setClearColor: nothing, clear: nothing, render(scene) { const names = []; scene.traverseVisible((o) => { if (o.material) names.push(o.material.name); }); if (!/noise|billows/.test(names[0])) list.push(names.join(' ')); } };
  const R = 6378137, geoToWorld = (lon, lat) => ({ x: (R * lon * Math.PI) / 180, z: -R * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) }), sun = (deg) => [-Math.cos((deg * Math.PI) / 180) * 0.906, Math.sin((deg * Math.PI) / 180), Math.cos((deg * Math.PI) / 180) * 0.4226];
  const runtime = { engine: { geoToWorld, getElevationAt: () => 3 }, origin: { anchor: { ...geoToWorld(-80.687, 28.53) } }, geo: { x: -80.687, y: 28.53 }, sky: { light: { sun: [0, 0, 0], moon: [0, 0, 0], sunDir: sun(-7) }, air: {} } };
  const come = async () => { const l = new Launch(runtime, SITES[0], gl); await l.all.loading; for (let i = 0; i < 40 && TWILIGHT_ON && !l.dusk; i++) await new Promise((ok) => { setTimeout(ok, 25); }); return l; }, l = await come(), camera = new PerspectiveCamera(62, 3.5, 2.5, 6e5), drawn = {}, picture = new WebGLRenderTarget(320, 90); camera.position.set(0, 300, 0); camera.lookAt(5000, 2300, -3000); camera.updateMatrixWorld(true); camera.updateProjectionMatrix();
  for (const t of [108, 144, 187]) { l.held = t; l.update(camera); list = []; l.draw({ gl, camera, target: picture, depth: null }); l.draw({ gl, camera, target: picture, depth: null }); drawn[t] = [...new Set(list)]; }
  let given = 0; if (l.dusk) { const { dispose } = l.dusk.mesh.material; l.dusk.mesh.material.dispose = function () { given++; dispose.call(this); }; } l.dispose();
  const left = new Launch(runtime, SITES[0], gl); left.dispose(); await new Promise((ok) => { setTimeout(ok, 250); });
  return { switched: TWILIGHT_ON, before, read: [...new Set(files)].map((f) => f.replace(/^.*?\/lib\//, 'lib/')), drawn, given, late: left.dusk && 'it stands there' };
}
