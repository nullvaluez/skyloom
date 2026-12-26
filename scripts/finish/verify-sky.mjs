/** FINISH_SKY: the cloud map, the arrival rule, the light through a whole day and the shader text, all without a GPU. */
import { register, registerHooks } from 'node:module';

register('../_node-resolve.mjs', import.meta.url);
let bad = 0;
const check = (name, ok, detail = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === '' ? '' : `: ${detail}`}`); };

const { buildCloudMap, packCloudMap, MAP_SIZE, TILE_M } = await import('../../lib/fly/finish/sky/cloud-map.js');
const { arrange, coverOffset, insideCloud } = await import('../../lib/fly/finish/sky/field.js');
const { SkyField } = await import('../../lib/fly/finish/sky/sky-field.js');
const { skyOf } = await import('../../lib/fly/finish/sky/weather.js');

// The map.
const full = buildCloudMap(), again = buildCloudMap(), n = MAP_SIZE;
check('the same map every time', full.edge.every((v, i) => v === again.edge[i]) && full.top.every((v, i) => v === again.top[i]));
for (const cover of [0.17, 0.22, 0.27]) {
  const off = coverOffset(full.offsets.cumulus, cover), got = full.edge.reduce((a, v, i) => a + (v + off > 0 && full.age[i] <= 0.6), 0) / full.edge.length; // veils come on top
  check(`${cover * 100} % cover is ${cover * 100} % cover`, Math.abs(got - cover) < 0.02, got.toFixed(3));
}
const seam = Math.max(...Array.from({ length: n }, (_, z) => Math.abs(full.edge[z * n] - full.edge[z * n + n - 1])));
check('the tile closes over its seam', seam < 60, `${seam.toFixed(0)} m`);

const { cpu: map, texels } = packCloudMap();
check('the texture holds the map', texels.length === n * n * 4 && map.size === n / 2);

// A jump in the shape is a cut in a cloud: arcs, plates, a sheet of scraps at base height. Tiny steps must stay small.
const still = { tall: 2300, cumulus: coverOffset(map.offsets.cumulus, 0.2), cells: 0, cellsTall: 0, leanX: 0, leanZ: 0, top: 2716 };
let jump = 0, sheet = 0;
for (let i = 0; i < 20000; i++) {
  const x = (i * 7919.13) % TILE_M, z = (i * 104729.7) % TILE_M, h = (i * 37.7) % 2400;
  jump = Math.max(jump, Math.abs(insideCloud(map, still, x, h, z) - insideCloud(map, still, x, h + 0.01, z)));
  if (insideCloud(map, still, x, 25, z) > -60) sheet++;
}
check('the shape has no jumps upward', jump < 6, `at most ${jump.toFixed(1)} m in one centimetre`);
// A step between neighbours in the map stands as a straight wall in the sky, from base to top.
const step = (f) => { let most = 0; for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) most = Math.max(most, Math.abs(f[z * n + x] - f[z * n + ((x + 1) % n)]), Math.abs(f[z * n + x] - f[((z + 1) % n) * n + x])); return most; };
const texel = TILE_M / n, steps = [step(full.edge) / texel, step(full.cells) / texel, (step(full.top) * 2300) / texel];
check('no wall stands in the map', steps[0] < 1.3 && steps[1] < 4 && steps[2] < 9, `steepest: edge ${steps[0].toFixed(2)}, cells ${steps[1].toFixed(2)}, tops ${steps[2].toFixed(1)} metres a metre`);
const deck = { ...still, cells: coverOffset(map.offsets.cells, 0.75), cellsTall: 520 };
let wall = 0;
for (let i = 0; i < 4000; i++) {
  const x = (i * 7919.13) % TILE_M, z = (i * 104729.7) % TILE_M, h = (i * 37.7) % 700, a = i * 0.77;
  for (const l of [still, deck]) wall = Math.max(wall, Math.abs(insideCloud(map, l, x, h, z) - insideCloud(map, l, x + Math.sin(a), h, z + Math.cos(a))));
}
check('points a metre apart are in the same cloud', wall < 4.2, `at most ${wall.toFixed(2)} m of difference`);
check('no sheet of scraps at base height', sheet / 20000 < 0.5, `${(sheet / 200).toFixed(0)} % of the sky`);

// Arrivals: blue overhead and high ahead, something to look at in front.
const layer = { tall: 2300, cumulus: coverOffset(map.offsets.cumulus, 0.2), cells: 0, cellsTall: 0, leanX: 0.1, leanZ: 0, top: 2716 };
let blue = 0, open = 0, towers = 0, piece = 0;
// The search goes on a place at a time: a jump pays for it in many frames.
const settle = (search) => { for (;;) { const { done, value } = search.next(); piece++; if (done) return value; } };
const t0 = performance.now();
for (let i = 0; i < 40; i++) {
  const heading = i * 0.7, [x, z] = settle(arrange(map, layer, -300, heading, i * 7919));
  const hit = (w, d, h) => insideCloud(map, layer, x + Math.sin(w) * d, h, z - Math.cos(w) * d) > 0;
  const covered = (deg) => { let n = 0; for (let a = -10; a <= 10; a++) for (let d = 500; d < 9000; d *= 1.15) if (hit(heading + a * 0.1, d, d * Math.tan(deg / 57.3) - 300)) { n++; break; } return n / 21; };
  let over = false;
  for (let h = 100; h < 2600; h += 200) for (let a = 0; a < 8; a++) over ||= hit(a, 350, h);
  if (!over) blue++;
  if (covered(35) < 0.15) open++;
  if (covered(16) > 0.08) towers++;
}
check('arrivals open on clear sky overhead', blue >= 38, `${blue} of 40`);
check('arrivals keep the upper view blue', open >= 36, `${open} of 40`);
check('arrivals have a tower ahead', towers >= 36, `${towers} of 40`);
console.log(`      one arrival is composed in ${((performance.now() - t0) / 40).toFixed(0)} ms at most, in ${(piece / 40).toFixed(0)} pieces`);

// On the level of the bases an eye sees them all edge on: one ruled line across the sky that takes every summit off. No title, no arrival stands there.
globalThis.window ??= { location: { search: '' }, addEventListener() {}, removeEventListener() {} };
const { DESTINATIONS } = await import('../../lib/fly/destinations.js');
const MOUNTAINS = { 'grand-canyon': [1300, 2000, 2700], 'swiss-alps': [790, 2720, 4100], yosemite: [1200, 2350, 2600], napali: [0, 900, 1250], geirangerfjord: [0, 1350, 1700] }; // the floor, what four of five places lie under, the summit
const reaches = (d, low, away = 0) => {
  const f = new SkyField(), [ground, high, peak] = MOUNTAINS[d.id] ?? [d.groundM, NaN, NaN];
  f.arrived = { x: 0, y: d.altM, z: 0 };
  f.weather({ pos: { x: away, y: d.altM, z: 0 }, k: 1, ground, high, peak, city: 0.5, settled: true, wx: { report: { low, tempC: 12, humidityPct: 62 } } }, Infinity);
  return { under: f.base - d.altM, over: d.altM - f.base - (f.deck > 0.3 ? f.layer.cellsTall : 0), base: f.base };
};
const level = [];
for (const d of DESTINATIONS) for (const low of [30, 45, 62, 76, 90]) { const { under, over } = reaches(d, low); if (under < 419 && over < 250) level.push(`${d.id} ${low} %`); }
check('no arrival stands on the level of the bases', level.length === 0, level.join(', '));
const alps = DESTINATIONS.find((d) => d.id === 'swiss-alps');
check('over the Alps a closed deck is a sea with summits in it', reaches(alps, 76).over > 400 && reaches(alps, 90).over > 400, `${Math.round(reaches(alps, 76).over)} m under the eye`);
check('elsewhere it stays off the place', DESTINATIONS.every((d) => d === alps || [76, 90].every((low) => reaches(d, low).under > 400)));
check('the bases sink back once the eye has left', Math.abs(reaches(alps, 45, 70000).base - 3100) < 40 && reaches(alps, 45, 19000).base === reaches(alps, 45).base, `${Math.round(reaches(alps, 45, 70000).base)} m`);

// The land under the clouds: right everywhere round the eye, behind a curtain at once, in flight a few questions a frame.
const { LandMap } = await import('../../lib/fly/finish/sky/land-map.js');
const { DataUtils } = await import('three');
const relief = (x, z) => 2000 + 900 * Math.sin(x / 5200) * Math.cos(z / 6100), R = 6378137, landMap = new LandMap();
let questions = 0, most = 0;
const ground = { getGroundAt: (lon, lat) => { questions++; return { elev: relief((lon * Math.PI * R) / 180, -R * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))) }; } };
const wrong = (x, z, k) => { // the map read as the shader reads it, in metres from the eye
  const u = { uSkyLand: {}, uSkyLandAt: { value: { set(...v) { this.v = v; } } } }; let off = 0;
  landMap.place(u, x, z, k, 0);
  const [a, b, s] = u.uSkyLandAt.value.v, n = landMap.texture.image.width;
  for (let i = 0; i < 400; i++) { const w = i * 2.4, d = (i / 400) * 22000, px = (((a + Math.sin(w) * d * s) % 1) + 1) % 1, pz = (((b + Math.cos(w) * d * s) % 1) + 1) % 1, i0 = Math.floor(px * n), j0 = Math.floor(pz * n); off = Math.max(off, Math.abs(DataUtils.fromHalfFloat(landMap.texels[j0 * n + i0]) - relief(x + Math.sin(w) * d * k, z + Math.cos(w) * d * k))); }
  return off;
};
for (let i = 0; i < 40; i++) landMap.update(ground, 880000, -5880000, 1.45, true, 1 / 30);
const atOnce = wrong(880000, -5880000, 1.45);
let flown = 880000;
for (let i = 0; i < 4200; i++) { const was = questions; landMap.update(ground, flown += 6, -5880000, 1.45, false, 1 / 60); most = Math.max(most, questions - was); }
check('the clouds know the land round the eye', atOnce < 110 && wrong(flown, -5880000, 1.45) < 110, `${atOnce.toFixed(0)} m off at most behind the curtain, ${wrong(flown, -5880000, 1.45).toFixed(0)} after 17 km`);
check('it asks a dozen heights a frame', most <= 12, String(most));

// The air other areas fly and sound by: finite, in range, eased, and it knows the clouds.
const { updateAir } = await import('../../lib/fly/finish/sky/air.js');
const airField = Object.assign(new SkyField(), { map, layer, base: 1250, key: [0.5, 0.7, 0.5], day: 1, at: [0, 0], air: [0, 0], k: 1 });
const air = { inCloud: 0, sunEye: 1, moisture: 0, turb: 0, updraftMps: 0, rain: 0, snow: 0, tempC: 15, humid: 0.5 };
let sane = true, stepUp = 0, wet = 0, dim = 1, rising = 0;
for (let i = 0; i < 24000; i++) {
  const was = { ...air }, y = 700 + 900 * Math.sin(i / 3000) + 400;
  updateAir(air, airField, { windX: 6, windZ: 2, tempC: 18 }, { x: i * 3.8, y, z: i * 2.1 }, 0, 1 / 60);
  sane &&= Object.values(air).every(Number.isFinite) && [air.inCloud, air.sunEye, air.turb, air.humid, air.moisture].every((q) => q >= 0 && q <= 1);
  stepUp = Math.max(stepUp, Math.abs(air.updraftMps - was.updraftMps) * 60, Math.abs(air.turb - was.turb) * 60);
  wet = Math.max(wet, air.humid); dim = Math.min(dim, air.sunEye); rising = Math.max(rising, air.updraftMps);
}
check('the air at the aircraft is finite and in range', sane);
check('it changes without steps', stepUp < 6, `at most ${stepUp.toFixed(1)} a second`);
check('cloud is wet, dark and rising', wet > 0.97 && dim < 0.2 && rising > 2, `humidity ${wet.toFixed(2)}, sun ${dim.toFixed(2)}, up ${rising.toFixed(1)} m/s`);

// The light, from high noon to deep night: finite, never negative, no jump, and dark while the key changes hands.
const { computeSun } = await import('../../lib/fly/sun-model.js');
const { updateCinemaFrame } = await import('../../lib/fly/cinema-frame.js');
const { useFlyStore } = await import('../../stores/fly-store.js');
useFlyStore.setState({ mapStyle: 'satellite', visuals: 'enhanced', phase: 'flying', qualityTier: 'high', qualityPreset: 'ultra' });
const field = new SkyField(), flight = { pos: { x: 0, y: 900, z: 0 }, latDeg: 40, heading: 0, groundElev: 0, agl: 900 };
const runtime = { flight, origin: { anchor: { x: 0, z: 0 }, epoch: 0 }, geo: { x: -74, y: 40 }, weather: { wx: undefined } };
const noon = Date.parse('2026-09-22T00:00:00Z') + (12 + 74 / 15) * 3600000, lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
let last = null, worst = 0, swap = null, finite = true, brown = 0;
for (let t = 0; t < 9 * 3600000; t += 20000) {
  const sun = computeSun(-74, 40, noon + t);
  runtime.sun = { frac: sun.frac, az: sun.az, el: sun.el, decl: sun.decl, sinEl: sun.sinEl };
  const e = updateCinemaFrame(runtime, useFlyStore.getState(), 0.016);
  if (!e) break;
  field.light({ e, sun: runtime.sun });
  const all = [field.sunBase, field.sunTop, field.dome, field.groundLight, field.glow].flat();
  finite &&= all.every((v) => Number.isFinite(v) && v >= 0);
  const now = lum(field.sunTop) + lum(field.glow) + lum(field.dome), el = Math.asin(sun.sinEl) * 57.29578;
  if (last) {
    worst = Math.max(worst, Math.abs(now - last.now) / Math.max(now, last.now, 0.02));
    if (field.key[0] * last.key[0] + field.key[1] * last.key[1] + field.key[2] * last.key[2] < 0.9) swap = { el, light: lum(field.sunTop) + lum(last.top) };
  }
  if (el < -2.5) brown = Math.max(brown, (field.sunBase[0] + field.glow[0]) / Math.max(1e-6, field.sunBase[2] + field.glow[2]));
  last = { now, key: [...field.key], top: [...field.sunTop] };
}
check('the light is finite and never negative all day', finite);
check('the light has no steps', worst < 0.22, `at most ${(worst * 100).toFixed(1)} % in 20 s`);
check('the moon takes over in the dark', swap && swap.light < 0.004, swap && `sun at ${swap.el.toFixed(1)}, light ${swap.light.toFixed(4)}`);
check('once the sun has left the cloud tops they are rose, not brown', brown < 2.4, `red over blue ${brown.toFixed(2)}`);

// Dusk: orange and cream in the west, through green-blue into blue; never violet overhead.
const { twilightAt } = await import('../../lib/fly/finish/sky/hours.js');
const dusk = twilightAt(-3), between = dusk.glow.map((v, i) => Math.sqrt(v * dusk.high[i]));
check('the dusk sky is blue overhead', dusk.top[1] > 1.7 * dusk.top[0] && dusk.top[2] > 2 * dusk.top[1], dusk.top.map((v) => v.toFixed(4)).join(' '));
check('it runs from cream to blue through green-blue, not through rose', between[1] > between[0] && between[2] > between[1], between.map((v) => v.toFixed(3)).join(' '));

// The stars stand where they are: Polaris as high as the latitude, the belt of Orion as long as it is.
const { BRIGHT_STARS } = await import('../../lib/fly/finish/sky/star-catalogue.js');
const { Stars } = await import('../../lib/fly/finish/sky/stars.js');
const stars = new Stars(), at = (i) => [0, 1, 2].map((c) => stars.mesh.geometry.attributes.position.array[i * 3 + c]);
const find = (ra, dec) => { for (let i = 0; i < BRIGHT_STARS.length; i += 4) if (BRIGHT_STARS[i] === ra && BRIGHT_STARS[i + 1] === dec) return i / 4; return -1; };
const apart = (a, b) => (Math.acos(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) * 180) / Math.PI;
const orion = apart(at(find(5.408, -1.94)), at(find(5.32, -0.3)));
check('Orion wears his belt', Math.abs(orion - 2.7) < 0.15, `${orion.toFixed(2)} degrees`);
stars.update({ el: -20, timeMs: Date.UTC(2026, 11, 24, 23), latDeg: 40.7, lonDeg: -74, elapsed: 0, still: false, overcast: 0, dip: 0, k: 1, lines: 1440 }, { uniforms: { uCloudLight: { value: {} }, sceneDepth: { value: {} } } });
const m = stars.uniforms.uTurn.value.elements, up = (v) => (Math.asin(m[1] * v[0] + m[4] * v[1] + m[7] * v[2]) * 180) / Math.PI;
check('Polaris stands as high as the latitude', Math.abs(up(at(find(2.318, 89.26))) - 40.7) < 1, up(at(find(2.318, 89.26))).toFixed(1));
stars.dispose();

// Rain falls under the cloud that sheds it, not above it and not in fair weather.
const { rainAt } = await import('../../lib/fly/finish/sky/field.js');
const rainy = { ...still, cumulus: coverOffset(map.offsets.cumulus, 0.24), cells: coverOffset(map.offsets.cells, 0.4), cellsTall: 500 }, share = (falls, h) => { let c = 0; for (let i = 0; i < 4000; i++) c += rainAt(map, rainy, falls, i * 7919.13, h, i * 104729.7) > 0.3 ? 1 / 4000 : 0; return c; };
check('no rain in fair weather, none above the bases', share([0, 0, 0.2, 0], -300) === 0 && share([1, 1, 0.2, 0], 50) === 0);
check('showers leave most of the land dry', share([1, 0, 0.2, 0], -300) > 0.01 && share([1, 0, 0.2, 0], -300) < 0.2, `${(share([1, 0, 0.2, 0], -300) * 100).toFixed(1)} % of it wet`);

// A thunderstorm stands where its rain and its lightning are, grows without a jump, and dies when the player has left it behind.
const { Storms } = await import('../../lib/fly/finish/sky/storm.js');
const storms = new Storms(), strokes = [];
let grows = 0, was = 0;
storms.update({ eye: [0, 0], heading: 0, amount: 0.05, jump: true, dt: 0 }, () => {});
for (let i = 0; i < 6000; i++) {
  storms.update({ eye: [0, 0], heading: 0, amount: 1, jump: false, dt: 1 / 30 }, (b) => strokes.push([...b.at]));
  if (i) grows = Math.max(grows, Math.abs(storms.cells[0].top - was));
  was = storms.cells[0].top;
}
const cell = storms.cells[0], bad_ = { ...still, storms: storms.cells, top: 12500 };
check('a storm grows without a jump', grows < 60 && cell.top > 9000, `at most ${grows.toFixed(0)} m a frame, to ${cell.top.toFixed(0)} m`);
check('it is cloud where it stands, up to its anvil', insideCloud(map, bad_, cell.x, 5000, cell.z) > 500 && insideCloud(map, bad_, cell.x + 9000, cell.top * 0.93, cell.z + 2600) > 0 && insideCloud(map, bad_, cell.x + 9000, 4500, cell.z + 2600) < 0);
check('rain falls under it', rainAt(map, bad_, [0, 0, 0, 0], cell.x, -400, cell.z) === 1 && rainAt(map, bad_, [0, 0, 0, 0], cell.x + 30000, -400, cell.z) === 0);
check('its lightning starts inside it', strokes.length > 20 && strokes.every((q) => storms.cells.some((c) => Math.hypot(q[0] - c.x, q[2] - c.z) <= c.radius)), `${strokes.length} strokes in 200 s`);

// Where a report says that it thunders, one stands there: for a clear place too, and it stays that storm when the next report comes ten minutes of wind later.
const { thunders, stormsOf, skyOf: skyBy } = await import('../../lib/fly/finish/sky/weather.js');
check('only a reported storm raises a tower', skyBy({ low: 0, mid: 0, high: 0, cape: 3900, code: 1, precip: 'none' }).storm === 0 && thunders({ code: 95 }) === 1 && thunders({ code: 81, precipMm: 2, cape: 1500 }) > 0.6 && thunders({ code: 81, precipMm: 2, cape: 400 }) === 0 && thunders({ code: 61, precipMm: 4, cape: 3000 }) === 0);
const far_ = new Storms(), there = [{ x: 40000, z: -45000, force: 1 }], tick = (real, dt, covered = false) => far_.update({ eye: [0, 0], heading: 0, amount: 0, jump: false, dt, real, covered }, () => {});
tick([], 1); tick(there, 1, true);
const one = far_.cells.find((c) => c.at);
check('it stands at once behind a curtain, and alone', far_.placed && one?.x === 40000 && one.top > 9000 && far_.cells.filter((c) => c.top > 0).length === 1);
tick([{ x: 52000, z: -45000, force: 1 }], 1);
check('the next report finds it again where the wind has carried it', far_.cells.filter((c) => c.at || c.to).length === 1 && one.at && one.x === 40000);
tick([{ x: -60000, z: 20000, force: 0.8 }], 1);
let leaps = 0, past = far_.cells.map((c) => [c.x, c.top]); for (let i = 0; i < 2600; i++) { tick(far_.real, 0.1); far_.cells.forEach((c, k) => { if (c.x !== past[k][0] && past[k][1] > 1200) leaps++; past[k] = [c.x, c.top]; }); }
check('another one grows up elsewhere and the old one dies, in sight and without a leap', leaps === 0 && one.top === 0 && far_.cells.some((c) => c.x === -60000 && c.top > 8000), JSON.stringify(far_.cells.map((c) => [Math.round(c.x), Math.round(c.top)])));
tick([], 1); for (let i = 0; i < 1000; i++) tick(far_.real, 0.1);
check('no report of thunder, no storm', !far_.placed && stormsOf({ storms: [{ lat: null, lon: 3, force: 1 }] }).length === 0);

// A report asks eight places round about, tens of kilometres apart: a storm no longer among them has not gone, only a report of the place itself says so.
const stays = new Storms(), hear = (real, dt, eye = [0, 0], more) => stays.update({ eye, heading: 0, amount: 0, jump: false, dt, real, asked: true, ...more }, () => {}), high = () => Math.max(...stays.cells.map((c) => c.top));
hear([{ x: 0, z: -70000, force: 1 }], 1, [0, 0], { covered: true }); const silent = []; hear(silent, 1); for (let t = 0; t < 600; t++) hear(silent, 1, [0, -80 * t]);
check('a storm between the places asked stands on while one flies toward it', high() > 9000, `${Math.round(high())} m after ten minutes`);
hear([], 1, [0, -62000]); for (let t = 0; t < 95; t++) hear(stays.real, 1, [0, -62000]); check('the report of the place itself ends it', high() === 0, `${Math.round(high())} m`);
hear([{ x: 0, z: -70000, force: 1 }], 1, [0, 0], { covered: true }); for (let t = 0; t < 1600; t += 10) hear([], 10); check('and so do 25 minutes without a word of it', high() === 0, `${Math.round(high())} m`);
hear([{ x: 0, z: -70000, force: 1 }], 1, [0, 0], { covered: true }); hear([], 1, [0, 0], { jump: true }); check('it does not come along on a jump', high() === 0, `${Math.round(high())} m`);
// A place asked can lie right over the player: the report of the place itself knows that weather, so no tower is put on top of who has just arrived. One that stands already stays while one flies to it.
hear([{ x: 4000, z: 3000, force: 1 }, { x: 30000, z: 0, force: 1 }], 1, [0, 0], { jump: true, covered: true }); const over = stays.cells.filter((c) => c.top > 0 && Math.hypot(c.x, c.z) < 12000).length, away = stays.cells.filter((c) => c.x === 30000 && c.top > 9000).length;
check('nobody arrives inside a tower', over === 0 && away === 1, `${over} over the player, ${away} where one is reported farther off`);
hear([{ x: 30000, z: 0, force: 1 }], 1, [22000, 0]); check('and the one he flies to stays when he comes near', high() > 9000 && stays.cells.some((c) => c.at && c.x === 30000), `${Math.round(high())} m`);
{
  // The same with the real route: storms of 15, 22 and 30 km, flown at from 80 km off at 130 m/s.
  register('../_alias-loader.mjs', import.meta.url); registerHooks({ resolve: (s, c, next) => next(s === 'next/server' ? 'next/server.js' : s, c) });
  const { GET } = await import('../../app/api/weather/route.js'), { mercatorWorldXZ } = await import('../../lib/fly/traffic-engine.js'), realFetch = globalThis.fetch, realNow = Date.now; let skew = 0, storm = null, reach = 0, seen = 0, melted = 0; Date.now = () => realNow() + skew;
  const km = (a, b, c, d) => Math.hypot((a - c) * 111.2, (b - d) * 111.2 * Math.cos((a * Math.PI) / 180));
  globalThis.fetch = async (url) => { const q = new URL(url).searchParams, lons = q.get('longitude').split(','), all = q.get('latitude').split(',').map((lat, i) => ({ latitude: +lat, longitude: +lons[i], current: { time: '2026-07-01T20:00', weather_code: km(+lat, +lons[i], ...storm) < reach ? 95 : 2, precipitation: 0, cloud_cover: 40, wind_speed_10m: 0, wind_direction_10m: 0 } })); return new Response(JSON.stringify(all.length > 1 ? all : all[0])); };
  for (reach of [15, 22, 30]) for (let i = 0; i < 20; i++) {
    let lat = 26 + 0.26 * i, lon = -99 + 0.74 * i, cell = '', rep = null, amount = 0, from = null, low = Infinity; storm = [lat + 80 / 111.2, lon + (-40 + 4 * i) / (111.2 * Math.cos((lat * Math.PI) / 180))];
    const f = new SkyField(), way = Math.atan2((storm[1] - lon) * Math.cos((lat * Math.PI) / 180), storm[0] - lat); f.choice = 'live'; f.k = 1 / Math.cos((lat * Math.PI) / 180); f.air = [0, 0];
    for (let t = 0; t < 900; t += 2) {
      const here = `${Math.round(lat * 4)},${Math.round(lon * 4)}`; if (here !== cell) { cell = here; rep = await (await GET(new Request(`http://x/api/weather?lat=${lat}&lon=${lon}`))).json(); skew += 61000; }
      const p = mercatorWorldXZ(lon, lat); if (t) f.air = [f.air[0] + (p.x - f.at[0]) / f.k, f.air[1] + (p.z - f.at[1]) / f.k]; f.at = [p.x, p.z]; amount += ((rep.code === 95 ? 1 : 0) - amount) * 0.065;
      f.storms.update({ eye: f.air, heading: way, amount, jump: false, dt: 2, real: f.thunder({ wx: { report: rep }, curated: false }), asked: !!f.real.report, covered: t < 3 }, () => {});
      const far = km(lat, lon, ...storm), s = mercatorWorldXZ(storm[1], storm[0]), [x, z] = f.airOf(s.x, s.z), tall = Math.max(0, ...f.storms.cells.filter((c) => Math.hypot(c.x - x, c.z - z) < 30000).map((c) => c.top));
      if (tall > 5000 && far > 40) from ??= t; if (from !== null && far > 10) low = Math.min(low, tall); if (far < 10) break;
      lat += (260 * Math.cos(way)) / 111200; lon += (260 * Math.sin(way)) / (111200 * Math.cos((lat * Math.PI) / 180));
    }
    if (from !== null) { seen++; if (low < 1500) melted++; }
  }
  globalThis.fetch = realFetch; Date.now = realNow;
  check('a reported storm does not melt away while one flies toward it', seen > 20 && melted <= 0, `${melted} of ${seen} seen from beyond 40 km`);
}

// The shader text. A production build does not report a shader that fails: the picture is black.
const { BEAM_FRAGMENT, MARCH_FRAGMENT, TRACE_FRAGMENT, REBUILD_FRAGMENT, COMPOSITE_FRAGMENT } = await import('../../lib/fly/finish/sky/pass-glsl.js');
const { SkyPano } = await import('../../lib/fly/finish/sky/pano.js'), { CityLight } = await import('../../lib/fly/finish/sky/city-light.js'), { Shreds } = await import('../../lib/fly/finish/sky/shreds.js');
const stand = { uniforms: {} }, text = (o) => (o.material ?? o.mesh.material), pano = text(new SkyPano('', {})).fragmentShader, lamps = text(new CityLight('', {})).fragmentShader, shreds = text(new Shreds(stand)).vertexShader;
const { CLOUD_FIELD_GLSL, CLOUD_SHADE_GLSL, CLOUD_LIGHT_GLSL } = await import('../../lib/fly/finish/sky/cloud-glsl.js');
const bare = (s) => s.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
for (const [name, text] of Object.entries({ beam: BEAM_FRAGMENT, march: MARCH_FRAGMENT, trace: TRACE_FRAGMENT, rebuild: REBUILD_FRAGMENT, composite: COMPOSITE_FRAGMENT, panorama: pano, 'city light': lamps, shreds })) {
  const names = [...bare(text).matchAll(/\buniform\s+(?:(?:high|medium|low)p\s+)?\w+\s+([^;]+);/g)].flatMap((q) => q[1].split(',').map((v) => v.trim().replace(/\[.*$/, '')));
  const twice = names.filter((v, i) => names.indexOf(v) !== i);
  check(`${name}: every uniform is declared once`, twice.length === 0, twice.join(' '));
}
// The D3D compiler copies a function's text to every place that calls it, and its time grows with the square of the whole: with
// eleven places the clouds took half a minute to link. One place in a program, two in the volume of light.
const asked = (text) => (bare(text).match(/[^\w ]\s*skyDensity\(|=skyDensity\(/g) ?? []).length, airs = (text) => (bare(text).match(/[;{} ]skyAir\(dir/g) ?? []).length;
const places = Object.fromEntries(Object.entries({ beam: BEAM_FRAGMENT, march: MARCH_FRAGMENT, trace: TRACE_FRAGMENT, panorama: pano }).map(([k, v]) => [k, asked(v)]));
check('each program asks the clouds in one place at most', places.beam === 1 && places.march === 1 && places.trace === 0 && places.panorama === 1, JSON.stringify(places));
check('the trace meets the air in one place', airs(TRACE_FRAGMENT) === 1, String(airs(TRACE_FRAGMENT)));
check('no derivative and no implicit level inside the march', !/\bd[FP]d[xy]|fwidth|texture2D\(|[^\w]texture\(/.test(bare(CLOUD_FIELD_GLSL + CLOUD_SHADE_GLSL + CLOUD_LIGHT_GLSL)));
// A clear report is a clear sky; a few percent are a few flat heaps far apart, and none of it changes the fair sky from FEW percent on.
{
  const sky = (low, more) => skyOf({ low, mid: 0, high: 0, tempC: 0.3, humidityPct: 53, cape: 0, code: 0, precip: 'none', ...more }), cloudy = (cover) => full.edge.reduce((a, v) => a + (v + coverOffset(full.offsets.cumulus, cover) > 0), 0) / full.edge.length;
  const none = sky(0), few = sky(7), fair = sky(34), all = Array.from({ length: 58 }, (_, i) => sky(i).cumulus);
  check('no cloud at all on a day reported clear', none.cumulus === 0 && none.deck === 0 && cloudy(none.cumulus) === 0, cloudy(none.cumulus));
  check('seven percent: a few flat ones', few.cumulus > 0.01 && few.cumulus < 0.05 && few.tall < 600 && cloudy(few.cumulus) > 0.005 && cloudy(few.cumulus) < 0.06, `${few.cumulus.toFixed(3)}, ${Math.round(few.tall)} m, ${cloudy(few.cumulus).toFixed(3)} of the map`);
  check('the fair sky is as it was', Math.abs(fair.cumulus - 0.1884) < 1e-9 && fair.tall === 1500);
  check('more reported is never less cloud', all.every((v, i) => !i || v >= all[i - 1]));
  check('air that is waiting to rise still builds towers on a day of few clouds', sky(7, { cape: 2200 }).tall === 3900);
}
const backwards = [...bare(MARCH_FRAGMENT + TRACE_FRAGMENT + REBUILD_FRAGMENT).matchAll(/smoothstep\((-?[\d.]+),(-?[\d.]+),/g)].filter((q) => Number(q[1]) >= Number(q[2])).map((q) => q[0]);
check('no smoothstep runs backwards (GLSL leaves that undefined)', backwards.length === 0, backwards.join(' '));
check(`the shader and the CPU share one tile (${TILE_M} m)`, CLOUD_FIELD_GLSL.includes(TILE_M.toFixed(1)));

{ // Clouds live, and take the colour of what lies below them.
  const { LIFE, cloudLife } = await import('../../lib/fly/finish/sky/cloud-map.js'), { Below } = await import('../../lib/fly/finish/sky/below.js');
  const at = (cumulus, rise) => { let n = 0; for (let i = 0; i < 4000; i++) if (insideCloud(map, { tall: 1500, cumulus, cells: 0, cellsTall: 0, leanX: 0, leanZ: 0, top: 1900, rise }, (i * 7919) % TILE_M, 250, (i * 104729) % TILE_M, true) > 0) n++; return n / 4000; };
  const offset = coverOffset(map.offsets.cumulus, 0.19), shares = Array.from({ length: 12 }, (_, i) => at(offset, (i * TILE_M) / LIFE.turns / 12)), mean = shares.reduce((a, b) => a + b) / 12;
  check('as many clouds grow as shrink: the sky holds what was reported', Math.max(...shares) - Math.min(...shares) < 0.35 * mean, shares.map((v) => v.toFixed(3)).join(' '));
  check('in twenty seconds an outline goes far enough to be seen', Math.abs(cloudLife(0, 0, LIFE.rise * 20) - cloudLife(0, 0, 0)) * LIFE.m > 25);
  check('where the air is clear it stays clear', at(coverOffset(map.offsets.cumulus, 0), 60) === 0 && at(-900, 60) === 0, at(-900, 60));
  const under = (elev, snow) => { const b = new Below(); b.update({ getGroundAt: () => ({ elev }) }, 0, 0, 1, snow, true, 1); return b.albedo; }, land = under(200, 0), sea = under(0, 0), snow = under(900, 1);
  check('a base is dark and blue over the sea, bright over snow', sea[0] < 0.5 * land[0] && sea[2] > 1.8 * sea[0] && snow[1] > 4 * land[1], [land, sea, snow].map((v) => v.map((c) => c.toFixed(2)).join('/')).join(' '));
}

if (bad) { console.error(`${bad} failed`); process.exit(1); }
