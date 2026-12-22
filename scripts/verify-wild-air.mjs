/** WILD EARTH C (AIR): the flag-off program text is untouched, the flag-on edits
 * all land, and the haze and horizon laws behave. Run: node scripts/verify-wild-air.mjs */
import { spawnSync } from 'node:child_process';
import { register } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';

// The review looks that rewrite the same cloud lines, and the rollbacks that remove them.
const COMBOS = ['', '-LOOK_LAYERS', '-LIVING_CLOUDS', '-LIVING_CLOUDS,-FAR_CLOUDS', 'BAY_CLOUDS', 'PHOTO_CLOUDS', 'FLIGHT_RELIEF', 'FLIGHT_CLARITY', 'SCENIC_SKY'];
if (process.argv[2] === 'build') {
  const flags = ['WILD_AIR', process.argv[3]].filter(Boolean).join(',');
  globalThis.window = globalThis; globalThis.self = globalThis; globalThis.location = { search: '?flags=' + flags, href: 'http://localhost/' };
  const canvas = { getContext: () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {}, fillRect() {}, clearRect() {}, drawImage() {}, getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), createRadialGradient: () => ({ addColorStop() {} }), createLinearGradient: () => ({ addColorStop() {} }) }), style: {}, addEventListener() {}, removeEventListener() {} };
  globalThis.document = { createElement: () => canvas, createElementNS: () => canvas, addEventListener() {} };
  globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; globalThis.fetch = () => new Promise(() => {}); console.info = () => {};
  for (const hook of ['_node-resolve', '_alias-loader', '_r25-c-jsx-loader']) register(`./${hook}.mjs`, import.meta.url);
  (await import('../lib/fly/fly-pins.js')).installUrlFlags(globalThis);
  const { ImmersiveCloudPass } = await import('../lib/fly/immersive-cloud-pass.js'), { PerspectiveCamera } = await import('three');
  const r = new ImmersiveCloudPass(new PerspectiveCamera(), {}).ensureR25(), text = r.march.fragmentShader, { wildCloudAir } = await import('../lib/fly/wild/air.js');
  console.log('@@' + JSON.stringify({ strides: text.includes('wNeed'), crisp: text.includes('wCrisp'), far: wildCloudAir('ultra') !== null }));
  process.exit(0);
}
if (!process.argv[2]) {
  let bad = 0;
  for (const combo of COMBOS) {
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), 'build', combo], { encoding: 'utf8', env: { ...process.env, NODE_NO_WARNINGS: '1' } });
    const got = r.stdout.includes('@@') ? JSON.parse(r.stdout.split('@@')[1]) : null, ok = !!got && got.strides === got.far && (combo !== '' || got.strides && got.crisp);
    if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  [build] the sky builds with WILD_AIR${combo ? ',' + combo : ''}  ${got ? JSON.stringify(got) : r.stderr.match(/Error: .*/)?.[0] ?? r.stderr.slice(0, 300)}`);
  }
  for (const arm of ['off', 'on', 'touch']) {
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), arm], { encoding: 'utf8', env: { ...process.env, NODE_NO_WARNINGS: '1' } });
    process.stdout.write(r.stdout); if (r.status) { bad++; process.stdout.write(r.stderr.slice(0, 1500)); }
  }
  process.exit(bad ? 1 : 0);
}
const arm = process.argv[2];
globalThis.window = globalThis; globalThis.self = globalThis;
globalThis.location = { search: '', href: 'http://localhost/' };
if (arm === 'touch') Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'iPhone', maxTouchPoints: 5, platform: 'iPhone' } });
globalThis.matchMedia = () => ({ matches: arm === 'touch', addEventListener() {}, removeEventListener() {} });
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.__flyWildAirOverride = { enabled: arm !== 'off' };
register('./_node-resolve.mjs', pathToFileURL(fileURLToPath(import.meta.url)));
let fail = 0;
const check = (name, ok, detail = '') => { if (!ok) fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  [${arm}] ${name}${detail ? '  ' + detail : ''}`); };
const air = await import('../lib/fly/wild/air.js');
const { WILD_AIR_ON } = await import('../lib/fly/wild-earth.js');
const { LOOK_ATMOS_UNIFORMS } = await import('../lib/fly/look-atmos.js');
const { CINEMA_CLOUD_GLSL, cinemaCloudDensity } = await import('../lib/fly/cinema-cloud.js');
check('the flag resolves, and never on a touch device', WILD_AIR_ON === (arm === 'on'));
check('the haze uniforms exist only while on', ('uWildAirA' in LOOK_ATMOS_UNIFORMS) === (arm === 'on'));
check('the cloud outline text changes only while on', CINEMA_CLOUD_GLSL.includes('bankAt') === (arm === 'on'));
if (arm === 'on') {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../lib/fly/wild/air.js', import.meta.url), 'utf8');
  const base = { startM: 60000, endM: 120000 };
  const low = air.wildWorldFade(base, 50, 1), mid = air.wildWorldFade(base, 1500, 1), high = air.wildWorldFade(base, 9500, 1);
  check('the world never ends nearer than before', low.startM === 60000 && low.endM === 120000);
  check('it reaches the true horizon from cruise', high.startM > 335000 && high.startM < 350000, `${Math.round(high.startM / 1000)} km`);
  check('it grows with height and stays ordered', mid.startM > low.startM && high.startM > mid.startM && high.endM > high.startM);
  check('haze takes no view angle: no line can follow the horizon', !/dir\.y|asin|acos/.test(src.slice(src.indexOf('vec3 wildAir('), src.indexOf('/** The Enhanced aerial text'))));
  const noise = (x, y, z, c) => 0.5 + 0.5 * Math.sin((x * (c ? 7 : 5) + y * 3 + z * (c ? 2 : 9)) * Math.PI / 4);
  const at = (x) => cinemaCloudDensity(x, 2200, 5000, { base: 1500, thickness: 2300, coverage: 0.6 }, noise);
  let seam = 0; for (let i = 0; i < 400; i++) seam = Math.max(seam, Math.abs(at(i * 97) - at(i * 97 + 131072)));
  check('cloud outlines repeat with the 131072 m phase (no seam on a rebase)', seam < 1e-6, `worst ${seam.toExponential(1)}`);
  const { updateCinemaCloudDatum } = await import('../lib/fly/cinema-art.js');
  const geo = (t) => ({ groundM: 1500 + 300 * Math.sin(t * .6), originX: 0, originZ: 0, x: t * 250, z: 0, worldUnitsPerMetre: 1 }), spot = { x: 8, y: 46.6 };
  let d = null, jump = 0, was = null, late = null;
  for (let t = 0; t < 12; t += 1 / 60) { d = updateCinemaCloudDatum(d, geo(t), 1, false, 1 / 60, spot, () => (t < 2 ? { elev: 400, tileZ: 6 } : { elev: 1650, tileZ: 12 })); if (was !== null) jump = Math.max(jump, Math.abs(d.groundM - was)); was = d.groundM; if (t > 5 && late === null) late = d.groundM; }
  check('the cloud deck finds a mountain that loads late, then ignores the ridges below', Math.abs(late - 1650) < 2 && Math.abs(d.groundM - late) < 2 && !d.seek, `${Math.round(late)} m, then ${Math.round(d.groundM)} m`);
  const e = { overcast: 0, golden: 1, day: 0.7, fill: 0.14, environment: 0.4, exposure: 0.5 };
  air.applyWildLight(e, 'ultra');
  check('a low sun leaves light in the shade', e.fill > 0.4 && e.environment > 0.8);
} else {
  const s = 'any text';
  check('march and shadow text pass through unchanged', air.wildCloudMarch(s) === s && air.wildCloudShadow(s) === s);
  check('cloud range and light keep the old rule', air.wildCloudAir('ultra') === null && air.wildCloudLight('ultra') === null);
  const e = { overcast: 0, golden: 1, day: 0.7, fill: 0.14, environment: 0.4, exposure: 0.5 };
  air.applyWildLight(e, 'ultra');
  check('light is untouched', e.fill === 0.14 && e.environment === 0.4 && e.exposure === 0.5);
}
process.exit(fail ? 1 : 0);
