/** WILD EARTH C (AIR): the flag-off program text is untouched, the flag-on edits
 * all land, and the haze and horizon laws behave. Run: node scripts/verify-wild-air.mjs */
import { spawnSync } from 'node:child_process';
import { register } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';

if (!process.argv[2]) {
  let bad = 0;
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
