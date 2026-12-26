/** FINISH_FLIGHT: how the aircraft flies and how it is framed, measured in node. The numbers are the contract of FLIGHT's design (section 4.1 and 4.3). */
import fs from 'node:fs';
import { register } from 'node:module';

register('../_node-resolve.mjs', import.meta.url);
// The switches are read once, at import: this is a desktop browser with nothing saved.
const saved = new Map();
globalThis.localStorage = { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, String(v)), removeItem: (k) => saved.delete(k) };
globalThis.window = { location: { search: '' }, matchMedia: () => ({ matches: false, addEventListener() {} }), localStorage: globalThis.localStorage, addEventListener() {} };

const imp = (p) => import(`../../lib/fly/${p}`);
const { Vector3 } = await import('three');
const { createStage, stick } = await import('./fixtures/flight-stage.mjs');
const { FINISH_FLIGHT_ON } = await imp('finish-line.js');
const { FlightCore, atmosphere } = await imp('finish/flight/core.js');
const { AIRFRAMES } = await imp('finish/flight/airframes.js');
const { performanceFacts } = await imp('finish/flight/performance.js');
const { FlightModel } = await imp('flight-model.js');
const { resolveAircraft, PLAYER_AIRCRAFT } = await imp('player-aircraft.js');
const { Autopilot } = await imp('autopilot.js');
const { mercatorScale } = await imp('coords.js');
const { setFlightSetting } = await imp('finish/flight/settings.js');
const { outlineOf } = await imp('finish/flight/camera/outline.js');
const { heroSlug } = await imp('finish/aircraft/manifest.js');
const { readMeshes } = await imp('finish/aircraft/hero.js');
const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');

let bad = 0;
const check = (name, ok, detail = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === '' ? '' : `: ${detail}`}`); };
const D = 180 / Math.PI;
const ids = PLAYER_AIRCRAFT.map((a) => a.id);
check('the switch is on for a desktop', FINISH_FLIGHT_ON);

// ---- 1. precision, the core alone at 120 Hz ------------------------------------
const pilot = (id, v, y = 300) => {
  const F = AIRFRAMES[id];
  const c = new FlightCore(F).set(v, 0, 0, y);
  const preset = v < F.ias.cruise * 0.8 ? 'slow' : 'cruise';
  const q = { c, fly(cmd, n = 2) { for (let i = 0; i < n; i++) c.step(1 / 120, { preset, ...cmd }); }, get heading() { return Math.atan2(c.vel.x, -c.vel.z); } };
  q.fly({}, 80);
  return q;
};
function sideStep(id, v, width) {
  let best = 99;
  for (let a = 0.4; a < 1.5; a += 0.05) for (let gap = 0; gap < 0.5; gap += 0.1) for (let b = 0.3; b < a * 1.6 + 0.2; b += 0.05) {
    if (a + gap + b > best) break;
    const q = pilot(id, v);
    const x = q.c.pos.x;
    let since = null;
    for (let i = 0; i < (a + gap + b + 1.6) * 60 && i / 60 <= best; i++) {
      const t = i / 60;
      q.fly(t < a ? { turn: 1 } : t < a + gap ? {} : t < a + gap + b ? { turn: -1 } : {});
      const there = Math.abs(q.c.pos.x - x - width) < 6 && Math.abs(q.heading) < 1.5 / D && Math.abs(q.c.bank) < 12 / D;
      since = there ? since ?? t : null;
    }
    if (since != null) best = Math.min(best, since);
  }
  return best;
}
// Avenue to avenue: a pilot with 0.2 s of reaction time weaves 30 m aside every 4 s.
function weave(id, v) {
  const gap = v * 4;
  const gate = (n) => (n % 2 ? 30 : -30);
  let best = Infinity;
  for (const lead of [0.7, 1, 1.4, 1.9]) for (const gain of [1.2, 2, 3, 4.5, 6]) for (const damp of [0, 0.12, 0.25, 0.6]) {
    const q = pilot(id, v);
    const x0 = q.c.pos.x;
    const z0 = -q.c.pos.z;
    const hands = Array(12).fill(0);
    let n = 0;
    let sum = 0;
    for (let i = 0; i < 5400 && n < 14; i++) {
      const along = -q.c.pos.z - z0 - gap * 0.7;
      while (n < 14 && along >= n * gap) { if (n > 1) sum += (q.c.pos.x - x0 - gate(n)) ** 2; n++; }
      const at = (along + q.c.speed * lead) / gap;
      const k = Math.floor(at);
      const f = at - k;
      const want = k < 0 ? gate(0) : gate(k) + (gate(k + 1) - gate(k)) * f * f * (3 - 2 * f);
      hands.push(Math.max(-1, Math.min(1, gain * (Math.atan2(want - (q.c.pos.x - x0), q.c.speed * lead) - q.heading) - damp * q.c.bank)));
      q.fly({ turn: hands.shift() });
    }
    if (n === 14) best = Math.min(best, Math.sqrt(sum / 12));
  }
  return best;
}
{
  const step = sideStep('fighter', 180, 60);
  check('Vector: 60 m side-step in 2.3 s (2.18 before the pass)', step <= 2.3, `${step.toFixed(2)} s`);
  const q = pilot('fighter', 180);
  q.fly({ turn: 1 }, 240);
  const from = q.heading;
  let t = 0;
  while (Math.abs(q.c.bank) > 5 / D && t < 3) { q.fly({}); t += 1 / 60; }
  q.fly({}, 120);
  check('Vector: wings level 0.55 s after a turn, 5 deg further', t <= 0.55 && Math.abs(q.heading - from) < 5 / D, `${t.toFixed(2)} s, ${((q.heading - from) * D).toFixed(1)} deg`);
  check('Vector: a turn costs under 10 m of height', Math.abs(q.c.pos.y - 300) < 10, `${(q.c.pos.y - 300).toFixed(0)} m`);
  const tap = pilot('fighter', 180);
  tap.fly({ turn: 1 }, 12);
  tap.fly({}, 240);
  check('Vector: a tap of the key turns 1 to 2.5 deg', tap.heading * D > 1 && tap.heading * D < 2.5, `${(tap.heading * D).toFixed(1)} deg`);
  const rms = weave('fighter', 180);
  check('Vector: avenue to avenue within 1 m rms', rms <= 1, `${rms.toFixed(2)} m`);
  // A pull is given back at -1.1 g and no harder: 1.27 s was -3.9 g.
  for (const [name, stick, limit] of [['pull', 1, 2.5], ['push', -1, 1.1]]) {
    const h = pilot('fighter', 180, 600);
    h.fly({ pitch: stick }, 60);
    let s = 0;
    while (Math.abs(h.c.gamma) > 2 / D && s < 4) { h.fly({}); s += 1 / 60; }
    check(`Vector: half a second of ${name}, level again in ${limit} s`, s <= limit, `${s.toFixed(2)} s`);
  }
  // S held and let go: the aircraft settles, nobody hangs in the straps.
  const hard = [];
  const settle = (id, kt, sec) => {
    const h = pilot(id, kt / 1.944, 600);
    h.fly({ pitch: 1 }, sec * 120);
    let least = 9;
    let s = 0;
    for (let since = 0; s < 30 && since < 0.5; s += 1 / 60) {
      h.fly({});
      least = Math.min(least, h.c.n);
      since = Math.abs(h.c.gamma) < 2 / D && Math.abs(h.c.bank) < 0.2 ? since + 1 / 60 : 0;
    }
    if (least < -1.2 || (sec < 5 && s > 11 && id !== 'prop')) hard.push( // the Skylark runs out of speed up there, as it should
      `${id} ${kt} kt, ${sec} s: ${least.toFixed(1)} g, ${s.toFixed(0)} s`);
  };
  for (const kt of [300, 500, 700]) for (const sec of [0.5, 2, 5]) settle('fighter', kt, sec);
  for (const id of ids) for (const sec of [0.5, 2, 5]) if (id !== 'glider') settle(id, 1.944 * AIRFRAMES[id].ias.cruise, sec);
  check('a pull of .5, 2 or 5 s let go: never under -1.2 g on the way back, level within 11 s after 2 s', hard.length === 0, hard.join('; '));
  const dive = new FlightCore(AIRFRAMES.fighter).set(180, 0, -60 / D, 2500);
  let out = 0;
  while (dive.gamma < -3 / D && out < 12) { dive.step(1 / 120, { preset: 'cruise' }); out += 1 / 120; }
  check('Vector: let go in a 60 deg dive and it comes level in 5 s', out < 5, `${out.toFixed(1)} s, ${(2500 - dive.pos.y).toFixed(0)} m`);
  const g = pilot('fighter', 175);
  let turned = 0;
  for (let i = 0; i < 360; i++) { g.fly({ turn: 1, pitch: 1, brake: 1 }, 1); turned += Math.abs(g.c.pathRate.y) / 120; }
  check('Vector: High-G turns 100 deg in 3 s and pays in speed', turned * D >= 100 && g.c.speed > 100 && g.c.speed < 150, `${(turned * D).toFixed(0)} deg, ${g.c.speed.toFixed(0)} m/s left`);
}

// ---- 2. performance --------------------------------------------------------------
const trimmed = (id, y) => { const F = AIRFRAMES[id]; const at = atmosphere(y); return new FlightCore(F).set(Math.min(F.ias.cruise / Math.sqrt(at.rho / 1.225), F.mmo * at.a), 0, 0, y); };
const hold = (c, cmd, sec) => { for (let i = 0; i < sec * 120; i++) c.step(1 / 120, cmd); return c; };
{
  const low = hold(trimmed('fighter', 500), { preset: 'boost' }, 120);
  const high = hold(trimmed('fighter', 11000), { preset: 'boost' }, 240);
  check('Vector: Mach 1.15 to 1.25 low, 1.9 to 2.1 at 11 km', low.mach > 1.15 && low.mach < 1.25 && high.mach > 1.9 && high.mach < 2.1, `${low.mach.toFixed(2)}, ${high.mach.toFixed(2)}`);
  const over = ids.filter((id) => hold(trimmed(id, 500), { preset: 'boost' }, 120).eas > AIRFRAMES[id].ne * 1.03);
  check('no type runs past its limit on full power', over.length === 0, over.join(' '));
  const drift = ids.filter((id) => id !== 'glider').map((id) => [id, Math.abs(hold(trimmed(id, 500), { preset: 'cruise' }, 30).pos.y - 500)]).filter(([, d]) => d > 5);
  check('hands off for 30 s within 5 m', drift.length === 0, drift.map(([id, d]) => `${id} ${d.toFixed(0)}`).join(' '));
  const sink = (500 - hold(trimmed('glider', 500), { preset: 'cruise' }, 30).pos.y) / 30;
  check('Whisper sinks 0.6 to 1 m/s', sink > 0.6 && sink < 1, `${sink.toFixed(2)} m/s`);
  const slow = hold(trimmed('fighter', 500), { preset: 'cruise', brake: 1 }, 8).speed;
  check('Vector: the brake takes it from cruise to slow flight in 8 s', slow < 120, `${slow.toFixed(0)} m/s`);
  const facts = ids.map((id) => Object.values(performanceFacts(id))).flat();
  check('the hangar has a top speed, a turn rate and a climb for every type', facts.every(Number.isFinite));
}

// ---- 3. the whole model: frame rates, long random flights, hand-overs ------------
const LAT = 47;
const start = (id, y = 900) => {
  const f = new FlightModel(resolveAircraft(id).cfg);
  f.pos.set(8e6, y, -5e6);
  f.latDeg = LAT;
  f.groundElev = 0;
  return f;
};
{
  const end = [30, 60, 120, 144].map((hz) => {
    const f = start('fighter');
    for (let i = 0; i < 12 * hz; i++) {
      const t = (i + 0.5) / hz;
      f.step(1 / hz, stick({ turn: t < 4 ? 1 : t < 8 ? -0.5 : 0, pitch: t > 3 && t < 6 ? 0.6 : 0, boost: t > 7 }), false);
    }
    return f.dynamics.view.pos.clone();
  });
  const apart = Math.max(...end.map((p) => p.distanceTo(end[1]) / mercatorScale(LAT)));
  check('the same stick flies the same path at 30, 60, 120 and 144 Hz', apart < 12, `${apart.toFixed(1)} m apart after 12 s`);

  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const wild = [];
  for (const id of ids) {
    const f = start(id, 3000);
    let c = stick({});
    for (let i = 0; i < 36000; i++) {
      if (i % 47 === 0) {
        const r = () => (random() < 0.4 ? 0 : random() * 2 - 1);
        c = stick({ turn: r(), pitch: r(), roll: random() < 0.15 ? Math.sign(r()) : 0, brake: random() < 0.2 ? 1 : 0, boost: random() < 0.3, speedPreset: random() < 0.2 ? 'slow' : 'cruise' });
      }
      f.step(1 / 60, c, true);
      if (![f.pos.x, f.pos.y, f.pos.z, f.pitch, f.bank, f.heading, f.speed].every(Number.isFinite) || f.pos.y > f.cfg.ceiling + 1 || f.pos.y < 0) { wild.push(`${id} at ${(i / 60).toFixed(0)} s`); break; }
    }
    for (let i = 0; i < 900; i++) f.step(1 / 60, stick({}), true);
    if (Math.abs(f.bank) > 0.05 || Math.abs(f.rollRate) > 0.05) wild.push(`${id} not upright: ${(f.bank * D).toFixed(0)} deg`);
  }
  check('ten minutes of random stick, 13 types: finite, under the ceiling, upright again', wild.length === 0, wild.join(', '));

  // To the runway model and back: what is drawn may not jump.
  const jumps = [];
  for (const id of ids) {
    const f = start(id);
    for (let i = 0; i < 1200; i++) f.step(1 / 60, stick({ speedPreset: 'slow' }), false);
    const before = f.pitch;
    const { path } = f;
    f.resetRoll();
    let worst = Math.abs(f.pitch + f.dynamics.settleNose(1 / 60) - before);
    if (Math.abs(f.pitch - path) > 1e-9) jumps.push(`${id} keeps its nose as path`);
    f.presentation = { pitchOffset: f.dynamics.settleNose(1 / 60) };
    let drawn = f.pitch + f.presentation.pitchOffset;
    f.dynamics.leaveRunway(f, Math.sin(path) * f.speed);
    for (let i = 0; i < 90; i++) {
      f.step(1 / 60, stick({ speedPreset: 'slow' }), false);
      worst = Math.max(worst, Math.abs(f.dynamics.view.pitch - drawn));
      drawn = f.dynamics.view.pitch;
    }
    if (worst * D > 0.5) jumps.push(`${id} ${(worst * D).toFixed(2)} deg`);
  }
  check('the drawn nose moves under 0.5 deg a frame through both runway hand-overs', jumps.length === 0, jumps.join(', '));

  const late = [];
  for (const id of ['fighter', 'military', 'f35', 'warbird-jet']) {
    const f = start(id, 3000);
    const ap = new Autopilot();
    ap.engage('intercept');
    const k = mercatorScale(LAT);
    const target = { rx: f.pos.x + 5000 * k, ry: 4000, ryd: 4000, rz: f.pos.z - 6000 * k, yaw: 1, stale: 0, fix1: { vE: 240 * Math.sin(1), vN: 240 * Math.cos(1), vUp: 0 } };
    let t = 0;
    for (; t < 90 && ap.mode === 'intercept'; t += 1 / 60) {
      target.rx += (target.fix1.vE * k) / 60;
      target.rz -= (target.fix1.vN * k) / 60;
      f.step(1 / 60, ap.update(1 / 60, f, target, stick({})) ?? stick({}), false);
    }
    if (ap.mode !== 'formation' || t > 60) { late.push(`${id} ${ap.mode} after ${t.toFixed(0)} s`); continue; }
    for (let i = 0; i < 1500; i++) {
      target.rx += (target.fix1.vE * k) / 60;
      target.rz -= (target.fix1.vN * k) / 60;
      f.step(1 / 60, ap.update(1 / 60, f, target, stick({})) ?? stick({}), false);
    }
    const off = Math.hypot((f.pos.x - target.rx) / k, f.pos.y - 4000, (f.pos.z - target.rz) / k);
    if (off < 60 || off > 160) late.push(`${id} stands ${off.toFixed(0)} m off`);
  }
  check('an escort order closes 8 km on a 240 m/s target within 60 s and holds the wing slot', late.length === 0, late.join(', '));
}

// ---- 4. the chase camera and the state, through a real camera at 47 degrees north ----
const film = (id, aspect) => createStage({ id, aspect });
const near = (a, b, tol = 0.03) => Math.abs(a - b) <= tol;
for (const [id, aspect, name, half, x, y, horizon] of [
  ['fighter', 16 / 9, 'Vector 16:9', 0.5, -0.3, -0.27, 0.09], ['fighter', 32 / 9, 'Vector 32:9', 0.72, -0.58, -0.34, 0.08],
  ['airliner', 16 / 9, 'Stratoliner 16:9', 0.56, -0.3, -0.27, 0.09], ['airliner', 32 / 9, 'Stratoliner 32:9', 0.79, -0.58, -0.34, 0.08],
]) {
  const { box, fpv } = film(id, aspect).run(4, {}).s.view;
  check(`${name}: size and place at cruise`, near(box.halfW, half) && near(box.x, x) && near(box.y, y), `${box.halfW.toFixed(2)} at ${box.x.toFixed(2)}, ${box.y.toFixed(2)}`);
  check(`${name}: the middle of the screen is where it goes`, near(fpv.x, 0, 0.02) && near(fpv.y, horizon, 0.02), `${fpv.x.toFixed(3)}, ${fpv.y.toFixed(3)}`);
}
/** The lowest and the highest point of the aircraft on the screen, half heights: -1 is the lower edge. */
const extent = ({ s, camera, anchor, k, flight }) => {
  const y = outlineOf(flight.cfg.aircraftId).map((end) => {
    const v = new Vector3(...end).applyQuaternion(s.q);
    return v.set(s.pos.x + v.x * k - anchor.x, s.pos.y + v.y, s.pos.z + v.z * k - anchor.z).project(camera).y;
  });
  return [Math.min(...y), Math.max(...y)];
};
const lowest = (stage) => extent(stage)[0];
/** Degrees the eye stands above the plane of the wings: at nought the aircraft is a thin line. */
const above = ({ s, chase }) => Math.asin(new Vector3(0, 1, 0).applyQuaternion(s.q).dot(chase.shown.off) / chase.shown.off.length()) * D;
for (const [aspect, w] of [[16 / 9, 0.38], [32 / 9, 0.66]]) {
  const name = aspect < 2 ? '16:9' : '32:9';
  const r = film('fighter', aspect).run(3, {});
  let worst = 0;
  const cuts = r.s.view.cut;
  r.run(14, (t) => ({ turn: Math.sign(Math.sin(t * 1.3)), pitch: t % 3 < 1.5 ? 1 : 0, boost: t > 6 && t < 9, brake: t > 9 && t < 11 ? 1 : 0, roll: t > 11 && t < 12 ? 1 : 0 }), ({ view: { box } }) => {
    worst = Math.max(worst, Math.abs(box.x) - w, box.y - 0.35);
  });
  check(`${name}: reversals, burner, brake and a roll never push the aircraft out of its box`, worst < 0.02, worst.toFixed(3));
  check(`${name}: and never count as a break in the picture`, r.s.view.cut === cuts, `${r.s.view.cut - cuts}`);
  // No wing tip and no tail is cut off for longer than a wing needs to roll through.
  const cut = [];
  for (const id of ['fighter', 'airliner', 'prop', 'glider', 'cargo']) for (const [what, cmd] of [['turn', (t) => ({ turn: t < 4 ? 1 : 0 })], ['hard turn', (t) => ({ turn: t < 4 ? 1 : 0, pitch: t < 4 ? 1 : 0 })], ['pull', (t) => ({ pitch: t < 3 ? 1 : 0 })], ['reversal', (t) => ({ turn: t < 3 ? 1 : t < 6 ? -1 : 0 })], ['burner', () => ({ boost: true })]]) {
    const q = film(id, aspect).run(3, {});
    let since = 0;
    let longest = 0;
    q.run(8, cmd, (s) => { since = lowest(q) < -1 && s.eas > 0.75 * q.flight.dynamics.F.ias.slow ? since + 1 / 60 : 0; longest = Math.max(longest, since); }); // a wing that has stopped flying hangs as it likes
    if (longest > 0.4) cut.push(`${id} ${what} ${longest.toFixed(2)} s`);
  }
  check(`${name}: the whole aircraft stays in the picture`, cut.length === 0, cut.join(', '));
  // Where the path will lead in the next second is the open side of the picture: every part of the aircraft stays behind the marker of the path.
  const room = [];
  for (const id of ['fighter', 'f35', 'prop', 'glider', 'airliner']) for (const way of [1, -1]) {
    const q = film(id, aspect).run(2, {}).run(['airliner', 'glider'].includes(id) ? 6 : 2, { turn: way, pitch: 1 });
    let least = Infinity;
    q.run(2, { turn: way, pitch: 1 }, ({ pathRate, vel, view: { eye } }) => {
      const on = (v) => v.set(v.x * q.k, v.y, v.z * q.k).add(new Vector3((q.s.pos.x - q.anchor.x), q.s.pos.y, q.s.pos.z - q.anchor.z)).project(q.camera).setZ(0).multiply(new Vector3(aspect, 1, 1));
      const far = (v) => on(v.setLength(2e4).add(eye));
      const marker = far(vel.clone());
      const ahead = far(vel.clone().applyAxisAngle(pathRate.clone().normalize(), pathRate.length())).sub(marker).normalize();
      for (const end of outlineOf(id)) least = Math.min(least, -on(new Vector3(...end).applyQuaternion(q.s.q)).sub(marker).dot(ahead));
    });
    room.push(`${id} ${least.toFixed(2)}`);
    if (least < (aspect < 2 ? 0.1 : 0.2)) room.bad = true;
  }
  check(`${name}: in a hard turn the way ahead is the open side of the picture`, !room.bad, room.join(', '));
}
{
  // From a hard right turn to a hard left one: the aircraft crosses the picture, it does not jump through it.
  const r = film('fighter', 32 / 9).run(3, {});
  let { x } = r.s.view.box;
  let step = 0;
  r.run(6, (t) => ({ turn: t % 4 < 2 ? 1 : -1 }), (s) => { step = Math.max(step, Math.abs(s.view.box.x - x)); ({ x } = s.view.box); });
  check('reversals: the aircraft moves under 0.045 half heights a frame', step < 0.045, step.toFixed(3));
  const thin = [];
  for (const id of ['fighter', 'f35', 'warbird-prop', 'glider', 'airliner']) {
    const q = film(id, 32 / 9).run(3, {});
    let least = 90;
    q.run(12, (t) => ({ turn: t % 6 < 3 ? 1 : -1 }), () => { least = Math.min(least, above(q)); });
    if (least < 3) thin.push(`${id} ${least.toFixed(1)}`);
  }
  check('and never lies in the picture as a thin line', thin.length === 0, thin.join(', '));
  // Another camera had the picture through a hard turn: the first frame of the chase is one of a hard turn.
  const q = film('fighter', 32 / 9).run(3, {}).run(3, { turn: 1 });
  const before = extent(q);
  q.chase.snap();
  q.run(1 / 60, { turn: 1 });
  const after = extent(q);
  check('a cut to the chase camera in a hard turn opens on the picture it would have had', Math.abs(before[0] - after[0]) < 0.12 && Math.abs(before[1] - after[1]) < 0.12, `${before.map((v) => v.toFixed(2))} then ${after.map((v) => v.toFixed(2))}`);
}
{
  // Where the models end is written down in outline.js: AIRCRAFT may change them.
  await MeshoptDecoder.ready;
  const far = [];
  for (const { id } of PLAYER_AIRCRAFT) {
    const slug = heroSlug(id);
    if (!slug) continue;
    const at = (ext) => new URL(`../../public/finish/aircraft/${slug}/${slug}.${ext}`, import.meta.url);
    const info = JSON.parse(fs.readFileSync(at('json')));
    const file = fs.readFileSync(at('glb'));
    // How far the model and its written ends reach, ahead, aft, aside, up and between.
    const ways = [0, 1].flatMap((x) => [0, 0.5, 1].flatMap((y) => [-1, 0, 1].map((z) => new Vector3(x, y, z)))).filter((d) => d.length() > 0.6).map((d) => d.normalize());
    const v = new Vector3();
    const reach = (points) => ways.map((d) => points.reduce((m, p) => Math.max(m, d.dot(p)), -Infinity));
    const most = ways.map(() => -Infinity);
    const meshes = readMeshes(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), info.unit);
    for (const [, { geometry }] of Object.entries(meshes).filter(([name]) => !/shadow|gear|wheel|door|prop|disc/i.test(name))) {
      const { position: p, _rig: rig } = geometry.attributes;
      for (let i = 0; i < p.count; i++) {
        if (rig && /gear|wheel|strut|door|prop|blade/i.test(info.parts[Math.round(rig.getX(i) * (rig.normalized ? 255 : 1))]?.name ?? '')) continue;
        v.set(p.getX(i), p.getY(i), p.getZ(i)).multiplyScalar(info.unit);
        ways.forEach((d, j) => { most[j] = Math.max(most[j], d.dot(v)); });
      }
    }
    const written = reach(outlineOf(id).map((p) => new Vector3(...p)));
    const off = Math.max(...most.map((m, j) => Math.abs(m - written[j])));
    if (off > 0.4 + 0.06 * most[0]) far.push(`${id} ${off.toFixed(1)} m`);
  }
  check('the cameras know where every new model ends', far.length === 0, far.join(', '));
}
// A loop, and a half roll and pull: the view goes round with the pilot and never spins.
for (const [name, sec, limit, cmd] of [['a loop', 22, 60, (t) => ({ pitch: t < 19 ? 0.8 : 0, boost: true })], ['a split-S', 9, 240, (t) => ({ roll: t < 0.65 ? 1 : 0, pitch: t > 1 && t < 7 ? 1 : 0 })]]) {
  const r = film('fighter', 32 / 9).run(3, { boost: true });
  const last = r.chase.shown.q.clone();
  let fastest = 0;
  let aside = 0;
  r.run(sec, cmd, (s) => { fastest = Math.max(fastest, last.angleTo(r.chase.shown.q) * D * 60); last.copy(r.chase.shown.q); aside = Math.max(aside, Math.abs(s.view.fpv.x)); });
  check(`${name} turns the view under ${limit} deg/s`, fastest < limit, `${fastest.toFixed(0)} deg/s`);
  if (name === 'a loop') check('and keeps the path in the middle, over the top and under the bottom', aside < 0.02, aside.toFixed(3));
}
{
  // Held past the stall: the aircraft tumbles before a horizon that stays.
  setFlightSetting('handling', 'pilot');
  const r = createStage({ id: 'warbird-prop', aspect: 32 / 9, y: 2600 });
  const last = r.chase.shown.q.clone();
  const up = new Vector3();
  let fastest = 0;
  let leans = 0;
  let turns = 0;
  r.run(12, (t) => ({ speedPreset: 'slow', pitch: Math.min(1, t / 3), turn: t > 2 ? 1 : 0 }), (s, t) => {
    const w = last.angleTo(r.chase.shown.q) * D * 60;
    last.copy(r.chase.shown.q);
    if (t < 5) return;
    fastest = Math.max(fastest, w);
    leans = Math.max(leans, Math.acos(up.set(0, 1, 0).applyQuaternion(last).y) * D);
    turns += Math.abs(s.p) / 60 / (2 * Math.PI);
  });
  setFlightSetting('handling', 'arcade');
  check('in a spin the view keeps the horizon', turns > 1.5 && fastest < 110 && leans < 50, `${turns.toFixed(1)} rolls, view ${fastest.toFixed(0)} deg/s, ${leans.toFixed(0)} deg off upright`);
  // The moment the wheels touch can be seen: the eye drops a little and comes back.
  const q = film('fighter', 32 / 9).run(3, {});
  q.service.event({ type: 'touchdown', sink: 0.8 });
  let low = 0;
  q.run(0.3, {}, () => { low = Math.min(low, q.chase.shake.drop.x); }).run(0.6, {});
  check('at touchdown the eye drops .25 to .6 m and is back within a second', low < -0.25 && low > -0.6 && Math.abs(q.chase.shake.drop.x) < 0.03, `${low.toFixed(2)} m`);
  // A blow swings: it comes within 40 ms and dies away. What stands in the very next picture and is gone in the one after is a picture in the wrong place (the film of n84 had one every five seconds, at every bump).
  {
    const { Shake } = await imp('finish/flight/camera/shake.js');
    const { Euler, Quaternion } = await import('three');
    const calm = { events: [], low: 0, tas: 190, eas: 150, wake: 0, race: 0, buffet: 0, transonic: 0, highG: 0, n: 1, turb: 0, grounded: false, wheels: [{}, {}] };
    const swing = (state, sec, events = []) => {
      const shake = new Shake(), seen = [];
      for (let i = 0; i < sec * 60; i++) {
        const q1 = new Quaternion();
        shake.apply({ ...calm, ...state, events: i === 6 ? events : [] }, q1, 1 / 60, 55, false);
        const e = new Euler().setFromQuaternion(q1, 'YXZ');
        seen.push([e.x, e.y, e.z, shake.drop.x]);
      }
      let worst = 0;
      for (let k = 0; k < 4; k++) {
        const line = seen.map((v) => v[k]), whole = Math.max(...line) - Math.min(...line);
        if (whole > 1e-5) for (let i = 1; i < line.length; i++) worst = Math.max(worst, Math.abs(line[i] - line[i - 1]) / whole);
      }
      return worst;
    };
    const blows = { bump: { force: 1 }, 'burner-on': {}, touchdown: { sink: 3 }, bounce: { sink: 2 }, tyre: {}, trap: {}, shot: {}, wake: { force: 1 } };
    const worst = Object.entries(blows).map(([type, more]) => [type, swing({}, 0.9, [{ type, ...more }])]).concat(Object.entries({ buffet: 1, turb: 1, race: 1, transonic: 1, highG: 1 }).map(([k, v]) => [k, swing({ [k]: v }, 20)])).sort((u, v) => v[1] - u[1])[0];
    check('no term of the camera goes further than a third of its swing from one picture to the next', worst[1] < 1 / 3, `${worst[0]} ${(100 * worst[1]).toFixed(0)} %`);
  }
  // The ground may be refined upward past an aircraft that is low: no number of the camera may break on it.
  const g = createStage({ y: 30, ground: () => 40 }).run(0.5, {});
  check('ground above the aircraft for a moment leaves the camera whole', Number.isFinite(g.chase.shown.off.length()) && !Number.isNaN(g.chase.low));
}
{
  const r = film('fighter', 32 / 9).run(2, {});
  let { cut } = r.s.view;
  r.flight.pos.x += 5e4;
  r.flight.pitch = 0;
  r.flight.resetRoll();
  r.chase.snap();
  r.store.warpEpoch++;
  r.run(1 / 60, {});
  check('a warp is one break, in its own frame', r.s.view.cut === cut + 1, `${r.s.view.cut - cut}`);
  ({ cut } = r.s.view);
  r.run(1, {});
  check('and nothing after it', r.s.view.cut === cut, `${r.s.view.cut - cut}`);
  // The title hands over: the chase starts from its picture and eases in.
  r.run(2, {});
  const k = mercatorScale(LAT);
  const { pos } = r.s;
  r.chase.seed({ eye: { x: pos.x + 60 * k, y: pos.y + 10, z: pos.z }, look: { x: pos.x, y: pos.y, z: pos.z }, fovDeg: 30 });
  r.chase.snap(); // the title camera asks for this one frame later
  const at = new Vector3(60, 10, 0);
  let step = 0;
  r.run(1.1, {}, () => { step = Math.max(step, at.distanceTo(r.chase.shown.off)); at.copy(r.chase.shown.off); });
  check('a seeded chase starts in the given picture and never jumps', step < 4 && at.distanceTo(r.chase.off) < 0.01, `${step.toFixed(1)} m in the largest frame`);
  setFlightSetting('camera', 'centred');
  r.run(2, {});
  check('Centred puts the aircraft on the path, but for its float', near(r.s.view.box.x, 0, 0.025) && r.s.view.box.restX === 0, r.s.view.box.x.toFixed(3));
  setFlightSetting('camera', 'beside');

  const flat = (o, at = '') => Object.entries(o).flatMap(([k, v]) => (typeof v === 'number' ? [[at + k, v]] : v && typeof v === 'object' && !Array.isArray(v) ? flat(v, `${at}${k}.`) : []));
  const odd = new Set();
  const look = () => { for (const [k, v] of flat(r.s)) if (!Number.isFinite(v) && !/^near$/.test(k)) odd.add(`${r.s.mode} ${k}`); };
  r.run(6, (t) => ({ turn: t < 3 ? 1 : 0, pitch: 1, boost: true, brake: t > 4 ? 1 : 0 }), look);
  r.flight.setKinematic({ pos: r.flight.pos.clone(), heading: 1, bank: 0.26, speed: 90 });
  look();
  check('every number of the state is finite in a hard fight', odd.size === 0, [...odd].join(' '));
}

process.exitCode = bad ? 1 : 0;
