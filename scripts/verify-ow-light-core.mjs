/**
 * ONE WORLD LIGHT: node gate for the law, the exposure and the core's shader
 * edit (lib/fly/light/{law,exposure,core-glsl}.js). No browser.
 *
 *   node scripts/verify-ow-light-core.mjs
 *
 * The law is evaluated on the app's own physical atmosphere (physSkyCpu), so
 * these are the numbers the game would light with, not a copy of them.
 */
import { register } from 'node:module';
register('./_node-resolve.mjs', import.meta.url);

const { physSkyCpu, PHYS_SKY_ACTIVE } = await import('../lib/fly/atmosphere/runtime.js');
const { createLawSampler, evaluateLight, newLightOut, lum } = await import('../lib/fly/light/law.js');
const { exposureTargetStops, stepExposureStops, bloomThresholdPre, meterIlluminance } = await import('../lib/fly/light/exposure.js');
const { LIGHT_CONFIG } = await import('../lib/fly/light/config.js');
const { patchLightCore, CORE_MARKER, CORE_MISSES } = await import('../lib/fly/light/core-glsl.js');
const { ShaderLib } = await import('three');

let failed = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
  if (!ok) failed++;
}
const f3 = (a) => a.map((x) => x.toExponential(2)).join(',');

// ---- the law -------------------------------------------------------------
const sample = createLawSampler(physSkyCpu());
const NIGHT_H = [0.016, 0.029, 0.055], NIGHT_Z = [0.002, 0.0045, 0.014];
const clear = (el) => ({ nightW: el < -2 ? 1 : el < 4 ? (4 - el) / 6 : 0, veilW: 0, nightH: NIGHT_H, nightZ: NIGHT_Z, veilH: [0.34, 0.39, 0.46], veilZ: [0.13, 0.18, 0.25] });
const dir = (el) => [0, Math.sin((el * Math.PI) / 180), Math.cos((el * Math.PI) / 180)];
const run = (el, extra = {}) =>
  evaluateLight(
    { sample, illum: PHYS_SKY_ACTIVE.sunIlluminance, sunDir: dir(el), moonDir: dir(-el), moonK: el < -4 ? 1 : 0, overcast: 0, fog: 0, groundKm: 0.3, sky: clear(el), ...extra },
    newLightOut()
  );
const ELS = [-12, -4, 0, 5, 15, 40, 70];
const rows = ELS.map((el) => ({ el, o: run(el) }));
for (const { el, o } of rows) console.log(`      el ${String(el).padStart(3)}  sunE ${f3(o.sunE)}  skyE ${f3(o.skyE)}  moonE ${f3(o.moonE)}  sceneE ${o.sceneE.toExponential(2)}  stops ${exposureTargetStops(o.sceneE).toFixed(2)}`);

check('1 the sun is gone below the horizon', rows.filter((r) => r.el <= -4).every((r) => lum(r.o.sunE) === 0));
check('2 the sun strengthens with elevation', rows.every((r, i) => i === 0 || lum(r.o.sunE) >= lum(rows[i - 1].o.sunE) - 1e-9));
const low = run(5).sunE, high = run(70).sunE;
check('3 a low sun is warm, a high sun near white', low[0] / low[2] > 3 && high[0] / high[2] < 1.4, `r/b at 5 deg ${(low[0] / low[2]).toFixed(2)}, at 70 deg ${(high[0] / high[2]).toFixed(2)}`);
check('4 the sky always lights (night floor, airglow)', rows.every((r) => Math.min(...r.o.skyE) > 0));
check('5 a clear noon sky is blue-heavy', run(40).skyE[2] > run(40).skyE[0]);
const noon = run(40);
const ratio = lum(noon.sunE) * Math.sin((40 * Math.PI) / 180) / lum(noon.skyE);
check('6 noon direct : sky on the ground is a clear day\'s (4..20)', ratio > 4 && ratio < 20, ratio.toFixed(2));
// Monotonic checks without the moon (a moonlit night is rightly brighter than a moonless twilight).
const dark = ELS.map((el) => ({ el, o: run(el, { moonK: 0 }) }));
check('7 scene illuminance rises with the sun', dark.every((r, i) => i === 0 || r.o.sceneE >= dark[i - 1].o.sceneE - 1e-9));
const oc = run(40, { overcast: 1, sky: { ...clear(40), veilW: 0.85 } });
check('8 overcast removes most of the direct sun and brightens the sky', lum(oc.sunE) < 0.15 * lum(noon.sunE) && lum(oc.skyE) > lum(noon.skyE), `${lum(oc.sunE).toFixed(3)} sun, ${lum(oc.skyE).toFixed(3)} sky`);
check('9 bounce = ground reflectance x what lands', Math.abs(noon.bounceE[1] - LIGHT_CONFIG.law.bounceAlbedo[1] * (noon.sunE[1] * Math.sin((40 * Math.PI) / 180) + noon.skyE[1])) < 1e-9);

// ---- exposure --------------------------------------------------------------
const stops = dark.map((r) => exposureTargetStops(r.o.sceneE));
const ex = LIGHT_CONFIG.exposure;
check('10 exposure opens as the scene darkens, within its clamp', stops.every((s, i) => i === 0 || s <= stops[i - 1] + 1e-9) && stops.every((s) => s >= ex.baseStops + ex.minStops - 1e-9 && s <= ex.baseStops + ex.maxStops + 1e-9), stops.map((s) => s.toFixed(2)).join(' '));
check('11 night stays darker than day after exposure', run(-12).sceneE * 2 ** exposureTargetStops(run(-12).sceneE) < 0.5 * noon.sceneE * 2 ** exposureTargetStops(noon.sceneE));
// A step smaller than snapStops is damped; a bigger one (a warp, a time pin) is taken at once.
const small = 0.9 * ex.snapStops;
let s = 0;
for (let i = 0; i < 60; i++) s = stepExposureStops(s, small, 1 / 60);
check('12 damping approaches the target without overshoot', s > 0.4 * small && s < small, `${s.toFixed(3)} of ${small.toFixed(3)}`);
check('12b a jump past snapStops is taken at once', stepExposureStops(0, 1.1 * ex.snapStops, 1 / 60) === 1.1 * ex.snapStops);
check('13 a big jump snaps', stepExposureStops(0, 2, 1 / 60) === 2);
check('14 bloom threshold is divided by exposure', Math.abs(bloomThresholdPre(2) - ex.bloomThreshold / 2) < 1e-12);

// ---- the shader edit, against three's own text -----------------------------
for (const lib of ['physical', 'standard', 'lambert', 'phong']) {
  const sh = { vertexShader: ShaderLib[lib].vertexShader, fragmentShader: ShaderLib[lib].fragmentShader, uniforms: {} };
  const ok = patchLightCore(sh, 'built', lib);
  const f = sh.fragmentShader;
  check(`15 ${lib}: patched`, ok && f.includes(CORE_MARKER) && !f.includes('#include <lights_fragment_begin>') && f.includes('#include <lights_fragment_maps>') && f.includes('#include <lights_fragment_end>'), CORE_MISSES[lib] ?? '');
  check(`16 ${lib}: varying in both stages`, sh.vertexShader.includes('vLcWorld = ( modelMatrix * lcW ).xyz;') && f.includes('varying vec3 vLcWorld;'));
}
{
  const sh = { vertexShader: ShaderLib.physical.vertexShader, fragmentShader: ShaderLib.physical.fragmentShader.replace('#include <lights_fragment_begin>', 'float lcSkyVis = 0.5;\n#include <lights_fragment_begin>'), uniforms: {} };
  patchLightCore(sh, 'foliage', 'foliage');
  const n = (sh.fragmentShader.match(/float lcSkyVis/g) || []).length;
  check('17 a content lcSkyVis is used, not redeclared', n === 1);
  check('18 foliage: wrapped diffuse and transmission', sh.fragmentShader.includes('uLcParams.y') && sh.fragmentShader.includes('uLcFoliage.rgb'));
}
{
  const src = { vertexShader: ShaderLib.basic.vertexShader, fragmentShader: ShaderLib.basic.fragmentShader, uniforms: {} };
  const before = src.fragmentShader;
  const ok = patchLightCore(src, 'prop', 'basic');
  check('19 a program without lighting is left untouched and recorded', !ok && src.fragmentShader === before && /missing/.test(CORE_MISSES.basic));
}

{
  // The meter: a low sun keeps the exposure off the ceiling (sun-facing
  // surfaces), night and twilight meter the sky alone, and by day the meter
  // reads the surface facing the sun (share 1: golden hour exposes within half
  // a stop of noon, as the reference holds day exposure).
  const at = (el) => { const o = run(el); return { o, m: meterIlluminance(o.sceneE, lum(o.sunE)) }; };
  const g = at(7), n = at(-12), d = at(-3), h = at(40);
  const cap = LIGHT_CONFIG.exposure.baseStops + LIGHT_CONFIG.exposure.maxStops;
  console.log(`      meter el 7: sceneE ${g.o.sceneE.toFixed(3)} metered ${g.m.toFixed(3)} stops ${exposureTargetStops(g.m).toFixed(2)} (ceiling ${cap.toFixed(2)})`);
  check('20 golden hour meters the sun-facing share and stays under the ceiling', g.m > g.o.sceneE && exposureTargetStops(g.m) < cap - 0.25);
  check('21 night and dusk meter the sky alone', n.m === n.o.sceneE && d.m === d.o.sceneE);
  check('22 noon meters the sun-facing surface', h.m === lum(h.o.sunE) * LIGHT_CONFIG.exposure.sunFacingShare && h.m >= h.o.sceneE);
  check('22b golden hour exposes within half a stop of noon', exposureTargetStops(g.m) - exposureTargetStops(h.m) <= 0.5 && exposureTargetStops(g.m) >= exposureTargetStops(h.m));
}
{
  // Leaving Enhanced unmounts the rig (the style test is live): every material
  // the core patched must compile its previous program again, and a return to
  // Enhanced must put the core back. A content wrapper installed on top of the
  // core must survive both.
  const THREE = await import('three');
  const { applyLightCoreImpl, setLightCoreLive, lightCoreLive } = await import('../lib/fly/light/apply.js');
  const compile = (m) => {
    const sh = { vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader, uniforms: {} };
    m.onBeforeCompile(sh, null);
    return sh;
  };
  const m = new THREE.MeshStandardMaterial();
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('void main() {', '// CONTENT EDIT\nvoid main() {'); };
  m.customProgramCacheKey = () => 'content-key';
  applyLightCoreImpl(m, 'terrain');
  // A later content wrapper on top of the core (the traffic-paint idiom).
  const inner = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => { inner(sh, r); sh.fragmentShader += '\n// LATER EDIT'; };
  check('23 live: the core is in the program and its key', lightCoreLive() && compile(m).fragmentShader.includes(CORE_MARKER) && m.customProgramCacheKey().endsWith('ow-light-core-v3-terrain'));
  const v0 = m.version;
  setLightCoreLive(false);
  const off = compile(m);
  check('23b inert: the previous program and key, content edits kept, material re-keyed',
    !off.fragmentShader.includes(CORE_MARKER) && off.fragmentShader.includes('// CONTENT EDIT') && off.fragmentShader.includes('// LATER EDIT')
      && m.customProgramCacheKey() === 'content-key' && m.version > v0, `key ${m.customProgramCacheKey()}, version ${v0} -> ${m.version}`);
  const v1 = m.version;
  setLightCoreLive(true);
  check('23c live again: the core is back and the material re-keyed', compile(m).fragmentShader.includes(CORE_MARKER) && m.customProgramCacheKey().endsWith('ow-light-core-v3-terrain') && m.version > v1);
}

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
