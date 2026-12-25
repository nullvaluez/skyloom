// Exercise the real grade and physical key in independent URL-pin sessions.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { register } from 'node:module';
import { installUrlFlags } from '../lib/fly/fly-pins.js';

if (process.argv[2] === 'sample') {
  // The game before the finish line: there cloud cover, not drawn clouds, decides about the sun's colour.
  globalThis.window = { location: { search: '?flags=' + process.argv[3] }, __flyFinishSkyOverride: { enabled: false } };
  installUrlFlags();
  register('./_node-resolve.mjs', import.meta.url);
  const { createCinemaEnvironment, evaluateCinemaEnvironment } = await import('../lib/fly/cinema-environment.js');
  const { applyPhysicalSky } = await import('../lib/fly/atmosphere/runtime.js');
  const { applyLookGradeEnvironment, LOOK_WATER_UNIFORM } = await import('../lib/fly/look-grade.js');
  const { HDRGradeEffect, HDR_GRADE_GLSL } = await import('../lib/fly/hdr-grade.js');
  const grade = new HDRGradeEffect();
  function at(el, overcastT = 0, weight = 1) {
    const sun = { sinEl: Math.sin(el * Math.PI / 180), az: 1.2 };
    const e = evaluateCinemaEnvironment(createCinemaEnvironment(), sun, { overcastT });
    applyPhysicalSky(e, { flight: { pos: { y: 950 } } });
    applyLookGradeEnvironment(e, weight);
    grade.update();
    return { key: e.keyColor, clouds: e.cloudUpper, horizon: e.horizon, sun: e.sun, exposure: e.exposure,
      water: LOOK_WATER_UNIFORM.value.toArray(), balance: grade.uniforms.get('uLowSunBalance')?.value ?? 0 };
  }
  const low = at(5.23);
  const controls = [at(-18), at(-4), at(0), at(25.9), at(60), at(5.23, 1), at(5.23, 0, 0)];
  console.log(JSON.stringify({ low, controls, shader: HDR_GRADE_GLSL }));
} else {
  const sample = flags => JSON.parse(execFileSync(process.execPath, [import.meta.filename, 'sample', flags],
    { encoding: 'utf8', env: { ...process.env, NODE_NO_WARNINGS: '1' } }));
  const base = sample('-LOW_SUN_BALANCE');
  const on = sample('');
  assert.deepEqual(sample('LOW_SUN_BALANCE'), on);
  const a = base.low, b = on.low;
  const lum = ([r, g, blue]) => .2126 * r + .7152 * g + .0722 * blue;
  assert.ok(a.key[0] > 5 * a.key[2], 'reproduce the strongly amber Manhattan key');
  assert.ok(b.key[0] > b.key[1] && b.key[1] > b.key[2] && b.key[0] < 2 * b.key[2], 'warm but balanced sunlight');
  for (const part of ['key', 'clouds']) assert.ok(Math.abs(lum(a[part]) - lum(b[part])) < 1e-9, part + ' luminance');
  assert.deepEqual([b.sun, b.exposure, b.horizon], [a.sun, a.exposure, a.horizon]);
  assert.ok(b.water[0] < a.water[0] && b.water[1] === a.water[1], 'reduce general sheen, keep the sun path');
  assert.ok(b.balance > 0.9 && on.shader.includes('uLowSunBalance'));
  assert.ok(!base.shader.includes('uLowSunBalance'));
  assert.deepEqual(on.controls, base.controls, 'night, dusk, horizon, day, overcast and disabled grade');
  console.log('PASS low-sun balance', a.key, '->', b.key);
}
