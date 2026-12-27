/** The lamps in the runway (lib/fly/finish/landing/marks.js) on landings flown with one key: what they show must be where it happens, and nothing may pop. */
import { PerspectiveCamera } from 'three';
import { COURSE, RUNWAY, check, imp, world } from './_physics-world.mjs';

const { airportPoint } = await imp('operations-airports.js');
const { createLanding } = await imp('finish/landing/service.js');
const { createLandingMarks, MARKS } = await imp('finish/landing/marks.js');
const camera = new PerspectiveCamera(50, 32 / 9, 0.5, 1e6);
const picture = { exposure: 2, sunDeg: -20 };
const near = (v, to) => Math.hypot(v.x - to[0], v.y - to[1], v.z - to[2]) < 0.12;

function fly(type, { out = 6500, high = 380, keys = () => ({ brake: 1 }), sec = 260, more, again = true } = {}) {
  const s = world(type);
  const { flight: f, runtime } = s;
  runtime.input = { speedPreset: 'cruise' };
  runtime.landing = createLanding({ runtime });
  runtime.origin ??= { anchor: { x: 0, z: 0 } };
  more?.(runtime);
  const marks = createLandingMarks({ runtime });
  const { uBox, uBar, uEdge, uWave, uBoxHue, uBarHue } = marks.uniforms;
  const p = airportPoint(RUNWAY, (RUNWAY.thresholdA || 0) - out, 0);
  f.pos.set(p.x, RUNWAY.a.elevation + high, p.z);
  Object.assign(f, { heading: COURSE, pitch: 0, bank: 0, speed: f.cfg.speeds.cruise });
  const r = { type, jump: 0, slide: 0, jerk: 0, off: null, box: 0, taken: null, lit: null, slot: null, amber: false, hues: new Set(), touch: null, stand: null, ms: 0, frames: 0 };
  const was = [0, 0, 0, 0, 0];
  let bar = 0;
  let lit = 0;
  let pace = 0;
  for (let q = 0; q < sec * 60; q++) {
    const leave = again && r.stand && s.t - r.stand.t > 7;
    if (leave) runtime.input.speedPreset = 'boost';
    s.frame({ speedPreset: runtime.input.speedPreset, ...(leave ? { boost: 1 } : keys(s.t, runtime.landing, s)) });
    const L = runtime.landing;
    camera.position.set(f.pos.x - runtime.origin.anchor.x, f.pos.y + 8, f.pos.z - runtime.origin.anchor.z);
    camera.updateMatrixWorld();
    const t0 = performance.now();
    marks.update(1 / 60, camera, 5120, 1440, picture);
    r.ms += performance.now() - t0;
    r.frames++;
    if (Math.min(lit, marks.state.bar) > 0.05 && Math.abs(uBar.value.x - bar) > r.slide) Object.assign(r, { slide: Math.abs(uBar.value.x - bar), slides: `${L.phase} ${L.since.toFixed(2)} s, lit ${lit.toFixed(2)}` }); // m the burning bar goes in one picture
    if (Math.min(lit, marks.state.bar) > 0.05) r.jerk = Math.max(r.jerk, Math.abs(Math.abs(uBar.value.x - bar) - pace));
    pace = Math.min(lit, marks.state.bar) > 0.05 ? Math.abs(uBar.value.x - bar) : 0;
    bar = uBar.value.x;
    lit = marks.state.bar;
    const now = [uBox.value.w, uBar.value.w, uEdge.value.w, uWave.value.y, uWave.value.w]; // what the card gets, not what the states say
    now.forEach((v, i) => { if (Math.abs(v - was[i]) > r.jump) Object.assign(r, { jump: Math.abs(v - was[i]), jumps: `${['box', 'bar', 'edge', 'wake', 'run'][i]} ${L.phase}` }); was[i] = v; });
    r.box = Math.max(r.box, marks.state.box);
    if (L.phase === 'approach') r.taken ??= s.t;
    if (r.taken !== null && marks.state.box > 0.9) r.lit ??= s.t - r.taken;
    if (marks.state.slot && L.phase === 'approach') r.slot ??= { t: s.t - r.taken, along: L.along, fast: L.fast };
    if (marks.state.box > 0.9 && L.fast > 0.3 && near(uBoxHue.value, MARKS.hues.amber)) r.amber = true;
    for (const [name, h] of Object.entries(MARKS.hues)) if (marks.state.bar > 0.5 && near(uBarHue.value, h)) r.hues.add(name);
    if (L.phase === 'roll') r.touch ??= { box: uBox.value.x, at: L.result.along, green: near(uBoxHue.value, MARKS.hues.green) };
    if (L.phase === 'stopped') { r.stand ??= { bar: uBar.value.x, at: L.along, t: s.t }; if (s.t - r.stand.t > 6.5) { r.invites ??= marks.state.at === 'off' && marks.state.bar > 0.4; if (!again) break; } else if (s.t - r.stand.t > 2.5) r.dark ||= marks.state.bar < 0.03; }
    if (L.phase === 'off') { if (L.off) r.off = { bar: uBar.value.x, says: L.off.along, lit: marks.state.bar, along: L.along, seen: (r.off?.seen ?? []).concat(uBar.value.x) }; else if (r.off) r.off.gone ??= s.t; }
    if (r.off?.gone && s.t - r.off.gone > 3) { r.off.after = marks.state.bar; break; }
    if (!r.off && L.along > L.strip?.length + 1500) break;
  }
  r.ms /= r.frames;
  marks.dispose();
  return r;
}

const all = ['fighter', 'military', 'airliner', 'prop'].map((t) => fly(t));
const say = (f) => all.map((r) => `${r.type} ${f(r)}`).join(', ');
check('the box lies where the wheels meet the runway', all.every((r) => r.touch && Math.abs(r.touch.box - r.touch.at) < MARKS.half), say((r) => r.touch && `${(r.touch.box - r.touch.at).toFixed(0)} m`));
check('the bar lies where the aircraft stands', all.every((r) => r.stand && Math.abs(r.stand.bar - r.stand.at) < 12), say((r) => r.stand && `${(r.stand.bar - r.stand.at).toFixed(1)} m`));
check('within a second of taking it the runway is awake and the box burns', all.every((r) => r.lit < 1), say((r) => `${r.lit?.toFixed(2)} s`));
check('amber while it is too fast, green once in the slot and still at the touch', all.every((r) => r.slot && r.slot.fast < 0.1) && all[0].amber && all.every((r) => r.touch.green), say((r) => r.slot && `${r.slot.t.toFixed(0)} s, ${(-r.slot.along).toFixed(0)} m before it`));
check('nothing pops: no light rises or falls by more than a quarter in one picture', all.every((r) => r.jump < 0.25), say((r) => `${r.jump.toFixed(2)} (${r.jumps})`));
check('it goes dark under an aircraft that stands, and then shows where it would leave the ground', all.every((r) => r.dark && r.invites), say((r) => `${r.dark} ${r.invites}`));
// 15 m: at 70 m/s the light trails a place that drifts by 12 m (measured); the aircraft over it is longer than that.
check('off again: the bar burns where landing.off says until the wheels leave the ground, and is out three seconds later', all.every((r) => r.off && Math.abs(r.off.bar - r.off.says) < 15 && r.off.lit > 0.9 && r.off.after < 0.05), say((r) => r.off && `${(r.off.bar - r.off.says).toFixed(1)} m`));
console.log('      for HANDS, landing.off against where the wheels did leave: ' + say((r) => r.off && `a second into the roll ${(r.off.seen[60] - r.off.along).toFixed(0)} m, at the last ${(r.off.says - r.off.along).toFixed(0)} m`));
check('a burning bar never leaps: twenty metres in one picture at the most, and gently begun', all.every((r) => r.slide < 20 && r.jerk < 6), say((r) => `${r.slide.toFixed(1)} m a picture (${r.slides}), begun with ${r.jerk.toFixed(1)}`));
check('a frame of it costs next to nothing', all.every((r) => r.ms < 0.05), say((r) => `${r.ms.toFixed(4)} ms`));
// The take-off: landing.off comes from the flight; here it is given by hand, so this proves the drawing and nothing about the numbers.
{
  const s = world('fighter'), { runtime, flight: f } = s, { stripOf } = await imp('finish/landing/ahead.js');
  runtime.origin ??= { anchor: { x: 0, z: 0 } };
  const strip = stripOf(RUNWAY, false), L = (runtime.landing = { phase: 'off', since: 1, strip, along: 100, cross: 0, height: 0, error: 0, fast: 0, slot: 0, foot: 0, verdict: 'good', events: [], touch: { along: 0 }, stop: { along: 0 }, off: null });
  const marks = createLandingMarks({ runtime }), { uBar, uBarHue, uWave } = marks.uniforms, run = (sec) => { let jump = 0; for (let i = 0; i < sec * 60; i++) { const x = uBar.value.x, lit = marks.state.bar; marks.update(1 / 60, camera, 5120, 1440, picture); if (lit > 0.05) jump = Math.max(jump, Math.abs(uBar.value.x - x)); } return jump; };
  camera.position.copy(f.pos); camera.updateMatrixWorld();
  run(0.5);
  const dark = marks.state.bar === 0;
  L.off = { along: 900, spare: 1200 };
  const jump = run(1), there = uBar.value.x, good = near(uBarHue.value, MARKS.hues.green);
  L.off = { along: strip.length + 200, spare: -200 };
  run(1.5);
  const red = near(uBarHue.value, MARKS.hues.red), past = uBar.value.x > strip.length;
  L.off = null;
  L.phase = 'none';
  run(3);
  const gone = !marks.group.visible;
  // A runway offered: one quiet run of light down its edges, and never again for the same one.
  const offer = (reverse) => { Object.assign(L, { phase: 'offer', strip: stripOf(RUNWAY, reverse), since: 0 }); let most = 0; for (let i = 0; i < 240; i++) { marks.update(1 / 60, camera, 5120, 1440, picture); if (marks.group.visible) most = Math.max(most, uWave.value.w); } const out = !marks.group.visible; Object.assign(L, { phase: 'none', strip: null }); run(0.5); return { most, out }; };
  const [first, again, other] = [offer(false), offer(false), offer(true)];
  check('a runway that is offered answers once, quietly, and is dark again within four seconds', first.most > 0.3 && first.most < 0.8 && first.out && again.most === 0 && other.most > 0.3, `${first.most.toFixed(2)}, again ${again.most.toFixed(2)}, its other end ${other.most.toFixed(2)}`);
  check('a take-off that is too long (its numbers given): the bar lies where the wheels leave the ground, red past the end, dark before and after', dark && Math.abs(there - 900) < 1 && jump < 1 && good && red && past && gone, `${there.toFixed(0)} m, dark ${dark}, green ${good}, red ${red}, gone ${gone}`);
}
const course = fly('fighter', { more: (runtime) => { runtime.finishGame = { session: { course: { runway: {} } } }; } });
check("a landing of GAME's has its own box: here only the bar", course.box === 0 && course.stand, `box ${course.box}`);
