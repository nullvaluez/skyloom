/** FINISH LINE: the takeover lists, the names they use and the mounts they switch agree, and the reader is alone. */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(import.meta.dirname, '..');
const read = (f) => readFileSync(path.join(ROOT, f), 'utf8');
let bad = 0;
const check = (name, ok, detail = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : `: ${detail}`}`); };

const AREAS = ['image', 'sky', 'city', 'land', 'aircraft', 'cockpit', 'flight', 'screens', 'pace', 'nature', 'landmarks', 'effects', 'physics', 'game', 'light', 'homes', 'airports', 'newyear', 'life'];
const replaced = read('lib/fly/finish/replaced.js');
const LEGACY = [...replaced.split('LEGACY = Object.freeze([')[1].split(']);')[0].matchAll(/'(\w+)'/g)].map((m) => m[1]);
const mounts = ['FlyScene', 'FlyCanvas', 'FlyMode'].map((f) => read(`components/fly/${f}.jsx`)).join('\n');
const used = [...mounts.matchAll(/keep\('(\w+)'\)/g)].map((m) => m[1]);
check('every legacy name switches a mount', LEGACY.every((n) => used.includes(n)), LEGACY.filter((n) => !used.includes(n)).join(' '));
check('every switched mount is a legacy name', used.every((n) => LEGACY.includes(n)), used.filter((n) => !LEGACY.includes(n)).join(' '));

const taken = new Map();
for (const area of AREAS) {
  const list = [...read(`lib/fly/finish/${area}/replaces.js`).split('export default')[1].matchAll(/'(\w+)'/g)].map((m) => m[1]);
  for (const n of list) {
    check(`${area} takes over a known part (${n})`, LEGACY.includes(n));
    check(`${n} has one new owner`, !taken.has(n), `${taken.get(n)} and ${area}`);
    taken.set(n, area);
  }
}

// Modules one area owns and others import: path -> names that must stay exported.
const CONTRACTS = {
  'lib/fly/finish/flight/state.js': ['createFlightState'],
  'lib/fly/finish/flight/performance.js': ['performanceFacts'],
  'lib/fly/finish/flight/settings.js': ['FLIGHT_SETTINGS', 'flightSettings', 'setFlightSetting', 'subscribeFlightSettings'],
  'lib/fly/finish/sky/uniforms.js': ['SKY_UNIFORMS', 'SKY_RADIANCE_GLSL'],
  'lib/fly/finish/sky/state.js': ['createSkyState'],
  'lib/fly/finish/land/night-palette.js': ['nightPalette'],
  'lib/fly/finish/city/shop-edge.js': ['isShopEdge'],
  'lib/fly/finish/screens/hud-model.js': ['hudModel'],
  'lib/fly/finish/screens/player-settings.js': ['playerSettings', 'setPlayerSetting', 'subscribePlayerSettings'],
  'lib/fly/finish/cockpit/seats.js': ['SEATS', 'DEFAULT_SEAT'],
  'lib/fly/finish/aircraft/manifest.js': ['aircraftFacts', 'heroGear', 'preloadHero'],
  'components/fly/finish/aircraft/HeroAircraft.jsx': ['HeroAircraft'],
};
for (const [file, names] of Object.entries(CONTRACTS)) {
  const text = read(file);
  const missing = names.filter((n) => !new RegExp(`export (?:async )?(?:const|let|function|class) ${n}\\b|export \\{[^}]*\\b${n}\\b`).test(text));
  check(`${file} keeps its contract`, missing.length === 0, missing.join(' '));
}

const files = [];
const walk = (d) => { for (const f of readdirSync(path.join(ROOT, d))) { const p = `${d}/${f}`; if (statSync(path.join(ROOT, p)).isDirectory()) walk(p); else if (/\.(js|jsx|mjs)$/.test(f)) files.push(p); } };
for (const d of ['lib', 'components', 'app', 'hooks', 'stores']) walk(d);
const readers = files.filter((f) => /\bpinned\(\s*FINISH_/.test(read(f)));
check('lib/fly/finish-line.js is the only reader', readers.length === 1 && readers[0] === 'lib/fly/finish-line.js', readers.join(' '));
const boot = read('scripts/_boot.js');
check('the harness fleet pins the pass off', AREAS.every((a) => boot.includes(`__flyFinish${a[0].toUpperCase()}${a.slice(1)}Override = { enabled: false }`)));
// The flags of the address hold whoever loads the switches first: on 27 December the list of places did, in the release bundle only, and ?flags= was dead.
{
  const said = execFileSync(process.execPath, ['--no-warnings', '--input-type=module', '-e', `import { register } from 'node:module'; register('./scripts/_node-resolve.mjs', ${JSON.stringify(pathToFileURL(path.join(ROOT, '/')).href)});
    globalThis.window = globalThis; globalThis.location = { search: '?flags=-FINISH_SCREENS' };
    const { FINISH_SCREENS_CFG: screens, FINISH_CITY_CFG: city } = await import('./lib/fly/finish-line.js'); console.log(JSON.stringify([screens.enabled, city.enabled]));`], { cwd: ROOT, encoding: 'utf8' });
  check('the flags of the address hold, whoever loads the switches first', said.trim().endsWith('[false,true]'), said.trim().slice(-200));
}
process.exitCode = bad ? 1 : 0;
