#!/usr/bin/env node
/**
 * gate-world-thrift — CITY_THRIFT + SKY_DEPTH (role WORLD).
 * Hermetic: reads source text and evaluates the pure helpers / text patches it
 * extracts (no bundler, no DOM, no GPU, no network). Exits 1 on any failure.
 *   node scripts/gate-world-thrift.cjs
 */
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8').replace(/\r\n/g, '\n');
let failed = 0;
const check = (ok, msg) => {
  if (ok) console.log(`  ok   ${msg}`);
  else {
    failed++;
    console.log(`  FAIL ${msg}`);
  }
};
const count = (s, needle) => s.split(needle).length - 1;

/** `export function name(...) {...}` up to its closing column-0 brace. */
function extract(src, name) {
  const at = src.indexOf(`export function ${name}(`);
  const at2 = at < 0 ? src.indexOf(`function ${name}(`) : at;
  if (at2 < 0) return null;
  const end = src.indexOf('\n}', at2);
  return end < 0 ? null : src.slice(at2, end + 2).replace(/^export /, '');
}
/** The body of a template literal `const NAME = ... \`...\`;` (no ${} inside). */
function literal(src, head) {
  const at = src.indexOf(head);
  if (at < 0) return null;
  const s = src.indexOf('`', at) + 1;
  const e = src.indexOf('`', s);
  return s > 0 && e > s ? src.slice(s, e) : null;
}

const constants = read('lib/fly/fly-constants.js');
const thrift = read('lib/fly/city-thrift.js');
const depth = read('lib/fly/sky-depth.js');
const adr = read('lib/fly/architecture-draw-range.js');
const sat = read('lib/fly/toy-world/sat-building-engine.js');
const sky = read('lib/fly/cinema-sky.js');
const frame = read('lib/fly/cinema-frame.js');
const clouds = read('lib/fly/living-clouds.js');
const glow = read('lib/fly/glow-points.js');

console.log('flags');
for (const f of ['CITY_THRIFT', 'SKY_DEPTH']) {
  const m = constants.match(new RegExp(`export const ${f} = \\{\\s*enabled: (\\w+),`));
  check(m && m[1] === 'true', `${f} is enabled by default`);
}
check(/pinned\(CITY_THRIFT, '__flyCityThriftOverride'\)/.test(thrift) && /export function cityThriftOn\(/.test(thrift), 'city-thrift.js reads the flag via pinned()');
check(/pinned\(SKY_DEPTH, '__flySkyDepthOverride'\)/.test(depth) && /export const SKY_DEPTH_TEXT_ON = skyDepthOn\(\);/.test(depth), 'sky-depth.js reads the flag via pinned(), text gate at load');

console.log('CITY_THRIFT (near-city shadow submission)');
check(/import \{ cityThriftOn \} from '\.\/city-thrift\.js';/.test(adr), 'architecture-draw-range imports cityThriftOn');
check(/const thrift = cityThriftOn\(\);/.test(adr) && /regions\?\.length&&thrift&&!shadowUnionInView\(shadowCamera,regions\)\)\{[\s\S]{0,400}?geometry\.setDrawRange\(0,0\);\s*\}else if\(renderer&&shadowCamera&&regions\?\.length\)\{/.test(adr),
  'thrift branch is a guarded prefix; the original region walk is the else-if (flag off: same path)');
check(count(adr, 'drawRegions(renderer,null,shadowCamera,material,regions,false)') === 1, 'shadow region walk unchanged');
check(count(adr, 'drawRegions(renderer,scene,camera,material,regions,true)') === 1, 'colour pass untouched (coverage/roofs)');
check(!/cityThriftOn/.test(adr.slice(adr.indexOf('mesh.onBeforeRender'))), 'colour pass never reads CITY_THRIFT');
for (const n of ['partitionArchitectureIndex', 'padArchitectureRegionHeights', 'refreshArchitectureRegionHeights', 'guardArchitectureIndex', 'setArchitectureLite', 'architectureLiteOn', 'setArchitectureMergeColor', 'architectureMergeColorOn', 'installArchitectureShadowRange'])
  check(new RegExp(`export function ${n}\\(`).test(adr), `architecture-draw-range exports ${n}`);
for (const n of ['function getFacadeAtlas(night)', 'function contactHeapify(h, n, d)', 'function contactHeapPush(h, n, d)', 'function contactHeapPop(h, n, d)', 'class SatBuildingEngine', '  setShadows(v) {'])
  check(sat.includes(n), `sat-building-engine keeps ${n.trim()}`);

console.log('worker interfaces');
const workerDir = path.join(root, 'lib/fly/toy-world/worker');
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const workers = fs.existsSync(workerDir) ? walk(workerDir).filter((f) => /\.(m?js)$/.test(f)) : [];
check(workers.length > 0, `found ${workers.length} worker modules`);
const leaks = workers.filter((f) => /city-thrift|sky-depth|CITY_THRIFT|SKY_DEPTH/.test(fs.readFileSync(f, 'utf8')));
check(leaks.length === 0, `no worker reads CITY_THRIFT/SKY_DEPTH (message shapes untouched)${leaks.length ? ': ' + leaks.join(', ') : ''}`);

console.log('SKY_DEPTH gated by lookTierAllowed');
check(/import \{ SKY_DEPTH_TEXT_ON \} from '\.\/sky-depth\.js';/.test(sky), 'cinema-sky imports the load-time text gate');
check(/const skyDepthText = SKY_DEPTH_TEXT_ON \? skyDepthWrap\(skyDepthBase\) : null;/.test(sky), 'sky wrapper text only when the flag is on');
check(/export const CINEMA_GLSL = skyDepthText \?\? \(physOn \? physSkyText : twilightOn \? twilightSky : LEGACY_SKY_GLSL\);/.test(sky), 'CINEMA_GLSL falls back to the previous selection');
check(/if\(SKY_DEPTH_SKY_ACTIVE\)CINEMA_UNIFORMS\.uSkyDepth=/.test(frame), 'uSkyDepth holder only when the text is live');
check(/allowed=lookTierAllowed\(cinemaProfile\(state\?\.qualityTier\)\)/.test(frame) && /if\(SKY_DEPTH_SKY_ACTIVE\)updateSkyDepth\(state,dt\);/.test(frame), 'cinema-frame: horizon/glow weight = lookTierAllowed(profile), flag-guarded');
check(/const SKY_DEPTH_CLOUD_ON = LIGHT_ON && SKY_DEPTH_TEXT_ON;/.test(clouds), 'living-clouds text gate');
check(/easeSkyDepth\(skyDepthCloudW, !!profile && lookTierAllowed\(profile\)/.test(clouds) && /if \(SKY_DEPTH_CLOUD_ON && u\.uSkyDepthCloud\)/.test(clouds), 'living-clouds: cloud-base weight = lookTierAllowed(profile), flag-guarded');
check(/SKY_DEPTH_CLOUD_ON \? swap\(lightToB, SKY_DEPTH_BASE_FROM, SKY_DEPTH_BASE_TO, name\) : lightToB/.test(clouds), 'cloud-base patch only with the flag on');
check(/if \(SKY_DEPTH_CLOUD_ON\) LIVING_CLOUD_UNIFORMS\.uSkyDepthCloud/.test(clouds), 'uSkyDepthCloud holder only with the flag on');
check(/const GLOW_DEPTH_VERT = SKY_DEPTH_TEXT_ON \? glowDepthVert\(VERT\) : null;/.test(glow) && /vertexShader: GLOW_DEPTH_VERT \?\? VERT,/.test(glow) && /if \(GLOW_DEPTH_ACTIVE\) Object\.assign/.test(glow), 'glow-points: footprint text + uniforms only with the flag on');

console.log('text patches resolve (flag-on programs would compile the same anchors)');
const legacy = literal(sky, 'const LEGACY_SKY_GLSL=');
// Its body holds GLSL with column-0 braces: cut at the template's own close.
const wrapAt = sky.indexOf('function skyDepthWrap(');
const wrapSrc = wrapAt < 0 ? '' : sky.slice(wrapAt, sky.indexOf('\n`;\n}', wrapAt) + 5);
try {
  const wrap = new Function('SKY_DEPTH_FROM', `${wrapSrc}\nreturn skyDepthWrap;`)('vec3 cinemaSky(vec3 ray){');
  const w = wrap(legacy);
  check(w && count(w, 'vec3 cinemaSky(vec3 ray){') === 1 && count(w, 'vec3 cinemaSkyBase(vec3 ray){') === 1 && w.indexOf('cinemaSkyBase(vec3') < w.indexOf('vec3 cinemaSky(vec3'), 'sky wrapper: one base, one wrapper, base first');
  check(w && /if\(uSkyDepth\.x<=0\.\)return sky;/.test(w), 'sky wrapper is the identity at weight 0');
} catch (e) {
  check(false, `sky wrapper evaluates (${e.message})`);
}
const vert = literal(glow, 'const VERT = /* glsl */');
const from = literal(glow, 'const GLOW_DEPTH_FROM =');
const to = literal(glow, 'const GLOW_DEPTH_TO =');
check(vert && from && count(vert, from) === 1, 'glow footprint anchor matches once');
check(to && /uGlowDepthW/.test(to) && vert && vert.includes('uniform float uPullM;\n'), 'glow uniform anchor present');
for (const [name, a] of [['LIGHT_TO_B', literal(clouds, 'const LIGHT_TO_B =')], ['LOOK_LIGHT_TO_B', literal(clouds, 'const LOOK_LIGHT_TO_B =')]])
  check(a && count(a, 'smoothstep(.02,.92,h));\n') === 1 && /\bmu\b/.test(literal(clouds, 'const LIGHT_FROM_B =') || ''), `cloud-base anchor once in ${name} (mu in scope)`);

console.log('pure helpers');
try {
  const ease = new Function(`${extract(depth, 'easeSkyDepth')}\nreturn easeSkyDepth;`)();
  const dpr = new Function(`${extract(depth, 'glowDprK')}\nreturn glowDprK;`)();
  const cfg = { easeSec: 0.8, glowDprRef: 2, glowMinK: 0.6 };
  check(ease(undefined, true, 0.016, cfg) === 1 && ease(undefined, false, 0.016, cfg) === 0, 'ease: first frame lands on the target');
  const a = ease(0, true, 0.016, cfg);
  check(a > 0 && a < 0.05, `ease: one frame is a small step (${a.toFixed(4)})`);
  let x = 1;
  for (let i = 0; i < 600; i++) x = ease(x, false, 0.016, cfg);
  check(x === 0, 'ease: settles exactly at 0 (identity off tier)');
  check(dpr(2, cfg) === 1 && dpr(3, cfg) === 1 && dpr(1, cfg) === 0.6 && dpr(1.5, cfg) === 0.75 && dpr(undefined, cfg) === 1, 'glowDprK: clamps to [glowMinK, 1]');
  // The glow footprint maths at weight 0 equals the authored maths.
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  let same = true, flux = true;
  for (const natural of [0.01, 0.3, 1, 2.2, 5, 80]) {
    const minPx = 2.2, maxPx = 64, p = 1;
    const shownA = clamp(natural, minPx, maxPx), energyA = Math.pow(clamp(natural / shownA, 0, 1), p);
    for (const W of [0, 1]) {
      const far = 0.8 + (1 - 0.8) * ss(0.05, 0.5, natural / minPx);
      const gMin = minPx * (1 + (0.6 * far - 1) * W);
      const shown = clamp(natural, Math.min(gMin, maxPx), maxPx);
      let energy = Math.pow(clamp(natural / shownA, 0, 1), p);
      if (shown < shownA) energy *= Math.min(2, (shownA * shownA) / (shown * shown));
      if (W === 0 && (shown !== shownA || energy !== energyA)) same = false;
      if (W === 1 && (shown > shownA || shown * shown * energy > shownA * shownA * energyA * 1.0001)) flux = false;
    }
  }
  check(same, 'glow footprint: weight 0 is the authored footprint/energy exactly');
  check(flux, 'glow footprint: weight 1 never grows a disc or its flux');
} catch (e) {
  check(false, `pure helpers evaluate (${e.message})`);
}

console.log(failed ? `\ngate-world-thrift: ${failed} FAILED` : '\ngate-world-thrift: all passed');
process.exit(failed ? 1 : 0);
