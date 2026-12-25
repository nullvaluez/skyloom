import { nearbyBuildingSurfaces } from '../../building-contact.js';
import { explorerPreferences, setExplorerPreferences } from '../../explorer-preferences.mjs';
import { newPilot } from '../../first-flight.js';
import { graphicsReviewOn } from '../../satellite-visuals.js';
import { useAdventureStore } from '@/stores/adventure-store';
import { useFlyStore } from '@/stores/fly-store';
import { AIRFRAMES } from '../flight/airframes.js';
import { G, clamp, smooth } from '../flight/core.js';
import { nearestWater, startAt } from '../physics/ship/places.js';
import { hudModel } from '../screens/hud-model.js';
import { flightSettings } from '../flight/settings.js';
import { Breath, rollingStart } from './bot.js';
import { COURSES, LANDINGS, heartsNear, lineNear } from './catalog.js';
import { closingShot } from './closing.js';
import { clearView } from './clear-view.js';
import { clock } from './clock.js';
import { courseFor, loadCourse } from './course.js';
import { createCues } from './cues.js';
import { FIRST, layFirstMinute } from './first-minute.js';
import { Pace, Recorder, Trace } from './ghost.js';
import { LANDING, Landing, crossWind, figures, onRunway, wayIn } from './landing.js';
import { toGeo, toScene } from './line.js';
import { createLowRun, tellLow } from './low-run.js';
import { drift, follow, planAt, planSpeeds, speedPlan } from './pilot.js';
import { MEDALS } from './medals.js';
import { nowOnEarth, wishFor, wished } from './now.js';
import { paintNear, rewardOf } from './rewards.js';
import { nextMedal, paceCall, RULES, Run } from './run.js';
import { bestLanding, bestOf, betterMedal, flownBefore, held, keepLanding, keepRun, markFirst } from './saves.js';
import { TRAP, createTraps, deckLine } from './trap.js';
import { createView } from './view.js';

/**
 * runtime.finishGame, the one session of the game. input() runs before the flight step: it places the aircraft, lends
 * a hand and flies the closing shot. frame() runs after it: rings, clock, ghost, picture. Everybody else reads
 * runtime.run (the shape is SCREENS's) and calls start, restart and leave on it.
 */
const OFFER_SEC = 5; // calm flight before the one sentence
const OFFER_MS = 8000; // how long it stands
const FRESH_M = 5000; // closer than this a start is a cut: its land stands. Further away it is an arrival, behind the game's curtain
const AGAIN_M = 16000; // the same for another try: one flew there a minute ago
const FINE_Z = 12; // and only if the land there is known this finely (zoom of its tile)
const SLICE_MS = 2; // a frame's share while the first minute is laid
const LOW_M = 8; // the assisted floor in a run: bridges leave 41 m, the usual floor is 50
const ON_LINE_M = 60; // this near to the line there is none: it keeps clear of the land by itself, and what the land is said to be right after a cut may be wrong by a hundred metres
const CLEAR_M = 260; // past a thing that was hit, contact counts again
const ALONG = Math.cos(12 / 57.3); // and flying the way it goes
const SHIP_M = 60e3; // so near to a carrier she is what comes after the lines and the landing of a place
const CATAPULT = 'catapult'; // what comes after a landing on the carrier (PHYSICS, runtime.ship)
const TRACE = 120; // speeds kept along a run
const FILM_SEC = 45; // the closing film, unless somebody takes the stick
const SPLIT_MS = 100; // a split is shown when it has moved by this much
const PACE_FROM = 5; // rings before a pace means anything
const AIR_M = 150; // of clear air over the highest point of a line: the clouds make room for a run
const LID_M = 90; // the first minute keeps this far from the clouds it began under, or over
const FIELD_KM = 14; // slowed down this near to a runway with a story, one is told of it
const REPLAY_SEC = 12; // before the wheels: where the replay of a landing begins
const LEARN = [[0.85, 0.79], [0.6, 0.88], [0.35, 0.95]]; // by how many lines have been won in silver or better: the hand on a visit's first line, and the share of a racer's speed it lets one carry into a bend. After that nobody helps
const TRUST = { bend: 1.7, sec: 0.8, little: 0.2, less: 0.1, more: 0.025, miss: 2.5 }; // a second in bends of so many g with this little of the hand: less of it, and more speed. After a miss the other way, so many times as much
const LANE = [0.35, 1.25]; // beside the line in LANE_SEC, in half widths of the next ring: from here it helps, and here it flies
const LANE_SEC = 1.3;
const LET_GO = [300, 900]; // m beside the line: from here the hand lets go, and is gone
const POWER = { key: 'Shift', pad: 'RT', text: 'Full power', priority: 6 };
const POWER_AT = 3; // the ring after which somebody who has never asked for it is told, once in a run

export function createGameService(runtime) {
  const cues = createCues(runtime);
  const breath = new Breath();
  const recorder = new Recorder();
  const view = createView();
  const traps = createTraps();
  const low = createLowRun();
  const run = {
    state: 'idle', kind: null, courseId: null, name: null, placeId: null, timeMs: 0, bestMs: null, ringIndex: 0, ringCount: 0, missed: 0,
    split: null, pace: null, score: null, gain: 0, next: null, start, restart, leave, wear,
    goal: null, // { medal, ms }: the next medal to be had here, or null and one's own time; said before the first ring
    marks: null, missAt: -1e9, result: null, // each ring as in run.js, the last miss, and what showResult is given
    onLine: false, mist: 1, // it flies along the line, which keeps clear of the land: no "Pull up" (HudRig.jsx); how much of the valley mist is left (living-ground.js)
    weather: false, touch: null, // a landing is flown in the real air (PHYSICS); { value, unit, at }: what the wheels said, for the eye at that moment
  };
  runtime.run = run;

  // Once for everybody, old hands too; review pages only when they ask for a pilot without a save. Then the generator that lays it, then null.
  let first = !flownBefore() && (!graphicsReviewOn() || newPilot(explorerPreferences())) ? 'wanted' : null;
  if (first) run.state = 'coming'; // nobody else says anything before it
  let here = null; // the line of this place: { entry, course } once it is loaded
  let armed = null; // its session, waiting at the start ring
  let t = null; // the session being flown
  let place = null; // a start to be set before the next flight step
  let live = false;
  let now = 0; // s of live flight
  let looked = 0;
  let calm = 0;
  let offered = null; // the line that has had its sentence
  let field = null; // the runway with a story near a pilot who has slowed down, and the one that has had its sentence
  let fieldSaid = null;
  let offer = null; // what Enter begins: the last thing that had its sentence
  let offerEnds = 0;
  let lost = false; // somebody has been told how to start again
  let was = null; // the aircraft after the last step, in the course metres of was.of
  let coreT = null;
  let steers = false; // a hand is on the stick this frame
  let ashore = null; // after a landing on the carrier, while its result stands: { sec, power }
  let bot = null; // reviews and films only: { push }
  let waits = null; // { epoch, wish, next }: a start that nobody has seen yet, and the height it was given
  const spot = { x: 0, y: 0, z: 0 };
  const side = {};
  let aid = null; // the hand and the speed a line begins with: LEARN, then what the last one has shown
  const plans = new WeakMap(); // line -> { craft, plan }
  const stuck = {}; // course -> tries in this visit that brought no better medal
  const hand = {};
  const pad = {};

  const craft = () => useFlyStore.getState().aircraftId;
  const airframe = () => runtime.flight.dynamics?.F ?? AIRFRAMES[craft()] ?? AIRFRAMES.fighter;
  const local = (f, p, out) => { out.x = (p.x - f.x) / f.k; out.y = p.y; out.z = (p.z - f.z) / f.k; return out; };
  /** What happens in a run reaches the flight state, the recording and the director through FLIGHT. */
  const tell = (e) => runtime.finishFlight?.event(e);
  /** The aircraft is ours to place: it flies freely, a runway it happens to point at changes nothing, or it rolls out from a landing of ours. */
  const airborne = () => {
    const o = runtime.operations;
    if (!o || (o.profile && !(o.freeRoam && runtime.flight.world))) return false;
    return o.phase === 'airborne' || o.phase === 'approach' || (t?.kind === 'landing' && !!o.grounded);
  };
  /** The player flies freely and sees the world: no menu, no other activity. */
  const free = (s) => s.screen === 'flight' && s.phase === 'flying' && s.cameraMode !== 'photo' && !s.airportWatch && !s.airportBrowserOpen && !s.inspectHex &&
    !s.atlasOpen && !s.logbookOpen && !s.hangarOpen && !runtime.stage?.mode && !runtime.worldLoading && !runtime.scenicRun &&
    !['flying', 'finish'].includes(runtime.adventures?.controller.progress.active?.status);

  /** How fast this aircraft may come at every place of a line, kept for the next try. slice: ms to spend on it now; null while it is not done. */
  function planFor(line, slice = Infinity) {
    let p = plans.get(line);
    if (p?.craft !== craft()) plans.set(line, (p = { craft: craft(), it: planSpeeds(line, airframe(), 0.8), plan: null }));
    for (const until = performance.now() + slice; !p.plan && performance.now() < until;) {
      const r = p.it.next();
      if (r.done) p.plan = r.value;
    }
    return p.plan;
  }

  // ---- a session -------------------------------------------------------------------------------------------------
  /** course: line, frame, gates; sub: the part this aircraft flies { gates, par, from }. */
  function session(course, sub, kind, rolling) {
    const F = airframe();
    const { par, gates } = sub;
    const landing = kind === 'landing';
    const best = landing ? bestLanding(course.id, craft()) : kind === 'line' ? bestOf(course.id, craft()) : null;
    const approach = landing ? runtime.flight.dynamics.crew.gear.approach : 0; // m/s
    if (kind === 'line') aid ??= LEARN[held('silver', ['lines'])] ?? [0, 1];
    const [lent, loose] = kind === 'line' && flightSettings().handling !== 'pilot' ? aid : [0, 1];
    // The stripe breaks up where one comes too fast for it.
    const plan = landing ? new Float32Array(course.line.count).fill(1.5 * approach) : planFor(course.line);
    // Beside you flies yourself on your best day, or before that the medal within reach, on paper of its colour.
    const goal = best?.ghost || !par ? null : nextMedal(null, par.aceMs);
    const rival = goal ? new Pace(course.line, gates, par.splits, goal.ms / par.aceMs) : best?.ghost ? new Trace(best.ghost) : null;
    if (rival) rival.paper = MEDALS[goal?.medal]?.colour;
    return {
      kind, sub, plan, best, F, rival, approach, course: { ...course, gates, plan },
      run: landing ? new Landing({ line: course.line, gates, floatM: sub.floatM, best }) : new Run({ line: course.line, gates, par, best, rolling }),
      s: gates[0].s, hand: lent, loose, used: 0, over: 0, idle: 9, kick: 0, burner: false, closing: null, speeds: new Array(TRACE).fill(null),
      split: 0, said: undefined, from: 0, // the split and the pace last shown; the flight state's clock when the run began
      hit: -1, // where on the line something was hit, until one is past it
    };
  }
  function begin(s, cut = false) {
    if (t?.closing || ashore) curtain();
    ashore = null;
    t = s;
    first = null; // whoever flies a line needs no first one any more
    if (s.kind === 'line') runtime.sky?.openTo?.(ceiling(s) + AIR_M, cut);
    s.mist = COURSES.find((c) => c.id === s.course.id)?.mist ?? 1;
    if (cut) run.mist = s.mist;
    armed = null;
    recorder.reset();
    breath.left = 0;
    const landing = s.kind === 'landing';
    runtime.flight.lowFloor = -Infinity;
    say(null);
    view.open(s.course, s.kind === 'first');
    Object.assign(run, { state: s.run.state, kind: landing ? 'landing' : 'line', courseId: s.course.id, name: s.course.name, placeId: s.course.place ?? null, timeMs: landing ? null : 0, bestMs: s.best?.ms ?? null,
      ringIndex: 0, ringCount: landing ? 0 : s.sub.gates.length, missed: 0, split: null, pace: null, marks: s.run.marks, missAt: -1e9, result: null, weather: landing, touch: null,
      goal: s.kind !== 'line' || !s.sub.par ? null : nextMedal(s.best?.medal ?? null, s.sub.par.aceMs) ?? { medal: null, ms: s.best.ms } });
  }
  /** The highest point of what is flown, m above the sea. */
  function ceiling({ course, sub }) {
    let high = 0;
    for (let d = sub.gates[0].s; d <= sub.gates.at(-1).s; d += 200) high = Math.max(high, course.line.at(d, spot).y);
    return high;
  }
  /** The closing film ends, and R shows the last seconds again instead of the run. */
  function curtain() {
    runtime.director?.beat('finish', { sec: 0 });
    if (runtime.replay) runtime.replay.offer = null;
  }
  function end() {
    if (t?.closing || ashore) curtain();
    t = ashore = null;
    runtime.sky?.openTo?.(null);
    runtime.flight.lowFloor = null;
    calm = -6; // no offer the moment one stops
    Object.assign(run, { state: 'idle', result: null, next: null, split: null, onLine: false });
  }

  /** Begins a line or a landing by its id, or without one the line of this place. False when that cannot be now, or not in this aircraft. */
  function start(id) {
    if (id === CATAPULT) return cast(() => runtime.ship?.board(0));
    if (id === TRAP.id) return toShip();
    const entry = id ? COURSES.find((c) => c.id === id) : here?.entry;
    const can = () => entry?.craft.includes(craft()) && airborne() && (entry.kind !== 'landing' || !!runtime.flight.world);
    if (!can()) return false;
    const go = (course) => { place = { s: session(course, courseFor(course, craft()), entry.kind ?? 'line', true) }; };
    if (entry === here?.entry && here.course) go(here.course);
    else loadCourse(entry).then((course) => { if (can()) go(course); }, () => {}); // no file, no start: nothing has been promised yet
    return true;
  }
  /** Off the wire: a cut, so what was told of the landing goes with the picture it stood over. */
  function cast(go) {
    leave();
    runtime.showResult?.(null);
    return !!go();
  }
  /** To the carrier of these waters: she lies ahead, and offers the way in herself (PHYSICS, ship/offers.js). */
  function toShip() {
    const { flight, operations } = runtime;
    const to = startAt(nearestWater(flight.pos).water);
    if (operations.phase !== 'airborne') operations.warp(flight);
    leave();
    return !!runtime.warpToGeo?.(to.lat, to.lon, { altM: to.altM, headingRad: (to.headingDeg * Math.PI) / 180 });
  }
  function restart() {
    if (ashore) return cast(() => runtime.ship?.again());
    if (!t) return false;
    place = { s: Object.assign(session(t.course, t.sub, t.kind, true), { hand: t.kind === 'first' ? 1 : 0 }), again: true };
    return true;
  }
  function leave() { if (t || ashore) end(); }

  /** Puts the aircraft on a line, at speed v, as if it had always been there. */
  function put({ line, frame }, s, v) {
    const { flight, engine } = runtime;
    const p = line.at(s, {});
    const d = line.dir(clamp(s, 0, line.length), {});
    flight.pos.set(frame.x + p.x * frame.k, p.y, frame.z + p.z * frame.k);
    const geo = toGeo(flight.pos.x, flight.pos.z);
    Object.assign(flight, { latDeg: geo.lat, heading: Math.atan2(d.x, -d.z), pitch: Math.asin(clamp(d.y, -1, 1)), bank: 0, turnRate: 0, pitchRate: 0, speed: v, _trimT: 0 });
    flight.groundElev = engine.getElevationAt(geo.lon, geo.lat) ?? 0;
    flight.agl = flight.pos.y - flight.groundElev;
    flight.resetRoll?.();
    flight.dynamics?.reset?.();
    runtime.crashSys?.disarm();
    runtime.autopilot?.disengage();
    runtime.chaseRig?.snap();
    was = coreT = null;
  }

  // ---- a start ----------------------------------------------------------------------------------------------------
  /**
   * Behind the title's photograph, the hangar's door or an arrival's curtain: the aircraft waits where its place can be
   * seen under tonight's sky, not at the height somebody once wrote down for a clear day.
   */
  function stand() {
    const { flight, operations, sky } = runtime;
    const s = useFlyStore.getState();
    const mine = sky?.covered && runtime.geo && !place && !t && operations && !operations.grounded && (operations.phase === 'hangar' || !operations.profile) &&
      !runtime.airportWatch?.active && !runtime.scenicRun && !['flying', 'finish'].includes(runtime.adventures?.controller.progress.active?.status);
    if (!mine) { waits = null; return; }
    if (waits?.epoch !== s.warpEpoch) waits = { epoch: s.warpEpoch, wish: flight.pos.y, next: 0 };
    const at = performance.now();
    if (at < waits.next) return;
    waits.next = at + 250;
    const { y } = clearView(runtime, { x: flight.pos.x, z: flight.pos.z, heading: flight.heading, wish: waits.wish });
    if (Math.abs(y - flight.pos.y) < 25) return;
    flight.pos.y = y;
    flight.armWarpTrim?.(y);
  }

  // ---- the one sentence ------------------------------------------------------------------------------------------
  // A name alone tells a newcomer nothing: what begins when one takes it?
  const timed = ({ gates }) => `${gates.length} rings against the clock`;
  const landAt = ({ runway }) => `Land at ${runway}`;
  const tellPower = (s, ttlMs) => { if (s.F.eng !== 'none') say({ ...POWER, ttlMs }); }; // a glider has none
  const say = (prompt) => { if (prompt) runtime.prompts?.push({ id: 'line', ...prompt }); else runtime.prompts?.drop('line'); };

  // ---- the hand --------------------------------------------------------------------------------------------------
  /** Help towards the line, as far as the pilot leaves the stick alone. weight 0..1. Alone, it flies the line exactly. */
  function lend(cmd, weight, plan) {
    const { flight } = runtime;
    if (!flight.dynamics?.active) return;
    // In the first minute the rings are wide: a hand that corrected every metre at once would throw the wings about.
    follow(t.course.line, plan, t.F, local(t.course.frame, flight.pos, spot), flight.dynamics.core, t.s, hand, { grip: t.kind === 'first' ? 0.35 : 1 });
    t.s = hand.s;
    const stick = Math.max(Math.abs(cmd.turn), Math.abs(cmd.pitch), Math.abs(cmd.roll || 0));
    const w = weight * (1 - smooth(0.06, 0.5, stick));
    const { fly: g } = hand;
    if (w > 0.97) cmd.fly = g;
    else if (w > 0.01) {
      cmd.turn = clamp(cmd.turn + (w * g.load * g.right) / Math.sqrt((t.F.steer * t.F.nmax) ** 2 - 1), -1, 1);
      cmd.pitch = clamp(cmd.pitch + (w * (g.load - 1)) / (t.F.nmax - 1), -1, 1);
    }
  }

  /**
   * On a line, for who has not won much yet: free inside a lane, and brought back where the next second would lead out of
   * it. No burner into a bend it would not come round. Whoever lets go is carried along; whoever means to leave is let go.
   */
  function help(cmd, dt) {
    const { flight } = runtime;
    if (!flight.dynamics?.active) return;
    const { core } = flight.dynamics;
    const { line } = t.course;
    const p = local(t.course.frame, flight.pos, spot);
    follow(line, null, t.F, p, core, t.s, hand);
    t.s = hand.s;
    const at = line.at(t.s, side);
    const { rx, ry } = t.run.gates[Math.min(t.run.next, t.run.gates.length - 1)];
    const near = 1 - smooth(...LET_GO, Math.hypot(at.x - p.x, at.y - p.y, at.z - p.z));
    const { fly } = hand;
    const much = Math.max(Math.abs(cmd.turn), Math.abs(cmd.pitch), Math.abs(cmd.roll || 0));
    t.idle = much > 0.06 ? 0 : t.idle + dt;
    t.against = clamp((t.against ?? 0) + (much > 0.7 && cmd.turn * fly.right + cmd.pitch * (fly.up - 0.3) < 0 ? dt : -dt), 0, 1.2);
    fly.share = near * (1 - smooth(0.4, 1, t.against)) * Math.max(t.hand * smooth(...LANE, drift(line, p, core, t.s, LANE_SEC) / Math.min(rx, ry)), smooth(0.8, 2.2, t.idle));
    cmd.guide = fly;
    if (Math.hypot(fly.right, fly.up) * fly.load > TRUST.bend) { t.used += fly.share * dt; t.over += dt; }
    if (cmd.boost || cmd.speedPreset === 'boost') { if (t.told) say(null); t.lit = true; }
    if (near < 0.5) return;
    const fast = core.speed - t.loose * planAt(line, t.plan, t.s + 0.25 * core.speed);
    if (fast > -3) cmd.boost = false;
    cmd.brake = Math.max(cmd.brake || 0, clamp((fast - 4) / 18, 0, 1));
  }

  /** From ring to ring the hand learns how much it is needed, and takes that along into the next line of this visit. */
  function trust(s, missed) {
    if (!missed && s.over < TRUST.sec) return;
    const way = missed ? -TRUST.miss : s.used < TRUST.little * s.over ? 1 : 0;
    const [most, slow] = LEARN[held('silver', ['lines'])] ?? [0, 1];
    s.hand = clamp(s.hand - way * TRUST.less, 0, most);
    s.loose = clamp(s.loose + way * TRUST.more, slow, 1);
    aid = [s.hand, s.loose];
    s.used = s.over = 0;
  }

  /** Wings level and gently up, whatever the last ring left behind: the pose for the closing shot. */
  function flyOn(flight) {
    const { core, F, active } = flight.dynamics;
    const climb = active ? (F.eng === 'none' ? -0.03 : 0.08) - core.gamma : 0;
    return { right: 0, up: Math.cos(core.gamma) + clamp((0.9 * climb * core.speed) / G, -0.6, 1.5) };
  }

  // ---- the first minute ------------------------------------------------------------------------------------------
  /** Lays the first line from where the aircraft is, a slice a frame. Returns a session or null. */
  function* layFirst() {
    const { flight, engine } = runtime;
    const k = 1 / Math.cos((flight.latDeg * Math.PI) / 180);
    const pose = () => ({ ...toGeo(flight.pos.x, flight.pos.z), y: flight.pos.y, track: flight.track ?? flight.heading, gamma: clamp(flight.path ?? 0, -0.2, 0.2), speed: flight.speed });
    const { lat, lon } = pose();
    const hearts = heartsNear(lat, lon);
    if (!hearts.length) return null;
    const buildings = nearbyBuildingSurfaces(runtime);
    const floor = (x, z) => {
      let high = -Infinity;
      for (const [a, b] of [[0, 0], [50, 0], [-50, 0], [0, 50], [0, -50]]) {
        const g = toGeo(x + a * k, z + b * k);
        high = Math.max(high, (engine.getElevationAt(g.lon, g.lat) ?? -Infinity) + 45);
      }
      for (const c of buildings.queryColumns(x, z, 45 * k)) if (Math.hypot(c.x - x, c.z - z) < c.r + 45 * k) high = Math.max(high, c.topY + 45);
      return high;
    };
    // Under the clouds it stays under them, over them over them: the thing it flies to must be seen.
    const { sky } = runtime;
    const closed = sky && (sky.cover > 0.5 || flight.pos.y > sky.cloudBaseM);
    const over = closed && flight.pos.y > sky.cloudBaseM;
    const course = yield* layFirstMinute(pose, hearts, airframe(), over ? (x, z) => Math.max(floor(x, z), flight.pos.y - 60) : floor, closed && !over ? sky.cloudBaseM - LID_M : Infinity);
    return Object.assign(session(course, { gates: course.gates, par: null, from: 0 }, 'first', true), { hand: 1, kick: FIRST.kickSec, s: 0 });
  }
  function firstMinute() {
    if (first === 'wanted') {
      setExplorerPreferences({ tutorial: 'done' }); // the old lesson stays silent
      first = layFirst();
    }
    const until = performance.now() + SLICE_MS;
    let r;
    do r = first.next(); while (!r.done && performance.now() < until);
    if (!r.done) return;
    first = null;
    if (!r.value) { run.state = 'idle'; return; }
    begin(r.value);
    say({ key: 'Mouse', pad: 'Stick', text: 'Follow the line', priority: 6, ttlMs: 9000 });
  }

  // ---- free flight -----------------------------------------------------------------------------------------------
  function between(dt) {
    const { flight } = runtime;
    calm = flight.agl > 60 && Math.abs(flight.bank) < 1 ? calm + dt : Math.min(calm, 0);
    const wish = wished() && lineNear(runtime.geo?.y, runtime.geo?.x, craft(), FIELD_KM, LANDINGS.filter((l) => l.id === wished()))?.entry;
    if (wish && calm > 1) {
      wishFor(null);
      offered = armed?.course.id ?? null; // one sentence is enough
      propose(wish.id, landAt(wish));
    } else if (field && fieldSaid !== field.id) propose((fieldSaid = field.id), landAt(field));
    else if (armed && calm > OFFER_SEC && offered !== armed.course.id) {
      const { id, name } = armed.course;
      propose((offered = id), `${name}, ${armed.best ? `best ${clock(armed.best.ms)}` : timed(armed.sub)}`);
    }
  }
  function propose(id, text) {
    offer = id;
    offerEnds = now + OFFER_MS / 1000;
    say({ key: 'Enter', pad: 'A', text, priority: 4, ttlMs: OFFER_MS });
  }
  /** Once a second: which line is the one of this place, for this aircraft? */
  function find(geo) {
    if (now < looked || !geo) return;
    looked = now + 1;
    field = runtime.input.speedPreset === 'slow' && runtime.flight.world ? lineNear(geo.y, geo.x, craft(), FIELD_KM, LANDINGS)?.entry : null;
    const found = lineNear(geo.y, geo.x, craft());
    if (found?.entry.id !== here?.entry.id) {
      armed = offer = null;
      const h = (here = found && { entry: found.entry, course: null });
      if (h) loadCourse(h.entry).then((c) => { h.course = c; }, () => { if (here === h) here = null; });
    }
    if (!t && here?.course && armed?.craft !== craft() && planFor(here.course.line, 0)) {
      const sub = courseFor(here.course, craft());
      armed = sub && Object.assign(session(here.course, sub, 'line', false), { craft: craft() });
    }
  }

  /** Low over the land, without a line: it counts by itself (low-run.js). */
  function flownLow() {
    const s = runtime.flightState;
    if (!s?.dt) return;
    if (s.mode === 'rewind' || s.mode === 'replay' || !runtime.geo) { low.forget(); return; }
    const { kt, aglFt: ft } = hudModel(runtime);
    const free = live && !t && !first && s.mode === 'free';
    const done = low.step(s.dt, { ft, kt, lat: runtime.geo.y, lon: runtime.geo.x }, free, s.grounded || s.surf.gear > 0.05);
    if (done) runtime.prompts?.push({ id: 'low', text: tellLow(done, craft(), Date.now()), priority: 3, ttlMs: 8000 });
  }

  // ---- in a run --------------------------------------------------------------------------------------------------
  /** FLIGHT's rewind carries the aircraft back from a contact. The clock does not stop for it; rings once flown stay flown. */
  function setBack(dt) {
    was = null;
    breath.left = 0;
    if (t?.run.state !== 'running') return;
    const { run: r, course } = t;
    if (t.kind === 'landing' && runtime.flightState.events.some((e) => e.type === 'rewind')) {
      r.setBack();
      run.touch = null;
      view.undo(r.gates.length - 1);
    }
    t.hit = Math.max(t.hit, r.s);
    const p = local(course.frame, runtime.flight.pos, spot);
    r.wait(dt);
    r.s = t.s = course.line.nearest(p, r.s, 900, 60);
    recorder.add(r.sec, p, NaN);
  }

  function event(e, s) {
    if (e.type === 'ring' && s === armed) begin(s); // flown through its start ring in free flight
    if (e.type === 'ring') {
      const g = s.sub.gates[e.i];
      cues.ring(s.course, e.i + s.sub.from, { clean: e.clean, pan: clamp(e.h / g.rx, -1, 1) });
      if (s.kind !== 'landing') breath.take(e.off);
      view.hit(e.i, g.s);
      tell({ type: 'ring', i: e.i, splitMs: e.splitMs, clean: e.clean });
      news(e, s);
      if (s.kind === 'line' && 2 * e.i > s.sub.gates.length) mix(run.pace);
      if (s.kind === 'line' && s.hand && e.i) trust(s, false);
      if (s.kind === 'line' && s.hand && e.i >= POWER_AT && !s.lit && !s.told && planAt(s.course.line, s.plan, g.s + 700) > 1.2 * runtime.flight.speed) { s.told = true; tellPower(s, 6000); }
      if (s.kind === 'first') {
        s.hand = Math.max(0.35, 1 - (0.8 * e.i) / (s.sub.gates.length - 1));
        if (e.i === 1) say(null);
        // It lights by itself, with the key beside it: that is how one learns it is there.
        if (e.i >= s.course.burner && !s.burner) { s.burner = true; tellPower(s, 3500); }
      }
    } else if (e.type === 'miss') {
      view.miss(e.i);
      if (!e.i) return;
      if (s.kind === 'line' && aid[0]) trust(s, true);
      cues.miss();
      run.missAt = performance.now();
      run.split = null;
      // No medal is left in this one: say how to have another try, once a visit.
      if (s.kind === 'line' && s.run.misses === RULES.medals.at(-1)[2] + 1 && !lost) { lost = true; say({ key: 'Backspace', pad: 'X', text: 'Again', priority: 4, ttlMs: 5000 }); }
    } else if (e.type === 'start') {
      run.state = 'running';
      s.from = runtime.flightState?.t ?? 0;
      tell({ type: 'run-start' });
    } else if (e.type === 'finish') finish(e.result);
    else if (e.type === 'left') end();
  }

  /** The next paint is about to be won: its program is made while there is time. */
  function mix(medal, id = t?.course.id) {
    if (medal && paintNear(craft(), id, medal)) runtime.flight.aircraftVisual?.drawPaints?.();
  }

  /** What a ring has to say, and only if it is new: the medal the run is good for, once that has clearly changed, or a split against oneself. */
  function news(e, s) {
    const { par } = s.sub;
    run.split = null;
    if (s.kind !== 'line' || !e.i) return;
    const call = par && e.i >= PACE_FROM && paceCall(s.said, s.run.splits[e.i], par.splits[e.i], s.run.misses);
    if (call) run.pace = s.said = call.medal;
    if (e.splitMs != null && Math.abs(e.splitMs - s.split) >= SPLIT_MS) {
      s.split = e.splitMs;
      run.split = { ms: e.splitMs, at: performance.now() };
    }
  }

  function finish(result) {
    const { course, kind, sub, best, speeds } = t;
    // The first minute asks for the rings, not for the clock: nobody has told the pilot about speed yet.
    if (kind === 'first') {
      result.medal = ['gold', 'silver'][result.misses] ?? 'bronze';
      markFirst();
    }
    let last = speeds.find((v) => v != null) ?? 0;
    const trace = speeds.map((v) => (last = v ?? last));
    const from = sub.gates[0].s;
    const long = sub.gates.at(-1).s - from;
    let isBest = false;
    const reward = kind === 'line' ? rewardOf(craft(), () => { isBest = keepRun(course.id, craft(), { ...result, trace }, recorder.pack(), Date.now()); }) : null;
    // It flies on by itself and is filmed doing so, first with what the line is remembered for behind it; R shows the whole run.
    const { view: thing = course.heart && { ...course.heart, y: course.heart.at - 70, tall: 260 } } = course;
    close({
      medal: result.medal, timeMs: kind === 'first' ? null : result.timeMs, bestMs: best?.ms ?? null, isBest, trace, bestTrace: best?.trace ?? null,
      gates: sub.gates.map((g, i) => ({ at: (g.s - from) / long, missed: result.marks[i] === 3, clean: result.marks[i] === 2, splitMs: best ? result.splits[i] - best.splits[i] : null })),
      reward, next: after(result.medal, best?.medal), first: kind === 'first', line: kind === 'first' ? [course.line, Math.floor(from / course.line.step), Math.ceil((from + long) / course.line.step)] : null, hits: result.hits, misses: result.misses, clean: result.clean, count: result.count, toGo: result.next,
    }, thing && closingShot({ ...thing, ...toScene(thing.lat, thing.lon) }), t.from - 1.5);
  }
  /**
   * What one might do next. After the first minute the line of the place. After gold there is nothing left to prove here,
   * and a second try that brought no better medal wants a change: the landing the line leads to, once, and then wherever
   * on Earth it is best to be this minute.
   */
  function after(medal, before) {
    if (t.kind === 'first') return here?.course ? { id: here.entry.id, name: here.course.name, why: timed(courseFor(here.course, craft())) } : null;
    const { id } = t.course;
    if (betterMedal(before ?? null, medal) === (before ?? null)) stuck[id] = (stuck[id] ?? 0) + 1;
    if (medal !== 'gold' && medal !== 'ace' && !(stuck[id] > (medal ? 0 : 1))) return null;
    const l = runtime.flight.world && LANDINGS.find((o) => o.after.includes(t.course.id) && o.craft.includes(craft()));
    if (l && !bestLanding(l.id, craft())?.medal) return { id: l.id, name: l.name, why: landAt(l) };
    const sea = runtime.flight.dynamics?.core?.board && !bestLanding(TRAP.id, craft())?.medal ? nearestWater(runtime.flight.pos) : null;
    if (sea?.metres < SHIP_M) return { id: TRAP.id, name: TRAP.name, why: `The carrier lies ${sea.water.name.replace('Off', 'off')}` };
    for (const { placeId, text, start: id } of nowOnEarth(null, { but: t.course.place, most: 6 })) {
      const e = COURSES.find((c) => (id ? c.id === id : c.place === placeId && c.kind !== 'landing') && c.craft.includes(craft()));
      if (e) return { id: e.id, name: e.name, why: text };
    }
    return null;
  }

  /** The end of a session: what it was, for SCREENS; the film, its first shot; where a replay of it begins (the flight state's clock). */
  function close(result, shot, from, course = t.course) {
    run.state = 'finished';
    run.next = null;
    run.result = {
      kind: run.kind, courseId: course.id, name: course.name, placeId: course.place ?? null, medal: null, timeMs: null, bestMs: null, isBest: false, score: null, bestScore: null,
      facts: [], trace: null, bestTrace: null, gates: [], canReplay: !!runtime.replay?.canReplay, reward: null, next: null, ...result,
    };
    tell({ type: 'run-finish', medal: run.result.medal });
    cues.finish(course, run.result.medal);
    runtime.flight.lowFloor = null;
    if (t) t.closing = { sec: 0, turn: null, pitch: null };
    runtime.director?.beat('finish', { sec: FILM_SEC, first: shot ?? null });
    if (runtime.replay) runtime.replay.offer = { from };
    runtime.showResult?.(run.result);
  }

  /** The paint just won is put on: over the hull in the closing shot, or on the aircraft it is for. Then the next sentence is said. */
  function wear() {
    const { reward } = run.result;
    const paints = useAdventureStore.getState();
    paints.hydrate();
    paints.equip(reward.aircraftId, reward.id);
    run.result = { ...run.result, reward: { ...reward, worn: true } };
    runtime.showResult?.(run.result);
  }

  /** She has stopped it: that is worth a medal, whoever flew there for what. */
  function trapped(r) {
    const best = bestLanding(TRAP.id, craft());
    let isBest = false;
    const reward = rewardOf(craft(), () => { isBest = keepLanding(TRAP.id, craft(), r, Date.now()); });
    ashore = { sec: 0, power: runtime.input.speedPreset };
    Object.assign(run, { kind: 'landing', courseId: TRAP.id, name: TRAP.name, placeId: null, timeMs: null, ringCount: 0, marks: null });
    close({ reward, medal: r.medal, score: r.score, bestScore: best?.score ?? null, isBest, facts: r.facts, line: deckLine(r.wire), toGo: r.own ? r.next : null, note: r.own ? null : 'It landed by itself. Gold asks for your own hand', next: { id: CATAPULT, name: 'On to the catapult', why: 'Full power, and she throws you off the bow' } },
      null, r.t - TRAP.leadSec, { id: TRAP.id, name: TRAP.name });
  }
  /** While that result stands: what comes next, once more, or power and away. */
  function onDeck(cmd, dt, { go, again }) {
    ashore.sec += dt;
    if (again) restart();
    else if (go) { if (run.result.reward?.worn === false) wear(); else start(CATAPULT); }
    else if (ashore.sec > 0.8 && (cmd.boost || cmd.speedPreset !== ashore.power)) leave();
  }

  // ---- the wheels -------------------------------------------------------------------------------------------------
  /** In a landing: what they have met, and whether it is over. */
  function wheels(dt) {
    const { run: r, course } = t;
    const { flight, flightState: s } = runtime;
    const at = onRunway(course.runway, local(course.frame, flight.pos, spot));
    for (const e of s.events) {
      if (e.type !== 'touchdown') continue;
      const touch = { sink: e.sink, crossM: at.crossM, alongM: at.alongM, windKt: crossWind(course.runway, s.wind) };
      if (!r.touch(touch, at.on)) continue;
      const box = r.gates.length - 1;
      const [{ value, unit }] = figures(touch);
      run.touch = { value, unit, at: performance.now() };
      t.from = s.t - REPLAY_SEC;
      mix('gold');
      if (r.marks[box] === 1) { view.hit(box, r.gates[box].s); cues.ring(course, box, { clean: true }); } else view.miss(box);
    }
    const result = r.roll(dt, flight.speed, at.on, !flight.dynamics.core.down);
    if (r.state === 'left') { end(); return; }
    if (!result) return;
    const { on, medal, score } = result;
    let isBest = false;
    const reward = rewardOf(craft(), () => { isBest = on && keepLanding(course.id, craft(), result, Date.now()); });
    close({ reward, medal, score: on ? score : null, bestScore: t.best?.score ?? null, isBest, facts: figures(result), toGo: on ? result.next : null, next: after(medal, t.best?.medal) },
      closingShot({ ...course.view, ...toScene(course.view.lat, course.view.lon) }, true), t.from);
  }

  /** The clock and the closing shot of the session being flown. */
  function during(dt) {
    const { run: r, closing: c, course } = t;
    if (was && !c) {
      const at = r.state === 'running' ? r.s : course.line.nearest(was, t.s, 600, 900);
      const p = course.line.at(at, spot);
      const near = Math.hypot(p.x - was.x, p.y - was.y, p.z - was.z) < ON_LINE_M;
      runtime.flight.lowFloor = near ? -Infinity : t.kind === 'landing' ? null : LOW_M;
      const { vel } = runtime.flight.dynamics.core;
      const d = course.line.dir(at, spot);
      run.onLine = near && vel.x * d.x + vel.y * d.y + vel.z * d.z > ALONG * vel.length();
    }
    run.timeMs = t.kind !== 'line' ? null : r.state === 'finished' ? r.result.timeMs : r.timeMs; // only a line knows a clock
    run.ringIndex = r.next;
    run.missed = r.misses;
    const g = c ? null : r.gates[r.next];
    run.next = g ? Object.assign(run.next ?? {}, { x: course.frame.x + g.c.x * course.frame.k, y: g.c.y, z: course.frame.z + g.c.z * course.frame.k }) : null;
    if (r.state === 'running' && t.kind !== 'landing') {
      const from = r.gates[0].s;
      t.speeds[clamp(Math.floor(((r.s - from) / (r.gates.at(-1).s - from)) * TRACE), 0, TRACE - 1)] = Math.round(runtime.flight.speed * 1.943844);
    } else if (r.state === 'armed' && t.kind === 'line' && was) {
      // Two soft notes in the last second before the first ring.
      const left = (r.gates[0].s - course.line.nearest(was, t.s, 400, 700)) / Math.max(30, runtime.flight.speed);
      const beat = left < 0.5 ? 2 : left < 1 ? 1 : 0;
      if (beat && t.beat !== beat) { t.beat = beat; cues.ready(course, beat - 1); }
    }
    if (c) c.sec += dt;
  }

  /** Enter or A, Backspace or X. In free flight A counts only while the offer can be read: a cut must never come as a surprise. */
  function presses() {
    const { input } = runtime;
    const press = { go: input.consumePress('enter'), again: input.consumePress('backspace') };
    const p = input.padIndex == null ? null : navigator.getGamepads?.()[input.padIndex];
    for (const [name, button] of [['go', 0], ['again', 2]]) {
      const down = !!p?.buttons[button]?.pressed;
      if (down && !pad[name] && (name === 'again' || t || now < offerEnds)) press[name] = true;
      pad[name] = down;
    }
    return press;
  }

  /** The start that was asked for: a cut when it is near, the game's own arrival when it is far. */
  function setOut() {
    const { s } = place;
    const { flight, operations, engine } = runtime;
    const { line, frame } = s.course;
    if (operations.phase !== 'airborne') operations.warp(flight); // off the runway, or out of an approach
    const landing = s.kind === 'landing';
    const from = landing ? wayIn(line, s.approach) : rollingStart(line, s.sub.gates, s.F, s.plan);
    const p = line.at(from.s, {});
    local(frame, flight.pos, spot);
    const g = toGeo(frame.x + p.x * frame.k, frame.z + p.z * frame.k);
    const stands = Math.hypot(p.x - spot.x, p.z - spot.z) < (place.again ? AGAIN_M : FRESH_M) && !(engine.getGroundAt?.(g.lon, g.lat)?.tileZ < FINE_Z);
    if (!place.warped && !stands) {
      const d = line.dir(Math.max(0, from.s), {});
      if (runtime.warpToGeo?.(g.lat, g.lon, { altM: p.y, headingRad: Math.atan2(d.x, -d.z) })) {
        place.warped = true;
        if (t) end(); // what is told of the last one does not come along
      } else place = null;
      return;
    }
    place = null;
    runtime.showResult?.(null); // the last one is not told over the first picture of this one
    put(s.course, from.s, from.v);
    runtime.input.speedPreset = landing ? 'slow' : 'cruise';
    begin(s, true);
    s.s = from.s;
    if (landing) s.run.join(from.s);
  }

  return {
    view,
    get session() { return t; },
    get here() { return here; },
    /** The low run of this moment, for the flight view: { words, alpha }. */
    get low() { return low.line; },
    /** Reviews and films: the bot takes the stick, { push }, or null. */
    set pilot(v) { bot = v; },

    /** Before the flight step. May change cmd. */
    input(cmd, { dt = 1 / 60, paused, controlsBlocked, flyState }) {
      const { flight } = runtime;
      const at = !!flight && !paused && !controlsBlocked && free(flyState);
      steers = at && Math.max(Math.abs(cmd.turn), Math.abs(cmd.pitch), Math.abs(cmd.roll || 0)) > 0.06;
      if (ashore) { live = false; if (at) onDeck(cmd, dt, presses()); else if (!paused) leave(); return; }
      live = at && airborne();
      if (!live) { if (t && flight && !airborne()) end(); return; }
      const { go, again } = presses();
      if (!place) {
        if (t && again) restart();
        else if (go && run.state === 'finished') { if (run.result.reward?.worn === false) wear(); else if (run.result.next) start(run.result.next.id); else restart(); }
        else if (go && !t && offer) start(offer);
      }
      if (place) setOut();
      if (!t) return;
      const c = t.closing;
      if (c) {
        // It flies on by itself until somebody takes the stick.
        c.turn ??= cmd.turn;
        c.pitch ??= cmd.pitch;
        const landing = t.kind === 'landing'; // on the runway: it stands there by itself, and power means off again as well
        // A hand still moving from the last ring is not one that wants to go on: the medal stands for a moment, the first one longer.
        c.hand = Math.abs(cmd.turn - c.turn) > 0.3 || Math.abs(cmd.pitch - c.pitch) > 0.3 || cmd.roll ? (c.hand ?? 0) + dt : 0;
        if (!bot && ((c.sec > (t.kind === 'first' ? 4 : 2) && c.hand > 0.35) || (c.sec > 0.8 && landing && (cmd.boost || cmd.speedPreset !== 'slow')))) { end(); return; }
        if (landing) return;
        Object.assign(cmd, { turn: 0, pitch: 0, roll: 0, boost: false, brake: 0, speedPreset: 'cruise' });
        cmd.fly = flyOn(flight);
      } else if (bot && t.kind === 'landing') {
        // Down the way in, and hands off once it is lined up: from there every aircraft can land itself.
        Object.assign(cmd, { turn: 0, pitch: 0, roll: 0, speedPreset: 'slow', boost: false, brake: 0 });
        if (t.run.touched || t.s > t.course.line.length - t.course.runway.final - LANDING.aimM + 200) return;
        follow(t.course.line, null, t.F, local(t.course.frame, flight.pos, spot), flight.dynamics.core, t.s, hand, { top: 1.3 * t.approach });
        t.s = hand.s;
        cmd.fly = hand.fly;
      } else if (bot) {
        if (bot.of !== t.course) Object.assign(bot, { of: t.course, plan: speedPlan(t.course.line, t.F, bot.push ?? 0.86) });
        Object.assign(cmd, { turn: 0, pitch: 0, roll: 0 });
        lend(cmd, 1, bot.plan);
        Object.assign(cmd, { speedPreset: hand.preset, boost: hand.preset === 'boost', brake: hand.brake });
      } else if (t.hand > 0 && t.kind === 'line') help(cmd, dt);
      else if (t.hand > 0) {
        // Less help with every ring for whoever steers, all of it again for whoever lets go: nobody is left alone in the first minute.
        t.idle = Math.max(Math.abs(cmd.turn), Math.abs(cmd.pitch), Math.abs(cmd.roll || 0)) > 0.06 ? 0 : t.idle + dt;
        lend(cmd, t.hand + (1 - t.hand) * smooth(0.8, 2.2, t.idle), t.plan);
        if (t.burner || t.kick > 0) cmd.boost = true;
        t.kick -= dt;
      }
    },

    /** After the flight step and the flight state, before the cameras are read. */
    frame(dt) {
      const { flight } = runtime;
      if (!flight) return;
      // Simulated time, from the core's own clock: a run is the same at any frame rate. The clock starts again at a cut.
      const core = flight.dynamics?.active ? flight.dynamics.core : null;
      const step = !core || coreT == null ? 0 : core.t >= coreT ? core.t - coreT : core.t;
      coreT = core?.t ?? null;
      if (step > 0 && breath.left > 0) core.vel.multiplyScalar(breath.step(step));
      if (live) now += dt;
      else stand();
      run.mist += clamp((t?.mist ?? 1) - run.mist, -dt / 5, dt / 5);
      const s = t ?? armed;
      if (runtime.flightState?.mode === 'rewind') setBack(dt);
      else if (s && step > 0) {
        const p = local(s.course.frame, flight.pos, {});
        if (was?.of === s) {
          for (const e of s.run.step(was, p, step)) event(e, s);
          if (t?.kind === 'landing' && !t.closing) wheels(step);
          else if (t?.run.state === 'running') recorder.add(t.run.sec, p, flight.bank);
        }
        was = Object.assign(p, { of: s });
      }
      // Whoever has paid for a wall is let past it: the same mistake, made twice, would never end.
      if (t?.hit >= 0 && runtime.flightState?.mode !== 'rewind') {
        if (t.run.state === 'running' && t.run.s < t.hit + CLEAR_M) runtime.crashSys?.disarm();
        else t.hit = -1;
      }
      if (core?.board && !t && !ashore && step > 0 && runtime.flightState) {
        const r = traps.step(runtime.flightState, steers, core, step);
        if (runtime.flightState.events.some((e) => e.type === 'trap')) mix('gold', TRAP.id);
        if (r && free(useFlyStore.getState())) trapped(r);
      }
      if (live && !t && here?.course) planFor(here.course.line, SLICE_MS / 2);
      if (live) find(runtime.geo);
      flownLow();
      if (t) during(dt);
      else if (live && first) firstMinute();
      else if (live) between(dt);
      view.step(dt, t ?? armed, { flown: !!t, live, flight, night: runtime.cinemaEnvironment?.night ?? 0, photo: useFlyStore.getState().cameraMode === 'photo' });
    },

    dispose() {
      cues.dispose();
      if (runtime.flight) runtime.flight.lowFloor = null;
      if (runtime.run === run) delete runtime.run;
    },
  };
}
