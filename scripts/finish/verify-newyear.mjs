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
check('a page opened three days ahead has the night, one opened in Advent or on the second of January has not', [[2026, 11, 28, 23, 59], [2027, 0, 1, 12, 1], [2026, 11, 25], [2027, 6, 4]].every((d) => !nightOfTheYear(Date.UTC(...d))) && [[2026, 11, 29, 0, 1], [2026, 11, 31, 9, 55], [2026, 11, 31, 23], [2027, 0, 1, 11, 59]].every((d) => nightOfTheYear(Date.UTC(...d))));
check('a rehearsal is asked for and never by accident', eveOf('?eve=40') === 40 && eveOf('?a=1&eve=-20') === -20 && [eveOf(''), eveOf('?eve='), eveOf('?eve=x')].every((v) => v === null));

// Islands, borders and the far north: where the nearest city keeps another time.
const OWN = { Kiritimati: [1.87, -157.4, 14], Tonga: [-21.13, -175.2, 13], Chatham: [-43.95, -176.55, 13.75], PagoPago: [-14.28, -170.7, -11], Lhasa: [29.65, 91.1, 8], Urumqi: [43.83, 87.62, 8], Srinagar: [34.08, 74.8, 5.5], Guwahati: [26.14, 91.74, 5.5], Mauritius: [-20.16, 57.5, 4], Petra: [30.33, 35.44, 3], Samara: [53.2, 50.15, 4], Novosibirsk: [55.03, 82.92, 7], Tromso: [69.65, 18.96, 1], Lofoten: [68.2, 13.6, 1], Kiruna: [67.86, 20.23, 1], NorthCape: [71.17, 25.78, 1], Azores: [37.74, -25.67, -1], Nuuk: [64.18, -51.69, -2], Iguazu: [-25.69, -54.44, -3], Asuncion: [-25.26, -57.58, -3], Ushuaia: [-54.8, -68.3, -3], Paine: [-50.94, -73, -3], EasterIsland: [-27.11, -109.35, -5], Whitehorse: [60.72, -135.06, -7], Marquette: [46.55, -87.4, -5], Haparanda: [65.83, 24.13, 1], Kemi: [65.74, 24.56, 2] };
const astray = Object.entries(OWN).filter(([, [lat, lon, z]]) => zoneAt(lat, lon) !== z).map(([n, [lat, lon, z]]) => `${n} ${zoneAt(lat, lon)} for ${z}`);
check('places with a time of their own have their own midnight', !astray.length, astray.join(', '));
{ // What the title, the pause, the map and the film write beside the fireworks.
  const { hoursAt, placeAt } = await import('../../lib/fly/finish/screens/place.js'), there = await import('../../lib/fly/finish/screens/there.js'), { hoursAhead } = await from('when'); globalThis.window ??= {};
  const said = { SydneyHarbour: [-33.857, 151.215, 11], Melbourne: [-37.81, 144.96, 11], Auckland: [-36.85, 174.76, 13], Santiago: [-33.45, -70.67, -3], Rickenbacker: [39.81, -82.93, -5], NewYork: [40.75, -73.98, -5], Brisbane: [-27.47, 153.03, 10] }, off = [];
  for (const [n, [lat, lon, z]] of Object.entries(said)) { const ms = window.__flySunOverride = Date.UTC(2027, 0, 1) - z * 36e5 + 90e3; if (Math.abs(hoursAt({ lat, lon, tz: 4 }) - 0.025) > 1e-6 || there.clockAt({ lat, lon, tz: 4 }) !== '00:01' || new Date(ms + hoursAhead(lat, lon, ms) * 36e5).getUTCFullYear() !== 2027 || placeAt(lat, lon).tz !== hoursAhead(lat, lon)) off.push(n); }
  delete window.__flySunOverride; check('ninety seconds after midnight every clock on the screen says 00:01 and 2027', !off.length, off.join(' '));
  check('and in June Sydney is ten hours ahead again', zoneAt(-33.86, 151.21, Date.UTC(2027, 5, 1)) === 10 && zoneAt(-33.86, 151.21, Date.UTC(2027, 3, 3)) === 11 && zoneAt(-33.86, 151.21, Date.UTC(2027, 3, 5)) === 10 && zoneAt(-43.95, -176.55, Date.UTC(2027, 5, 1)) === 12.75);
}

// Nothing of it on other days: the mount asks the calendar and loads the rest only then.
const mount = read('components/fly/finish/newyear/mounts.jsx'), statics = [...mount.matchAll(/^import .* from '([^']+)'/gm)].map((m) => m[1]);
check('on other days one small file is loaded', statics.every((s) => s === 'react' || s.endsWith('/night-of-the-year')) && /tonight \? lazy\(load\) : null/.test(mount) && !/import/.test(read('lib/fly/finish/newyear/night-of-the-year.js').replace(/\/\*[\s\S]*?\*\//g, '')), statics.join(' '));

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
// Who fires where, and the great shows.
const { factsOf, placeOf } = await import('../../lib/fly/finish/atlas/index.js'), { CITIES: TOWNS, FAMILIES, REGIONS } = await import('../../lib/fly/finish/atlas/regions.js'), { CUSTOMS } = await from('customs'), thrown = (lat, lon) => factsOf(CUSTOMS, placeOf(lat, lon)).thrown;
const strange = Object.keys(CUSTOMS).filter((k) => k !== 'world' && !/^[A-Z]{3}$/.test(k) && !(k in REGIONS) && !(k in FAMILIES) && !(k in TOWNS));
check('people fire where it is their custom', !strange.length && thrown(40.0, -83.0) >= 1 && thrown(52.5, 13.4) > 1.2 && thrown(-33.86, 151.21) === 0 && thrown(35.68, 139.7) === 0 && thrown(40.775, -73.97) < 0.05 && thrown(40.85, -73.88) > 0.2, strange.join(' '));
for (const [name, write] of [['Sydney', (await from('sydney')).sydney], ['New York', (await from('newyork')).newyork]]) {
  const cues = write(), off = cues.filter(({ n }) => !n.every(Number.isFinite) || n[15] > 150 || n[1] < 0 || n[4] <= 0), end = cues.at(-1).until; let top = 0, rows = 0, gap = 0, last = 0;
  for (let t = 0; t < end; t += 0.5) { const on = cues.filter((c) => c.from <= t && c.until > t); rows = Math.max(rows, on.length); top = Math.max(top, on.reduce((n, c) => n + Math.min(150, c.n[15]), 0)); if (cues.some((c) => c.n[3] <= t && c.until > t)) last = t; else gap = Math.max(gap, t - last); }
  check(`${name}: every shell can be drawn, the ring holds them, the sky is never empty for long`, !off.length && rows < 1000 && gap < 6, `${off.length} odd, ${rows} rows, ${gap} s empty`); console.log(`      ${name}: ${cues.length} shells in ${Math.round(end)} s, ${rows} at once with ${top} stars`);
}
{ // On that night the whole width of the screen lives: over Times Square one of the great ones, higher than any roof, is never more than four seconds away, and no half minute leaves a side dark.
  const { MIDDLE, newyork } = await from('newyork'), { around } = await from('score'), here = around(MIDDLE)(40.7585, -73.9862), high = newyork().filter(({ n }) => n[1] > 650 && n[4] > 0).map(({ n }) => ({ t: n[3], to: ((Math.atan2(n[0] - here[0], -n[2] - here[2]) * 180) / Math.PI + 360) % 360 })).sort((p, q) => p.t - q.t);
  const wait = Math.max(...high.slice(1).map((c, i) => c.t - high[i].t)), dark = []; for (let t = 0; t < 240; t += 15) { const seen = new Set(high.filter((c) => c.t >= t && c.t < t + 30).map((c) => (c.to < 25 || c.to > 300 ? 'west' : c.to < 55 ? 'park' : c.to < 120 ? 'east' : 'harbour'))); if (seen.size < 4) dark.push(`${t} s: ${[...seen].join(' ')}`); }
  check('New York burns from river to river', high.length > 60 && wait <= 4.5 && !dark.length, `${high.length} great ones, ${wait.toFixed(1)} s apart at most; ${dark.join('; ')}`); }
{ // The other great cities: every shell can be drawn, the ring holds them, a great one all the time; and somewhere it is midnight almost every hour.
  const { GREAT_CITIES, cityShow } = await from('great-cities'), wrong = [], hours = new Set(); let most = 0;
  for (const c of GREAT_CITIES) { const cues = cityShow(c), rows = Math.max(...Array.from({ length: Math.ceil(c.sec) }, (_, t) => cues.filter((q) => q.from <= t && q.until > t).length)), high = cues.filter(({ n }) => n[4] > 0 && n[1] > c.ground + 300).map(({ n }) => n[3]).sort((p, q) => p - q), wait = Math.max(...high.slice(1).map((t, i) => t - high[i])); most = Math.max(most, rows); hours.add(Math.round(zoneAt(...c.at)));
    if (cues.some(({ n }) => !n.every(Number.isFinite) || n[15] > 150 || n[1] < c.ground - 1 || n[4] <= 0) || rows > 900 || wait > 6 || cues.at(-1).until > c.sec + 12) wrong.push(`${c.id} ${rows} rows, ${wait.toFixed(1)} s, ends ${cues.at(-1).until.toFixed(0)}`); }
  check('the great cities burn as they should', !wrong.length, wrong.join('; ')); check('whoever flies ahead of the clock meets midnight again and again', hours.size >= 13, [...hours].sort((p, q) => q - p).join(' ')); console.log(`      ${GREAT_CITIES.length} cities, ${most} shells at once`); }
// Nobody is sent to a midnight at which the sky stays dark.
{ const { GREAT_CITIES } = await from('great-cities'), { FIRES } = await import('../../lib/fly/finish/game/now.js'), { DESTINATIONS } = await import('../../lib/fly/destinations.js'); check('Now on Earth names only places that fire', FIRES.every((id) => { const d = DESTINATIONS.find((q) => q.id === id); return d && (id === 'sydney' || id === 'manhattan' || GREAT_CITIES.some((c) => c.id === id) || factsOf(CUSTOMS, placeOf(d.lat, d.lon)).thrown >= 0.3); })); }
check('the smoke is gone before the show lets go of the night', smoky(3599) === 0 && smoky(3000) > 0);
{ const { Ring } = await from('stars'), ring = new Ring(64), n = new Float32Array(LANES); for (let i = 0; i < 500; i++) ring.add(n, 0, 0, 0, i, i + 1); check('a map that lies over the picture does not let the work pile up', ring.texture.updateRanges.length === 0 && ring.whole); ring.texture.onUpdate(); ring.add(n, 0, 0, 0, 1, 2); check('and afterwards shells are sent one by one again', ring.texture.updateRanges.length === 1); }
// What rings at twelve.
const { Midnight } = await from('midnight'), { SOUND } = await import('../../lib/fly/finish/atlas/sound.js');
const heard = (lat, lon, more) => { const m = new Midnight(dice(4)), n = {}, here = { facts: factsOf(SOUND, placeOf(lat, lon)), town: 0.5, salt: 0, shore: 0, waterSide: 0, ...more }; for (let t = -1700; t < 700; t += 0.1) m.update(t, here, 0.5, (name, how) => { if (!Object.values(how).every(Number.isFinite)) bad++; (n[name] ??= []).push(t); }); return n; };
const kyoto = heard(35.01, 135.76), seoul = heard(37.57, 126.98), prague = heard(50.09, 14.42), harbour = heard(-33.857, 151.21, { salt: 1, shore: 0.8 }), ohio = heard(40, -83);
check('bells, temples and ships know their minute', kyoto['bell-temple']?.length >= 105 && kyoto['bell-temple'].length <= 111 && Math.min(...seoul['bell-temple'] ?? [-1]) >= 0 && Math.abs(seoul['bell-temple'].length - 33) < 3 && prague['bell-church']?.length > 400 && prague['bell-church'][0] >= 0 && harbour.ship?.length > 20 && Object.keys(ohio).length === 0, JSON.stringify([kyoto, seoul, prague, harbour, ohio].map((n) => Object.entries(n).map(([k, v]) => `${k} ${v.length}`))));
// At midnight nothing is drawn for the first time with a program that is still being linked: that holds the picture for seconds.
{
  globalThis.window ??= {}; const { NewYear } = await from('show'), { PerspectiveCamera } = await import('three');
  const links = [], drawn = new Set(), made = new Map(), gl = { properties: { get: (m) => made.get(m) ?? { currentProgram: { isReady: () => true } } }, getRenderTarget: () => null, setRenderTarget() {},
    // linked() names the scene whose lights count; its programs link when the check says so.
    compile(what, _, within) { if (!within) return; let done = false; what.traverse((o) => made.set(o.material, { programs: new Map([['one', { isReady: () => done }]]) })); links.push([within, () => { done = true; }]); }, render: (scene) => drawn.add(scene), clear() {}, setClearColor() {}, getClearColor() {}, getClearAlpha: () => 0, autoClear: true, capabilities: {} };
  const geo = { x: 151.21, y: -33.86 }, R = 6378137, pos = { x: (geo.x * Math.PI * R) / 180, y: 400, z: R * Math.asinh(Math.tan((-geo.y * Math.PI) / 180)) };
  const night = new NewYear({ geo, origin: { anchor: { x: pos.x, z: pos.z } }, flight: { pos, groundElev: 0 }, weather: {} }, 60), camera = new PerspectiveCamera(), target = {};
  const at = (t) => { night.held = t; night.update(camera, 1440); night.keep({ gl, camera, target }); try { night.light({ gl, camera, target, color: {}, depth: {}, swap() {} }); } catch { /* no card here: what counts is what was asked for and drawn before */ } };
  camera.position.set(pos.x, 400, pos.z); at(-600); at(-590); const asked = links.map(([scene]) => scene);
  check('ten minutes before midnight every program of the show has been asked for', asked.includes(night.first) && night.first.children.length === night.meshes.length && night.waters && asked.includes(night.waters), `${links.length} asked`);
  at(2); at(3); check('what has not linked is not drawn, not even at midnight', night.great.length > 0 && night.meshes.every((m) => !m.visible) && !drawn.has(night.waters), night.meshes.filter((m) => m.visible).map((m) => m.name).join(' '));
  { const { soonMidnight } = await from('night-of-the-year'); check('an hour before the first midnight on Earth its programs are asked for, wherever one is', soonMidnight(Date.UTC(2026, 11, 31, 9, 30)) && soonMidnight(Date.UTC(2027, 0, 1, 5)) && !soonMidnight(Date.UTC(2026, 11, 31, 8)) && !soonMidnight(Date.UTC(2026, 11, 29, 12))); }
  links.forEach(([, ok]) => ok()); await new Promise((ok) => setTimeout(ok, 5)); at(4); at(5); check('and once it has, the shells stand in the sky', night.far.visible && night.stars.some((m) => m.visible));
  // A film goes by the clock of the picture, photo mode stands still, the smoke never leaps.
  const { useFlyStore } = await import('../../stores/fly-store.js'), { runtime } = night, traffic = (runtime.traffic = { shiftSec: 0 }); night.held = null; night.eve = -300; night.t0 = null;
  const now = night.clock(performance.now()); runtime.replay = { taken: true }; traffic.shiftSec = -290; const film = night.clock(performance.now()); runtime.replay.taken = false; const winding = night.clock(performance.now());
  check('a film of midnight shows the sky of midnight, made whenever', Math.abs(now - film - 290) < 1 && Math.abs(winding - now) < 1, `${now} ${film} ${winding}`);
  night.update(camera, 1440); useFlyStore.setState({ cameraMode: 'photo' }); const stood = night.since; await new Promise((ok) => setTimeout(ok, 30)); night.update(camera, 1440); const held = night.since === stood; useFlyStore.setState({ cameraMode: 'chase' }); night.update(camera, 1440);
  check('photo mode holds the shells it adds up', held && night.since > stood);
  const wx = (runtime.weather.wx = { windX: 4, windZ: 0 }); let leap = 0; for (let i = 0, x = night.drift.x; i < 40; i++) { if (i === 20) Object.assign(wx, { windX: -5, windZ: 4 }); night.held = 1000 + i * 0.05; night.update(camera, 1440); if (i > 1) leap = Math.max(leap, Math.abs(night.drift.x - x)); x = night.drift.x; }
  check('the smoke goes with the wind and does not leap when it turns', leap <= 0.27, leap);
}
const files = readdirSync(path.join(ROOT, 'lib/fly/finish/newyear')).map((f) => read(`lib/fly/finish/newyear/${f}`)).join('\n');
check('no picture of a firework, no foreign data', !/TextureLoader|\.(png|webp|jpg|ktx2|glb)|https?:/.test(files));
process.exitCode = bad ? 1 : 0;
