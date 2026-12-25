/** The air carries the aircraft (lib/fly/finish/physics/ride.js): hands off under the clouds of a sunny day it floats and rocks and is struck now and then; above them it stands still; the flight itself never knows. */
import { createStage, imp, stick } from './fixtures/flight-stage.mjs';

const { saveReducedMotion } = await imp('immersive.js');

const { FlightOperations } = await imp('flight-operations.js');
const { createWorld } = await imp('finish/physics/service.js');
const D = 180 / Math.PI;
const GROUND = 273;
let bad = 0;
const check = (name, ok, detail) => { if (!ok) bad++; process.exitCode = bad ? 1 : 0; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); };

/** Central Ohio in winter: the sun 23 degrees high, 19 knots of wind, clouds (if there were any) from 1,175 m over the ground. */
function flight({ id = 'fighter', knots = 568, agl = 580, still = false } = {}) {
  const st = createStage({ id, y: GROUND + agl, lat: 40, ground: () => GROUND });
  const { flight: f, runtime } = st;
  const ops = Object.assign(new FlightOperations(), { phase: 'airborne', gear: 0, profile: null });
  const sinEl = Math.sin(23 / D);
  Object.assign(runtime, { flight: f, operations: ops, sun: { sinEl } });
  Object.assign(runtime.sky, { windX: 9.3, windZ: -3.2, wetness: 0, cover: 0.03, cloudBaseM: GROUND + 1175, air: { inCloud: 0, rain: 0, snow: 0, turb: 0, sunEye: 1 }, light: { sunDir: [-0.36, sinEl, 0.85], moonDir: [0, 1, 0] } });
  f.operations = ops;
  createWorld({ runtime, flight: f, operations: ops, engine: { worldToGeo: (p) => ({ x: p.x, y: p.z }), getElevationAt: () => GROUND } });
  if (still) runtime.airMass.ride.step = () => {};
  const speed = knots * 0.5144;
  Object.assign(f, { heading: 34 / D, pitch: 0, bank: 0, speed });
  const power = Math.max(0, (speed / (f.dynamics.F.ias.cruise * 1.045) - 1) / 0.6);
  return { st, f, runtime, cmd: stick({ power }) };
}
const seen = (s, sec, more = {}, skip = 6) => {
  const rows = [];
  let bumps = 0;
  s.st.run(skip + sec, () => ({ ...s.cmd, ...more }), (x, t) => {
    if (t < skip) return;
    bumps += x.events.filter((e) => e.type === 'bump').length;
    const m = s.st.camera.matrixWorld.elements;
    rows.push({ roll: x.ride.roll * D, up: x.ride.y, load: x.ride.load, at: x.view.box.y, lean: Math.asin(m[1]) * D, bank: x.bank * D });
  });
  const rms = (k) => Math.sqrt(rows.reduce((a, r) => a + r[k] ** 2, 0) / rows.length);
  const top = (k) => Math.max(...rows.map((r) => Math.abs(r[k])));
  const mean = rows.reduce((a, r) => a + r.at, 0) / rows.length;
  return { rows, bumps, rms, top, wanders: Math.max(...rows.map((r) => Math.abs(r.at - mean))) };
};

{
  const x = seen(flight(), 60);
  check('hands off at 568 knots under the clouds of a sunny day: it rocks by a degree, floats by half a metre', x.rms('roll') > 0.6 && x.rms('roll') < 2 && x.top('roll') < 3.7 && x.rms('up') > 0.25 && x.top('up') < 1.7,
    `roll ${x.rms('roll').toFixed(2)} deg (at most ${x.top('roll').toFixed(1)}), ${x.rms('up').toFixed(2)} m up and down (at most ${x.top('up').toFixed(1)})`);
  check('and a bump strikes it a few times a minute', x.bumps >= 2 && x.bumps <= 12 && x.top('load') > 0.25 && x.top('load') < 1, `${x.bumps} in a minute, ${x.top('load').toFixed(2)} g at most`);
  check('one sees it move in the picture, while the picture stands', x.wanders > 0.04 && x.wanders < 0.22 && x.top('lean') < 0.9, `${(x.wanders * 720).toFixed(0)} pixels of a screen 1440 high, the horizon leans by ${x.top('lean').toFixed(2)} deg at most`);
}
{
  const a = flight();
  const b = flight({ still: true });
  const cmd = (t) => ({ turn: t > 4 && t < 7 ? 0.6 : 0, pitch: t > 9 && t < 11 ? 0.5 : 0 });
  for (const s of [a, b]) s.st.run(16, (t) => ({ ...s.cmd, ...cmd(t) }));
  const c = (s) => [s.f.pos.x, s.f.pos.y, s.f.pos.z, s.f.heading, s.f.pitch, s.f.bank, s.f.speed];
  check('the flight does not know of it: place, course and speed are the same to the last bit with it and without', c(a).every((v, i) => v === c(b)[i]), 'sixteen seconds with a turn and a pull');
}
{
  const x = seen(flight({ agl: 2600 }), 40);
  check('above the clouds it stands like a picture', x.rms('roll') < 0.2 && x.bumps === 0 && x.rms('up') < 0.12, `roll ${x.rms('roll').toFixed(2)} deg, ${x.rms('up').toFixed(2)} m, ${x.bumps} bumps`);
}
{
  const s = flight();
  s.runtime.run = { state: 'running' };
  const x = seen(s, 20);
  check('a timed run has none of it', x.top('roll') < 0.02 && x.top('up') < 0.02 && x.bumps === 0, `roll ${x.top('roll').toFixed(3)} deg at most`);
}
{
  const free = seen(flight(), 50).rms('roll');
  const held = seen(flight(), 50, { turn: 0.5 }).rms('roll');
  saveReducedMotion(true);
  const less = seen(flight(), 50).rms('roll');
  saveReducedMotion(false);
  check('a hand on the stick takes some of it out', held < 0.75 * free && held > 0.3 * free, `${held.toFixed(2)} deg against ${free.toFixed(2)}`);
  check('reduced motion halves it', less < 0.62 * free && less > 0.35 * free, `${less.toFixed(2)} deg`);
}
{
  const s = flight({ id: 'prop', knots: 110, agl: 4 });
  const x = seen(s, 1.5, {}, 0.5);
  check('nothing of it at a height from which a wheel could touch', x.top('up') < 0.02 && x.top('roll') < 0.05, `${x.top('up').toFixed(3)} m, ${x.top('roll').toFixed(3)} deg`);
}
{
  const rolls = ['fighter', 'prop', 'glider', 'airliner', 'cargo'].map((id) => [id, seen(flight({ id, knots: { fighter: 350, prop: 115, glider: 65, airliner: 300, cargo: 300 }[id] }), 60)]);
  check('no type is thrown about', rolls.every(([, x]) => x.rms('roll') < 2.6 && x.top('roll') < 3.7 && x.rms('roll') > 0.35), rolls.map(([id, x]) => `${id} ${x.rms('roll').toFixed(1)}`).join(', '));
}
