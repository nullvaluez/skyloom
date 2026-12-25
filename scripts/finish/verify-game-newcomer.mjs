/**
 * FINISH_GAME: somebody who has never flown, on a line, with the game's own service in node (fixtures/newcomer.mjs is the
 * hand). He gets through and has something for it; who is good is soon alone with the aircraft; who leaves is let go.
 */
import { readFileSync } from 'node:fs';
import { createNewcomer } from './fixtures/newcomer.mjs';
import { createStage, imp } from './fixtures/flight-stage.mjs';

const { createGameService } = await imp('finish/game/service.js');
const { LINES } = await imp('finish/game/catalog.js');
const { toScene } = await imp('finish/game/line.js');
const saves = await imp('finish/game/saves.js');
const { useFlyStore } = await import('../../stores/fly-store.js');
let bad = 0;
const check = (name, ok, detail = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === '' ? '' : `: ${detail}`}`); };
for (const l of LINES) l.load = async () => JSON.parse(readFileSync(new URL(`../../lib/fly/finish/game/courses/${l.id}.json`, import.meta.url)));
const wrap = (a) => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;

/** One flight of a line. fly(see, sec) -> the stick, or a newcomer's hand by its seed. Ends with the result, or after `sec`. */
async function flight(id, { seed = 1, burner = true, fly = null, sec = 260, silver = 0, craft = 'fighter', first = false } = {}) {
  const entry = LINES.find((l) => l.id === id);
  saves.forgetRuns();
  if (!first) saves.markFirst();
  for (let i = 0; i < silver; i++) saves.keepRun(`line-${i}`, 'fighter', { timeMs: 5000, medal: 'silver', splits: [0, 5000], misses: 0, clean: 1 }, null, 1);
  useFlyStore.setState({ aircraftId: craft });
  const stage = createStage({ id: craft, lat: entry.lat, aspect: 16 / 9 });
  const { flight: f, runtime, service, store } = stage;
  const at = toScene(entry.lat, entry.lon);
  const said = [];
  Object.assign(store, { hangarOpen: false });
  f.pos.set(at.x, 500, at.z);
  Object.assign(f, { latDeg: entry.lat, speed: 180 });
  Object.assign(runtime, {
    flight: f, geo: { x: entry.lon, y: entry.lat }, operations: { phase: 'airborne', profile: null, grounded: false }, crashSys: { disarm() {} }, chaseRig: stage.chase, input: stage.input,
    engine: { getElevationAt: () => 0 }, prompts: { push: (p) => said.push(p), drop() {} }, showResult() {},
    warpToGeo(lat, lon, { altM, headingRad }) { const p = toScene(lat, lon); f.pos.set(p.x, altM, p.z); Object.assign(f, { heading: headingRad, pitch: 0, bank: 0, speed: 180 }); store.warpEpoch++; return true; },
  });
  const game = createGameService(runtime);
  const { run } = runtime;
  let cmd = {};
  const { input, view } = service;
  service.input = (c, ctx) => { input(c, ctx); game.input(c, ctx); cmd = c; };
  service.view = (...a) => { game.frame(1 / 60); view(...a); };
  for (let i = 0; i < 80; i++) stage.frame(1 / 60, {});
  await new Promise((r) => setTimeout(r, 20));
  if (!first) {
    run.start(id);
    await new Promise((r) => setTimeout(r, 20));
    said.length = 0;
  }
  const hand = createNewcomer({ seed });
  let helped = 0;
  let ticks = 0;
  let t = 0;
  for (; t < sec && run.state !== 'finished' && !(t > 3 && run.state === 'idle'); t += 1 / 60) {
    const s = game.session;
    let stick = {};
    if (s) {
      const { frame, line } = s.course;
      const c = f.dynamics.core;
      const me = { x: (f.pos.x - frame.x) / frame.k, y: f.pos.y, z: (f.pos.z - frame.z) / frame.k };
      const { gates, next } = s.run;
      let to = gates[Math.min(next, gates.length - 1)].c;
      if (Math.hypot(to.x - me.x, to.y - me.y, to.z - me.z) < 1.1 * f.speed && next + 1 < gates.length) to = gates[next + 1].c;
      // Where the line does not lead straight to the ring he follows the line.
      const by = line.at(s.run.s + 1.6 * f.speed, {});
      const way = (p) => Math.atan2(p.x - me.x, me.z - p.z);
      if (Math.abs(wrap(way(to) - way(by))) > 0.12) to = by;
      const see = { az: wrap(way(to) - Math.atan2(c.vel.x, -c.vel.z)), el: Math.atan2(to.y - me.y, Math.hypot(to.x - me.x, to.z - me.z)) - c.gamma };
      stick = fly ? fly(see, t, s) : hand(1 / 60, see);
      if (burner) stick = { ...stick, boost: Math.abs(see.az) < 0.25 };
    }
    stage.frame(1 / 60, stick);
    if (run.state === 'running') { helped += cmd.guide?.share ?? 0; ticks++; }
  }
  const out = { r: run.result, state: run.state, helped: helped / Math.max(1, ticks), said, sec: t, hand: game.session?.hand, missed: run.missed };
  game.dispose();
  return out;
}

for (const id of ['manhattan', 'falls', 'columbus']) {
  const all = [];
  for (const seed of [1, 2, 3]) all.push(await flight(id, { seed }));
  const text = all.map(({ r, state, helped }) => (r ? `${(r.timeMs / 1000).toFixed(1)} s ${r.medal ?? 'nothing'}, ${r.misses} missed, helped ${(100 * helped).toFixed(0)} %` : state)).join('; ');
  check(`${id}: who has never flown gets through, and mostly with bronze`, all.every(({ r }) => r && r.misses < 10) && all.filter(({ r }) => r?.medal).length >= 2, text);
  check('  and it was he who flew', all.every(({ helped }) => helped < 0.55));
}
{
  const s = await flight('manhattan', { burner: false, sec: 40 });
  check('who never asks for power is told of it once', s.said.length === 1 && s.said[0].key === 'Shift' && s.said[0].text === 'Full power', s.said.map((p) => p.text).join(' | '));
  const lit = await flight('manhattan', { sec: 40 });
  check('who does, is not', lit.said.length === 0, lit.said.map((p) => p.text).join(' | '));
  const soars = await flight('manhattan', { craft: 'glider', burner: false, sec: 90 });
  const begins = await flight('manhattan', { craft: 'glider', first: true, burner: false, fly: () => ({}), sec: 90 });
  check('nobody speaks of power to a glider, on a line or in the first minute', soars.said.length === 0 && begins.said.map((p) => p.text).join() === 'Follow the line', [soars, begins].map(({ said, state }) => `${said.map((p) => p.text).join(', ') || 'nothing said'} (${state})`).join(' | '));
}
{
  const gone = await flight('manhattan', { burner: false, fly: (see, t) => ({ turn: t > 14 && t < 18 ? 1 : 0 }), sec: 60 }); // a hard turn away, and then nothing
  check('whoever pulls away is let go within seconds', gone.state === 'idle' && gone.sec < 32, `${gone.state} after ${(gone.sec - 14).toFixed(0)} s`);
  const idle = await flight('manhattan', { burner: false, fly: () => ({}) });
  check('whoever lets go of everything is carried through', idle.r?.misses === 0 && idle.r.medal === null, `${(idle.r?.timeMs / 1000).toFixed(0)} s, ${idle.r?.misses} missed`);
  const alone = await flight('manhattan', { silver: 3, sec: 5 });
  check('after three lines in silver nobody helps any more', alone.hand === 0 && alone.helped === 0);
}
console.log(bad ? `\n${bad} FAILED` : '\nall passed');
process.exit(bad ? 1 : 0);
