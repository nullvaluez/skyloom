/** NEW YEAR: the clock of every place, nothing loaded on other days, and as many shells as the rings hold at the wildest second. */
import { readFileSync, readdirSync } from 'node:fs';
import { register } from 'node:module';
import path from 'node:path';
register('../_node-resolve.mjs', import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '../..'), read = (f) => readFileSync(path.join(ROOT, f), 'utf8');
let bad = 0;
const check = (name, ok, detail = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || detail === '' ? '' : `: ${detail}`}`); };
const from = (f) => import(`../../lib/fly/finish/newyear/${f}.js`);
const { atMidnight, sinceMidnight, zoneAt } = await from('when'), { eveOf, nightOfTheYear } = await from('night-of-the-year');
const { LANES, SALT, SHAPE, label, lifeOf, shell } = await from('shells'), { Town, busy, smoky } = await from('night');

// The clock.
const PLACES = { Powell: [40.16, -83.08, -5], Sydney: [-33.86, 151.21, 11], Brisbane: [-27.47, 153.03, 10], Auckland: [-36.85, 174.76, 13], Adelaide: [-34.93, 138.6, 10.5], Perth: [-31.95, 115.86, 8], Dubai: [25.2, 55.27, 4], London: [51.5, -0.12, 0], Paris: [48.86, 2.35, 1], Amsterdam: [52.37, 4.9, 1], Berlin: [52.52, 13.38, 1], Rio: [-22.97, -43.18, -3], Santiago: [-33.45, -70.67, -3], 'New York': [40.76, -73.98, -5], Chicago: [41.89, -87.6, -6], 'Las Vegas': [36.11, -115.17, -8], 'San Francisco': [37.79, -122.39, -8], Honolulu: [21.27, -157.82, -10], 'Hong Kong': [22.29, 114.17, 8], Taipei: [25.03, 121.56, 8], Singapore: [1.28, 103.86, 8], Bangkok: [13.72, 100.51, 7], Delhi: [28.6, 77.2, 5.5], Tokyo: [35.67, 139.7, 9] };
const wrong = Object.entries(PLACES).filter(([, [lat, lon, z]]) => zoneAt(lat, lon) !== z).map(([n, [lat, lon, z]]) => `${n} ${zoneAt(lat, lon)} for ${z}`);
check('every city has its own midnight', !wrong.length, wrong.join(', '));
check('the year turns to the second', sinceMidnight(Date.UTC(2027, 0, 1, 5, 0, 30), -5) === 30 && sinceMidnight(Date.UTC(2026, 11, 31, 12, 59, 0), 11) === -60 && atMidnight(Date.UTC(2026, 11, 31), 5.5) === Date.UTC(2026, 11, 31, 18, 30));
check('the night lasts from Kiribati to Baker Island', [[2026, 11, 31, 9, 59], [2027, 0, 1, 12, 1], [2026, 11, 25], [2027, 6, 4]].every((d) => !nightOfTheYear(Date.UTC(...d))) && [[2026, 11, 31, 10, 1], [2026, 11, 31, 23], [2027, 0, 1, 11, 59]].every((d) => nightOfTheYear(Date.UTC(...d))));
check('a rehearsal is asked for and never by accident', eveOf('?eve=40') === 40 && eveOf('?a=1&eve=-20') === -20 && [eveOf(''), eveOf('?eve='), eveOf('?eve=x')].every((v) => v === null));

// Nothing of it on other days: the mount asks the calendar and loads the rest only then.
const mount = read('components/fly/finish/newyear/mounts.jsx'), statics = [...mount.matchAll(/^import .* from '([^']+)'/gm)].map((m) => m[1]);
check('on other days one small file is loaded', statics.every((s) => s === 'react' || s.endsWith('/night-of-the-year')) && /tonight \? lazy\(\(\) => import\('\.\/NewYearWorld'\)\) : null/.test(mount) && !/import/.test(read('lib/fly/finish/newyear/night-of-the-year.js').replace(/\/\*[\s\S]*?\*\//g, '')), statics.join(' '));

// Shells: numbers a shader can live with.
const dice = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const odd = []; let count = 0, longest = 0;
const look = (n) => { count++; longest = Math.max(longest, lifeOf(n)); if (n.length !== LANES || !n.every(Number.isFinite) || n[5] <= 0 || n[9] >= 1 || n[15] > 90 || n[23] < 0 || !(n[4] > 0)) odd.push(Array.from(n, (v) => +v.toFixed(2)).join(' ')); };
for (const shape of Object.values(SHAPE)) look(shell(new Float32Array(LANES), dice(3), label({ shape, a: SALT.red }), 60, 180, 0.2, 1));

// Homes from edge to edge: 120 places a square kilometre, all of them within 1500 m of the player and what he sees of the ring out to 5200, thinned as show.js does it.
const NEAR = 850, FAR = 4300, alive = { big: [], small: [], dots: [] }, most = { big: 0, small: 0, dots: 0 }, peak = { ms: 0 }, r = dice(11); let ms = 0, frames = 0, second = 0, rate = 0;
const town = new Town(NEAR + FAR, (n, site, at, until) => { look(n); second++; alive[!site.near ? 'dots' : n[15] > 24 ? 'big' : 'small'].push(until); }, undefined, r);
for (let i = 0; i < NEAR + FAR; i++) town.add({ near: i < NEAR, rank: i % 170 === 0 ? 2 : i % 22 === 0 ? 1 : 0 }, -20);
for (let t = -20; t < 40; t += 1 / 60) {
  const t0 = performance.now(); town.update(t); const took = performance.now() - t0; ms += took; frames++; if (frames > 300) peak.ms = Math.max(peak.ms, took);
  for (const k in alive) { if (frames % 30 === 0) alive[k] = alive[k].filter((u) => u > t); most[k] = Math.max(most[k], alive[k].length); }
  if (frames % 60 === 0) { rate = Math.max(rate, second); second = 0; }
}
check('every shell is fit to be drawn', !odd.length && count > 5000, `${odd.length} of ${count}: ${odd[0]}`);
check('the rings hold the wildest second', most.big < 4096 && most.small < 4096 && most.dots < 32768, JSON.stringify(most));
check('the town fires by its clock', busy(-2000) === 0 && busy(-600) < 0.05 && busy(-30) < 0.15 && busy(30) > 0.9 && busy(1500) < 0.15 && busy(3600) === 0 && smoky(0) < 0.2 && smoky(420) === 1);
console.log(`      ${rate} shells in the wildest second, at once ${JSON.stringify(most)}; the longest ${longest.toFixed(1)} s; on the thread ${(ms / frames).toFixed(3)} ms a frame, at worst ${peak.ms.toFixed(2)}`);
const files = readdirSync(path.join(ROOT, 'lib/fly/finish/newyear')).map((f) => read(`lib/fly/finish/newyear/${f}`)).join('\n');
check('no picture of a firework, no foreign data', !/TextureLoader|\.(png|webp|jpg|ktx2|glb)|https?:/.test(files));
process.exitCode = bad ? 1 : 0;
