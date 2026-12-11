/**
 * ONE WORLD LIGHT: node gate for the cloud shadow map (lib/fly/light/cloud-pass.js)
 * and its reader in the light core (lib/fly/light/core-glsl.js). No browser.
 *
 *   node scripts/verify-ow-light-cloud.mjs
 *
 * Builds the REAL cloud pass (ImmersiveCloudPass and OwCloudPass, Classic and
 * Enhanced composites) as the game builds it, so the anchors asserted here are
 * the texts that ship.
 */
import { register } from 'node:module';

let failed = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
  if (!ok) failed++;
};

globalThis.window = { location: { search: '', href: 'http://localhost/' } };
if (typeof globalThis.OffscreenCanvas === 'undefined') {
  const inert = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : inert), apply: () => inert, construct: () => inert });
  globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return inert; } };
}
register('./_node-resolve.mjs', import.meta.url);
register('./_alias-loader.mjs', import.meta.url);
register('./_r25-c-jsx-loader.mjs', import.meta.url);
const imp = (rel) => import(new URL(`../${rel}`, import.meta.url).href);

const THREE = await imp('node_modules/three/build/three.module.js');
const CP = await imp('lib/fly/immersive-cloud-pass.js');
const OC = await imp('lib/fly/light/cloud-pass.js');
const { LIGHT_CONFIG } = await imp('lib/fly/light/config.js');
const { LIGHT_UNIFORMS } = await imp('lib/fly/light/uniforms.js');
const { patchLightCore } = await imp('lib/fly/light/core-glsl.js');
const cfg = LIGHT_CONFIG.cloudShadow;
const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;

// (1) the pure arithmetic
{
  const t = (2 * cfg.halfM) / cfg.size;
  const [cx, cz] = OC.cloudMapCentre(1234.5, -987.6, cfg.halfM, cfg.size);
  check('1 the map centre snaps to its own texel', near(cx / t, Math.round(cx / t)) && near(cz / t, Math.round(cz / t)) && Math.abs(cx - 1234.5) <= t / 2 && Math.abs(cz + 987.6) <= t / 2, `${cx}, ${cz}, texel ${t.toFixed(1)} m`);
  const el = (7 * Math.PI) / 180;
  const sun = [0, Math.sin(el), Math.cos(el)];
  const [hx, hz] = OC.cloudPlaneHit(0, 200, 0, sun, 2000);
  check('2 a receiver casts up along the sun: 1800 m above it at 7 deg is 14.7 km toward the sun', near(hx, 0, 1e-6) && near(hz, 1800 / Math.tan(el), 1e-6), `${hz.toFixed(0)} m`);
  const v0 = OC.cloudSunVisibility(0), v1 = OC.cloudSunVisibility(1), v3 = OC.cloudSunVisibility(3), v9 = OC.cloudSunVisibility(9);
  check('3 visibility: 1 in clear air, falls with optical depth, keeps the forward glow under thick cloud', near(v0, 1) && v1 < 1 && v3 < v1 && v9 < v3 && v9 > 0.05 && v9 < 0.2, `${v1.toFixed(3)} ${v3.toFixed(3)} ${v9.toFixed(3)}`);
  check('4 visibility fades to 1 at the map edge and is untouched inside the fade', near(OC.cloudSunVisibility(3, 1), 1) && near(OC.cloudSunVisibility(3, cfg.edgeFade), v3), `${OC.cloudSunVisibility(3, 0.95).toFixed(3)} at 0.95`);
  // A full cumulus column (density ~0.5 over 1 km) through the core's units.
  const od = 0.5 * 1000 * cfg.sigma;
  const v = OC.cloudSunVisibility(od);
  check('5 a 1 km cumulus column at density 0.5 leaves a third to a half of the sun', v > 0.25 && v < 0.5, `od ${od.toFixed(2)} vis ${v.toFixed(3)}`);
}

// (2) the cloud pass: the legacy pass untouched, the ONE WORLD pass without the screen multiply
{
  const legacy = new CP.ImmersiveCloudPass(new THREE.PerspectiveCamera(), {});
  const lr = legacy.ensureR25();
  const count = (s) => s.split(OC.SCREEN_CLOUD_SHADOW).length - 1;
  check('6 the legacy pass keeps its screen-space cloud shadow (Classic and Enhanced, once each)', count(legacy.compositeMaterial.fragmentShader) === 1 && count(lr.composite.fragmentShader) === 1);
  const pass = new OC.OwCloudPass(new THREE.PerspectiveCamera(), {});
  const r = pass.ensureR25();
  check('7 OwCloudPass composites carry no screen-space cloud shadow (Classic and Enhanced)', count(pass.compositeMaterial.fragmentShader) === 0 && count(r.composite.fragmentShader) === 0);
  const strip = (s) => s.replace(OC.SCREEN_CLOUD_SHADOW, '{}');
  check('8 the strip changes nothing else in either composite', pass.compositeMaterial.fragmentShader === strip(legacy.compositeMaterial.fragmentShader) && r.composite.fragmentShader === strip(lr.composite.fragmentShader));
  check('9 ensureR25 strips once (a second call returns the same programs)', pass.ensureR25() === r && count(r.composite.fragmentShader) === 0);
  let threw = false;
  try {
    OC.stripScreenCloudShadow('void main(){}');
  } catch {
    threw = true;
  }
  check('10 a missing anchor throws (never a silent no-op)', threw);
  const m = pass.owCloud.material;
  check('11 the map program integrates the march\'s own density with its uniforms shared by reference',
    /float density\(vec3 p\)/.test(m.fragmentShader) && /od \+= density\(/.test(m.fragmentShader) && /cloudShadowVisibility\(/.test(m.fragmentShader)
      && m.uniforms.base === pass.uniforms.base && m.uniforms.phase === pass.uniforms.phase && m.uniforms.cinemaNoiseVolume === pass.uniforms.cinemaNoiseVolume
      && m.defines.CINEMA_BANK_LUT === 1);
  // The map's own main() reads these: each declared exactly once in its text
  // and bound in its uniforms (capture s2c: rangeM was read and never declared,
  // and the program failed to link in the browser while every gate was green).
  const decls = {};
  for (const mm of m.fragmentShader.matchAll(/uniform\s+(?:(?:highp|mediump|lowp)\s+)?\w+\s+([^;]+);/g)) {
    for (const n of mm[1].split(',')) {
      const k = n.trim().replace(/\[.*$/, '');
      decls[k] = (decls[k] ?? 0) + 1;
    }
  }
  const mainText = m.fragmentShader.slice(m.fragmentShader.lastIndexOf('void main()'));
  const reads = ['base', 'thickness', 'eye', 'rangeM', 'shadowFadeM', 'uCs', 'uCsSun'].filter((n) => new RegExp(`\\b${n}\\b`).test(mainText) || n === 'shadowFadeM');
  const twice = Object.keys(decls).filter((k) => decls[k] !== 1);
  check('11b every uniform the map reads is declared once and bound; none is declared twice',
    reads.every((n) => decls[n] === 1 && m.uniforms[n]) && twice.length === 0, `missing ${reads.filter((n) => decls[n] !== 1 || !m.uniforms[n]).join(',') || '-'}; twice ${twice.join(',') || '-'}`);
  check('12 the map is a half-float red target of the configured size', pass.owCloud.target.width === cfg.size && pass.owCloud.target.texture.type === THREE.HalfFloatType && pass.owCloud.target.texture.format === THREE.RedFormat);
  pass.dispose();
  check('13 dispose turns the map off in the core', LIGHT_UNIFORMS.uLcCloudInfo.value.x === 0 && LIGHT_UNIFORMS.uLcCloudMap.value === null);
  legacy.dispose();
}

// (3) the core reads it, for the sun only
{
  const src = THREE.ShaderLib.standard;
  const shader = { vertexShader: src.vertexShader, fragmentShader: src.fragmentShader, uniforms: {} };
  const ok = patchLightCore(shader, 'terrain', 'gate-cloud');
  const f = shader.fragmentShader;
  check('14 the core declares the cloud map and multiplies the sun by lcCloudSun', ok && /uniform sampler2D uLcCloudMap;/.test(f) && /lcCloudSun\(/.test(f) && /lcSun = lcShadow\([^;]*\) \* lcCloudSun\(/.test(f));
  const moon = f.slice(f.indexOf('directLight.color = uLcMoonE'));
  check('15 the moon and the sky light do not read the cloud map', !/lcCloudSun/.test(moon.slice(0, moon.indexOf('RE_Direct'))) && !/lcCloudSun/.test(f.slice(f.indexOf('lcAmb'))));
}

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
