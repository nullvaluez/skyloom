/**
 * The door of the aircraft in the game as it stands (lib/fly/finish/foot/door.js): the real store, the real key event, and round it the things that ALWAYS exist while one flies: a lounge
 * nobody is in, a stage without a play, a replay that is off. "Is there one?" is the wrong question to each of them; the bed of the other checks has none and could not see that.
 */
import fs from 'node:fs';
import { Vector3 } from 'three';
import { TYPES, check, imp, world } from './_physics-world.mjs';

const listeners = []; window.addEventListener = (type, fn) => listeners.push([type, fn]); window.removeEventListener = () => {};
const { createDoor } = await imp('finish/foot/door.js'), { createSimHold } = await imp('sim-hold.js'), { useFlyStore } = await import('../../stores/fly-store.js'), { StageCamera } = await imp('finish/screens/stage-camera.js');
const { fillMotion } = await imp('finish/flight/state.js');
useFlyStore.setState({ screen: 'flight', phase: 'flying', hangarOpen: false, cameraMode: 'chase' });

/** Everything the door asks, as it is while somebody simply flies. */
function idle() {
  const sim = world('fighter', { terrain: () => 12 }), { flight, runtime } = sim;
  flight.pos.set(-8237000, 912, -4970000); Object.assign(flight, { heading: 0.4, speed: 120 }); // slow enough to climb over the side (exit/rules.js)
  const stage = new StageCamera(runtime).stage;
  Object.assign(runtime, {
    engine: { worldToGeo: sim.geoOf, getElevationAt: sim.elevation }, simHold: createSimHold(), origin: { anchor: { x: flight.pos.x, z: flight.pos.z } }, worldLoading: false,
    airportWatch: { active: false, glide: null, exit() {}, updateCamera() {} }, stage, titleCam: { active: false, needsSnap: false, stage }, replay: { state: 'off', taken: false, clip: {} }, arrival: { veil: 0, advance() {} },
    autopilot: { mode: 'off', disengage() {} }, input: { _el: null, padIndex: null, padHeld: {}, reset() {} }, chaseRig: { seedFrom() {}, snap() {} }, prompts: { push() {}, drop() {} }, finishFlight: { recording: { clear() {} } }, run: { state: 'idle' }, landing: { phase: 'none', events: [], after() {}, intend() {} }, deck: null, geo: new Vector3(-74, 40.7, 900),
  });
  const door = createDoor({ runtime }), step = (n = 1) => { for (let i = 0; i < n; i++) { runtime.foot.frame(1 / 60, { halted: false, cmd: { turn: 0, pitch: 0, roll: 0 } }); if (!runtime.foot.on) flight.step(1 / 60, { turn: 0, pitch: 0, roll: 0, brake: 0, speedPreset: 'cruise', power: 0 }, false); fillMotion(sim.state, flight, 1 / 60, { mode: runtime.foot.on ? 'away' : 'free', cmd: null, around: { near: Infinity, nearSide: 0, overWater: false }, sky: runtime.sky.air, cloud: 0 }); } };
  step(3);
  return { sim, runtime, flight, door, step };
}
const strike = (key, repeat = false) => { let eaten = false; const e = { key, repeat, target: {}, preventDefault() { eaten = true; }, stopImmediatePropagation() {} }; for (const [type, fn] of [...listeners]) if (type === 'keydown') fn(e); return eaten; }; // a browser, too, tells an event only to who listened when it came
const real = console.error, said = []; console.error = (...a) => said.push(a.map(String).join(' '));

const g = idle(); await g.door.load();
const eaten = strike('j'); g.step(2);
check('J opens the door in a flight like any other', eaten && g.runtime.foot.on && g.runtime.foot.mode === 'sill' && g.flight.away && !said.length, `${g.runtime.foot.mode}${said[0] ? `, ${said[0].slice(0, 200)}` : ''}`);
g.step(200); strike('escape'); g.runtime.foot.back(); g.step(4);
check('and Escape shuts it', !g.runtime.foot.on && !g.runtime.simHold.any(), `${g.runtime.foot.mode}, held by ${g.runtime.simHold.list().join(' ') || 'nobody'}${said.length ? `, ${said[0].slice(0, 300)}` : ''}`);

listeners.length = 0; const k = idle(); await k.door.load(); strike('j'); for (let i = 0; i < 75 && k.runtime.foot.mode !== 'fall'; i++) { if (i > 7) strike('j', true); k.step(4); }
check('J kept down goes straight out', k.runtime.foot.mode === 'fall', k.runtime.foot.mode);

// ---- each of them, when it is really going on, keeps it shut ----
const shut = [['somebody is in the lounge', (r) => { r.airportWatch.active = true; }], ['the hall is open', (r) => { r.stage.mode = 'hall'; }], ['the title has the camera', (r) => { r.titleCam.active = true; }], ['a replay runs', (r) => { r.replay.state = 'play'; }], ['a cloud covers a jump', (r) => { r.arrival.veil = 1; }], ['the world is loading', (r) => { r.worldLoading = true; }], ['another holds the flight', (r) => { r.simHold.add('nearby'); }],
  ['the map is open', () => useFlyStore.setState({ atlasOpen: true }), () => useFlyStore.setState({ atlasOpen: false })], ['the game is paused', () => useFlyStore.setState({ phase: 'paused' }), () => useFlyStore.setState({ phase: 'flying' })]];
const wrong = [];
for (const [name, on, off] of shut) { listeners.length = 0; const q = idle(); await q.door.load(); on(q.runtime); strike('j'); if (q.runtime.foot.on) wrong.push(name); off?.(); if (off) { strike('j'); if (!q.runtime.foot.on) wrong.push(`${name}, and no longer`); } q.door.dispose(); }
check('it stays shut while something else goes on', !wrong.length, wrong.length ? wrong.join(', ') : `${shut.length} things`);
// Whoever flies and presses J is answered, whatever the reason; where the keys belong to a menu, a map or a pause nobody says a word. (The owner, 28 December: "pressing J does nothing".)
{ const SAYS = new Set(['a replay runs', 'a cloud covers a jump', 'the world is loading', 'another holds the flight']), odd = [], words = []; for (const [name, on, off] of [...shut, ['he still rolls on the runway', (r) => { Object.defineProperty(r.operations, 'grounded', { value: true }); r.flight.speed = 30; }]]) { listeners.length = 0; const q = idle(); on(q.runtime); strike('j'); const { times, told } = q.runtime.foot.refuses ?? {}, says = SAYS.has(name) || /rolls/.test(name); if ((times === 1) !== says || (times ?? 0) > 1) odd.push(`${name}: ${times}`); if (told) words.push(`${told.why} / ${told.key} ${told.cure}`); off?.(); q.door.dispose(); }
  check('and says why it does, unless a menu has the keys', !odd.length, odd.length ? odd.join(', ') : words.join(' | ')); }
listeners.length = 0; const h = idle(); await h.door.load();
check('in the air E is not ours: it rolls', !strike('e') && !h.runtime.foot.on);
h.runtime.input.padHeld[1] = true; h.step(20); const early = h.runtime.foot.on; h.step(15);
check('B on a pad, held for half a second, is J', !early && h.runtime.foot.on);
console.error = real;

// ---- nobody asks "is there one?" of what is always there ----
const always = ['airportWatch', 'stage', 'titleCam', 'replay', 'arrival', 'run', 'landing', 'adventures', 'director', 'presentation', 'finishGame', 'finishFlight', 'input', 'wing'], dir = new URL('../../lib/fly/finish/foot/', import.meta.url), bad = [];
for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.js'))) for (const m of fs.readFileSync(new URL(f, dir), 'utf8').matchAll(new RegExp(`(!|&& |\\|\\| |\\()runtime\\.(${always.join('|')})(?=\\s*(\\)|&&|\\|\\||;|\\?[^.]))`, 'g'))) bad.push(`${f}: ${m[0]}`);
check('no file of foot takes an idle thing for a busy one', !bad.length, bad.join(', '));
check('and the bed knows all the aircraft', TYPES.length === 27);
