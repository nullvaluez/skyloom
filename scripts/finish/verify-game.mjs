/**
 * FINISH_GAME: courses, rules, ghosts, saves and the first minute, measured in node with the game's own flight core.
 * The check list runs the short form: the data of every course, the rules, saves, one line in two aircraft, the first
 * seconds of a session. `--full` (GAME, before a hand-in) flies every line in every aircraft, the first minute from every
 * side of every place, and a whole evening of a player frame by frame.
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { createStage, imp } from './fixtures/flight-stage.mjs';

const kept = new Map();
const localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) };
globalThis.localStorage = globalThis.window.localStorage = localStorage; // node has one of its own, without a memory
const { AIRFRAMES } = await imp('finish/flight/airframes.js');
const { AIRLINERS } = await imp('finish/aircraft/airliners.js');
const { FlightModel } = await imp('flight-model.js');
const { resolveAircraft } = await imp('player-aircraft.js');
const { DESTINATIONS } = await imp('destinations.js');
const { Line, frameAt, toGeo, toScene } = await imp('finish/game/line.js');
const { layLine } = await imp('finish/game/lay.js');
const { courseFor, unpackCourse } = await imp('finish/game/course.js');
const { flyLineNow, rollingStart } = await imp('finish/game/bot.js');
const { follow, speedPlan } = await imp('finish/game/pilot.js');
const { RULES, Run, crossing, medalFor, nextMedal, paceCall } = await imp('finish/game/run.js');
const { Pace, Recorder, Trace } = await imp('finish/game/ghost.js');
const saves = await imp('finish/game/saves.js');
const records = await imp('finish/game/records.js');
const { HEARTS, LINES, LANDINGS, heartsNear, lineNear, ALL_LINES, UNSEEN } = await imp('finish/game/catalog.js');
const { layFirstMinute } = await imp('finish/game/first-minute.js');
const { clearView } = await imp('finish/game/clear-view.js');
const { clock, exact } = await imp('finish/game/clock.js');
const { FINISH_GAME_ON } = await imp('finish-line.js');

const FULL = process.argv.includes('--full');
let bad = 0;
const check = (name, ok, detail = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === '' ? '' : `: ${detail}`}`); };
const near = (a, b, e) => Math.abs(a - b) <= e;
check('the switch is on for a desktop', FINISH_GAME_ON);

// ---- 1. the curve ------------------------------------------------------------------------------------------------
{
  const R = 1000;
  const pts = [];
  for (let s = 0; s <= 3000; s += 40) pts.push(R * Math.sin(s / R), 100, -R * (1 - Math.cos(s / R)));
  const line = new Line(new Float32Array(pts), 40);
  const k = line.bend(1500, {});
  check('a circle keeps its radius', near(1 / Math.hypot(k.x, k.y, k.z), R, 4), (1 / Math.hypot(k.x, k.y, k.z)).toFixed(1));
  const p = line.at(1234, {});
  check('the nearest point is found again', near(line.nearest(p, 1000), 1234, 0.5), line.nearest(p, 1000).toFixed(2));
  const f = frameAt(40.725, -73.995);
  const g = toGeo(f.x, f.z);
  check('places survive the map', near(g.lat, 40.725, 1e-9) && near(g.lon, -73.995, 1e-9));
  check('scene and game agree on the map', near(toScene(40.725, -73.995).x, -8237085.7, 60));
  const laid = layLine([{ x: 0, z: 0, y: 100 }, { x: 2000, z: -500, y: 90, hold: 0.02 }, { x: 4000, z: 0, y: 100 }], { floor: (x) => (Math.abs(x - 2000) < 200 ? 220 : 0) });
  let least = Infinity;
  for (let s = 0; s < laid.length; s += 20) { const q = laid.at(s, {}); if (Math.abs(q.x - 2000) < 180) least = Math.min(least, q.y); }
  check('a laid line rises over what stands in its way', least > 215, `${least.toFixed(0)} m over a 220 m wall`);
}

// ---- 2. the rules --------------------------------------------------------------------------------------------------
const straight = new Line(new Float32Array(Array.from({ length: 201 }, (_, i) => [0, 100, -40 * i]).flat()), 40);
const five = [1000, 2000, 3000, 4000, 5000].map((s) => straight.gate(s, 50));
{
  const x = crossing(five[0], { x: 20, y: 100, z: -990 }, { x: 20, y: 100, z: -1030 });
  check('a crossing is solved inside the step', near(x.t, 0.25, 1e-6) && near(x.off, 0.4, 1e-6));
  const slot = straight.gate(1000, 70, 14);
  check('a flat ring is flat', crossing(slot, { x: 60, y: 100, z: -999 }, { x: 60, y: 100, z: -1001 }).off < 1 && crossing(slot, { x: 0, y: 118, z: -999 }, { x: 0, y: 118, z: -1001 }).off > 1);
  // Straight down the middle at 200 m/s in steps of any length: the same time.
  const fly = (hz, path = () => 0, v = 200, best = null) => {
    const run = new Run({ line: straight, gates: five, par: { aceMs: 20000, splits: [0, 5000, 10000, 15000, 20000] }, best, rolling: true });
    const log = [];
    let a = { x: 0, y: 100, z: -900 };
    for (let i = 1; run.state !== 'finished' && run.state !== 'left' && i < 60 * hz; i++) {
      const z = -900 - (v * i) / hz;
      const b = { x: path(-z), y: 100, z };
      log.push(...run.step(a, b, 1 / hz).map((e) => ({ ...e })));
      a = b;
    }
    return { run, log };
  };
  const times = [7, 30, 60, 144].map((hz) => fly(hz).run.timeMs);
  check('the clock does not know the frame rate', times.every((t) => near(t, 20000, 0.01)), times.map((t) => t.toFixed(3)).join(' '));
  const wide = fly(60, (z) => (z > 2900 && z < 3100 ? 120 : 0));
  check('a ring passed beside costs two seconds and the run goes on', wide.run.misses === 1 && wide.run.state === 'finished' && near(wide.run.timeMs, 22000, 0.1) && wide.run.marks[2] === 3);
  check('and it is said once', wide.log.filter((e) => e.type === 'miss').length === 1);
  const cut = fly(60, (z) => (z > 1500 && z < 3500 ? 1000 : 0));
  check('rings out of reach are missed as soon as the next one is flown', cut.run.misses === 2 && cut.run.state === 'finished', `${cut.run.misses} missed, ${cut.run.state}`);
  const gone = fly(60, (z) => (z > 1500 ? (z - 1500) * 5 : 0));
  check('flying away lets go', gone.run.state === 'left', gone.run.state);
  check('clean means through the middle', fly(60, () => 10).run.clean === 5 && fly(60, () => 35).run.clean === 0 && fly(60, () => 35).run.hits === 5);
  check('before a first time there is no split', fly(60).log.every((e) => e.splitMs == null));
  const held = [0, 5200, 10100, 15000, 20500];
  const mine = fly(60, () => 0, 200, { ms: 20500, splits: held }).log.filter((e) => e.type === 'ring').map((e) => e.splitMs);
  check('a split is against oneself', mine[0] === null && near(mine[1], -200, 1) && near(mine[4], -500, 1), mine.map((m) => m?.toFixed(0)).join(' '));
  const calls = [];
  let said;
  for (const t of [1.13, 1.11, 1.122, 1.118, 1.06, 1.04, 1.02, 1.3]) { const c = paceCall(said, t * 60000, 60000, 0); if (c) calls.push((said = c.medal)); }
  check('a pace is named when it has clearly changed, and not on the border', calls.join() === 'silver,gold,ace,bronze', calls.join());
  const medals = [1, 1.03, 1.05, 1.2, 1.4, 1.6].map((x) => medalFor(20000 * x, 20000));
  check('medals in order', medals.join() === 'ace,ace,gold,silver,bronze,', medals.join());
  check('every ring missed costs a medal in the end', [3, 4, 5, 7, 8].map((n) => medalFor(20000, 20000, n)).join() === 'ace,silver,bronze,bronze,');
  check('the next medal', nextMedal(null, 1000).medal === 'bronze' && nextMedal('silver', 1000).medal === 'gold' && nextMedal('ace', 1000) === null);
  check('times read well', clock(72340) === '1:12.3' && clock(9960) === '10.0' && exact(72341) === '1:12.34' && clock(59960) === '1:00.0');
}

// ---- 3. the courses: every aircraft that is offered one can fly it ----------------------------------------------------
const files = readdirSync(path.join(import.meta.dirname, '../../lib/fly/finish/game/courses')).filter((f) => f.endsWith('.json'));
check('every line in the catalogue has its file', ALL_LINES.every((l) => files.includes(`${l.id}.json`)) && files.length === ALL_LINES.length, `${files.join(' ')}${UNSEEN.length ? `; kept back: ${UNSEEN.join(' ')}` : ''}`);
const places = [...new Set(LINES.map((l) => l.place))];
check('every aircraft has one line at every place that has any', places.every((p) => Object.keys(AIRFRAMES).every((ac) => ALL_LINES.filter((l) => l.place === p && l.craft.includes(ac)).length === 1)), places.join(' '));
check('every airliner of live traffic has a landing with a story', Object.keys(AIRLINERS).every((ac) => LANDINGS.some((l) => l.craft.includes(ac))));
const table = [];
for (const entry of LINES) {
  const file = JSON.parse(readFileSync(path.join(import.meta.dirname, `../../lib/fly/finish/game/courses/${entry.id}.json`)));
  const c = unpackCourse(file);
  const first = toGeo(c.frame.x + c.gates[0].c.x * c.frame.k, c.frame.z + c.gates[0].c.z * c.frame.k);
  check(`${entry.name}: the catalogue knows where it begins`, lineNear(entry.lat, entry.lon, entry.craft[0])?.entry.id === entry.id && Math.hypot(first.lat - entry.lat, first.lon - entry.lon) < 0.01, `${first.lat.toFixed(4)}, ${first.lon.toFixed(4)}`);
  check(`${entry.name}: rings in order, none closer than 250 m`, c.gates.every((g, i) => !i || g.s - c.gates[i - 1].s > 250));
  check(`${entry.name}: again needs no loading`, entry.far || Math.hypot(c.gates[0].c.x - c.gates.at(-1).c.x, c.gates[0].c.z - c.gates.at(-1).c.z) < 15500, `${(Math.hypot(c.gates[0].c.x - c.gates.at(-1).c.x, c.gates[0].c.z - c.gates.at(-1).c.z) / 1000).toFixed(1)} km from finish to start`);
  check(`${entry.name}: the file knows the aircraft it is for, and has a chord for every ring`, Object.keys(c.par).sort().join() === [...entry.craft].sort().join() && Math.abs(c.facts.km - entry.km) < 0.2 && (!c.tune || c.tune.chords.length === c.gates.length));
  const row = { line: entry.name, ...c.facts, times: {} };
  const trouble = [];
  for (const ac of FULL ? entry.craft : entry === LINES[0] ? ['fighter', 'bizjet'] : []) {
    const sub = courseFor(c, ac);
    const r = flyLineNow(c.line, sub.gates, AIRFRAMES[ac]);
    row.times[ac] = r.ms / 1000;
    if (!r.done || r.misses || !near(r.ms, sub.par.aceMs, sub.par.aceMs * 0.02)) trouble.push(`${ac} ${(r.ms / 1000).toFixed(1)} s against ${(sub.par.aceMs / 1000).toFixed(1)}, missed ${r.misses}`);
  }
  if (FULL || entry === LINES[0]) check(`${entry.name}: the bot flies it in ${FULL ? 'every aircraft' : 'two aircraft'}, at the time in the file`, trouble.length === 0, trouble.join('; '));
  table.push(row);
}

// ---- 4. the same flight at any frame rate, through the game's own flight model -------------------------------------------
{
  const c = unpackCourse(JSON.parse(readFileSync(path.join(import.meta.dirname, '../../lib/fly/finish/game/courses/manhattan.json'))));
  const sub = courseFor(c, 'fighter');
  const last_ = FULL ? 11 : 3;
  const fly = (hz) => {
    const flight = new FlightModel(resolveAircraft('fighter').cfg);
    const F = AIRFRAMES.fighter;
    const plan = speedPlan(c.line, F);
    const st = rollingStart(c.line, sub.gates, F, plan);
    const p = c.line.at(st.s, {});
    const d = c.line.dir(st.s, {});
    flight.latDeg = 40.7;
    const k = 1 / Math.cos((40.7 * Math.PI) / 180);
    flight.pos.set(p.x * k, p.y, p.z * k);
    Object.assign(flight, { heading: Math.atan2(d.x, -d.z), pitch: Math.asin(d.y), bank: 0, speed: st.v, groundElev: 0 });
    const run = new Run({ line: c.line, gates: sub.gates, par: sub.par, rolling: true });
    const cmd = { turn: 0, pitch: 0, roll: 0, speedPreset: 'cruise' };
    let was = null;
    let t = null;
    let s = st.s;
    let fly = null;
    for (let i = 0; run.state !== 'finished' && i < 60 * hz; i++) {
      const pos = { x: flight.pos.x / k, y: flight.pos.y, z: flight.pos.z / k };
      // The stick is read thirty times a second whatever the frame rate, so that only the frames differ.
      if (i % (hz / 30) === 0 && flight.dynamics.active) { follow(c.line, plan, F, pos, flight.dynamics.core, s, cmd); s = cmd.s; fly = { ...cmd.fly }; }
      flight.step(1 / hz, { ...cmd, fly, speedPreset: cmd.preset ?? 'cruise' }, false);
      const core = flight.dynamics.core;
      const now = { x: flight.pos.x / k, y: flight.pos.y, z: flight.pos.z / k };
      if (was) run.step(was, now, core.t - t);
      was = now;
      t = core.t;
      if (run.next > last_) break;
    }
    return run;
  };
  const runs = (FULL ? [30, 60, 120] : [30, 120]).map(fly);
  const ms = runs.map((r) => r.splits[last_]);
  check(`a flight of ${last_ + 1} rings takes the same time at 30 and 120 frames a second`, Math.max(...ms) - Math.min(...ms) < 5 && runs.every((r) => r.misses === 0), ms.map((m) => m.toFixed(1)).join(' '));
  // ---- 5. ghosts ----
  const rec = new Recorder();
  const p = {};
  for (let i = 0; i <= 60 * 60; i++) { const s = 500 + i * 5; c.line.at(s, p); rec.add(i / 60, p, Math.sin(i / 200)); }
  const packed = rec.pack();
  const trace = new Trace(JSON.parse(JSON.stringify(packed)));
  let worst = 0;
  let turned = 0;
  const g = {};
  for (let i = 0; i < 59 * 60; i += 7) { c.line.at(500 + i * 5, p); trace.at(i / 60, g); worst = Math.max(worst, Math.hypot(g.x - p.x, g.y - p.y, g.z - p.z)); turned = Math.max(turned, Math.abs(g.bank - Math.sin(i / 200))); }
  check('a ghost flies where it was flown', worst < 1.6 && turned < 0.05, `${worst.toFixed(2)} m, ${(packed.data.length / 1024).toFixed(1)} kB for a minute`);
  const broken = new Recorder();
  for (let i = 0; i <= 20 * 60; i++) broken.add(i / 60, { x: i, y: 100, z: i > 600 && i < 693 ? -600 - i : -i }, i > 600 && i < 693 ? NaN : 0.2);
  const parted = new Trace(broken.pack());
  const there = (sec) => { parted.at(sec, g); return g.on; };
  check('a ghost is not seen while its flight was set back', there(9) && !there(10.6) && !there(11.4) && there(12) && near(g.bank, 0.2, 0.02));
  const pace = new Pace(c.line, sub.gates, sub.par.splits, 1.25);
  let back = 0;
  let last = -1;
  for (let t2 = 0; t2 <= pace.sec; t2 += 0.05) { pace.at(t2, g); if (g.s < last - 0.01) back++; last = g.s; }
  pace.at(pace.sec, g);
  check('the pace of a medal runs the line once, forwards', back === 0 && near(g.s, sub.gates.at(-1).s, 1) && near(pace.sec, (sub.par.aceMs * 1.25) / 1000, 0.01));
}

// ---- 6. saves ----------------------------------------------------------------------------------------------------------
{
  const result = (ms, medal) => ({ timeMs: ms, medal, splits: [0, ms / 2, ms], misses: 0, clean: 2, trace: [300, 400] });
  check('a first run is kept', saves.keepRun('manhattan', 'fighter', result(90000, 'bronze'), { hz: 10, data: 'AAAA' }, 1) && saves.bestOf('manhattan', 'fighter').ms === 90000);
  check('a slower one is not', !saves.keepRun('manhattan', 'fighter', result(95000, 'bronze'), null, 2));
  check('a medal once won stays', saves.keepRun('manhattan', 'fighter', result(80000, null), null, 3) && saves.bestOf('manhattan', 'fighter').medal === 'bronze');
  check('a place shines with its best medal', saves.keepRun('manhattan', 'f35', result(70000, 'gold'), null, 3) && records.medals().manhattan === 'gold');
  const listed = records.courses().find((c) => c.id === 'manhattan');
  check('the globe is told in the shape it asked for', listed.placeId === 'manhattan' && listed.kind === 'line' && listed.lenKm > 5 && listed.medal === 'gold' && listed.bestMs === 70000 && Array.isArray(records.nowOnEarth()));
  const text = localStorage.getItem(saves.KEY);
  const broken = JSON.parse(text);
  broken.lines.manhattan.f35.splits = 'x';
  broken.lines['../x'] = broken.lines.manhattan;
  broken.lines.manhattan.fighter.extra = 1;
  const v = saves.validateRuns(broken);
  check('one damaged run does not cost the others', !v.lines.manhattan.f35 && v.lines.manhattan.fighter.ms === 80000 && !v.lines['../x'] && !('extra' in v.lines.manhattan.fighter));
  check('nonsense is an empty save', [null, 7, [], { version: 2 }, { version: 1, lines: 4 }].every((x) => JSON.stringify(saves.validateRuns(x)) === '{"version":1,"lines":{},"landings":{},"first":false}'));
  const { createBackup, restoreBackup, BACKUP_KEYS } = await imp('save-backup.mjs');
  const backup = createBackup(localStorage);
  localStorage.removeItem(saves.KEY);
  restoreBackup(localStorage, backup);
  check('the guest backup carries the runs', BACKUP_KEYS.includes(saves.KEY) && localStorage.getItem(saves.KEY) === text);
}

// ---- 6b. paints to be won ----------------------------------------------------------------------------------------------------
{
  const { paintLeft, paintNear, rewardOf } = await imp('finish/game/rewards.js');
  const { PAINTS } = await imp('finish/aircraft/paints.js');
  const { COURSES } = await imp('finish/game/catalog.js');
  saves.forgetRuns();
  const all = Object.values(PAINTS).flat();
  check('every paint can be won', all.every((p) => p.won.count <= COURSES.length && paintLeft(p).left === p.won.count), `${all.length} paints, ${COURSES.length} courses`);
  const wrong = [];
  const win = (id, medal, craft = 'fighter') => {
    const near = paintNear(craft, id, medal);
    const r = rewardOf(craft, () => saves.keepRun(id, craft, { timeMs: 60000, medal, splits: [0, 60000], misses: 0, clean: 2 }, null, 1));
    if (near !== (!!r && !r.aircraft)) wrong.push(`${id} ${medal}`);
    return r;
  };
  const told = [win('manhattan', 'bronze'), win('rio', 'bronze'), win('falls', 'silver'), win('canyon', 'gold'), win('canyon', 'ace', 'f35')].map((r) => (r ? `${r.name}${r.aircraft ? ` for the ${r.aircraft}` : ''}` : 'nothing'));
  check('the first medal paints the aircraft it was won with, the next one another', told.join(', ') === 'Century, Monsoon for the F-35A, June Morning for the Mustang, Nightfall, Kintsugi for the Meridian', told.join(', '));
  check('the same again brings nothing', win('manhattan', 'bronze') === null);
  check('a paint for the aircraft at hand is known before the line ends, so that its program is there', !wrong.length, wrong.join(', '));
  saves.forgetRuns();
}

// ---- 7. the first minute, from every side of every place -------------------------------------------------------------------
{
  const trouble = [];
  const pieces = [];
  let longest = 0;
  for (const d of FULL ? DESTINATIONS : DESTINATIONS.slice(0, 2)) {
    const hearts = heartsNear(d.lat, d.lon);
    if (!hearts.length) { trouble.push(`${d.id} has no heart`); continue; }
    for (let i = 0; i < 8; i += FULL ? 1 : 5) {
      const a = (i / 8) * 2 * Math.PI;
      const pose = { lat: d.lat + (3000 * Math.cos(a)) / 111320, lon: d.lon + (3000 * Math.sin(a)) / (111320 * Math.cos((d.lat * Math.PI) / 180)), y: d.altM, track: a + Math.PI / 2, gamma: 0, speed: 93 };
      const it = layFirstMinute(() => pose, hearts, AIRFRAMES.fighter, null); // a pilot who has just been given the stick
      let r;
      do { const t = performance.now(); r = it.next(); pieces.push(performance.now() - t); } while (!r.done);
      const c = r.value;
      const g = c.gates[0];
      if ((g.c.x * Math.sin(pose.track) - g.c.z * Math.cos(pose.track)) / Math.hypot(g.c.x, g.c.z) < 0.97) trouble.push(`${d.id} ${i}: the first ring is not ahead`);
      longest = Math.max(longest, c.gates.at(-1).s);
      const f = flyLineNow(c.line, c.gates, AIRFRAMES.fighter, { push: 0.5 });
      if (!f.done || f.misses) trouble.push(`${d.id} ${i}: missed ${f.misses}`);
    }
  }
  check(`a first line can be laid and flown from ${FULL ? 'every side of every place' : 'two sides of two places'}`, trouble.length === 0, trouble.slice(0, 6).join('; '));
  const each = pieces.length / (FULL ? 8 * DESTINATIONS.length : 4); // counted, not timed: the PC is shared
  check('it is there in a few frames', each < 200, `laid in ${each.toFixed(0)} pieces of ${pieces.sort((a, b) => a - b)[pieces.length >> 1].toFixed(2)} ms, longest line ${(longest / 1000).toFixed(1)} km`);
  check('every place of the game has a heart', DESTINATIONS.every((d) => HEARTS[d.id]));
}
// ---- 7b. and under any sky ---------------------------------------------------------------------------------------------
{
  // A closed deck from base to top, nothing else; roofs: [metres ahead, height].
  const over = (lat, lon, { base, top, cover = 0.8, ground = 0, roofs = [], heap = null }) => {
    const { x, z } = toScene(lat, lon);
    const k = 1 / Math.cos((lat * Math.PI) / 180);
    const columns = roofs.map(([ahead, topY]) => ({ x, z: z - ahead * k, r: 40, topY }));
    const inside = (h) => (h > base && h < top ? 1 : 0);
    return [{
      sky: { cloudBaseM: base, cloudTopM: heap ?? top, cover, cloudAt: (_x, y) => (cover > 0.5 ? inside(y) : 0) }, engine: { getElevationAt: () => ground },
      satBuildings: { queryColumns: (cx, cz, r) => columns.filter((c) => Math.hypot(c.x - cx, c.z - cz) < r + c.r) },
    }, { x, z, heading: 0 }];
  };
  const view = (sky, wish, lat = 40.7, lon = -74.03) => { const [rt, at] = over(lat, lon, sky); return clearView(rt, { ...at, wish }); };
  const rain = view({ base: 700, top: 1300 }, 950);
  check('rain over Manhattan: the start is under it', rain.below && near(rain.y, 610, 1), `${rain.y.toFixed(0)} m for 950`);
  const high = view({ base: 700, top: 1300, roofs: [[1400, 541]] }, 950);
  check('with a tower in the way it is over the clouds', high.below === false && high.y > 1300, `${high.y.toFixed(0)} m`);
  const ridge = view({ base: 2300, top: 2900, ground: 2150, heap: 5200 }, 2850);
  check('and over a ridge just above the deck, not above its highest towers', ridge.below === false && ridge.y > 2900 && ridge.y < 3200, `${ridge.y.toFixed(0)} m`);
  check('a clear sky, or blue between heaps, changes nothing', view({ base: 1250, top: 3800, cover: 0.25 }, 1700).y === 1700 && view({ base: 1500, top: 2000 }, 950).y === 950 && clearView({}, { x: 0, z: 0, wish: 800 }).y === 800);
  const trouble = [];
  for (const [id, lid] of [['manhattan', 610], ['rio', 620], ['yosemite', 1900], ['swiss-alps', 1700], ['dubai', 600]].slice(0, FULL ? 5 : 1)) {
    const d = DESTINATIONS.find((o) => o.id === id);
    const pose = { lat: d.lat, lon: d.lon, y: Math.min(d.altM, lid), track: (d.headingDeg * Math.PI) / 180, gamma: 0, speed: 110 };
    const it = layFirstMinute(() => pose, heartsNear(d.lat, d.lon), AIRFRAMES.fighter, null, lid);
    let r;
    do r = it.next(); while (!r.done);
    let highest = 0;
    for (let q = 0; q < r.value.gates.at(-1).s; q += 40) highest = Math.max(highest, r.value.line.at(q, {}).y);
    const f = flyLineNow(r.value.line, r.value.gates, AIRFRAMES.fighter, { push: 0.5 });
    if (highest > lid + 25 || !f.done || f.misses) trouble.push(`${id}: ${highest.toFixed(0)} m under ${lid}, missed ${f.misses}`);
  }
  check('the first minute stays under the clouds it began under', trouble.length === 0, trouble.join('; '));
}
check('rules are frozen', Object.isFrozen(RULES));
{
  const { lightAt, nowOnEarth, weatherAt } = await imp('finish/game/now.js');
  const rio = DESTINATIONS.find((d) => d.id === 'rio');
  const evening = Date.parse('2026-12-24T21:15:00Z'); // the sun sets in Rio at 21:38 UTC that day
  const left = Number(lightAt(rio, evening)?.text.match(/(\d+) minutes/)?.[1]);
  check('golden hour in Rio ends when the sun does', near(left, 25, 5), lightAt(rio, evening)?.text);
  const wx = (o) => weatherAt(rio, { code: 1, windMps: 3, windDeg: 90, ...o }, evening);
  check('snow and storms are worth a visit, rain is not', wx({ code: 75 })?.text === 'Snow in Rio' && wx({ code: 96 })?.text === 'Thunderstorm over Rio' && wx({ code: 63 }) === null && weatherAt(rio, null, evening) === null);
  const blows = wx({ windMps: 10 });
  check('wind across a runway is worth its landing, wind along it is not', blows?.text === '19 knots across the runway in Rio' && blows.start === 'sugarloaf' && wx({ windMps: 10, windDeg: 356 }) === null, blows?.text);
  const north = DESTINATIONS.find((d) => d.id === 'geirangerfjord');
  check('northern lights only where the sky draws them, and by night', lightAt(north, evening)?.kind === 'Northern lights' && lightAt(north, Date.parse('2026-12-24T11:30:00Z'))?.kind !== 'Northern lights' && lightAt(DESTINATIONS.find((d) => d.id === 'swiss-alps'), evening)?.kind !== 'Northern lights');
  const lists = Array.from({ length: 120 }, (_, i) => nowOnEarth(null, { t: evening + i * 73 * 3600e3 + i * 1900e3 }));
  check('there is always something on Earth, and never the same thing twice in a list', lists.every((l) => l.length > 0 && l.length <= 3 && new Set(l.map((e) => e.placeId)).size === l.length) && new Set(lists.map((l) => l.map((e) => e.placeId).join())).size > 60, lists[0].map((e) => e.text).join(' | '));
}

// ---- 8. a whole session, frame by frame as the scene runs it, with FLIGHT's cameras, recording, rewind and director ----------
session: {
  const { createGameService } = await imp('finish/game/service.js');
  const { useFlyStore } = await import('../../stores/fly-store.js');
  LINES[0].load = async () => JSON.parse(readFileSync(path.join(import.meta.dirname, '../../lib/fly/finish/game/courses/manhattan.json')));
  saves.forgetRuns();
  useFlyStore.setState({ aircraftId: 'fighter' });
  const stage = createStage({ lat: 40.69, aspect: 16 / 9, ground: () => 0 });
  const { flight, runtime, service, store } = stage;
  Object.assign(store, { hangarOpen: false });
  const at = toScene(40.69, -74.0415);
  const home = () => { flight.pos.set(at.x, 420, at.z); Object.assign(flight, { latDeg: 40.69, groundElev: 0, heading: 0.2, pitch: 0, bank: 0, speed: 180 }); };
  const prompts = [];
  const shown = [];
  let warps = 0;
  Object.assign(runtime, {
    flight, geo: { x: -74.0415, y: 40.69 }, operations: { phase: 'airborne', profile: null, grounded: false }, crashSys: { calls: 0, disarm() { this.calls++; } }, chaseRig: stage.chase, input: stage.input,
    engine: { getElevationAt: () => 0 }, prompts: { push: (p) => prompts.push(p), drop() {} }, showResult: (r) => { if (r) shown.push(r); },
    warpToGeo(lat, lon, { altM, headingRad }) { warps++; const p = toScene(lat, lon); flight.pos.set(p.x, altM, p.z); Object.assign(flight, { heading: headingRad, pitch: 0, bank: 0, speed: 180 }); store.warpEpoch++; return true; },
  });
  let game;
  let run;
  let assisted = false; // collisions off: the floor holds the aircraft up
  const { input, view } = service;
  const step = flight.step.bind(flight);
  flight.step = (dt, cmd) => step(dt, cmd, assisted);
  service.input = (cmd, ctx) => { input(cmd, ctx); game.input(cmd, ctx); };
  service.view = (...a) => { game.frame(1 / 60); view(...a); };
  let steep = 0;
  let most = 0;
  let after = 0;
  let films = 0;
  const news = [];
  const go = (sec, until = () => false) => {
    for (let i = 0; i < sec * 60 && !until(); i++) {
      stage.frame(1 / 60, {});
      most = Math.max(most, game.view.alpha);
      const word = run.state === 'armed' && run.goal ? `${run.goal.medal} ${clock(run.goal.ms)}` : run.split ? 'split' : run.state === 'running' && run.pace ? `${run.pace} pace` : null;
      if (word && news.at(-1) !== word) news.push(word);
      if (run.state === 'finished') {
        films += stage.owner === 'director' ? 1 : 0;
        if ((after += 1 / 60) > 2.5) steep = Math.max(steep, Math.abs(flight.bank));
      }
    }
  };
  const open = () => { game = createGameService(runtime); run = runtime.run; };
  home();
  if (!FULL) {
    saves.markFirst(); // somebody who has been here before
    open();
    go(1.2);
    await new Promise((r) => setTimeout(r, 200));
    go(5.5);
    check('who comes back reads one sentence, and it says what begins', prompts.length === 1 && prompts[0].key === 'Enter' && /^Three Bridges, \d\d rings against the clock$/.test(prompts[0].text), prompts.map((p) => p.text).join(' | '));
    game.pilot = { push: 0.86 };
    stage.press('enter');
    go(0.1);
    check('Enter puts you on the line at once', run.state === 'armed' && run.name === LINES[0].name && run.next.y > 50);
    go(20, () => run.ringIndex > 3);
    check('on the line nobody shouts', run.onLine === true);
    check('and the rings count', run.state === 'running' && run.ringIndex === 4 && run.missed === 0 && run.timeMs > 5000, `ring ${run.ringIndex} after ${(run.timeMs / 1000).toFixed(1)} s, ${run.missed} missed`);
    run.leave();
    go(0.2);
    check('leaving is leaving', run.state === 'idle' && flight.lowFloor === null);
    game.dispose();
    break session;
  }
  open();
  // Somebody who has never been here and touches nothing, handed over as the title does it: slow and still in a turn.
  Object.assign(flight, { speed: 90, bank: 0.26 });
  let sec = 2;
  let swing = 0;
  go(2, () => { if (run.state === 'armed') swing = Math.max(swing, Math.abs(flight.bank)); return false; });
  go(2, () => { swing = Math.max(swing, Math.abs(flight.bank)); return false; });
  sec += 2;
  check('the hand takes the aircraft without a jerk', swing < 0.42, `${(swing * 57.3).toFixed(0)} degrees of bank at most`);
  await new Promise((r) => setTimeout(r, 50)); // the page loads the line of the place meanwhile
  go(60, () => { sec += 1 / 60; return run.state === 'finished'; });
  check('a new pilot who touches nothing has a medal within the minute', run.result?.first && run.missed === 0 && run.result.medal === 'gold' && sec < 55, `${sec.toFixed(1)} s, ${run.name}, ${run.missed} missed, ${run.result?.medal}`);
  check('having read five words, the last two beside the key that does it', prompts.map((p) => p.text).join() === 'Follow the line,Full power' && prompts[1].key === 'Shift' && news.length === 0, [...prompts.map((p) => p.text), ...news].join(' | '));
  check('and is shown the line of the place, and what it is', run.result.next?.id === 'manhattan' && /^\d\d rings against the clock$/.test(run.result.next.why), run.result.next?.why);
  shown.length = after = steep = films = 0;
  game.pilot = { push: 0.86 };
  assisted = true;
  stage.press('enter');
  go(0.1);
  check('Enter puts you on the line at once', run.state === 'armed' && run.name === 'Three Bridges' && run.placeId === 'manhattan' && run.next.y > 50);
  go(200, () => run.state === 'finished');
  assisted = false;
  const r = run.result;
  check('the bridges can be flown with the assisted floor on', run.state === 'finished' && run.missed === 0 && r.hits === r.count, `${(r?.timeMs / 1000).toFixed(1)} s, ${run.missed} missed`);
  check('a first run is told the medal to fly for, then the pace once, never a split', news.length === 2 && /^bronze 1:\d\d\.\d$/.test(news[0]) && news[1] === 'ace pace', news.join(' | '));
  const { drawRun } = await imp('finish/screens/hud-run.js');
  const drawn = (r) => {
    const seen = { words: [], ticks: 0 };
    const h = { group() {}, tri() {}, width: () => 100, text: (t) => seen.words.push(t), phrase: (t) => seen.words.push(t), line: () => seen.ticks++ };
    drawRun(h, { u: 1, cx: 960, cy: 540, w: 1920, h: 1080 }, { ...run, state: 'running', missAt: -1e9, next: null, ...r }, 1200, () => null);
    return seen;
  };
  const timed = drawn({ timeMs: 61230, split: { ms: -420, at: 1000 } });
  check('the flight display is given the clock, the split and a tick a ring', timed.ticks === run.ringCount && timed.words.includes('1:01.2') && timed.words.some((t) => t.endsWith('0.42')), timed.words.join(' | '));
  check('and no clock where there is none', !drawn({ timeMs: null, split: null, pace: null }).words.some((t) => /\d:\d/.test(t)));
  const shape = ['kind', 'courseId', 'name', 'placeId', 'medal', 'timeMs', 'bestMs', 'isBest', 'score', 'bestScore', 'facts', 'trace', 'bestTrace', 'gates', 'canReplay', 'reward', 'next'];
  check('the result has the shape SCREENS asked for', shown.length === 1 && shape.every((k) => k in r) && r.trace.length === 120 && r.gates[0].at === 0 && r.gates.at(-1).at === 1 && r.isBest && r.medal != null && r.canReplay, shape.filter((k) => !(k in (r ?? {}))).join(' '));
  go(9);
  const { useAdventureStore } = await import('../../stores/adventure-store.js');
  const shows = shown.length;
  stage.press('enter');
  go(0.1);
  check('Enter puts the paint on that was won, and nothing else', r.reward?.name === 'Nightfall' && useAdventureStore.getState().progress.liveries.fighter === 'nightfall' && run.state === 'finished' && run.result.reward.worn === true && shown.length === shows + 1, `${r.reward?.name}, ${run.state}`);
  check('after the last ring it is filmed, flying on with level wings', steep < 0.12 && flight.pos.y > 380 && films > 480, `${(steep * 57.3).toFixed(1)} deg, ${films} of 540 frames filmed`);
  stage.press('r');
  go(1.5);
  check('R shows the whole run', runtime.replay.state === 'playing' && near(runtime.replay.t1 - runtime.replay.t0, r.timeMs / 1000 + 10.6, 1.5), `${(runtime.replay.t1 - runtime.replay.t0).toFixed(1)} s for a run of ${(r.timeMs / 1000).toFixed(1)}`);
  runtime.replay.close();
  check('after gold there is somewhere else on Earth to be', r.next && r.next.id !== 'manhattan' && r.next.why.length > 8, `${r.next?.name}: ${r.next?.why}`);
  stage.press('backspace');
  go(0.05);
  check('and needs no arrival: the start is near', warps <= 1, `${warps} for the first start, from the other end of the city`);
  check('Backspace, and one is flying again', run.state === 'armed' && run.timeMs === 0 && run.bestMs === Math.round(r.timeMs) && game.session.rival instanceof Trace && !runtime.replay.offer);
  go(1);
  check('from behind the aircraft', stage.owner === 'chase', stage.owner);
  go(20, () => run.ringIndex > 5);
  const ms = run.timeMs;
  const there = flight.pos.clone();
  const rings = run.ringIndex;
  stage.hit = { kind: 'building' };
  go(1 / 60);
  check('a contact is answered by the rewind', stage.handled === true);
  go(1.6);
  const flown = flight.pos.distanceTo(there) / stage.k;
  check('the clock goes on through it, rings flown stay flown', run.state === 'running' && near(run.timeMs - ms, 1617, 40) && run.ringIndex >= rings && flown > 500, `${(run.timeMs - ms).toFixed(0)} ms, ${flown.toFixed(0)} m back`);
  const { crashSys } = runtime;
  crashSys.calls = 0;
  go(1);
  const held = crashSys.calls;
  go(8);
  const free = crashSys.calls;
  go(1);
  check('what was hit once is no wall the second time, and one again behind it', held === 60 && free > 200 && crashSys.calls === free, `${held}, ${free}, ${crashSys.calls - free}`);
  check('and the run goes on from there', run.state === 'running' && run.missed === 0 && run.ringIndex > rings, `ring ${run.ringIndex} after ${rings}, ${run.missed} missed`);
  run.leave();
  go(1);
  check('leaving is leaving', run.state === 'idle' && flight.lowFloor === null && most > 0.99 && game.view.alpha < 0.8);
  game.dispose();
  // The next evening.
  prompts.length = 0;
  home();
  store.warpEpoch++;
  open();
  go(1.2);
  await new Promise((r2) => setTimeout(r2, 50));
  go(7);
  check('who comes back reads one sentence', prompts.length === 1 && prompts[0].key === 'Enter' && prompts[0].pad === 'A' && prompts[0].priority === 4 && run.state === 'idle', prompts.map((p) => p.text).join(' | '));
  go(40);
  check('once', prompts.length === 1 && run.state === 'idle');
  const pressed = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { getGamepads: () => [{ connected: true, buttons: pressed }] } });
  runtime.input.padIndex = 0;
  pressed[0].pressed = true;
  go(0.1);
  check('A does nothing once the offer has gone', run.state === 'idle');
  pressed[0].pressed = false;
  stage.press('enter');
  go(0.1);
  check('Enter still begins the line', run.state === 'armed' && run.goal.ms > 60e3);
  pressed[2].pressed = true;
  const { session: before } = game;
  go(0.1);
  check('X begins it again', game.session !== before && run.state === 'armed');
  runtime.input.padIndex = null;
  game.dispose();
}

// ---- 9. the marks: a shader that does not compile says nothing in a build ----------------------------------------------------
{
  const { createLineMarks } = await imp('finish/game/line-marks.js');
  const text = createLineMarks().native.flatMap((m) => [m.material.vertexShader, m.material.fragmentShader]);
  const bad_ = text.flatMap((t) => t.match(/[\d.]*\.\d+\.|undefined|NaN|\[object/g) ?? []);
  check('no broken number in a shader', text.length === 6 && bad_.length === 0, bad_.join(' '));
}

for (const r of FULL ? table : []) console.log(`\n${r.line}: ${r.km} km, ${r.rings} rings, tightest bend ${r.tightestM} m, lowest ${r.lowestM} m, steepest ${r.steepestDeg} deg\n  ${Object.entries(r.times).map(([k, v]) => `${k} ${v?.toFixed(1) ?? '-'}`).join(', ')}`);
console.log(bad ? `\n${bad} FAILED` : '\nall passed');
process.exit(bad ? 1 : 0); // the list of the evening keeps a timer of a quarter of an hour
