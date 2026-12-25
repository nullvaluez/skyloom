/** FINISH_SKY: the cloud map, the arrival rule, the light through a whole day and the shader text, all without a GPU. */
import { register } from 'node:module';

register('../_node-resolve.mjs', import.meta.url);
let bad = 0;
const check = (name, ok, detail = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === '' ? '' : `: ${detail}`}`); };

const { buildCloudMap, packCloudMap, MAP_SIZE, TILE_M } = await import('../../lib/fly/finish/sky/cloud-map.js');
const { arrange, coverOffset, insideCloud } = await import('../../lib/fly/finish/sky/field.js');
const { SkyField } = await import('../../lib/fly/finish/sky/sky-field.js');

// The map.
const full = buildCloudMap(), again = buildCloudMap(), n = MAP_SIZE;
check('the same map every time', full.edge.every((v, i) => v === again.edge[i]) && full.top.every((v, i) => v === again.top[i]));
for (const cover of [0.17, 0.22, 0.27]) {
  const off = coverOffset(full.offsets.cumulus, cover), got = full.edge.reduce((a, v) => a + (v + off > 0), 0) / full.edge.length;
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
const backwards = [...bare(MARCH_FRAGMENT + TRACE_FRAGMENT + REBUILD_FRAGMENT).matchAll(/smoothstep\((-?[\d.]+),(-?[\d.]+),/g)].filter((q) => Number(q[1]) >= Number(q[2])).map((q) => q[0]);
check('no smoothstep runs backwards (GLSL leaves that undefined)', backwards.length === 0, backwards.join(' '));
check(`the shader and the CPU share one tile (${TILE_M} m)`, CLOUD_FIELD_GLSL.includes(TILE_M.toFixed(1)));

if (bad) { console.error(`${bad} failed`); process.exit(1); }
