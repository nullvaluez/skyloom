/**
 * FINISH_GAME: landings (lib/fly/finish/game/landing.js) on PHYSICS's own wheels, in node: the rules, the files, the
 * saves, and a whole session with the game's service from Enter to the medal. `--full` (before a hand-in) lands every
 * aircraft at every runway it is offered.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { TYPES, check, imp, world } from './_physics-world.mjs';

const { registerAirport, OPERATIONS_AIRPORTS } = await imp('operations-airports.js');
const { ALL_LANDINGS, ALL_LINES, LANDINGS, LINES, lineNear } = await imp('finish/game/catalog.js');
const { courseFor, unpackCourse } = await imp('finish/game/course.js');
const { LANDING, Landing, crossWind, figures, judge, medalOf, nextOf, onRunway } = await imp('finish/game/landing.js');
const { toGeo, toScene } = await imp('finish/game/line.js');
const { createGameService } = await imp('finish/game/service.js');
const saves = await imp('finish/game/saves.js');
const records = await imp('finish/game/records.js');
const { useFlyStore } = await import('../../stores/fly-store.js');

const FULL = process.argv.includes('--full');
const here = (p) => new URL(`../../${p}`, import.meta.url);
const near = (a, b, e) => Math.abs(a - b) <= e;
const file = (id) => JSON.parse(readFileSync(here(`lib/fly/finish/game/approaches/${id}.json`), 'utf8'));

// ---- 1. the rules ---------------------------------------------------------------------------------------------------
{
  const best = judge({ sink: 0.25, crossM: 0.4, alongM: 305 });
  const poor = judge({ sink: 2.8, crossM: -14, alongM: 1100 });
  check('three numbers, a hundred points each', best.sum === 300 && poor.sum === 0, `${best.points.join('+')}, ${poor.points.join('+')}`);
  check('whoever floats by nature is given room for it', judge({ sink: 0.4, crossM: 0, alongM: 700 }, 400).sum > judge({ sink: 0.4, crossM: 0, alongM: 700 }, 20).sum + 40);
  check('medals in order', [290, 275, 225, 160, 100].map(medalOf).join() === 'ace,gold,silver,bronze,' && nextOf(225).medal === 'gold' && nextOf(null).medal === 'bronze' && nextOf(300) === null);
  const strip = { at: [0, 0, 0], heading: Math.PI / 2, wide: 40, length: 2000 }; // to the east
  const p = onRunway(strip, { x: 300, z: 5 });
  check('right of the middle is right', near(p.alongM, 300, 1e-6) && near(p.crossM, 5, 1e-6) && p.on && !onRunway(strip, { x: 300, z: 25 }).on);
  check('wind from the left pushes to the right', crossWind(strip, { x: 0, z: 10 }) > 19);
  const words = figures({ sink: 0.6, crossM: -1.5, alongM: 340, windKt: -14 });
  check('read in the units of the flight display', words.map((w) => `${w.value} ${w.unit}`).join(', ') === '120 ft/min, 5 ft left, 131 ft long, 14 kt from the right', words.map((w) => `${w.value} ${w.unit}`).join(', '));
  check('and no word of a wind nobody felt', figures({ sink: 0.6, crossM: 0, alongM: 300, windKt: 3 }).length === 3);
  const c = unpackCourse(file('home'));
  const { gates } = courseFor(c, 'fighter');
  const at = { sink: 0.5, crossM: 0, alongM: 320, windKt: 0 };
  const fly = (then) => { const r = new Landing({ line: c.line, gates }); r.touch(at, true); return then(r) ?? r; };
  const roll = (r, sec, v, on = true, up = false) => { let out = null; for (let i = 0; i < sec * 60; i++) out ??= r.roll(1 / 60, v, on, up); return out; };
  const good = fly((r) => roll(r, 12, 10));
  const hop = fly((r) => { r.touch({ ...at, sink: 1.2 }, true); return roll(r, 12, 10); });
  const back = fly((r) => { r.setBack(); r.touch(at, true); return roll(r, 12, 10); });
  const off = fly((r) => roll(r, 12, 10, false));
  const round = fly((r) => { roll(r, 1, 60); roll(r, 5, 70, true, true); });
  const wind = fly((r) => { r.touched.windKt = 20; return roll(r, 12, 10); });
  check('a hop costs, a contact costs more, off the runway there is no medal', good.score > hop.score + 20 && good.score === back.score + 45 && off.medal === null && good.medal === 'gold', [good, hop, back, off].map((r) => `${r.score} ${r.medal}`).join(', '));
  check('wind across is worth points', wind.score === good.score + 23, `${wind.score}`);
  check('who goes round after a touch is not judged', round.state === 'left' && round.result === null);
}

// ---- 2. the files, the catalogue, the saves ----------------------------------------------------------------------------
check('every landing in the catalogue has its file', readdirSync(here('lib/fly/finish/game/approaches')).filter((f) => f.endsWith('.json')).sort().join() === ALL_LANDINGS.map((l) => `${l.id}.json`).sort().join());
for (const l of LANDINGS) {
  const c = unpackCourse(file(l.id));
  const box = c.gates.at(-1);
  const end = onRunway(c.runway, box.c);
  check(`${l.name}: the catalogue, the aircraft and the box agree`, Object.keys(c.par).sort().join() === [...l.craft].sort().join() && Math.hypot(c.origin[0] - l.lat, c.origin[1] - l.lon) < 1e-3 && near(c.facts.km, l.km, 0.1) &&
    box.lies && near(end.alongM, LANDING.aimM, 6) && Math.abs(end.crossM) < 3 && l.after.every((id) => ALL_LINES.some((o) => o.id === id)), `${Object.keys(c.par).length} aircraft, box ${end.alongM.toFixed(0)} m in, ${end.crossM.toFixed(1)} m beside`);
}
{
  saves.forgetRuns();
  const r = { score: 268, medal: 'gold', sink: 0.6123, crossM: 1.2, alongM: 340, windKt: 4 };
  check('a landing is kept, a worse one is not', saves.keepLanding('home', 'fighter', r, 5) && !saves.keepLanding('home', 'fighter', { ...r, score: 250 }, 6) && saves.bestLanding('home', 'fighter').score === 268);
  const text = JSON.stringify(saves.runs());
  const again = saves.validateRuns(JSON.parse(text));
  check('and comes back from a save as it was', JSON.stringify(again) === text, text);
  const spoilt = JSON.parse(text);
  spoilt.landings.home.prop = { score: 'x' };
  spoilt.landings['<b>'] = {};
  check('a damaged row costs only itself', Object.keys(saves.validateRuns(spoilt).landings.home).join() === 'fighter');
  check('an old save without landings stays readable', saves.validateRuns({ version: 1, lines: {}, first: true }).first === true);
  const row = records.courses().find((c) => c.id === 'home');
  check('the globe is told of it', row.kind === 'landing' && row.medal === 'gold' && row.bestScore === 268 && row.placeId === 'columbus-practice');
  saves.forgetRuns();
}

// ---- 3. a session: the game's service over PHYSICS's world ---------------------------------------------------------------
const regions = readdirSync(here('public/data/runways/v1/regions')).flatMap((f) => JSON.parse(readFileSync(here(`public/data/runways/v1/regions/${f}`), 'utf8')).airports ?? []);
const rows = new Map(LANDINGS.map((l) => [l.id, unpackCourse(file(l.id))]));
for (const l of LANDINGS) l.load = async () => file(l.id);

/** One flight of the bot down a landing. wind: [across from the left, against] of Kennedy's 13R, kt. */
async function session(id, ac, { wind = [0, 0], hand = null, sec = 260 } = {}) {
  const course = rows.get(id);
  if (!OPERATIONS_AIRPORTS.some((a) => a.id === course.runway.id)) registerAirport(regions.find((a) => a.id === course.runway.id));
  const height = course.runway.at[1];
  const sim = world(ac, { wind, terrain: () => height - 0.4 });
  const { flight, runtime, operations, state } = sim;
  const at = toScene(course.origin[0], course.origin[1]);
  flight.pos.set(at.x - 4000, height + 500, at.z - 4000);
  Object.assign(flight, { latDeg: course.origin[0], heading: 1, pitch: 0, bank: 0, speed: 150 });
  useFlyStore.setState({ aircraftId: ac });
  const store = { screen: 'flight', phase: 'flying', cameraMode: 'chase', warpEpoch: 0, aircraftId: ac };
  const said = [];
  const shown = [];
  const films = [];
  const out = { sim, said, shown, films, store, height, warps: 0 };
  Object.assign(runtime, {
    engine: { getElevationAt: () => height }, geo: { x: 0, y: 0 }, input: { speedPreset: 'cruise', pressed: new Set(), consumePress(k) { return this.pressed.delete(k); }, padIndex: null },
    prompts: { push: (p) => said.push(p.text), drop() {} }, showResult: (r) => { if (r) shown.push(r); }, replay: { canReplay: true, offer: null }, director: { beat: (name, o) => films.push(o) },
    warpToGeo(lat, lon, { altM, headingRad }) { out.warps++; const p = toScene(lat, lon); flight.pos.set(p.x, altM, p.z); Object.assign(flight, { latDeg: lat, heading: headingRad, pitch: 0, bank: 0, speed: 150 }); store.warpEpoch++; return true; },
  });
  saves.markFirst(); // somebody who has been here before
  const game = createGameService(runtime);
  const { run } = runtime;
  const waiting = [];
  operations.tapEvents((e) => { if (e.type === 'touchdown') waiting.push(e); });
  const frame = (cmd = {}) => {
    const c = { turn: 0, pitch: 0, roll: 0, brake: 0, boost: false, speedPreset: runtime.input.speedPreset, ...cmd };
    game.input(c, { dt: 1 / 60, paused: false, controlsBlocked: false, flyState: store });
    state.events.length = 0;
    state.events.push(...waiting.splice(0));
    sim.frame(c);
    const g = toGeo(flight.pos.x, flight.pos.z);
    runtime.geo.x = g.lon;
    runtime.geo.y = g.lat;
    game.frame(1 / 60);
  };
  const go = (s, until = () => false, cmd) => { for (let i = 0; i < s * 60 && !until(); i++) frame(typeof cmd === 'function' ? cmd() : cmd); };
  Object.assign(out, { game, run, frame, go });
  if (hand) { await hand(out); return out; }
  game.pilot = { push: 0.86 };
  go(0.5);
  if (!run.start(id)) throw Error(`${id} did not start in the ${ac}`);
  await new Promise((r) => setTimeout(r, 40));
  go(sec, () => run.state === 'finished' || (run.state === 'idle' && sim.t > 2));
  return out;
}

{
  const s = await session('home', 'fighter', { hand: async ({ go, run, said, game, sim }) => {
    sim.runtime.input.speedPreset = 'slow';
    go(3);
    check('slowed down near a runway with a story, one is told of it', said.length === 1 && said[0] === 'Land at KOSU 27L', said.join(' | '));
    sim.runtime.input.pressed.add('enter');
    go(0.1);
    await new Promise((r) => setTimeout(r, 40));
    game.pilot = { push: 0.86 };
    go(0.2);
    check('Enter sets one on the way in, slow', run.state === 'running' && run.kind === 'landing' && run.weather === true && sim.runtime.input.speedPreset === 'slow' && sim.flight.speed > 80 && run.next.y > 300, `${(sim.flight.speed * 1.944).toFixed(0)} kt, ${run.next?.y.toFixed(0)} m`);
    let wheels = null;
    go(200, () => { wheels ??= run.touch; return run.state === 'finished'; });
    check('the wheels say one number the moment they touch', /^\d+$/.test(wheels?.value) && wheels.unit === 'ft/min', `${wheels?.value} ${wheels?.unit}`);
  } });
  const { run, shown, films, game, sim } = s;
  const r = run.result;
  check('hands off from the final it is a silver landing or better', run.state === 'finished' && ['silver', 'gold'].includes(r.medal) && r.score >= 210, `${r?.score} ${r?.medal}, ${r?.facts.map((f) => `${f.value} ${f.unit}`).join(', ')}, ${sim.t.toFixed(0)} s`);
  check('SCREENS is shown it, without a clock', shown.length === 1 && r.kind === 'landing' && r.timeMs === null && r.facts.length >= 3 && r.isBest === true && run.timeMs === null && run.ringCount === 0);
  check('it is filmed from the grass, and R begins before the wheels', films.at(-1).first?.id === 'finish' && sim.runtime.replay.offer.from < sim.state.t - 8, `${(sim.state.t - sim.runtime.replay.offer.from).toFixed(0)} s back`);
  s.go(25);
  check('it stops by itself and stays', sim.flight.speed < 0.5 && run.state === 'finished', `${sim.flight.speed.toFixed(1)} m/s`);
  sim.runtime.input.pressed.add('enter');
  s.go(0.2);
  check('a first medal brings a paint, and Enter puts it on', r.reward?.name === 'Century' && run.result.reward.worn === true && run.state === 'finished', `${r.reward?.name}, ${run.state}`);
  sim.runtime.input.pressed.add('enter');
  const { warps } = s;
  s.go(0.2);
  check('Enter: again, in the air at once', s.warps === warps && run.state === 'running' && !sim.operations.grounded && sim.flight.agl > 200 && game.session.run.touched === null, `${sim.flight.agl.toFixed(0)} m, ${sim.operations.phase}`);
  game.pilot = null;
  s.go(6, undefined, { speedPreset: 'cruise' });
  run.leave();
  s.go(0.1);
  check('leaving is leaving', run.state === 'idle');
  game.dispose();
}
{
  saves.forgetRuns();
  const s = await session('canarsie', 'fighter');
  for (let i = 0; i < 2 && !s.run.result?.next; i++) {
    s.run.restart();
    s.go(0.2);
    s.go(260, () => s.run.state === 'finished');
  }
  const { next } = s.run.result;
  check('after Kennedy a jet with a hook is told of the carrier off Long Beach', next?.id === 'carrier' && next.why === 'The carrier lies off Long Beach', JSON.stringify(next));
  const { warps } = s;
  s.run.start('carrier');
  check('and goes there: four kilometres off, she ahead', s.warps === warps + 1 && s.run.state === 'idle' && s.sim.operations.phase === 'airborne' && Math.abs(s.sim.flight.latDeg - 40.471) < 0.01, `${s.sim.flight.latDeg.toFixed(3)}, ${s.sim.operations.phase}`);
  s.game.dispose();
}
{
  // Down, and straight up again: nobody is judged for a touch and go.
  const s = await session('home', 'bizjet', { hand: async ({ go, run, game, sim }) => {
    game.pilot = { push: 0.86 };
    go(0.5);
    run.start('home');
    await new Promise((r) => setTimeout(r, 40));
    go(220, () => !!run.touch);
    game.pilot = null;
    go(1);
    sim.runtime.input.speedPreset = 'boost';
    go(25, () => run.state === 'idle', { boost: true, powerPreset: 2 });
  } });
  check('a touch and go is flying on, not a landing', s.run.state === 'idle' && s.shown.length === 0 && !s.sim.operations.grounded, `${s.run.state}, ${s.sim.operations.phase}, ${s.sim.flight.agl.toFixed(0)} m`);
  s.game.dispose();
}
if (FULL) {
  for (const l of LANDINGS) {
    const line = [];
    const trouble = [];
    for (const ac of TYPES.filter((t) => l.craft.includes(t))) {
      for (const wind of [[0, 0], [14, 6]]) {
        saves.forgetRuns();
        const s = await session(l.id, ac, { wind });
        const r = s.run.result;
        line.push(`${ac}${wind[0] ? ' in wind' : ''} ${r ? `${r.score} ${r.medal} (${r.facts.map((f) => f.value).join(' ')})` : 'nothing'}`);
        if (!r?.medal || (!wind[0] && r.score < 200)) trouble.push(line.at(-1));
        s.game.dispose();
      }
    }
    check(`${l.name}: every aircraft offered it lands there, hands off, in still air and with 14 knots across`, trouble.length === 0, trouble.join('; '));
    console.log(`      ${line.join(', ')}`);
  }
}
check('the runway of the place is found, and only near it', lineNear(40.08, -83.07, 'fighter', 14, LANDINGS)?.entry.id === 'home' && lineNear(39.5, -83.07, 'fighter', 14, LANDINGS) === null);
console.log(process.exitCode ? '\nFAILED' : '\nall passed');
process.exit(process.exitCode ?? 0);
