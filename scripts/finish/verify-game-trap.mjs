/** FINISH_GAME: a landing on the carrier as a medal (lib/fly/finish/game/trap.js), with PHYSICS' ship, wires and wheels and the game's service, in node. */
import { D, check, imp, world } from './_physics-world.mjs';

const { Deck, SLOPE } = await imp('finish/physics/deck.js');
const { shipSolid } = await imp('finish/physics/ship/solid.js');
const { registerBuildingLayer } = await imp('building-contact.js');
const { createGameService } = await imp('finish/game/service.js');
const { TRAP, judgeTrap } = await imp('finish/game/trap.js');
const { medalOf } = await imp('finish/game/landing.js');
const saves = await imp('finish/game/saves.js');
const { useFlyStore } = await import('../../stores/fly-store.js');

{
  const best = judgeTrap({ wire: 3, crossM: 0.5, sink: 2.9 });
  const poor = judgeTrap({ wire: 1, crossM: 9, sink: 8 });
  check('the third wire in the middle of the deck is an ace, the first one hard at its edge is nothing', medalOf(best.score) === 'ace' && medalOf(poor.score) === null, `${best.points.join('+')}, ${poor.points.join('+')}`);
  check('every time past the wires costs', judgeTrap({ wire: 3, crossM: 0, sink: 3, bolters: 2 }).score === 300 - 2 * TRAP.bolter);
}

const R = 6378137;
/** On the slope behind her, `out` m before the ramp, as PHYSICS' own offer puts one there. */
function sea(ac, { out = 2600, sail = 30, aside = 0, wind = 5 } = {}) {
  const sim = world(ac, { terrain: () => 0 });
  const { flight, runtime, core, state } = sim;
  const heading = 1.1;
  Object.assign(runtime.sky, { windX: -Math.sin(heading) * wind, windZ: Math.cos(heading) * wind });
  runtime.waterAt = () => true;
  const deck = (runtime.deck = new Deck({ x: 0, z: -4.9e6, heading, speed: 9, heave: 0.8, pitch: 0.6 / D, roll: 0.9 / D }));
  registerBuildingLayer(runtime, shipSolid(runtime));
  deck.update(sail);
  flight.latDeg = (2 * Math.atan(Math.exp(4.9e6 / R)) - Math.PI / 2) * D;
  const { strip, aim } = deck.plan;
  const [x, z] = Deck.beside(strip, -out, aside);
  flight.pos.set(deck.pos.x + (-x * deck.ahead.z - z * deck.ahead.x) * deck.k, deck.plan.height + (out + aim) * Math.tan(SLOPE / D) + core.wheels.clearance, deck.pos.z + (x * deck.ahead.x - z * deck.ahead.z) * deck.k);
  Object.assign(flight, { heading: deck.heading - strip.turn, pitch: 0, bank: 0, groundElev: 0, speed: flight.dynamics.crew.gear.approach * 1.3 });
  useFlyStore.setState({ aircraftId: ac, screen: 'flight', phase: 'flying', cameraMode: 'chase', hangarOpen: false });
  const store = useFlyStore.getState();
  const got = { shown: [], calls: [], films: [], said: [] };
  const waiting = [];
  Object.assign(runtime, {
    engine: { getElevationAt: () => 0 }, geo: { x: -160, y: 30 }, input: { speedPreset: 'slow', pressed: new Set(), consumePress(k) { return this.pressed.delete(k); }, padIndex: null },
    prompts: { push: (p) => got.said.push(p.text), drop() {} }, showResult: (r) => { if (r) got.shown.push(r); else got.calls.push('card away'); }, replay: { canReplay: true, offer: null }, director: { beat: (name, o) => got.films.push(o) },
    finishFlight: { event: (e) => waiting.push(e) }, ship: { board: (n) => { got.calls.push(`board ${n}`); return true; }, again: () => { got.calls.push('again'); return true; } },
  });
  const game = createGameService(runtime);
  sim.operations.tapEvents((e) => { if (e.type === 'touchdown') waiting.push(e); });
  const frame = (cmd = {}) => {
    const c = { turn: 0, pitch: 0, roll: 0, brake: 0, boost: false, speedPreset: runtime.input.speedPreset, ...cmd };
    game.input(c, { dt: 1 / 60, paused: false, controlsBlocked: false, flyState: store });
    state.events.length = 0;
    state.events.push(...waiting.splice(0));
    sim.frame(c);
    game.frame(1 / 60);
  };
  const land = (cmd) => { for (let i = 0; i < 60 * 90 && !got.shown.length; i++) frame(cmd); return got.shown[0] ?? null; };
  return { ...got, sim, runtime, game, frame, land, run: runtime.run };
}

{
  saves.forgetRuns();
  saves.markFirst();
  const s = sea('fighter');
  const r = s.land();
  check('whoever lets go is landed by her and told what it was', r?.courseId === 'carrier' && r.kind === 'landing' && !!r.medal && r.facts[0].label === 'Wire', r ? `${r.medal} ${r.score}: ${r.facts.map((f) => `${f.label} ${f.value} ${f.unit}`).join(', ')}` : s.said.join());
  const { face } = await imp('finish/screens/medal.js');
  const deck = face(...r.line);
  check('its medal shows the deck from above and the wire', deck.length === 17 && deck.every(([x, y]) => Math.hypot(x, y) <= 1.001) && Math.min(...deck.map((p) => p[1])) < -0.95 && deck.at(-1)[1] > 0.4, `${deck.length} points`);
  check('it is kept, and it counts for the paints', saves.bestLanding('carrier', 'fighter')?.score === r.score && saves.held('bronze') === 1 && JSON.stringify(saves.validateRuns(JSON.parse(JSON.stringify(saves.runs())))) === JSON.stringify(saves.runs()));
  check('its replay begins before the wire', s.runtime.flightState.t - s.runtime.replay.offer.from > TRAP.leadSec && s.films.at(-1).sec > 10);
  if (r.reward) { s.runtime.input.pressed.add('enter'); s.frame(); check('first the paint it opened', s.run.result.reward.worn === true && !s.calls.length, r.reward.name); }
  s.runtime.input.pressed.add('enter');
  s.frame();
  check('Enter: on to the catapult, and the card goes with the cut', s.calls.join() === 'card away,board 0' && s.run.state === 'idle', `${s.calls.join()} ${s.run.state}`);
}
{
  const s = sea('military', { sail: 47, wind: 8 });
  const r = s.land();
  s.runtime.input.pressed.add('backspace');
  s.frame();
  check('Backspace: once more behind her', !!r && s.calls.join() === 'card away,again' && s.run.state === 'idle', s.calls.join());
}
{
  const s = sea('fighter', { sail: 21 });
  let i = 0;
  while (!s.shown.length && i < 60 * 90) s.frame(i++ > 60 * 34 && i < 60 * 42 ? { turn: 0.12 * Math.sin(i / 20) } : {});
  check('with a hand on the stick there is more than silver', ['gold', 'ace'].includes(s.shown[0]?.medal) && !s.shown[0].note, `${s.shown[0]?.medal} ${s.shown[0]?.score}: ${s.shown[0]?.facts.map((f) => `${f.value} ${f.unit}`).join(', ')}`);
}
{
  const s = sea('f35', { sail: 12 });
  const r = s.land();
  for (let i = 0; i < 90; i++) s.frame();
  const stands = s.run.state;
  for (let i = 0; i < 3; i++) s.frame({ speedPreset: 'boost', boost: true });
  check('power takes the result away, nothing else does', !!r && stands === 'finished' && s.run.state === 'idle', `${stands} ${s.run.state}`);
}
{
  const all = [];
  for (const ac of ['fighter', 'military', 'f35']) for (const sail of [3, 21, 38, 66, 90]) for (const wind of [2, 9]) { const r = sea(ac, { sail, wind }).land(); all.push(r ? [r.score, r.medal, ...r.facts.map((f) => f.value)] : null); }
  const scores = all.filter(Boolean).map((a) => a[0]).sort((a, b) => a - b);
  const count = (m) => all.filter((a) => a?.[1] === m).length;
  check('with nobody at the stick she takes it every time, for silver at best', scores.length === all.length && count('ace') + count('gold') === 0 && count('silver') > all.length / 2, `${scores[0]} to ${scores.at(-1)}, middle ${scores[scores.length >> 1]}; gold ${count('gold')}, silver ${count('silver')}, bronze ${count('bronze')}, none ${count(null)}, missed ${all.length - scores.length}`);
  if (process.argv.includes('--all')) for (const a of all) console.log(a?.join(' '));
}
