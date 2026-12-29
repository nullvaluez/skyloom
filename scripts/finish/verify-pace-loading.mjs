/** PACE: what the curtain waits for (finish/pace/arrivals.js), files that must come (finish/fetch-again.js), and the ground's short twin (finish/pace/ground-twin.js), built by three's real renderer over a recording context. */
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('../_node-resolve.mjs', import.meta.url);

// The registry.
{
  const { Arrivals } = await import('../../lib/fly/finish/pace/arrivals.js'), a = new Arrivals(), said = [], warn = console.warn;
  let sky = false, city = false; console.warn = (m) => said.push(m);
  a.expect('sky', () => sky, { must: true }); const off = a.expect('city', (view) => city && view.x === 1, { waitMs: 1000 });
  assert.deepEqual(a.missing({ x: 1 }, 0), ['sky', 'city']);
  assert.deepEqual(a.missing({ x: 1 }, 2000), ['sky'], 'late after its time, a must never');
  a.missing({ x: 1 }, 3000); assert.equal(said.length, 1, 'and named once'); assert.match(said[0], /city is late/);
  sky = city = true; assert.deepEqual(a.missing({ x: 1 }, 0), []); assert.deepEqual(a.missing({ x: 2 }, 0), ['city'], 'asked about this view');
  { const b = new Arrivals(), names = ['streets', 'homes', 'skyline', 'programs', 'sky']; for (const n of names) b.expect(n, () => false, { must: n === 'sky', waitMs: n === 'homes' ? 12000 : 20000 }); assert.deepEqual(b.missing({}, 11000), names, 'the first curtain gives everybody his time'); b.jump = true; assert.deepEqual(b.missing({}, 5000), names); assert.deepEqual(b.missing({}, 9000), names); assert.deepEqual(b.missing({}, 15000), ['streets', 'programs', 'sky'], 'after a jump far towers are not waited for long, nor the true homes, whose place simple ones hold by then; near streets longer'); assert.deepEqual(b.missing({}, 17000), ['programs', 'sky']); }
  off(); assert.deepEqual(a.missing({ x: 2 }, 0), []); sky = false; assert.deepEqual(a.musts({}, 60000), ['sky']); assert.deepEqual(a.musts({}, 95000), [], 'nothing holds the curtain for ever'); console.warn = warn;
  assert.deepEqual(a.missing(null), ['sky'], 'nobody flies yet: nothing is there, and nobody is asked about no view');
}
// Files.
{
  const { fetchAgain } = await import('../../lib/fly/finish/fetch-again.js'), wait = globalThis.setTimeout, real = globalThis.fetch; let n = 0;
  globalThis.setTimeout = (f) => wait(f, 0);
  globalThis.fetch = async () => { if (++n === 1) throw new TypeError('no network'); if (n === 2) return { ok: false, status: 503 }; if (n === 3) return { ok: true, json: async () => { throw new Error('broke off'); } }; return { ok: true, json: async () => 'here' }; };
  assert.equal(await fetchAgain('x', 'json'), 'here'); assert.equal(n, 4);
  globalThis.fetch = async () => ({ ok: false, status: 404 }); await assert.rejects(fetchAgain('y', 'json'), /404/, 'not there is an answer');
  globalThis.setTimeout = wait; globalThis.fetch = real;
}
// Esri's three names: a tile takes the one that will answer first; a name that is down, refuses or hangs costs one tile some seconds and nobody a picture.
{
  const { fetchTile } = await import('../../lib/fly/finish/pace/lines.js'), real = globalThis.fetch, wait = globalThis.setTimeout, clock = performance.now, asked = [], open = []; let now = 1, how = 'ok'; performance.now = () => now;
  const photo = (x) => `https://server.arcgisonline.com/arcgis/rest/services/World_Imagery/MapServer/tile/15/2/${x}`, height = photo(4).replace('World_Imagery/MapServer', 'WorldElevation3D/Terrain3D/ImageServer'), of = (u) => u.slice(8, u.indexOf('.')), calm = () => new Promise((r) => wait(r, 0));
  globalThis.fetch = (url) => { asked.push(url); return new Promise((r) => open.push(() => r({ ok: true, status: 200 }))); };
  const jobs = Array.from({ length: 12 }, (_, i) => fetchTile(photo(i))), heights = Array.from({ length: 6 }, () => fetchTile(height)); await calm();
  assert.deepEqual(['server', 'services', 'elevation3d'].map((n) => asked.filter((u) => of(u) === n).length), [6, 6, 6], 'eighteen lines at once'); assert.ok(asked.every((u) => of(u) !== 'elevation3d' || u.includes('WorldElevation3D')), 'photographs only where there are some');
  assert.ok(asked.filter((u) => of(u) === 'services').every((u) => u.startsWith('https://services.arcgisonline.com/arcgis/rest/services/World_Imagery/MapServer/tile/15/2/')));
  now += 100; open.forEach((f) => f()); await Promise.all([...jobs, ...heights]); asked.length = 0; await Promise.race([fetchTile('https://gibs.earthdata.nasa.gov/8/1/2.png'), calm()]); assert.equal(asked[0], 'https://gibs.earthdata.nasa.gov/8/1/2.png');
  globalThis.setTimeout = (f, ms) => wait(f, ms >= 6000 ? 5 : ms);
  for (how of ['down', 'refuses', 'hangs', 'none']) {
    now += 1e6; asked.length = open.length = 0;
    globalThis.fetch = async (url, { signal } = {}) => { asked.push(url); if (of(url) === 'server') return asked.length < 7 ? new Promise((r) => open.push(() => r({ ok: true, status: 200 }))) : { ok: true, status: 200 }; if (how === 'down') throw new TypeError('no line'); if (how === 'refuses') return { ok: false, status: 503 }; if (how === 'hangs') await new Promise((_, no) => signal.addEventListener('abort', () => no(new DOMException('late', 'AbortError')))); return { ok: false, status: 404 }; };
    const full = Array.from({ length: 6 }, (_, i) => fetchTile(photo(i))), seventh = await fetchTile(photo(7));
    if (how === 'none') { assert.equal(seventh.status, 404, 'no such tile is an answer'); assert.deepEqual(asked.slice(6).map(of), ['services']); } else { assert.equal(seventh.status, 200, how); assert.deepEqual(asked.map(of).slice(0, 8), [...Array(6).fill("server"), "services", "server"], how); await fetchTile(photo(8)); assert.equal(of(asked.at(-1)), 'server', 'and is left alone'); }
    now += 80; open.forEach((f) => f()); await Promise.all(full); // the first name is the quick one
  }
  { // On a slow line the finest ground stands in the browser's queue for longer than a tile in its turn is given: it waits three times as long, and that it gave up says nothing about the name.
    const given = [], fine = (x) => photo(x).replace('/15/', '/18/'), hang = (url, { signal } = {}) => { asked.push(url); return of(url) === 'server' ? new Promise((r) => open.push(() => r({ ok: true, status: 200 }))) : new Promise((r, no) => signal.addEventListener('abort', () => no(signal.reason))); };
    globalThis.setTimeout = (f, ms) => { given.push(ms); return wait(f, ms >= 6000 ? 5 : ms); }; const names = async (first, second) => { now += 1e6; globalThis.fetch = async (url) => { now += of(url) === 'server' ? 60 : 90; return { ok: true, status: 200 }; }; for (let i = 0; i < 60; i++) await fetchTile(photo(1)); /* the first name is the quicker one, but not twice as quick */ asked.length = open.length = given.length = 0; globalThis.fetch = hang; const full = Array.from({ length: 6 }, (_, i) => fetchTile(photo(i))), a = fetchTile(first); await calm(); for (let i = 0; i < 9 && asked.length < 8; i++) await new Promise((r) => wait(r, 5)); const b = fetchTile(second); await calm(); const at = asked.map(of), ms = given.filter((x) => x >= 6000); for (let i = 0; i < 9; i++) { open.splice(0).forEach((f) => f()); await new Promise((r) => wait(r, 5)); } await Promise.all([...full, a, b]); return [at.slice(6).join(' '), ms[0]]; };
    assert.deepEqual(await names(fine(7), photo(8)), ['services server services', 18000], 'a tile that may wait gives up late and the name is asked on');
    assert.deepEqual(await names(photo(7), photo(8)), ['services server server', 6000], 'a tile in its turn that hears nothing sends the name to rest'); }
  { const told = [], tileAt = (z) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/1/2`;
    globalThis.fetch = async (url, o = {}) => { told.push(o.priority); return { ok: true, status: 200 }; };
    for (const [z, o] of [[17], [18], [16], [13], [17, { priority: 'high' }]]) await fetchTile(tileAt(z), o);
    assert.deepEqual(told, ['low', 'low', undefined, undefined, 'high'], 'the finest ground stands behind what a first picture needs');
    // Midtown, flying north-east: the tile he is over, the ones ahead of him, beside him and behind him.
    const { lookFrom, underTheNose } = await import('../../lib/fly/finish/pace/lines.js'), rad = Math.PI / 180, lat = 40.7441, lon = -73.9866;
    const tile = (north, east) => { const a = lat + north / 111320, o = lon + east / (111320 * Math.cos(lat * rad)), n = 2 ** 17; return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/17/${Math.floor((0.5 - Math.asinh(Math.tan(a * rad)) / 2 / Math.PI) * n)}/${Math.floor((o + 180) / 360 * n)}`; };
    assert.equal(underTheNose(tile(0, 0)), false, 'before anybody has said where he is'); lookFrom(lat, lon, 45 * rad, 200);
    assert.deepEqual([[0, 0], [600, 600], [2000, 2000], [700, -700], [-600, -600]].map(([n, e]) => underTheNose(tile(n, e))), [true, true, false, false, false], 'under the nose and a kilometre on');
    lookFrom(lat, lon, 225 * rad, 200); assert.equal(underTheNose(tile(-600, -600)), true, 'after a turn'); told.length = 0; await fetchTile(tile(0, 0)); await fetchTile(tile(3000, 3000)); assert.deepEqual(told, [undefined, 'low']); }
  globalThis.fetch = real; globalThis.setTimeout = wait; performance.now = clock;
}
// The twin: same vertices to the last letter, so both programs give the same depth; live values shared with the tile; half the text's work gone.
{
  const store = new Map([['fly-map-style-2', 'satellite'], ['fly-quality-tier', 'ultra'], ['fly-visuals', 'enhanced']]);
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem() {}, removeItem() {} };
  globalThis.window = Object.assign(globalThis, { location: { search: '', href: 'http://x/', origin: 'http://x' }, innerWidth: 1600, innerHeight: 900, devicePixelRatio: 1, matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }), addEventListener() {}, removeEventListener() {}, dispatchEvent() {} });
  globalThis.document ??= { hidden: false, createElement: () => ({ getContext: () => null, style: {}, addEventListener() {} }), createElementNS: () => ({ style: {} }), addEventListener() {}, removeEventListener() {}, documentElement: { style: {} }, body: {} };
  const T = await import('three'), { recordingCanvas } = await import('./fixtures/recording-gl.mjs'), { useFlyStore } = await import('../../stores/fly-store.js');
  useFlyStore.setState({ mapStyle: 'satellite', visuals: 'enhanced', qualityTier: 'high', qualityPreset: 'ultra' });
  const { buildR25TerrainTwin } = await import('../../lib/fly/r25-ground.js'), { groundTwin, groundTwinOn, fadeOver, installFades } = await import('../../lib/fly/finish/pace/ground-twin.js');
  assert.equal(groundTwinOn(), true);
  const canvas = recordingCanvas(), gl = canvas.getContext('webgl2'), texts = [], source = gl.shaderSource; gl.shaderSource = (s, t) => { texts.push(t); source(s, t); };
  const renderer = new T.WebGLRenderer({ canvas, context: gl, reversedDepthBuffer: true }), scene = new T.Scene(), camera = new T.PerspectiveCamera(), geometry = new T.PlaneGeometry();
  scene.fog = new T.FogExp2(0xffffff, 1e-5); scene.add(new T.DirectionalLight());
  { // The second tile of a kind gets the first one's text, and its own uniforms.
    const { ShaderLib } = T, tile = () => { const s = { uniforms: {}, vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader }, t0 = performance.now(); buildR25TerrainTwin().onBeforeCompile(s, renderer); return { ...s, ms: performance.now() - t0 }; }, [a, b] = [tile(), tile()];
    assert.equal(a.fragmentShader, b.fragmentShader); assert.equal(a.vertexShader, b.vertexShader); assert.ok(a.fragmentShader.includes('const float uWildTerrain = 1.;')); assert.deepEqual(Object.keys(a.uniforms), Object.keys(b.uniforms)); assert.notEqual(a.uniforms.uR25Relief, b.uniforms.uR25Relief, 'each tile its own relief');
  }
  const full = buildR25TerrainTwin(), twin = groundTwin(full), read = (m) => { texts.length = 0; const s = new T.Scene(); s.add(new T.Mesh(geometry, m)); renderer.compile(s, camera, scene); return texts.slice(-2); };
  const [v, f] = read(full), [tv, tf] = read(twin);
  assert.equal(tv, v, 'the twin moves its vertices as the ground does');
  assert.ok(/uWildTerrain > \.5\) \{/.test(f) && !/uWildTerrain > \.5\) \{/.test(tf) && tf.length < 0.9 * f.length, 'and leaves out what shows close up');
  assert.ok(/landSample\(vEarthFlat/.test(tf), 'but has the streets');
  // The sea is a drawing of its own over both (finish/land/sea-drawing.js): at the ground's depth to the last bit, and nowhere twice.
  const { buildSeaMaterial } = await import('../../lib/fly/finish/land/sea-drawing.js'), sea = buildSeaMaterial(), [sv, sf] = read(sea), plain = (t) => t.replace(/#define SHADER_NAME.*/, '');
  assert.equal(plain(sv), plain(v), 'the sea moves its vertices as the ground does');
  assert.ok(/landSea\(vEarthFlat/.test(sf) && !/landSea\(vEarthFlat/.test(f + tf), 'the sea is in its own program alone');
  // Rivers and lakes have a program of their own, made right after the sea's as in the game. The memory of the ground's texts (ultra-shader-source.js) handed them the sea's text once, and no lake had a bank in it.
  const [rv, rf] = read(buildSeaMaterial(true));
  assert.equal(plain(rv), plain(v), 'a river moves its vertices as the ground does'); assert.ok(/#define SEA_ROOM/.test(rf) && !/#define SEA_ROOM/.test(sf) && /void bedAt\(vec2 p, vec2 m\) \{\}/.test(rf) && !/void bedAt\(vec2 p, vec2 m\) \{\}/.test(sf), 'a river is drawn with the text of rivers, the sea with that of the sea');
  // A pond on a tile that touches the coast is drawn by the sea's program and by the rivers' on the next tile inland: it freezes in both.
  const alive = (text) => { const on = [true], known = new Set(); return text.split('\n').filter((line) => { const [, word, name] = /^\s*#(ifdef|ifndef|if|elif|else|endif|define|undef)\b\s*(\w*)/.exec(line) ?? []; if (word === 'endif') on.pop(); else if (word === 'else') on.push(!on.pop() && on.at(-1)); else if (word?.startsWith('if')) on.push(on.at(-1) && (word === 'if' || known.has(name) === (word === 'ifdef'))); else if (word === 'define' && on.at(-1)) known.add(name); return on.at(-1); }).join('\n'); };
  const [river_, sea_] = [rf, sf].map(alive), freezes = (t) => /seaIce = inland \*[^;]*uNatSeason\[0\]/.test(t) && /all = mix\(all, mix\([^;]*seaIce\)/.test(t) && t.indexOf('uniform float uNatSeason[9];') < t.indexOf('seaIce = inland');
  assert.ok(freezes(river_), 'a pond inland freezes'); assert.ok(freezes(sea_), 'and does so on a tile that touches the coast'); assert.ok(/seaRoom\(p\)/.test(river_) && !/seaRoom\(/.test(sea_), 'the banks stay with the rivers');
  assert.ok(!sea.depthWrite && sea.premultipliedAlpha && !sea.transparent, 'and blends over the ground, among the opaque');
  { // three writes the light of the scene a material was last prepared in into the material's own uniforms. A tile prepared ahead of time, in the preflight's scene without a camera (composer-preflight.js), must not take the sun from the sand under those one sees.
    const { SeaDrawing } = await import('../../lib/fly/finish/land/sea-drawing.js'), drawing = new SeaDrawing(), runtime = { waterWithin: () => true, origin: { anchor: { x: 0, z: 0 } } }, world = new T.Object3D(), ahead = Object.create(scene), sun = scene.children.find((o) => o.isLight);
    const tile = () => { const ground = buildR25TerrainTwin(), model = new T.Mesh(new T.PlaneGeometry(), ground); ground.map ??= new T.Texture(); world.add(model); const t = drawing._take(model); drawing._ask(t, runtime, runtime.origin.anchor); return t.sea; };
    const prepare = (mesh, within) => { const s = new T.Scene(); s.add(mesh.clone()); renderer.compile(s, camera, within); }, light = (mesh) => renderer.properties.get(mesh.material).uniforms;
    const [near, hidden] = [tile(), tile()]; assert.notEqual(near.material, hidden.material, 'each tile of the sea has a material of its own'); ahead.traverseVisible = (f) => f(sun);
    prepare(near, scene); const own = light(near).directionalLights.value; prepare(hidden, ahead);
    assert.notEqual(light(hidden).directionalLights.value, own, 'the two scenes have lights of their own'); assert.equal(light(near).directionalLights.value, own, 'a tile prepared elsewhere leaves the others their sun');
    for (const k of Object.keys(T.UniformsLib.lights)) assert.notEqual(light(near)[k], light(hidden)[k], `${k}: each tile its own`);
    for (const k of ['uSeaField', 'uSeaBedAt', 'uCinemaKey', 'uSeaEye']) assert.ok(light(near)[k] && light(near)[k] === light(hidden)[k], `${k}: one for all`);
  }
  // What a left-out part declares may be asked for elsewhere: then the twin does not compile, and nothing stands behind the curtain.
  for (const name of ['earthTerrainLit', 'wtG', 'natDorm', 'natSnow', 'earthTex', 'earthRelief']) assert.ok(!new RegExp(`\\b${name}\\b`).test(tf) || new RegExp(`(float|vec[234])[^;]*\\b${name}\\s*=`).test(tf), `the twin declares ${name}`);
  assert.notEqual(full.customProgramCacheKey(), twin.customProgramCacheKey());
  for (const k of ['uR25Relief', 'uR25HasRelief', 'uR25TileXf']) assert.equal(renderer.properties.get(twin).uniforms[k], renderer.properties.get(full).uniforms[k], `${k} is the tile's own`);
  assert.equal(renderer.properties.get(twin).uniforms.uLodFadeMix, renderer.properties.get(full).uniforms.uLodFadeMix);
  // The fade: the card blends, the material does not know. Another program for it would be half a minute of standstill.
  installFades(renderer); let done = false, share = null; const blend = gl.blendColor, programs = renderer.info.programs.length;
  gl.blendColor = (r, g, b, a) => { share = a; blend?.(r, g, b, a); };
  const fade = fadeOver(full, () => { done = true; }); renderer.state.setMaterial(full, false);
  assert.ok(share !== null && share < 0.05 && gl.isEnabled(gl.BLEND)); assert.equal(full.blending, T.NormalBlending); assert.equal(full.transparent, false);
  read(full); assert.equal(renderer.info.programs.length, programs, 'no program is made for the fade');
  fade(); renderer.state.setMaterial(full, false); assert.ok(done && !gl.isEnabled(gl.BLEND), 'after the fade the ground is as it was');
}
// "Has it linked?" is asked in the graphics process only at the start of a frame: anywhere else the answer waits for everything that was sent before.
{
  const { installLinks } = await import('../../lib/fly/finish/pace/links.js'), DONE = 0x91b1, asked = [], ready = new Set(), met = [], thrown = [], programs = [], clock = performance.now; let now = 0, busy = false; performance.now = () => now;
  const gl = { TIMEOUT_EXPIRED: 1, getExtension: () => ({}), fenceSync: () => ({}), deleteSync() {}, clientWaitSync: () => (busy ? 1 : 2), linkProgram() {}, deleteProgram: (p) => { thrown.push(p); }, getProgramParameter: (p, what) => { asked.push(p); now += gl.wait ?? 0; return what === DONE ? ready.has(p) : 7; } };
  const lane = installLinks({ getContext: () => gl, info: { programs } }), make = () => { const p = {}; gl.linkProgram(p); programs.push({ program: p, getUniforms: () => met.push(p) }); return p; }, frame = (ms = 16) => { now += ms; lane.startFrame(false); lane.endFrame(); }, linked = (p) => gl.getProgramParameter(p, DONE);
  frame(); const young = make(); assert.equal(linked(young), false); ready.add(young);
  assert.equal(linked(young), false, 'linked, but its uniforms are not here yet'); assert.equal(met.length, 0); frame(); assert.equal(met.length, 0, 'nor asked for before the card has finished a frame'); frame(); assert.deepEqual(met, [young]); assert.equal(linked(young), true);
  const ground = make(); for (let i = 0; i < 130; i++) make();
  asked.length = 0; for (let i = 0; i < 40; i++) assert.equal(linked(ground), false); assert.equal(asked.length, 0, 'an old program is not asked for in the middle of a frame');
  ready.add(ground); for (let i = 0; i < 20; i++) frame(); assert.ok(asked.filter((p) => p === ground).length === 1 && linked(ground), 'but at the start of one');
  const gone = make(); for (let i = 0; i < 130; i++) make(); linked(gone); gl.deleteProgram(gone); asked.length = 0; for (let i = 0; i < 40; i++) frame(); assert.ok(!asked.includes(gone), 'nor one that is gone');
  const late = make(); ready.add(late); assert.equal(linked(late), false); busy = true; for (let i = 0; i < 100; i++) frame(); assert.ok(!met.includes(late), 'while the card still works on the last frame nobody asks');
  busy = false; frame(); assert.ok(met.includes(late), 'and then at once');
  { // On a full card the first answer of a turn waits 20 ms, the others are there with it: eight programs must not take eight turns of four seconds.
    const eight = Array.from({ length: 8 }, make); eight.forEach((p) => { ready.add(p); assert.equal(linked(p), false); }); let slow = true; const list = programs.splice(0); programs.push(...list.map((e) => ({ program: e.program, getUniforms: () => { if (slow) { slow = false; now += 20; } e.getUniforms(); } })));
    busy = true; let ms = 0; for (; ms < 9000 && !eight.every((p) => met.includes(p)); ms += 16) { slow = true; frame(); } busy = false; assert.ok(ms < 2500, `eight programs on a full card after ${ms} ms`); }
  { // Old programs that still link take no turn from those that have: the owner stood in the open door over bare land, houses, trees and water minutes behind (28 December). An answer costs 0.2 ms, a program 1.2, the first word of a turn 12.
    const older = Array.from({ length: 12 }, make); for (let i = 0; i < 130; i++) make(); const sixty = Array.from({ length: 60 }, make); sixty.forEach((p) => ready.add(p)); let first_ = true; const wait = () => { if (first_) { first_ = false; now += 12; } };
    const list = programs.splice(0), ask_ = gl.wait; programs.push(...list.map((e) => ({ program: e.program, getUniforms: () => { wait(); now += 1.2; e.getUniforms(); } }))); gl.wait = 0.2; busy = true; let ms = 0, longest = 0;
    for (; ms < 40000 && !sixty.every((p) => met.includes(p)); ms += 16) { [...older, ...sixty].forEach((p) => { const was = now; linked(p); now = was; }); first_ = true; const from = (now += 16); lane.startFrame(false); longest = Math.max(longest, now - from); lane.endFrame(); }
    gl.wait = ask_; busy = false; older.forEach((p) => { ready.add(p); }); for (let i = 0; i < 60; i++) frame(); assert.ok(ms < 9000, `sixty programs that had linked came after ${ms} ms, behind twelve that had not`); assert.ok(longest < 30, `and no turn takes longer than ${longest.toFixed(0)} ms`); }
  { // Thrown away while it still links: ANGLE would wait for it in the graphics process, and every picture with it (2.9 s over Midtown). It is kept until it has linked.
    const early = make(), done = make(), old = make(); ready.add(done); gl.deleteProgram(early); gl.deleteProgram(done); assert.ok(thrown.includes(done), 'what has linked goes at once');
    for (let i = 0; i < 70; i++) frame(); assert.ok(!thrown.includes(early), 'what still links does not'); ready.add(early); for (let i = 0; i < 40; i++) frame(); assert.equal(thrown.filter((p) => p === early).length, 1, 'but once, when it has');
    for (let i = 0; i < 130; i++) make(); asked.length = 0; gl.deleteProgram(old); for (let i = 0; i < 200; i++) frame(); assert.ok(!asked.includes(old) && !thrown.includes(old), 'one that nobody watches any more is not asked for');
    now += 31000; frame(); assert.ok(!thrown.includes(old), 'after half a minute it may still link: on a slow PC the ground takes longer'); now += 150000; frame(); assert.ok(thrown.includes(old), 'it goes when it is old enough'); }
  const alone = make(); ready.add(alone); now += 5000; linked(alone); assert.equal(linked(alone), true, 'without frames whoever asks gets it done');
  { // Whoever draws without asking holds the picture, and is named. (Its first other question is the one that waits.)
    const slow = make(); programs.at(-1).name = 'life-table'; gl.wait = 40; assert.deepEqual(lane.heldBy(), []); assert.equal(gl.getProgramParameter(slow, 0x8b86), 7); gl.wait = 0;
    assert.deepEqual(lane.heldBy().map(({ name, ms, asked }) => [name, ms, asked]), [['life-table', 40, false]]); assert.equal(linked(slow), true, 'it has linked by then'); gl.getProgramParameter(slow, 0x8b86); assert.equal(lane.heldBy().length, 1); }
  assert.equal(gl.getProgramParameter(ground, 0x8b82), 7, 'other questions pass through'); lane.on = false; asked.length = 0; linked(ground); assert.equal(asked.length, 1); performance.now = clock;
}
// Compiled once. ANGLE builds a program when it links, on a thread of its own, for one colour target and for float attributes; at a first draw that is
// anything else it builds it again, and everything stands still for as long as that takes (clouds 4 s, homes 3.5 s).
{
  const { oneTarget, TwoFromOne } = await import('../../lib/fly/finish/pace/one-target.js'), { MARCH_FRAGMENT, REBUILD_FRAGMENT, TRACE_FRAGMENT } = await import('../../lib/fly/finish/sky/pass-glsl.js'), fs = await import('node:fs'), path = await import('node:path');
  const outputs = (text) => text.match(/\blayout\s*\([^)]*\)\s*out\s+(highp\s+)?\w*vec4\b/g).length;
  for (const text of [MARCH_FRAGMENT, TRACE_FRAGMENT, oneTarget(REBUILD_FRAGMENT)]) { assert.equal(outputs(text), 1, 'the clouds have one output'); assert.equal(text.split('void main(){').length, 2); }
  assert.throws(() => oneTarget('void main(){}')); assert.equal(new TwoFromOne('t').packed.textures.length, 1);
  const bad = [], walk = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p); else if (/\.jsx?$/.test(p)) fs.readFileSync(p, 'utf8').split('\n').forEach((line, i) => { for (const m of line.matchAll(/setAttribute\([^;]*?new (?:Instanced)?BufferAttribute\(new (?:Uint8|Int8|Uint16|Int16)Array\(.*?\), ?\d(, ?(?:true|false))?\)/g)) if (m[1]?.includes('true') !== true) bad.push(`${p}:${i + 1}`); }); } };
  walk('lib/fly/finish'); walk('components/fly/finish');
  for (const m of fs.readFileSync('lib/fly/finish/city/kit-layer.js', 'utf8').matchAll(/add\('(\w+)', new (?:Uint8|Int8|Uint16|Int16)Array\([^,]*\), \d(, true)?\)/g)) if (!m[2]) bad.push(`the city's kit: ${m[1]}`);
  for (const m of fs.readFileSync('lib/fly/toy-world/sat-building-engine.js', 'utf8').matchAll(/new BufferAttribute\(bld\.(style|city), \d(, [^)]*)?\)/g)) if (!/true|!!bld\.city/.test(m[2] ?? '')) bad.push(`buildings: ${m[1]}`);
  const { withoutColour } = await import('../../lib/fly/finish/pace/no-colour.js'), { ShaderLib } = await import('three'), caster = `#define SHADER_TYPE MeshDepthMaterial\n${ShaderLib.depth.fragmentShader}`;
  assert.ok(ShaderLib.depth.fragmentShader.includes('gl_FragColor')); assert.ok(!withoutColour(caster).includes('gl_FragColor'), 'what casts shadows writes no colour'); assert.equal(withoutColour(ShaderLib.depth.fragmentShader), ShaderLib.depth.fragmentShader, 'and nobody else loses his');
  assert.deepEqual(bad, [], 'bytes and shorts that a shader reads as floats are normalised, or they are floats');
}
// Time goes from refresh to refresh: the moment at which a frame's first callback runs does not reach the world.
{
  const { installFrameClock } = await import('../../lib/fly/finish/pace/frame-clock.js'); let real = 0, screen = 0;
  const clock = { elapsedTime: 0, at: 0, getDelta() { const d = real - this.at; this.at = real; this.elapsedTime += d; return d; } }; installFrameClock(clock, () => screen);
  const frame = (refreshes, late) => { screen += (refreshes * 1000) / 120; real = screen / 1000 + late; return clock.getDelta(); }; frame(2, 0.001);
  for (const late of [0.004, 0.0001, 0.003, 0]) assert.ok(Math.abs(frame(2, late) - 2 / 120) < 1e-9, 'two refreshes are two refreshes'); assert.ok(Math.abs(frame(3, 0.002) - 3 / 120) < 1e-9, 'three are three');
  assert.ok(Math.abs(clock.elapsedTime - real) < 0.005, 'and the two times stay together');
  real += 0.001; assert.ok(Math.abs(clock.getDelta() - 0.001) < 1e-9, 'a second frame in one refresh'); real += 20; screen += 8; assert.ok(clock.getDelta() > 19, 'and a page that was away');
}
// Plain http has six lines for the page and its workers: the routes that wait for a far source share four of them, whoever asks, and the height survey never queues behind the land cover.
{
  const held = new Map(), locks = { request: (name, task) => { const run = (held.get(name) ?? Promise.resolve()).then(task); held.set(name, run.catch(() => {})); return run; } };
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { locks } }); globalThis.origin = 'http://localhost:3600';
  const page = await import('../../lib/fly/slow-lane.js'), worker = await import('../../lib/fly/slow-lane.js?worker'); let open = 0, most = 0;
  const call = (i) => async () => { most = Math.max(most, ++open); await new Promise((go) => { setTimeout(go, 3); }); open--; if (i === 5) throw new Error('no answer'); return i; };
  const ask = () => Promise.allSettled(Array.from({ length: 24 }, (_, i) => (i % 2 ? page : worker).slowLane(call(i)))), said = await ask();
  assert.ok(most > 1 && most <= page.SLOW_LINES.cover && page.SLOW_LINES.cover + page.SLOW_LINES.height < 6, `${most} at once`); assert.deepEqual([said[5].status, said[23].value], ['rejected', 23], 'a failure is told and frees its line');
  const came = [], slow = (name, ms) => () => new Promise((go) => { setTimeout(() => { came.push(name); go(); }, ms); });
  await Promise.all([...Array.from({ length: 4 }, () => page.slowLane(slow('cover', 60))), worker.slowLane(slow('height', 3), 'height')]); assert.equal(came[0], 'height', 'the height survey waited for the land cover');
  most = 0; globalThis.origin = 'https://example.org'; await ask(); assert.equal(most, 24, 'over https nobody waits');
}
// The houses of a city wait for the height survey once, not tile after tile: its source is an ocean away, and when it does not answer the look's own height counts for a minute.
{
  process.env.NEXT_PUBLIC_FLY_ALL_LOOKS = '1'; // the looks that grow houses wait for somebody to look at them
  const real = [setTimeout, fetch, performance.now], { completeTile } = await import('../../lib/fly/finish/city/blocks/complete.js'), { factsOf, placeOf } = await import('../../lib/fly/finish/atlas/index.js'), { CITY_LOOK } = await import('../../lib/fly/finish/atlas/city-look.js');
  const [lat, lon] = [[30.05, 31.24], [19.07, 72.87], [23.8, 90.4], [31.2, 121.5]].find(([a, b]) => factsOf(CITY_LOOK, placeOf(a, b, 1))?.grow), n = 2 ** 14;
  const x = Math.floor(((lon + 180) / 360) * n) & ~7, y = Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n) & ~7; let asked = 0, now = 0; const due = []; globalThis.origin = 'https://example.org';
  // A clock that goes on only when everybody waits: a busy machine must not count.
  globalThis.setTimeout = (f, ms) => { due.push({ at: now + ms, f }); due.sort((a, b) => a.at - b.at); return due.length; }; performance.now = () => now;
  globalThis.fetch = (_, { signal }) => { asked++; return new Promise((_, no) => { signal.addEventListener('abort', () => no(new Error('aborted'))); }); };
  const took = async (work) => { const t = now; let done = false; work().finally(() => { done = true; }); while (!done) { for (let i = 0; i < 5; i++) await new Promise((go) => { setImmediate(go); }); if (!done && due.length) { const e = due.shift(); now = Math.max(now, e.at); e.f(); } } return (now - t) / 1000; };
  const tile = (i) => completeTile({ layers: {} }, 14, x + i, y), first = await took(() => Promise.all([0, 1, 2].map(tile))), later = await took(async () => { for (const i of [3, 4, 5]) await tile(i); });
  [globalThis.setTimeout, globalThis.fetch, performance.now] = real; assert.equal(first, 6, 'the first wave waits for the survey'); assert.deepEqual([later, asked], [0, 1], `three tiles more waited ${later} s and asked ${asked - 1} times`);
}
// New ground lands one family a picture, at once behind the curtain, and nobody is forgotten.
{
  const { Landing } = await import('../../lib/fly/finish/pace/landing.js'), l = new Landing(), went = [], come = (k) => { const t = l.turn(); if (t) t.then(() => went.push(k)); else went.push(k); }, calm = () => new Promise((r) => setTimeout(r));
  come(0); assert.deepEqual(went, [0], 'before the first picture nobody waits'); l.frame(false); for (let k = 1; k <= 3; k++) come(k); await calm(); assert.deepEqual(went, [0]);
  l.frame(false); await calm(); assert.deepEqual(went, [0, 1]); l.frame(false); await calm(); assert.deepEqual(went, [0, 1, 2]); l.frame(true); await calm(); assert.deepEqual(went, [0, 1, 2, 3], 'the curtain lets all in'); come(4); assert.deepEqual(went.at(-1), 4);
  l.frame(false); for (let k = 5; k < 25; k++) come(k); for (let n = 0; n < 16; n++) { l.frame(false); await calm(); } assert.equal(went.length, 25, 'a long line moves two at a time'); come(25); l.dispose(); await calm(); assert.equal(went.at(-1), 25);
}
console.log('PASS  loading: the registry, files that come, slow routes that leave lines free, the ground and its twin, programs that are compiled once, time from refresh to refresh');
process.exit(0);
