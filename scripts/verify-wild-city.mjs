// WILD EARTH (CITY) gate. No network. Two parts:
//   1. flag off keeps the previous programs; flag on adds only the marked chunks;
//   2. the shipped GLSL itself, run in a software WebGL2 page on made-up places.
//   node scripts/verify-wild-city.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { register } from 'node:module';
import { fileURLToPath } from 'node:url';

register('./_node-resolve.mjs', import.meta.url);
register('./_alias-loader.mjs', import.meta.url);

// Child mode: each arm is its own process, because the flag is fixed when the modules load.
if (process.argv[2] === '--arm') {
  const arm = process.argv[3], touch = arm === 'touch';
  if (touch) Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'iPhone', maxTouchPoints: 5, platform: 'iPhone' } });
  // The walls of the game before the finish-line pass; the new ones are held by finish/verify-city.mjs.
  globalThis.window = { location: { search: '', href: 'http://localhost/' }, addEventListener() {}, matchMedia: () => ({ matches: touch }), __flyFinishCityOverride: { enabled: false },
    __flyWildCityOverride: { enabled: arm === 'on' || touch }, ...(arm === 'blocks' ? { __flyNeighborhoodsOverride: { enabled: true } } : null), __flyWorldPassTierOverride: { preset: 'ultra', mobile: false } };
  const { ShaderLib, UniformsUtils } = await import('three');
  const { useFlyStore } = await import('../stores/fly-store.js');
  useFlyStore.setState({ mapStyle: 'satellite', visuals: 'enhanced', qualityTier: 'high', qualityPreset: 'ultra' });
  const { createSatelliteArchitectureMaterial } = await import('../lib/fly/satellite-architecture-material.js');
  const { createStandInMaterial, createStandInUniforms } = await import('../lib/fly/sat-stand-in-material.js');
  const { buildR25TerrainTwin } = await import('../lib/fly/r25-ground.js');
  const { worldPassConfig } = await import('../lib/fly/world-pass.js');
  const { WILD_CITY_ON } = await import('../lib/fly/wild-earth.js');
  const { EARTH_APPEARANCE_LAYOUT } = await import('../lib/fly/earth-surface-material.js');
  const city = await import('../lib/fly/wild/city.js');
  const uniforms = createStandInUniforms({ ...worldPassConfig('reach'), distantCity: true });
  const mats = { near: createSatelliteArchitectureMaterial({}), far: createSatelliteArchitectureMaterial({ distant: true }),
    standin: createStandInMaterial({ uniforms, footprintK: 0.9, distantCity: true }), ground: buildR25TerrainTwin() };
  const out = { on: WILD_CITY_ON, layout: EARTH_APPEARANCE_LAYOUT, chunks: city.wildCityChunks(), programs: {} };
  for (const [name, m] of Object.entries(mats)) {
    const s = { ...ShaderLib.standard, uniforms: UniformsUtils.clone(ShaderLib.standard.uniforms), defines: {} };
    m.onBeforeCompile(s, { capabilities: { isWebGL2: true }, properties: { get: () => null } });
    out.programs[name] = { vs: s.vertexShader, fs: s.fragmentShader, key: m.customProgramCacheKey(), uniforms: Object.keys(s.uniforms) };
  }
  const step = [];
  for (const [t, name] of [[0, 'ultra'], [100, 'ultra'], [200, 'medium'], [300, 'medium'], [3000, 'medium'], [6000, 'medium'], [9000, 'medium']]) {
    for (let i = 0; i < (t >= 3000 ? 60 : 1); i++) city.updateWildCity({ name }, t + i * 50);
    step.push(city.WILD_CITY_UNIFORMS.uWildCity.value);
  }
  city.stopWildCity(); const gone = city.WILD_CITY_UNIFORMS.uWildCity.value; city.updateWildCity({ name: 'ultra' }, 13000);
  out.back = [gone, city.WILD_CITY_UNIFORMS.uWildCity.value];
  out.step = step;
  // The city look reads the building height survey. Without Horizon Fill it has to credit it by itself.
  window.__flyHorizonFillOverride = { enabled: false };
  const { attributionsFor } = await import('../lib/fly/tile-sources.js');
  out.credits = attributionsFor('satellite', null).filter((a) => a.label.includes('GHS-BUILT-H')).length;
  // Leave only when all of it is written: on Linux a pipe takes 64 kB at a time, and an early exit cut the answer off.
  process.stdout.write('@@' + JSON.stringify(out) + '\n', () => process.exit(0));
  await new Promise(() => {});
}

let passed = 0;
const pass = (name) => { passed++; console.log('PASS ' + name); };
const run = (name) => {
  const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--arm', name], { encoding: 'utf8', maxBuffer: 1 << 27, env: { ...process.env, NODE_NO_WARNINGS: '1' } });
  const line = r.stdout.split('\n').find((l) => l.startsWith('@@'));
  assert.ok(line, `arm ${name}: ${r.stderr.slice(-900)}`);
  return JSON.parse(line.slice(2));
};
const off = run('off'), on = run('on'), touch = run('touch'), blocks = run('blocks');

for (const arm of [off, touch]) {
  assert.equal(arm.on, false);
  assert.equal(arm.layout.height, 1536, 'the surface atlas keeps its size');
  for (const [name, p] of Object.entries(arm.programs)) {
    assert.doesNotMatch(p.vs + p.fs, /uWildCity|wcMass|uWc[A-Z]/, `${name}: no city text`);
    assert.doesNotMatch(p.key, /wild-city|neighborhoods/, `${name}: no city key`);
    assert.ok(!p.uniforms.some((u) => /WildCity|^uWc/.test(u)), `${name}: no city uniform`);
  }
}
pass('flag off, and touch devices: no text, key, uniform or atlas change');

for (const arm of [off, on]) for (const name of ['near', 'far', 'standin']) assert.match(arm.programs[name].fs, /outgoingLight=hdrSafe\(outgoingLight\);[\s\S]{0,4000}#include <opaque_fragment>/, `${name}: an invalid pixel would black out the water's reflection of the city`);
pass('no building writes an invalid pixel into the city reflection, flag on or off');

const samplers = (t) => [...t.matchAll(/^\s*uniform (?:highp )?(sampler\w+) (\w+)/gm)].map((m) => m[2]).sort();
const bare = (t) => t.replace(/\/\*wc:\w+\*\/[\s\S]*?\/\*wc:end\*\/\n?/g, '').replace('#define WC_FAR\n', '').replace(/\s+/g, ' ');
for (const [name, p] of Object.entries(on.programs)) {
  assert.match(p.key, /\|wild-city-1/, `${name}: its own key`);
  assert.deepEqual(samplers(p.fs), samplers(off.programs[name].fs), `${name}: no new fragment sampler (the Ultra ground binds 16)`);
}
// WILD_CITY brings NEIGHBORHOODS with it, so that flag alone is the other side of the comparison.
assert.ok(on.programs.near.fs.includes('float bayDirectionalShadow('), 'near: roof shadows compared on the roof plane');
for (const name of ['far', 'standin']) {
  const now = bare(on.programs[name].fs).replace(' * (1. - uWildCity)', '');
  assert.ok(now.replace(/ /g, '') === bare(blocks.programs[name].fs).replace(/ /g, ''), `${name}: something outside the marked chunks changed`);
}
assert.equal((on.programs.ground.fs.match(/\/\*wc:ground\*\//g) || []).length, 1);
assert.ok(on.programs.standin.fs.includes('facadeDay * uWorldLight.x * (1. - uWildCity)'), 'the old skyline lift steps aside');
pass('flag on: the marked chunks, a new key, no new fragment sampler');

assert.equal(on.step[0], 1);
assert.ok(on.step[2] < 1 && on.step[2] > 0.5 && on.step[3] < on.step[2], 'a quality step eases');
assert.ok(on.step.at(-1) === 0, 'and reaches the previous look');
pass('a step to Medium eases the look out');
assert.deepEqual(on.back, [0, 1]);
pass('a switch to Classic drops it at once, and back brings it whole');

assert.deepEqual([on.credits, off.credits, touch.credits], [1, 0, 0]);
pass('the building height survey is credited while the look reads it, Horizon Fill or not');

// ---- the GLSL, run --------------------------------------------------------
const { chromium } = await import('playwright');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let got;
try {
  const page = await browser.newPage();
  got = await page.evaluate(({ C, L }) => {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('no float target');
    const N = 64, fb = gl.createFramebuffer(), tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, N, 1);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.viewport(0, 0, N, 1);
    // Every height tile holds one ramp to the east: 0 m of building at x = 0, 16 m at x = 1.
    const bytes = new Uint8Array(L.width * L.height * 4);
    for (let slot = 0; slot < 16; slot++) for (let j = 0; j < 130; j++) for (let i = 0; i < 130; i++) {
      const x = (slot % L.columns) * 130 + i, y = L.top + Math.floor(slot / L.columns) * 130 + j, m = 16 * Math.min(1, Math.max(0, (i - .5) / 128));
      bytes[(y * L.width + x) * 4] = Math.round(16 * Math.sqrt(m));
    }
    const atlas = gl.createTexture();
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, atlas);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, L.width, L.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const HEAD = '#version 300 es\nprecision highp float;\nprecision highp int;\nout vec4 outColor;\nuniform vec3 cameraPosition;\nuniform vec4 a[64], b[64], c[64];\n';
    const draw = (body, cases, set) => {
      const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
      const p = gl.createProgram();
      gl.attachShader(p, make(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){gl_Position=vec4(vec2(gl_VertexID%2,gl_VertexID/2)*4.-1.,0.,1.);}'));
      gl.attachShader(p, make(gl.FRAGMENT_SHADER, HEAD + body)); gl.linkProgram(p); gl.useProgram(p);
      const at = (n) => gl.getUniformLocation(p, n);
      gl.uniform1i(at('uEarthAppearance'), 1); gl.uniform4f(at('uWcGrid'), -2000, -2000, 1000, 1); gl.uniform4f(at('uWcSlot'), 3, 1, 0, 0);
      gl.uniform1fv(at('uWcReady[0]'), new Float32Array(16).fill(1)); gl.uniform1f(at('uWildCity'), 1); gl.uniform3f(at('cameraPosition'), 0, 500, 0);
      set?.(at);
      for (const [k, n] of ['a', 'b', 'c'].entries()) { const v = new Float32Array(256); cases.forEach((q, i) => v.set(q[k] ?? [0, 0, 0, 0], i * 4)); gl.uniform4fv(at(n + '[0]'), v); }
      gl.drawArrays(gl.TRIANGLES, 0, 3); const o = new Float32Array(N * 4); gl.readPixels(0, 0, N, 1, gl.RGBA, gl.FLOAT, o);
      if (gl.getError()) throw new Error('gl error');
      return cases.map((_, i) => [...o.subarray(i * 4, i * 4 + 4)]);
    };
    // a = photo rgb + water, b = x, z, wood, open field, c = built class, distance
    const ground = `uniform sampler2D uEarthAppearance;\n${C.groundDecl}\nvoid main(){int i=int(gl_FragCoord.x);vec3 authored=a[i].rgb;float earthWater=a[i].a,earthWood=b[i].z,earthBuilt=c[i].x,cameraM=c[i].y;vec3 earthNatural=vec3(0.,b[i].w,0.);vec2 vEarthFlat=b[i].xy;float mass0=wcMass(vEarthFlat);${C.ground}\noutColor=vec4(authored,mass0);}`;
    const TAN = [.34, .27, .19, 0], dense = [250, 250], bareLand = [1, 250];
    const G = draw(ground, [
      [TAN, [...dense, 0, 0], [0, 2000]], [TAN, [900, 250, 0, 0], [0, 2000]], [TAN, [...bareLand, 0, 0], [0, 2000]],
      [TAN, [900, 250, 0, 1], [0, 2000]], [TAN, [900, 250, 1, 0], [0, 2000]], [[...TAN.slice(0, 3), 1], [900, 250, 0, 0], [0, 2000]],
      [[.10, .20, .06, 0], [900, 250, 0, 0], [0, 2000]], [[.50, .11, .07, 0], [900, 250, 0, 0], [0, 2000]],
      [TAN, [900, 250, 0, 0], [0, 30000]], [TAN, [500, 999.9, 0, 0], [0, 2000]], [TAN, [500, 1000.1, 0, 0], [0, 2000]],
    ]);
    // The same places after the floating origin moved 1 km: grid, eye and point move together, one slot over.
    const moved = draw(ground, [[TAN, [900 - 1000, 250, 0, 0], [0, 2000]]], (at) => { gl.uniform4f(at('uWcGrid'), -3000, -2000, 1000, 1); gl.uniform3f(at('cameraPosition'), -1000, 500, 0); });
    const idle = draw(ground, [[TAN, [900, 250, 0, 0], [0, 2000]]], (at) => gl.uniform1f(at('uWildCity'), 0));
    // a = height above the street, mass, wall, metres a pixel; b = the wall's normal (x, z), brick under a film-blue sky or white under a white one
    const wall = (far, out = 'vec4(reflectedLight.indirectDiffuse.g,reflectedLight.directDiffuse.g,reflectedLight.indirectSpecular.g,wcFoot)') => `${far ? '#define WC_FAR\n' : ''}struct R{vec3 directDiffuse,indirectDiffuse,directSpecular,indirectSpecular;};struct M{vec3 diffuseColor;};uniform mat4 viewMatrix;\n${C.wallDecl.replace(/varying float vWcMass;/, 'float vWcMass;')}\nvoid main(){int i=int(gl_FragCoord.x);vWcMass=a[i].y;float isWall=a[i].z;vec2 vFacadeMetres=vec2(0.,a[i].x),pitch=vec2(1.),width=vec2(a[i].w);vec3 nonPerturbedNormal=vec3(b[i].x,0.,b[i].y);M material=M(mix(vec3(1.),vec3(.35,.12,.08),b[i].z));R reflectedLight=R(vec3(1.),material.diffuseColor*mix(vec3(1.),vec3(.1,.2,.5),b[i].z),vec3(0.),vec3(1.));${C.wallLight}\noutColor=${out};}`;
    const sky = (day) => (at) => { gl.uniform4f(at('uWcTime'), day, 0, 0, 0); for (const n of ['uWcSun', 'uWcDisc']) gl.uniform3f(at(n), .7, .6, .3); gl.uniform3f(at('uWcSunColor'), 1, 1, 1); gl.uniform4f(at('uWcAir'), 0, 0, 0, 5); gl.uniformMatrix4fv(at('viewMatrix'), false, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); };
    const sun = sky(1), lit = [.92, .39, 0, 0], side = [-.39, .92, 0, 0], away = [-.92, -.39, 0, 0], brick = [-.92, -.39, 1, 0];
    const cases = [[[1, 25, 1, .1], lit], [[30, 25, 1, .1], lit], [[90, 25, 1, .1], lit], [[3, .8, 1, .1], lit], [[1, 25, 0, .1], lit], [[1, 25, 1, 90], lit], [[60, 25, 1, 90], lit],
      [[90, 25, 1, .1], side], [[1, 25, 1, .1], away], [[90, 25, 1, .1], away]];
    const shade = 'vec4(reflectedLight.indirectDiffuse,1.)', brickAt = [[[90, 25, 1, .1], brick]];
    return { G, moved, idle, near: draw(wall(false), cases, sun), far: draw(wall(true), cases, sun), none: draw(wall(true), cases, (at) => { sun(at); gl.uniform1f(at('uWildCity'), 0); }),
      brick: draw(wall(false, shade), brickAt, sun)[0], brickNight: draw(wall(false, shade), brickAt, sky(0))[0] };
  }, { C: on.chunks, L: on.layout });
} finally {
  await browser.close();
}
const luma = (c) => .2126 * c[0] + .7152 * c[1] + .0722 * c[2], warm = (c) => c[0] / c[2];
const near = (x, y, e, what) => assert.ok(Math.abs(x - y) <= e, `${what}: ${x} against ${y}`);
const [some, dense, bare0, field, wood, water, lawn, track, distant, seamA, seamB] = got.G, tan = [.34, .27, .19];

near(some[3], 4, .25, 'the field reads the survey'); near(dense[3], 14.4, .5, 'the field reads the survey');
assert.ok(warm(dense) < 1.35 && luma(dense) < .5 * luma(tan), `dense ground is neutral and dark: ${dense}`);
assert.ok(luma(some) > luma(dense) && luma(some) < luma(tan), 'more so where buildings are dense');
for (const [name, c] of Object.entries({ 'empty land': bare0, water })) for (let i = 0; i < 3; i++) near(c[i], tan[i], .012, name);
for (const c of [field, wood]) assert.ok(luma(c) > .9 * luma(tan) && warm(c) > 1.6, 'parks and woods keep the photograph');
assert.ok(lawn[1] > .85 * .20 && track[0] > .85 * .50, `grass and a running track keep their colour: ${lawn} ${track}`);
assert.ok(warm(distant) < 1.35 && luma(distant) > 1.4 * luma(dense), 'past the last drawn roofs: city grey, not desert, and not black');
pass('ground: streets go to asphalt with density, and open land stays');
near(seamA[1], seamB[1], .004, 'across two height tiles');
for (let i = 0; i < 3; i++) { near(got.moved[0][i], dense[i], 1e-4, 'after an origin move'); near(got.idle[0][i], tan[i], 1e-6, 'weight 0'); }
pass('ground: no seam between height tiles, none after an origin move, nothing at weight 0');

const [foot, mid, top, home, roof, tinyA, tinyB, side, awayFoot, awayTop] = got.near;
assert.ok(foot[0] < .62 * top[0] && foot[0] < mid[0] && mid[0] < top[0], `a canyon darkens toward the street: ${foot[0]} ${mid[0]} ${top[0]}`);
assert.ok(home[0] > .9 * top[0], 'a suburban wall does not');
assert.ok(roof[0] > 1 && roof[0] < 1.3, `roofs keep their sky: ${roof[0]}`);
near(tinyA[0], tinyB[0], 1e-4, 'a wall under a few pixels takes one value (no crawl)');
assert.ok(got.far[0][1] < .4 * got.far[2][1] && got.near[0][1] > .8, 'only walls without a shadow map take the street shadow');
for (const r of got.none) for (let i = 0; i < 3; i++) near(r[i], 1, 1e-6, 'weight 0');
pass('walls: darker toward the street by the height of the roofs around, filtered, and nothing at weight 0');
assert.ok(awayTop[0] > 1.5 * side[0], `a wall turned from the sun looks at the lit ones: ${awayTop[0]} against ${side[0]}`);
assert.ok(awayFoot[0] < .7 * awayTop[0], `and its lowest floors stay in the shade: ${awayFoot[0]}`);
assert.ok(got.brick[0] > 1.7 * got.brick[2], `brick in the shade under a blue sky is still brick: ${got.brick}`);
near(got.brickNight[0] / got.brickNight[2], (.35 * .1) / (.08 * .5), .01, 'by night the light keeps its own hue');
pass('shade: pigment survives it, and the light comes off the sunlit side of the street');
console.log(`verify-wild-city: ${passed} PASS`);
