import { Euler, Quaternion, Vector3 } from 'three';
import { buildingHit, nearbyBuildingSurfaces } from '../../building-contact.js';
import { mercatorScale } from '../../coords.js';
import { FINISH_FOOT_CFG } from '../../finish-line.js';
import { createFrameStep } from '../../frame-step.js';
import { readReducedMotion } from '../../immersive.js';
import { surfaceAt } from '../../ops/contact.js';
import { renderView } from '../../render-view.js';
import { getTrueScaleK } from '../../true-scale.js';
import { aircraftFacts } from '../aircraft/manifest.js';
import { AIRFRAMES } from '../flight/airframes.js';
import { fromScene, setNear, toScene } from '../flight/camera/true-frame.js';
import { atmosphere } from '../flight/core.js';
import { cutHistory } from '../image/api.js';
import { picture } from '../image/skylight.js';
import { createCanopy as createCrowns } from '../physics/canopy.js';
import { gearOf } from '../physics/gear.js';
import { kindAt } from '../physics/ground.js';
import { createAway, parkedAway } from './away.js';
import { DEG, clamp, lag, mix, smooth, soft, turn, wrap } from './calc.js';
import { OPENS, createCanopy, flareHand, openCanopy, opensAt, rateAt, stepCanopy } from './canopy.js';
import { EYE, createEye, lensFor } from './eye.js';
import { createJolt } from './jolt.js';
import { createFootPad } from './pad.js';
import { exitOf } from './exits.js';
import { createExit } from './exit/exit.js';
import { createNoise } from './exit/noise.js';
import { createFall, hurryAt, stepFall } from './fall.js';
import { createGlasses } from './glasses.js';
import { GUIDE, aimAt, fallHand, guides, reachOf, wingHand } from './guide.js';
import { createJet, holdOf, inAir, seekPass, stepAway, stepHolding, stepLevel, stepPass, stepRun } from './holding.js';
import { HOOK, createLine, stepLine } from './hook.js';
import { createFootSound } from './sound.js';
import { createSurface } from './surface.js';
import { SILL, chaseSpot, climbTake, groundTake, logway, riseTake, sillTake } from './takes.js';
import { TOUCH, WALK, createBody, stepBody, touchDown } from './walk.js';
import { stepDown } from './world/down.js';
import { createWords } from './words.js';

/**
 * Out of the aircraft and back: runtime.foot from the first J on (door.js loads it). One table of states moves the pilot in steps of a 120th of a second;
 * while he is out flight.pos is his, and flight.away is the aircraft that flies on without him. Whatever goes wrong in here puts him back into the seat.
 *
 *   sill    leans out over the side     J, Space: out     Escape: back in
 *   fall    W where one looks, A D aside, S wide          Space: open (by itself in time)
 *   open    the film of the cloth (canopy.js OPENS)
 *   canopy  A D turn, W dive, S float   Space near the ground: the flare   J high up: away with it, and on he falls
 *   touch   two steps and he stands, or the seat of the trousers
 *   walk    W A S D, Shift              J: the hook       Escape: up at once
 *   out     E beside a runway: the eye goes round the aircraft and becomes the pilot's; then walk, and E beside it again: in
 *   rise    'calls' the balloon is up and the aircraft on its way · 'line' on the hook · 'flies' the quick way
 */
const SHOULDER = WALK.eye - EYE.neck - EYE.over; // m of the harness over the feet
const AFTER = 5.5; // s the aircraft flies straight on once one has left it
const LOW = { flare: 45 }; // m over the ground: from there on Space means the flare
const CLEARS = 1.2; // m over a roof on the way to a house: lower than that he comes down on it
const IN = 2.4; // s the picture takes from the end of the line to its place behind the aircraft, or into the seat
const CLOTH = 6; // s somebody who has thrown falls on while the picture of the cloth is still loading (kit.wing), where there is height for it
const HOUSE = { every: 0.25, wide: 45 }; // s, m: the highest thing around, for the opening
const RUN = { high: 600, over: 170, aside: 230, light: [1.3, 1.5], least: 330, waits: 0.7, far: 1500 }; // the run-in to a house: m over the place, and over the highest thing below; m it lies to the left; guide.js reachOf() at which the light goes green and red again, and m over the place it never does below; s of red at the edge; m before the house the line may begin
export const CUT = { waits: 1.5, above: 330, falls: 4 }; // s after it stands; m over what is under him: J lets the parachute go, and he falls on to where the next one opens; s after that in which J does not open it: whoever hammers on the key wants down
const SWINGS = 0.55; // of the body's swing under the wing the eyes go along with; the rest one sees in the wing
const STEPS = { hz: 120, maxSubsteps: 12 };
const SHADE = clamp(Number(FINISH_FOOT_CFG.shade) || 0, 0, 1); // how far his eyes get used to it
const WORLD = FINISH_FOOT_CFG.world === true; // foot.down 0..1: how far he has come down into the world (world/down.js)
const MAKE = () => new Vector3();

export function createService({ runtime, foot, hands, heard = FINISH_FOOT_CFG.sound === true, ways = FINISH_FOOT_CFG.exits === true }) {
  const { engine, operations } = runtime, buildings = nearbyBuildingSurfaces(runtime), crowns = createCrowns({ runtime });
  const spot = MAKE(), wind = MAKE(), q = new Quaternion(), angles = new Euler(0, 0, 0, 'YXZ'), plane = {}, local = {};
  const surface = createSurface({
    normal: MAKE(),
    heightAt(x, z) { const paved = surfaceAt(operations, x, z); if (paved && paved.kind !== 'grass') return paved.height; spot.set(x, 0, z); const g = engine.worldToGeo(spot), h = engine.getElevationAt(g.x, g.y); return foot.ground && h != null ? h + foot.ground.over(x, z) : h; },
    columns: (x, z, r, bottom) => { const list = buildings.queryColumns(x, z, r, Infinity, true, bottom); for (const s of S.solids) if (Math.hypot(s.x - x, s.z - z) < r + s.r) list.push(s); return list; },
    hit: (from, to, c, normal) => buildingHit(from, to, c, normal ?? null),
    water: (x, z) => runtime.waterAt?.(x, z) === true,
    kind: (x, z) => kindAt(runtime, x, z),
    deck(x, z, y) { const { deck } = runtime; if (!deck || Math.hypot(x - deck.pos.x, z - deck.pos.z) > 600 * S.k || y < deck.pos.y - 6 || !deck.holds(deck.local(x, z, local))) return null; deck.plane(x, z, plane); return plane.h; }, // it writes and answers nothing
  });

  // ---- everything one outing is ----
  const S = { k: 1, now: 0, base: { x: 0, z: 0, k: 1 }, H: null, exit: null, id: null, take: null, straight: false, arms: false, armed: 0, good: false, high: 0, looked: 0, over: 0, floor: 0, call: null, plan: null, parked: null, solids: [], tick: 0, out: 0, alpha: 1, aspect: 16 / 9, slip: { x: 0, y: 0, z: 0 }, run: null, guided: false };
  const jet = createJet(), before = createJet(), b = createFall(), c = createCanopy(), body = createBody(), line = createLine(), E = createEye(), J = createJolt();
  const p = { x: 0, y: 0, z: 0 }, last = { x: 0, y: 0, z: 0 }, shown = { x: 0, y: 0, z: 0 }; // the harness, local metres: now, a step ago, in this picture
  const head = MAKE(), pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, fov: 50, near: EYE.near }, feel = { roll: 0, lens: 50, shake: 0, sag: 0, quick: 2 }, off = { x: 0, y: 0, z: 0 };
  const under = { y: 0, kind: 'grass', roof: false, over: false, column: null }, sole = { ...under }, went = { x: 0, z: 0, blocked: false };
  const air = { rho: 1.2, x: 0, y: 0, z: 0 }, thin = {};
  const wing = { pos: { x: 0, y: 0, z: 0 }, vel: MAKE(), q: new Quaternion(), F: { b: 8, S: 23, cla: 4, m: 95 }, wheels: { clearance: 0 }, speed: 10, eas: 10, n: 1, onWheels: 1, twist: 0 }; // what the air mass asks of an aircraft; on wheels: he leaves no wake
  const clock = createFrameStep(STEPS), floors = new Float64Array(6).fill(-1e4), ring = new Float64Array(24).fill(-1e4);
  const steps = { left: 0, right: 0, front: 0 }, walks = { ahead: 0, side: 0, fast: false, yaw: 0 };
  let state = null, away = null;
  S.land = (x, z) => surface.land(x, z);
  const G = (foot.glasses = FINISH_FOOT_CFG.glasses === true ? createGlasses({ runtime, foot, E, clear: (eye, at) => clearTo(eye, at) }) : null), words = createWords({ runtime, foot, S, body });
  foot.words = words.draw;
  const sound = heard ? createFootSound({ runtime, foot }) : null, felt = createFootPad({ foot, hands });

  Object.assign(foot, {
    since: 0, pos: MAKE(), vel: MAKE(), yaw: 0, pitch: 0, roll: 0, eye: MAKE(), look: { yaw: 0, pitch: 0 }, agl: 0, surface: 'grass',
    fall: { speed: 0, dive: 0, track: 0, wide: 0, side: 0 }, canopy: c, jet: { pos: MAKE(), heading: 0, pitch: 0, bank: 0, speed: 0, phase: 'seat' },
    target: null, reach: null, run: null, lands: null, lift: null, jolt: J, events: [], touchdown: null, phase: null, k: 1, lid: 0, // 0..1 the canopy of the aircraft is open
    stride: { done: 0, long: WALK.stride[0], next: 0 }, // of the step he is in: 0..1, m, 0 the left foot or 1 the right one that ends it
    land: (x, z) => surface.land(x, z), // m over the sea, as it is drawn now: for what lies there (kit/lies.js)
    stands: (x, z) => surface.under(x, foot.pos.y, z, S.k, S.now, sole), // { y m, kind }, what a foot at x, z finds under it: for boots that are drawn (kit/self.js)
  });
  const early = []; // what happened between two pictures: the next one tells it
  const say = (type, more) => (S.runs ? foot.events : early).push({ type, ...more });
  const absX = (x) => S.base.x + x * S.k, absZ = (z) => S.base.z + z * S.k, locX = (x) => (x - S.base.x) / S.k, locZ = (z) => (z - S.base.z) / S.k;
  const to = (name) => { foot.mode = name; foot.since = 0; foot.phase = null; state = STATES[name]; state.enter?.(); };
  const lens = (deg) => lensFor(deg, S.aspect);

  // ---- the air one is in, asked once a picture ----
  function breathe(dt, over, walking) {
    atmosphere(p.y, thin); air.rho = thin.rho;
    const mass = runtime.airMass;
    if (!mass) { air.x = air.y = air.z = 0; return; }
    mass.wind(wind, Math.max(2, over));
    const tame = S.run ? Math.min(1, GUIDE.wind / Math.max(0.1, Math.hypot(wind.x, wind.z))) : 1; air.x = tame * wind.x; air.z = tame * wind.z;
    if (S.tick % 6 === 0 && !walking) {
      wing.pos.x = p.x; wing.pos.y = p.y; wing.pos.z = p.z; wing.vel.copy(foot.vel); wing.speed = Math.max(8, foot.vel.length()); wing.eas = wing.speed;
      mass.frame(6 * dt, runtime.flight, wing, Math.max(0, over), S.tick / 6);
      S.rises = mass.calm ? 0 : S.run ? clamp(0.4 * mass.at.lift, -0.8, 0.8) : mass.at.lift;
    }
    air.y = lag(air.y, S.rises ?? 0, 1.2, dt);
  }
  /** What lies under one, and how much air is between it and the feet. */
  function plumb() {
    surface.under(absX(p.x), p.y - SHOULDER, absZ(p.z), S.k, S.now, under);
    S.over = p.y - SHOULDER - under.y;
    if (S.now - S.looked > HOUSE.every) { S.looked = S.now; S.high = S.over > 900 ? under.y : surface.highest(absX(p.x), absZ(p.z), HOUSE.wide, S.k); }
  }

  // ---- the own aircraft meanwhile ----
  /** The land before it, one question a picture. */
  function scout() {
    inAir(S.H, atmosphere(jet.y, thin).rho / 1.225);
    const i = S.tick % 6, t = [0.4, 1.6, 3, 4.8, 7, 10][i] * jet.speed;
    const x = jet.x + Math.sin(jet.heading) * t, z = jet.z - Math.cos(jet.heading) * t;
    floors[i] = jet.y - S.floor < 260 ? surface.highest(absX(x), absZ(z), 50, S.k) : surface.land(absX(x), absZ(z));
    S.floor = Math.max(...floors);
    if (i === 0) S.H.below = surface.land(absX(jet.x), absZ(jet.z));
    const n = S.tick % 24, a = (n / 24) * 2 * Math.PI, r = S.H.radius;
    if (S.tick % 2 === 0) ring[n] = surface.highest(absX(p.x + Math.sin(a) * r), absZ(p.z - Math.cos(a) * r), 80, S.k);
  }
  const circle = { x: 0, z: 0, y: 0, side: -1, floor: 0 };
  /** The circle round him: over the ground, over the highest thing below it, and over his own head while he still falls. */
  function round() {
    circle.x = p.x; circle.z = p.z; circle.floor = S.floor;
    circle.y = Math.max(under.y + S.H.height, Math.max(...ring) + 150, foot.mode === 'walk' || foot.mode === 'touch' || foot.mode === 'rise' ? -1e4 : p.y + 70);
    return circle;
  }
  function flyJet(dt) {
    Object.assign(before, jet);
    if (S.parked) return;
    const { phase } = foot.jet;
    if (phase === 'level' && X?.X.act) X.fly(dt);
    else if (phase === 'level' && S.run?.line) stepRun(jet, dt, S.H, S.run.line, S.floor);
    else if (phase === 'level') stepLevel(jet, dt, S.H, { y: S.y0, floor: S.floor });
    else if (phase === 'after') { stepLevel(jet, dt, S.H, { y: Math.max(S.y0, p.y + 12), floor: S.floor }); if (S.out > AFTER) foot.jet.phase = 'holding'; }
    else if (phase === 'coming') { S.plan.togo = stepPass(jet, dt, S.H, S.plan); }
    else if (phase === 'line') stepAway(jet, dt, S.H, { y: S.y0, floor: S.floor });
    else if (phase === 'holding') stepHolding(jet, dt, S.H, round());
  }
  const SPOOL = { level: 0.3, after: 0.5, holding: 0.56, coming: 0.7, line: 0.95 };
  const between = (a, d) => { const o = drawn; for (const key of ['x', 'y', 'z', 'pitch', 'speed', 'vy']) o[key] = mix(before[key], a[key], d); o.heading = turn(before.heading, a.heading, d); o.bank = turn(before.bank, a.bank, d); o.bankV = a.bankV; o.turn = a.turn; o.push = a.push; return o; };
  const drawn = createJet();

  // ---- the states: enter, key(name), step(dt) of a 120th, frame(dt, hand) once a picture, see(dt, hand): where the head is ----
  const hang = (x, y, z) => { shown.x = x; shown.y = y; shown.z = z; };
  const X = ways ? createExit({ runtime, foot, S, E, J, jet, drawn, hands, say }) : null, noise = X && heard ? createNoise({ runtime, foot }) : null; // each aircraft its own way out
  const STATES = {
    sill: {
      enter() { foot.jet.phase = 'level'; S.y0 = Math.max(jet.y, S.floor + 95); S.off = { yaw: 0, pitch: 0 }; say('sill'); },
      key(name) {
        if (name === 'escape') return void (S.sits = 0.9);
        if (name === 'j' || name === 'space') S.straight = true;
        if (name === 'mark') mark();
      },
      frame(dt, hand) {
        if (X?.X.act) { if (X.frame(dt, hand)) leave(); return; }
        const { take } = S, there = foot.since >= take.sec;
        S.off.yaw += hand.dx; S.off.pitch -= hand.dy;
        if (there && (S.straight || hands.holds('j')) && jet.y - S.floor > 55 && (!foot.run || foot.run.green)) leave();
      },
      see(dt) {
        if (X?.X.act) return edge(X.see(dt), dt);
        const o = S.take.at(foot.since, pose), s = Math.sin(drawn.heading), co = Math.cos(drawn.heading), near = 1 - clamp(Math.hypot(o.x - S.exit.at[0], o.y - S.exit.at[1], o.z - S.exit.at[2]) / S.take.long, 0, 1);
        // The edge leans with the aircraft, as much as one is already there.
        spot.fromArray(S.exit.at).applyQuaternion(q.setFromEuler(angles.set(drawn.pitch, 0, -drawn.bank)));
        const x = o.x + near * (spot.x - S.exit.at[0]), y = o.y + near * (spot.y - S.exit.at[1]), z = o.z + near * (spot.z - S.exit.at[2]);
        head.set(drawn.x + co * x - s * z, Math.max(drawn.y + y, S.H.below + 1.3), drawn.z + s * x + co * z);
        const free = smooth(0.35, 0.9, foot.since / S.take.sec);
        E.yaw = wrap(drawn.heading + o.yaw + free * S.off.yaw); E.pitch = clamp(o.pitch + free * S.off.pitch, -EYE.up, EYE.up);
        if (S.run) looks(free);
        Object.assign(feel, { roll: 0, lens: o.fov, shake: 0.05 * smooth(0.5, 1, foot.since / S.take.sec) * smooth(30, 90, jet.speed), sag: 0, quick: 30 });
        E.feel(feel, dt);
        E.off(off); hang(head.x - off.x, head.y - off.y, head.z - off.z);
        const flat = Math.cos(drawn.pitch) * drawn.speed;
        foot.vel.set(Math.sin(drawn.heading) * flat, drawn.vy, -Math.cos(drawn.heading) * flat);
        Object.assign(p, shown); foot.yaw = drawn.heading;
        foot.reach = S.run?.line ? null : reaches();
      },
    },
    fall: {
      enter() { E.free(); S.arms = false; S.waits = 0; },
      key(name) { if (name === 'space' || (name === 'j' && foot.since > (S.cut ? CUT.falls : 1))) S.arms = true; else if (name === 'mark') mark(); else if (name === 'escape') up(true); }, // J is the next thing: out, and then open
      frame(dt) {
        const o = p.y - SHOULDER - Math.max(S.high, under.y), loads = foot.kit?.wing === false; // null: it cannot come (kit/kit.js)
        if (S.arms && loads) S.waits += dt;
        if (S.guided) fallHand(b, p.y - SHOULDER - S.run.aim.y, S.run.aim, air, S.run.fall);
        if (b.t > 0.42 && (o < opensAt(-b.vy) || (S.guided && S.run.fall.opens) || (S.arms && (!loads || S.waits > CLOTH)))) { say('throw'); to('open'); }
      },
      step(dt, hand) { if (X?.rides(b, dt, S.over)) S.arms = true; stepFall(b, dt, S.guided && S.run.fall.yaw !== undefined ? S.run.fall : { w: hand.w, s: hand.s, side: hand.side, yaw: E.yaw, pitch: E.pitch }, air, hurryAt(S.over, b.t)); Object.assign(p, { x: b.x, y: b.y, z: b.z }); foot.vel.set(b.vx, b.vy, b.vz); },
      see(dt) {
        // First one's own aircraft, over one and away; then the town.
        const own = X?.gaze(p) ?? null, early = !own && b.t < 2.1;
        const home = !own && !early && S.run ? toHouse(0.4, -72, -12) : null; // his house, if he jumps for one
        if (own) E.lead(own.yaw, own.pitch, dt, 3.6, own.fast); else E.lead(early ? turn(S.course, Math.atan2(drawn.x - p.x, -(drawn.z - p.z)), 0.6) : home?.yaw ?? S.course, early ? 23 * DEG : home?.pitch ?? -37 * DEG, dt, early ? 3.4 : 2.2);
        const v = smooth(15, 80, b.speed);
        Object.assign(feel, { roll: 11 * DEG * b.side * (1 - b.dive), lens: lens(mix(EYE.lens.fall, EYE.lens.fast, v)), shake: EYE.wind * (b.speed / 50) ** 2 * (1 + 0.5 * b.dive), sag: 0, quick: 1.6 });
        body3(dt, b.yaw);
        Object.assign(foot.fall, { speed: b.speed, dive: b.dive, track: b.track, wide: b.wide, side: b.side });
      },
    },
    open: {
      enter() {
        const o = p.y - SHOULDER - Math.max(S.high, under.y);
        S.side = -(S.side ?? -1); openCanopy(c, b, rateAt(o, -b.vy), S.side); J.begin({ speed: b.speed, rate: c.rate, side: S.side }); E.free(); S.taut = false; S.arms = false; S.armed = 0; S.turned = 0;
      },
      key(name) { if (name === 'mark') mark(); else if (name === 'escape') up(true); else if (name === 'space') S.arms = S.over < LOW.flare; },
      step(dt, hand) { glide(dt, hand); },
      frame() {
        if (!S.taut && c.film > OPENS.taut) { S.taut = true; say('taut'); }
        if (S.guided) steers();
        if (c.film > OPENS.full) { say('open'); foot.mode = 'canopy'; foot.since = 0; state = STATES.canopy; }
      },
      see(dt) { ride(dt); },
    },
    canopy: {
      key(name) { if (name === 'j' && foot.since > CUT.waits && S.over > CUT.above) cutAway(); else STATES.open.key(name); }, // J is the next thing here too: whoever opened a thousand metres up need not hang there for minutes. Not at once, for a finger that slipped, and not low
      step(dt, hand) { glide(dt, hand); },
      frame() { if (S.guided) steers(); },
      see(dt) { ride(dt); },
    },
    touch: {
      key(name) { if (name === 'escape') up(true); },
      step(dt, hand) { feet(dt, hand); },
      frame() { if (body.how === 'stands' || body.how === 'swims') { foot.mode = 'walk'; foot.since = 0; state = STATES.walk; } },
      see(dt) { stand(dt); },
    },
    out: {
      enter() { say('climb'); },
      key(name) { if (name === 'escape') S.sits = 1.2; },
      frame() {
        if (foot.since < S.take.sec) return;
        surface.forget();
        touchDown(body, { x: absX(head.x - off.x), y: head.y - WALK.eye, z: absZ(head.z - off.z), vx: 0, vy: 0, vz: 0, yaw: E.yaw }, true, surface, S.k, S.now);
        body.how = 'stands'; E.free(); foot.mode = 'walk'; foot.since = 0; state = STATES.walk;
        p.x = locX(body.x); p.y = body.y + SHOULDER; p.z = locZ(body.z); Object.assign(last, p); hang(p.x, p.y, p.z);
        say('step', { foot: 'l', surface: body.on.kind, x: body.x, y: body.y, z: body.z, heading: body.yaw, run: 0 });
      },
      see(dt, hand) { beside(dt, hand, 0.55); },
    },
    in: {
      enter() { say('climb'); },
      key(name) { if (name === 'escape') S.sits = 1.2; },
      frame() { if (foot.since >= S.take.sec) S.done = true; if (S.done) sit(seat() ? 0 : 2); },
      see(dt, hand) { beside(dt, hand, 9); },
    },
    walk: {
      key(name) { if (name === 'escape') up(true); else if (name === 'j') up(false); else if (name === 'e' && foot.near) climbIn(); },
      step(dt, hand) { feet(dt, hand); },
      frame() { foot.near = !!S.parked && reachable(); },
      see(dt) { stand(dt); },
    },
    rise: {
      enter() { S.done = false; },
      key(name) { if (foot.phase === 'calls' && ['escape', 'j', 'space'].includes(name)) flies(); },
      step(dt, hand) {
        if (foot.phase === 'calls') { feet(dt, hand, true); call(dt); } else if (foot.phase === 'line') {
          const done = stepLine(line, dt, jet, S.plan.long, air.rho, S.low);
          Object.assign(p, { x: line.x, y: line.y, z: line.z }); foot.vel.set(line.vx, line.vy, line.vz);
          if (done || line.t > 7) S.done = true;
        }
      },
      frame() { if ((S.done && !seat()) || (foot.phase !== 'calls' && foot.phase !== 'line' && foot.since >= S.take.sec)) sit(S.done ? IN : 0.9); else if (S.done && foot.phase === 'line') closes(); },
      see(dt, hand) {
        if (foot.phase === 'calls') return stand(dt);
        if (foot.phase === 'line') {
          const high = p.y - under.y;
          E.lead(turn(E.yaw, Math.atan2(drawn.x - p.x, -(drawn.z - p.z)), 0.8), line.t < 1.6 ? 40 * DEG : mix(14, -6, smooth(1.6, 4.6, line.t)) * DEG, dt, 2.4);
          Object.assign(feel, { roll: 0, lens: lens(mix(EYE.lens.walk, EYE.lens.fast, smooth(4, 60, high))), shake: 0.1 * (line.load - 1) + EYE.wind * smooth(20, 90, foot.vel.length()), sag: 0.03 * (line.load - 1), quick: 1.8 });
          return body3(dt, E.yaw);
        }
        const o = foot.phase === 'closes' ? inside(foot.since) : S.take.at(foot.since, pose), glides = foot.phase === 'closes' ? 0 : 0.55 * (1 - Math.exp(-foot.since / 0.55));
        o.x += S.slip.x * glides; o.y += S.slip.y * glides; o.z += S.slip.z * glides;
        E.turn(hand.dx, hand.dy); // a hand on the mouse is not fought, and not followed either
        E.yaw = o.yaw; E.pitch = o.pitch;
        Object.assign(feel, { roll: 0, lens: o.fov, shake: 0, sag: 0, quick: 30 });
        E.feel(feel, dt);
        foot.vel.set((o.x - head.x) / Math.max(1e-3, dt), (o.y - head.y) / Math.max(1e-3, dt), (o.z - head.z) / Math.max(1e-3, dt));
        head.set(o.x, o.y, o.z); E.off(off); hang(o.x - off.x, o.y - off.y, o.z - off.z); Object.assign(p, shown);
      },
    },
  };

  /** The head of one who is still in his aircraft, where X says it is. */
  function edge(o, dt) {
    Object.assign(feel, { roll: 0, lens: o.fov, shake: 0, sag: 0, quick: 30 });
    E.feel(feel, dt); E.roll = X.X.roll ?? 0; head.set(o.x, o.y, o.z);
    E.off(off); hang(head.x - off.x, head.y - off.y, head.z - off.z); Object.assign(p, shown);
    const flat = Math.cos(drawn.pitch) * drawn.speed;
    foot.vel.set(Math.sin(drawn.heading) * flat, drawn.vy, -Math.cos(drawn.heading) * flat); foot.yaw = drawn.heading;
    const { phase, turns } = X.X; foot.reach = phase === 'edge' && !S.run?.line ? reaches() : null;
    if (S.run) looks(phase === 'edge' ? 1 : 0, turns);
  }
  /** The head over a harness that hangs or lies in the air. */
  function body3(dt, yaw) {
    E.feel(feel, dt);
    E.off(off); head.set(shown.x + off.x, shown.y + off.y, shown.z + off.z);
    foot.yaw = yaw; foot.pitch = 0; foot.roll = 0;
  }
  /** Under the cloth: the hands, and a wall that is in the way. */
  function glide(dt, hand) {
    const turns = Math.abs(hand.side) > 0.05;
    S.turned = turns ? S.turned + dt : 0;
    const pulls = Math.abs(hand.side) * mix(0.42, 1, smooth(0.35, 1.7, S.turned)); // a tap turns, a held key spirals
    const over = S.guided && S.over > CLEARS ? Math.max(S.over, c.y - SHOULDER - S.run.aim.y) : S.over; // by itself he comes down at the place: a roof he passes on the way there is none
    const f = S.arms ? flareHand(c, over) : 0, float = S.arms ? 0 : hand.s * 0.45, held = !S.arms && hand.space ? 0.75 : 0;
    steps.left = Math.max(hand.side < 0 ? pulls : 0, f, float, held);
    steps.right = Math.max(hand.side > 0 ? pulls : 0, f, float, held);
    steps.front = S.arms && over < 13 ? 0 : hand.w;
    const g = S.guided && c.film > OPENS.slows[1] ? S.run.hand : null; // nobody's hand on the loops: guide.js has them
    if (g) { const both = f ? 0 : 0.45 * (g.s ?? 0); steps.left = Math.max(both + Math.max(0, -(g.side ?? 0)), f); steps.right = Math.max(both + Math.max(0, g.side ?? 0), f); steps.front = over < 13 ? 0 : g.w ?? 0; }
    const yaw = c.yaw, x = c.x, z = c.z;
    stepCanopy(c, dt, steps, air);
    if (g) { c.x += (g.x ?? 0) * dt; c.z += (g.z ?? 0) * dt; }
    if (S.over < 400) { // a facade
      surface.move(absX(x), c.y - SHOULDER, absZ(z), (c.x - x) * S.k, (c.z - z) * S.k, 0.5, S.k, S.now, false, went);
      if (went.blocked) { const nx = locX(went.x), nz = locZ(went.z); if (S.now - (S.bump ?? -9) > 1) { S.bump = S.now; E.knock = 0.8; say('bump', { speed: c.forward }); } c.vx = (nx - x) / dt; c.vz = (nz - z) / dt; c.x = nx; c.z = nz; }
    }
    if (c.film > OPENS.full) E.yaw = wrap(E.yaw + wrap(c.yaw - yaw)); // one turns with the cloth
    Object.assign(p, { x: c.x, y: c.y, z: c.z }); foot.vel.set(c.vx, c.vy, c.vz);
    S.over = c.y - SHOULDER - under.y;
    if (S.over <= 0) lands();
  }
  function ride(dt) {
    const t = c.film, still = smooth(OPENS.slows[1], 6, t);
    // Up to where the wing opens (kit/ says where that is); and when it has stood there for a breath, down to the town.
    // Before that he looks ahead again: whoever lays his head back with his face to the side sees his own risers askew.
    if (t < 0.95) E.lead(c.yaw, E.pitch, dt, 4.5, 175 * DEG); else if (t < OPENS.full + (foot.kit?.wing ? 1.1 : 0.15)) E.lead(c.yaw, foot.kit?.gaze ?? EYE.cloth, dt, 3.6 * c.rate, 175 * DEG); else { const home = S.run ? toHouse(0.45, -48, -3, c.yaw, 75) : null; E.lead(home?.yaw ?? c.yaw, home?.pitch ?? -13 * DEG, dt, home ? 1.2 : 1.5); }
    Object.assign(feel, {
      roll: EYE.roll * c.lean, sag: 0.014 * clamp(c.load - 1, 0, 4), quick: t < OPENS.taut ? 1.6 : t < 3.6 ? 2.6 : 0.8,
      lens: t < OPENS.taut ? E.lens : lens(t < 3.6 ? EYE.lens.still : EYE.lens.canopy),
      shake: (1 - still) * EYE.wind * (c.speed / 50) ** 2,
    });
    J.step(dt, t, E.calm); J.heading = c.yaw; J.pitch -= E.calm ? 0 : SWINGS * c.sway; E.thrown = J;
    body3(dt, c.yaw);
    foot.pitch = c.nod; foot.roll = c.lean;
  }
  /** The feet have something under them. */
  function lands() {
    const sink = c.sink, speed = c.forward, good = sink < TOUCH.most;
    touchDown(body, { x: absX(c.x), y: c.y - SHOULDER, z: absZ(c.z), vx: c.vx, vy: c.vy, vz: c.vz, yaw: c.yaw }, good, surface, S.k, S.now);
    const wet = body.how === 'swims', from = foot.target ? Math.hypot(body.x - foot.target.x, body.z - foot.target.z) / S.k : null, { door } = S.run?.aim ?? {};
    foot.touchdown = { sink, speed, level: wet ? 'splash' : !good ? 'slide' : speed < 2.2 ? 'stand' : 'step', from: door && foot.target?.own ? Math.hypot(locX(body.x) - door.x, locZ(body.z) - door.z) : from, own: !!foot.target?.own, roof: body.on.roof, surface: body.on.kind, x: body.x, y: body.y, z: body.z, heading: c.yaw, at: S.now };
    say('touch', foot.touchdown);
    if (!good || wet) E.knock = clamp(0.25 * sink, 0, 1.6);
    E.free(); to('touch');
  }
  function feet(dt, hand, rooted = false) {
    walks.ahead = rooted ? 0 : hand.ahead; walks.side = rooted ? 0 : hand.side; walks.fast = hand.fast; walks.yaw = E.yaw;
    const n = foot.events.length;
    stepBody(body, dt, walks, surface, S.k, S.now, foot.events);
    for (let i = n; i < foot.events.length; i++) {
      const e = foot.events[i];
      if (e.type === 'step') Object.assign(e, { foot: e.side > 0 ? 'r' : 'l', surface: e.kind, x: body.x, y: body.y, z: body.z, heading: body.yaw }); else if (e.type === 'edge' && e.high >= WALK.rope) return jumpAgain();
    }
    Object.assign(p, { x: locX(body.x), y: body.y + SHOULDER, z: locZ(body.z) });
    foot.vel.set(body.vx, body.vy, body.vz);
    if (c.collapse < 1 && c.film) { c.collapse = Math.min(1, c.collapse + dt / 2.6); if (c.collapse === 1) say('down'); }
  }
  /** An eye on its way round the parked aircraft, told in the aircraft's axes and over its ground. free: s from which on the hand may look. */
  function beside(dt, hand, free) {
    const o = S.take.at(foot.since, pose), s = Math.sin(jet.heading), co = Math.cos(jet.heading), late = smooth(free, free + 0.8, foot.since / S.take.sec);
    head.set(jet.x + co * o.x - s * o.z, S.ground + o.y, jet.z + s * o.x + co * o.z);
    S.off.yaw += late * hand.dx; S.off.pitch -= late * hand.dy;
    E.yaw = wrap(jet.heading + o.yaw + S.off.yaw); E.pitch = clamp(o.pitch + S.off.pitch, -EYE.up, EYE.up);
    Object.assign(feel, { roll: 0, lens: o.fov, shake: 0, sag: 0, quick: 30 });
    E.feel(feel, dt); E.off(off); hang(head.x - off.x, head.y - off.y, head.z - off.z); Object.assign(p, shown); Object.assign(last, p);
    foot.vel.set(0, 0, 0); foot.yaw = E.yaw;
  }
  /** Where he stands, in the axes of the parked aircraft. */
  const sideways = (x, z) => { const s = Math.sin(jet.heading), co = Math.cos(jet.heading), dx = x - jet.x, dz = z - jet.z; return { x: co * dx + s * dz, z: -s * dx + co * dz }; };
  function reachable() {
    const { x, z } = sideways(p.x, p.z), [fx, fz] = S.exit.foot;
    return Math.min(Math.hypot(x - fx, z - fz), Math.hypot(x + fx, z - fz)) < 3.2;
  }
  function climbIn() {
    const { x, z } = sideways(head.x, head.z), [ax, ay, az] = S.exit.at, side = Math.sign(x) || -1;
    const at_ = seat() ? { x: S.eye[0], y: S.eye[1], z: S.eye[2], yaw: 0, pitch: 0, fov: 60 } : { x: side * Math.abs(ax), y: S.exit.kind === 'sill' ? Math.max(ay, S.eye[1]) + 0.35 : ay, z: az, yaw: side * 0.35, pitch: -0.12, fov: E.lens };
    S.take = climbTake({ x, y: head.y - S.ground, z, yaw: wrap(E.yaw - jet.heading), pitch: E.pitch, fov: E.lens }, { ...at_, y: at_.y + jet.y - S.ground });
    S.off = { yaw: 0, pitch: 0 }; S.done = false; to('in');
  }

  /** Away with the parachute: he falls on from where he hangs, with the speed he has; the next one opens like the first. */
  function cutAway() {
    Object.assign(b, createFall(), { x: c.x, y: c.y, z: c.z, vx: c.vx, vy: c.vy, vz: c.vz, yaw: c.yaw, t: 2.2 }); // t: long past the lee of his aircraft, and past the look up at it
    X?.close(); S.course = c.yaw; S.arms = false; S.cut = true; say('out', { again: true, cut: true }); to('fall'); // close(): his aircraft is far away, its wake must not take him a second time
  }
  /** Over the edge of a high roof: the parachute is packed again, and once more. */
  function jumpAgain() {
    Object.assign(b, createFall(), { x: locX(body.x), y: body.y + SHOULDER, z: locZ(body.z), vx: body.vx * 1.4, vy: 1.2, vz: body.vz * 1.4, yaw: body.yaw, t: 0.2 });
    Object.assign(p, { x: b.x, y: b.y, z: b.z }); Object.assign(last, p);
    S.course = body.yaw; S.high = -1e4; S.looked = S.now + 0.6; foot.touchdown = null;
    say('out', { again: true }); to('fall'); S.arms = true;
  }
  function stand(dt) {
    const home = S.run && !S.run.seen ? toHouse(0.3, -20, 25) : null; if (foot.mode === 'walk' && foot.since > 5) S.run && (S.run.seen = true); // whoever has come down before his door looks at it
    E.lead(home?.yaw ?? E.yaw, home ? Math.max(home.pitch, foot.mode === 'touch' ? -5 * DEG : -90) : foot.mode === 'touch' ? -5 * DEG : E.pitch, dt, home ? 1.9 : 1.6);
    Object.assign(feel, { roll: 0, sag: 0, shake: body.how === 'sits' ? 0.35 * smooth(0, 8, body.speed) : 0, lens: lens(EYE.lens.walk), quick: 1.4 });
    E.feel(feel, dt);
    E.off(off); head.set(shown.x + off.x, shown.y + body.eye - WALK.eye - (E.calm ? 0 : body.dip) + body.lift + off.y, shown.z + off.z);
    foot.yaw = body.yaw; foot.pitch = foot.roll = 0;
  }

  /** A body that begins between two steps of time: its place now is where it is drawn in this picture. */
  function start(o) {
    const h = 1 / STEPS.hz, ahead = (1 - S.alpha) * h;
    hang(o.x, o.y, o.z);
    o.x += o.vx * ahead; o.y += o.vy * ahead; o.z += o.vz * ahead;
    p.x = o.x; p.y = o.y; p.z = o.z;
    last.x = o.x - o.vx * h; last.y = o.y - o.vy * h; last.z = o.z - o.vz * h;
  }
  /** Out: with the speed of the aircraft, and a push of one's own. */
  function leave() {
    STATES.sill.see(0); // where the edge is in this very picture
    const [r, u, a] = X?.X.act ? X.push() : S.exit.push, s = Math.sin(jet.heading), co = Math.cos(jet.heading), flat = Math.cos(jet.pitch) * jet.speed;
    E.off(off);
    Object.assign(b, createFall(), { x: head.x - off.x, y: head.y - off.y, z: head.z - off.z, vx: s * (flat - a) + co * r, vy: jet.vy + u, vz: -co * (flat - a) + s * r, yaw: E.yaw });
    start(b); Object.assign(foot.vel, { x: b.vx, y: b.vy, z: b.vz });
    if (S.run) { foot.run = null; if (!S.run.line && !reachable_()) S.run = null; } // too far for that: he flies himself
    S.course = jet.heading; S.out = 0; S.y0 = jet.y; S.looked = -9; foot.jet.phase = 'after'; foot.reach = null;
    say('out'); to('fall');
  }
  /** The ground one looks at becomes the mark. */
  function mark() {
    const cp = Math.cos(E.pitch), dx = Math.sin(E.yaw) * cp, dy = Math.sin(E.pitch), dz = -Math.cos(E.yaw) * cp;
    if (dy > -0.02) { foot.target = null; return; }
    let t = 0, x = head.x, y = head.y, z = head.z;
    for (let i = 0; i < 60; i++) { // down the line of sight, by the height that is left
      const top = i < 45 ? surface.land(absX(x), absZ(z)) : surface.under(absX(x), 9000, absZ(z), S.k, S.now, went3).y, left = y - top;
      if (left < 0.4) break;
      t += Math.min(left / Math.max(0.05, -dy), 400) * (left > 60 ? 0.8 : 0.45); if (t > 9000) return;
      x = head.x + dx * t; y = head.y + dy * t; z = head.z + dz * t;
    }
    const house = runtime.numbers?.ready ? runtime.numbers.under?.(absX(x), absZ(z)) : null;
    foot.target = house ? { x: house.x, y: house.y, z: house.z, number: house.number ?? null, street: house.street ?? null } : { x: absX(x), y: surface.under(absX(x), 9000, absZ(z), S.k, S.now, went3).y, z: absZ(z), number: null, street: null };
    if (S.run) aims({ ...foot.target, front: house?.front ?? null, half: 9, ring: null, top: house ? house.y - surface.land(house.x, house.z) : 0, ground: null }); // the parachute goes there now
    say('mark');
  }
  /** Is the sky free where he looks: no roof, no wall, no crown and no hill before it, as far as such a thing can hide it. eye: scene; at: { yaw, pitch }. */
  function clearTo(eye, { yaw, pitch }) {
    const s = Math.sin(yaw) * S.k, c = Math.cos(yaw) * S.k, rise = Math.tan(pitch);
    for (let d = 3; d < 4000; d *= 1.22) { const x = eye.x + s * d, z = eye.z - c * d, y = eye.y + rise * d; if ((d < 700 ? surface.under(x, 9000, z, S.k, S.now, went3).y : surface.land(x, z)) > y || (d < 120 && surface.land(x, z) + crowns.topAt(x, z) > y)) return false; }
    return true;
  }
  const went3 = { y: 0, kind: 'grass', roof: false, over: false, column: null }, reach = { x: 0, z: 0, r: 0 };
  /** Where one can get to from here: the aircraft throws one ahead, the wind takes one along, the cloth glides. */
  function reaches() {
    const over = Math.max(0, jet.y - under.y), glides = Math.max(0, over - 60), sec = glides / 3.4;
    const thrown = 4.1 * jet.speed;
    reach.x = absX(jet.x + Math.sin(jet.heading) * thrown + 0.8 * air.x * sec); reach.z = absZ(jet.z - Math.cos(jet.heading) * thrown + 0.8 * air.z * sec);
    reach.r = clamp(60 + 2.35 * glides, 60, 6000);
    return reach;
  }

  // ---- to a house (guide.js) ----
  const ask = { land: (x, z) => surface.land(absX(x), absZ(z)), tops: (x, z) => surface.under(absX(x), 9000, absZ(z), S.k, S.now, went3).y, trees: (x, z) => crowns.topAt(absX(x), absZ(z)), water: (x, z) => runtime.waterAt?.(absX(x), absZ(z)) === true };
  /** The place to come down at. t: absolute, as address/service.js target() tells it. */
  function aims(t) {
    const house = { x: locX(t.x), z: locZ(t.z), front: t.front ?? null, ring: t.ring ?? null, half: t.half ?? 9, top: t.top ?? 6 };
    runtime.airMass?.wind(wind, 120); const tame = runtime.airMass ? Math.min(1, GUIDE.wind / Math.max(0.1, Math.hypot(wind.x, wind.z))) : 0;
    S.run ??= { line: null, rests: 0, own: false }; Object.assign(S.run, { house, aim: aimAt(house, ask, { x: tame * wind.x, z: tame * wind.z }, t.course ?? jet.heading), hand: {}, fall: {}, seen: false, high: house.top });
    const { aim } = S.run, to = aim.door ?? house; foot.lands = { x: absX(aim.x), z: absZ(aim.z), yaw: Math.atan2(to.x - aim.x, aim.z - to.z) }; // where he will stand and look (world/arrive.js)
  }
  /** J over the house one circles: the aircraft makes its run past it, and the leap waits for the light (foot.run, contract with exit/exit.js). */
  function runs(t) {
    aims(t); foot.target = { ...t }; if (!t.runs) return;
    const { aim } = S.run, s = Math.sin(aim.course), co = Math.cos(aim.course); let top = -1e4; for (let m = -RUN.far; m <= 600; m += 150) top = Math.max(top, surface.highest(absX(aim.x + s * m + co * RUN.aside), absZ(aim.z - co * m + s * RUN.aside), 60, S.k));
    S.run.line = { x: aim.x, z: aim.z, course: aim.course, aside: RUN.aside, y: Math.max(aim.y + RUN.high, top + RUN.over), along: 0, top }; foot.run = { sec: 9, green: false, cut };
  }
  const probe = { x: 0, z: 0, speed: 0, heading: 0 };
  /** In the blink in which the eye goes to the door the aircraft is put where its run begins, with the speed one leaves it at. sec: s until one stands at the edge. */
  function cut(sec = 3, speed = jet.speed, again = false) {
    const l = S.run?.line; if (!l || (S.run.cut && !again)) return; const s = Math.sin(l.course), co = Math.cos(l.course), at = (m) => Object.assign(probe, { x: l.x + s * m + co * l.aside, z: l.z - co * m + s * l.aside, speed, heading: l.course });
    let from = -RUN.far; while (from < 0 && reachOf(at(from), l.y - S.run.aim.y, S.run.aim, air) > RUN.light[0]) from += 25;
    at(from - speed * (sec + RUN.waits)); S.run.cut = true;
    Object.assign(jet, { x: probe.x, y: l.y, z: probe.z, speed, push: 0, heading: l.course, bank: 0, bankV: 0, pitch: 0, vy: 0, ay: 0, turn: 0 }); Object.assign(before, jet); Object.assign(drawn, jet); S.y0 = l.y; S.floor = l.top; floors.fill(l.top); ring.fill(-1e4); surface.forget(); cutHistory('foot');
  }
  /** Green for as long as he would get there by himself; behind the house it comes round again. */
  function light() {
    const { line, aim } = S.run, over = jet.y - aim.y, was = foot.run.green, takes = reachOf(jet, over, aim, air);
    foot.run.green = over > RUN.least && Math.abs(wrap(jet.heading - line.course)) < 0.5 && takes < RUN.light[was ? 1 : 0]; foot.run.sec = foot.run.green ? 0 : clamp((-line.along - 500) / jet.speed, 0.5, 60);
    if (line.along > 250 && !foot.run.green) { line.course = wrap(line.course + Math.PI); line.along = -999; }
  }
  const reachable_ = () => jet.y - S.run.aim.y > 150 && reachOf(jet, jet.y - S.run.aim.y, S.run.aim, air) < RUN.light[1];
  const steers = () => { wingHand(c, c.y - SHOULDER - S.run.aim.y, S.run.aim, air, S.run.hand); if (S.over < LOW.flare) S.arms = true; };
  const seenAt = { yaw: 0, pitch: 0 };
  /** Where the eyes find the house: high: the share of its height they rest on; least, most: degrees up; not farther than `aside` degrees from `mid`, and ahead while it lies behind him. */
  function toHouse(high, least, most, mid = null, aside = 180) {
    const { house, aim } = S.run, near = aim.door ?? house, far = Math.hypot(house.x - head.x, house.z - head.z), k = smooth(60, 25, far), x = mix(house.x, near.x, k), z = mix(house.z, near.z, k); if (Math.hypot(x - head.x, z - head.z) < 2) return null;
    const yaw = Math.atan2(x - head.x, -(z - head.z)), by = mid === null ? 0 : wrap(yaw - mid), ahead = smooth(100 * DEG, 155 * DEG, Math.abs(by)); seenAt.yaw = mid === null ? yaw : wrap(mid + (1 - ahead) * clamp(by, -aside * DEG, aside * DEG));
    seenAt.pitch = mix(clamp(Math.atan2((aim.roof ? aim.y : aim.y + high * Math.min(9, house.top)) - head.y, Math.hypot(x - head.x, z - head.z)), least * DEG, most * DEG), -16 * DEG, ahead); return seenAt;
  }
  /** At the edge the eyes go to the house by themselves, as far as one can lean; the hand turns them on from there. k: 0..1 he stands there; off: how far the hand has turned them. */
  function looks(k, off = S.off) {
    const h = toHouse(0.4, -80, 0); if (!h) return; const by = wrap(h.yaw + k * off.yaw - E.yaw); if (Math.abs(by) > 1.5) return;
    S.leans = lag(S.leans ?? 0, k, 1.6, foot.dt || 0.016); E.yaw = wrap(E.yaw + S.leans * by); E.pitch = clamp(E.pitch + S.leans * (h.pitch + k * off.pitch - E.pitch), -EYE.up, EYE.up);
  }

  // ---- back up ----
  /** quick: at once, by the eye's own way; else the hook, if the aircraft can come. */
  function up(quick) {
    if (foot.mode === 'rise') return;
    if (E.calm) return void (S.sits = 0.9);
    if (quick || S.parked || !['walk', 'touch'].includes(foot.mode)) { to('rise'); return flies(); }
    to('rise'); foot.phase = 'calls';
    const long = S.H.line;
    S.plan = { x: p.x, z: p.z, y: under.y + long, long, floor: -1e4, wait: Infinity, togo: Infinity };
    const lows = new Map(), low = (x, z) => { const key = `${Math.round(x / 40)},${Math.round(z / 40)}`; let h = lows.get(key); if (h == null) lows.set(key, h = surface.highest(absX(x), absZ(z), 0.5 * S.span + 25, S.k) + 18); return h; };
    S.call = seekPass(jet, S.H, S.plan, low, { ...round() });
    S.asked = 0;
    say('call');
  }
  /** While the aircraft is on its way: one try a picture until there is a plan, then the balloon goes up. */
  function call(dt) {
    const { plan } = S;
    if (foot.jet.phase === 'coming') {
      balloon(dt);
      if (plan.togo <= 0) takes(); else if (S.now - S.asked > plan.sec + 12) flies(); // it missed: nobody waits for a second try
    } else if (plan.wait <= 0) foot.jet.phase = 'coming';
    else if (plan.wait < Infinity) { plan.wait -= dt; balloon(dt); }
  }
  /** It fills at his feet, goes up on its line and holds it. */
  function balloon(dt) {
    const l = foot.lift;
    l.fill = Math.min(1, l.fill + dt / HOOK.fills);
    if (l.fill === 1) l.y = Math.min(S.plan.y, l.y + HOOK.rises * dt);
    l.taut = smooth(0.96, 1, (l.y - under.y) / S.plan.long); l.sec = Math.max(0, l.sec - dt);
  }
  function seek() {
    if (!S.call) return;
    const { done, value } = S.call.next();
    if (!done) return;
    S.call = null;
    if (!value) return flies(); // no room between the houses
    Object.assign(S.plan, { wait: value.wait, sec: value.sec }); S.asked = S.now;
    foot.lift = { fill: 0, taut: 0, x: absX(S.plan.x) + 1.2 * S.k, y: under.y + 1, z: absZ(S.plan.z), sec: value.sec, long: S.plan.long };
    say('balloon', { sec: value.sec });
  }
  function takes() {
    E.off(off);
    Object.assign(line, createLine(), { x: head.x - off.x, y: head.y - off.y, z: head.z - off.z, vx: foot.vel.x, vy: 0, vz: foot.vel.z });
    Object.assign(p, { x: line.x, y: line.y, z: line.z }); Object.assign(last, p);
    S.low = line.y; S.y0 = jet.y + 160; S.plan.long = Math.max(20, Math.hypot(jet.x - p.x, jet.y - p.y, jet.z - p.z)); foot.jet.phase = 'line'; foot.phase = 'line'; foot.since = 0; foot.lift = null;
    E.free(); E.knock = 1.2; say('hook');
  }
  /** Up the line into the seat, for whoever looks out of it: in the axes of the aircraft, more slowly the nearer it is. */
  function closes() {
    const s = Math.sin(drawn.heading), co = Math.cos(drawn.heading), dx = head.x - drawn.x, dz = head.z - drawn.z;
    S.take = { sec: IN, x: co * dx + s * dz, y: head.y - drawn.y, z: -s * dx + co * dz, yaw: wrap(E.yaw - drawn.heading), pitch: E.pitch, fov: E.lens };
    foot.phase = 'closes'; foot.since = 0;
  }
  function inside(t) {
    const f = S.take, [ex, ey, ez] = S.eye, u = soft(t / f.sec), d0 = Math.hypot(f.x - ex, f.y - ey, f.z - ez) || 1, d = logway(d0, 0, u, 6) / d0, s = Math.sin(drawn.heading), co = Math.cos(drawn.heading);
    const x = ex + (f.x - ex) * d, y = ey + (f.y - ey) * d, z = ez + (f.z - ez) * d;
    pose.x = drawn.x + co * x - s * z; pose.y = drawn.y + y; pose.z = drawn.z + s * x + co * z;
    pose.yaw = wrap(drawn.heading + f.yaw * (1 - u)); pose.pitch = mix(f.pitch, 0, u); pose.fov = mix(f.fov, 60, u);
    return pose;
  }
  const track = { rows: null, n: 0 }, at = createJet();
  /** The quick way: where the aircraft will be is flown ahead of time, and then flown just so. */
  function flies() {
    const flying = foot.jet.phase; foot.lift = null; S.call = null;
    if (flying === 'after' || flying === 'coming') foot.jet.phase = 'holding';
    const n = 16 * STEPS.hz, rows = (track.rows ??= Array.from({ length: n }, createJet)), o = Object.assign(createJet(), jet), way = { ...round() };
    for (let i = 0; i < n; i++) { if (!S.parked) stepHolding(o, 1 / STEPS.hz, S.H, way); Object.assign(rows[i], o); }
    const jets = (t) => { const f = clamp(t * STEPS.hz - 1, 0, n - 1.001), i = Math.floor(f), d = f - i, u = rows[i], v = rows[i + 1]; for (const key of ['x', 'y', 'z']) at[key] = mix(u[key], v[key], d); at.heading = turn(u.heading, v.heading, d); return at; };
    const off = seat() ? { right: S.eye[0], up: S.eye[1], back: S.eye[2], pitch: 0, fov: 60 } : { right: S.spot.x, up: S.spot.y, back: S.spot.z, pitch: S.spot.pitch, fov: S.spot.fov };
    S.take = riseTake({ x: head.x, y: head.y, z: head.z, yaw: E.yaw, pitch: E.pitch, fov: E.lens }, jets, off);
    const { vel } = foot, fades = foot.mode === 'walk' ? 0 : 1;
    Object.assign(S.slip, { x: vel.x * fades, y: vel.y * fades, z: vel.z * fades });
    foot.phase = 'flies'; foot.since = 0; foot.jet.phase = 'track'; track.n = 0;
    say('rise', { sec: S.take.sec });
  }
  const seat = () => !!foot.seated?.();

  /** The seat again: the aircraft goes on as it flies, and the turn it is in is kept until somebody steers (frame). */
  function sit(sec = 0.9) {
    const { flight, camera, chaseRig, origin } = runtime;
    if (camera && chaseRig?.seedFrom && !seat()) chaseRig.seedFrom(camera, origin?.anchor ?? { x: 0, z: 0 }, sec);
    if (S.parked) {
      const { pos, spool, ...plain } = S.parked;
      flight.pos.copy(pos); Object.assign(flight, plain);
      if (flight.dynamics?.core) flight.dynamics.core.spool = Math.max(spool * 0.5, flight.dynamics.core.spool);
      return seated();
    }
    away.show(drawn, S.base, SPOOL.holding, 0);
    const ground = flight.groundElev, h = 1 / STEPS.hz, flat = Math.cos(drawn.pitch) * drawn.speed * h;
    spot.set(absX(drawn.x + Math.sin(drawn.heading) * flat), drawn.y + drawn.vy * h, absZ(drawn.z - Math.cos(drawn.heading) * flat));
    flight.setKinematic({ pos: spot, heading: drawn.heading, pitch: drawn.pitch, bank: clamp(drawn.bank, -1.1, 1.1), speed: drawn.speed });
    flight.groundElev = ground; flight.airspeedRate = 0;
    S.keeps = clamp(jet.bank, -1.1, 1.1); S.kept = 0; S.lean = null;
    seated();
  }
  function seated() {
    const { simHold } = runtime;
    S.last = true; // in this picture it is still drawn from flight.away: keeps() takes that down before the first step of the core
    runtime.finishFlight?.recording?.clear?.(); // a film or a rewind does not go back through the time without him
    simHold?.remove('foot');
    close();
    say('seat');
    foot.onSeat?.();
  }
  function close() {
    if (camera0) setNear(camera0, near0);
    Object.assign(foot, { on: false, mode: 'seat', since: 0, phase: null, lift: null, reach: null, target: null, touchdown: null, near: false, run: null, lands: null }); S.run = null; S.guided = false;
    X?.close(); words.end(); foot.jet.phase = 'seat'; foot.caster = null; state = null; S.call = null; S.parked = null; S.solids = [];
    hands.leave();
  }
  let camera0 = null, near0 = 2.5;
  /** The world has moved under him (a journey, the title): the aircraft is wherever that has put it, and he sits in it. */
  function gone() {
    const { flight, simHold, chaseRig } = runtime;
    flight.away = null; flight.dynamics?.reset?.(); simHold?.remove('foot');
    close(); chaseRig?.snap?.(); say('seat'); foot.onSeat?.();
  }

  /** Whatever went wrong: he sits in an aircraft that flies, high enough, and the game goes on. */
  function rescue(error) {
    console.error('[foot] back into the seat', error);
    const { flight, simHold } = runtime;
    const fine = [jet.x, jet.y, jet.z, jet.heading, jet.speed].every(Number.isFinite), from = fine ? jet : S.from;
    try { flight.away = null; } catch { /* it was never set */ }
    const ground = Number.isFinite(flight.groundElev) ? flight.groundElev : 0;
    spot.set(S.base.x + from.x * S.k, Math.max(from.y, ground + 300), S.base.z + from.z * S.k);
    if (S.parked) { spot.copy(S.parked.pos); flight.setKinematic({ pos: spot, heading: S.parked.heading, pitch: S.parked.pitch, bank: S.parked.bank, speed: 0 }); } else flight.setKinematic({ pos: spot, heading: from.heading, pitch: 0, bank: 0, speed: Math.max(60, from.speed) });
    simHold?.remove('foot'); S.keeps = 0; S.parked = null;
    try { close(); } catch { Object.assign(foot, { on: false, mode: 'seat' }); state = null; }
    runtime.chaseRig?.snap?.(); foot.onSeat?.(error);
  }

  /** J: from this moment on the flight rests. Between two pictures. target: the house he wants to come down at (address/service.js), or null. */
  function begin(straight = false, target = null) {
    if (foot.on) return; if (X && !X.asks()) { noise?.knocks(); return; }
    const start = prepare(straight);
    if (!X?.begin(start)) S.take = sillTake(start, S.exit, lens(SILL.fov)); S.take.long = Math.max(0.5, Math.hypot(start.x - S.exit.at[0], start.y - S.exit.at[1], start.z - S.exit.at[2]));
    if (E.calm && !X?.X.act) S.take.sec = 0.01;
    const { flight } = runtime;
    away = createAway(flight); away.show(jet, S.base, 0.5, 0); flight.away = away;
    opens(); if (target) { runs(target); X?.runs(); } to('sill');
  }
  /** E beside a runway: the aircraft stays as it stands, to the last bit. */
  function climb() {
    if (foot.on) return;
    const { flight } = runtime, view = renderView(flight), start = prepare(false), core = flight.dynamics?.core;
    S.parked = { pos: flight.pos.clone(), spool: core?.spool ?? 0 };
    for (const key of ['heading', 'pitch', 'bank', 'speed', 'path', 'track', 'agl', 'groundElev', 'latDeg', 'turnRate', 'airspeedRate']) S.parked[key] = flight[key];
    Object.assign(jet, { x: 0, y: view.pos.y, z: 0, heading: view.heading, pitch: view.pitch, bank: view.bank, speed: 0, vy: 0 }); Object.assign(before, jet); Object.assign(drawn, jet);
    away = parkedAway(flight, view); flight.away = away; foot.jet.phase = 'parked';
    const [fx, fz] = S.exit.foot, s = Math.sin(jet.heading), co = Math.cos(jet.heading), { clearance } = gearOf(S.id);
    S.ground = surface.land(S.base.x, S.base.z) ; if (Math.abs(jet.y - clearance - S.ground) < 2.5) S.ground = jet.y - clearance; // the wheels know better than the land
    S.solids = S.exit.boxes.flatMap(([x0, z0, x1, z1]) => (x0 < 0.05 ? [[-x1, z0, x1, z1]] : [[x0, z0, x1, z1], [-x1, z0, -x0, z1]])).map(([x0, z0, x1, z1]) => { const x = (x0 + x1) / 2, z = (z0 + z1) / 2, hw = ((x1 - x0) / 2) * S.k, hd = ((z1 - z0) / 2) * S.k; return { x: absX(co * x - s * z), z: absZ(s * x + co * z), r: Math.hypot(hw, hd), topY: S.ground + 1.95, bottomY: S.ground - 1, box: { ux: co, uz: s, hw, hd, eave: S.ground + 1.95, along: 1 } }; });
    surface.forget();
    surface.under(absX(co * fx - s * fz), S.ground + 0.4, absZ(s * fx + co * fz), S.k, 0, under);
    S.off = { yaw: 0, pitch: 0 };
    S.take = groundTake({ ...start, y: start.y + jet.y - S.ground, yaw: start.yaw + wrap((flight.track ?? view.heading) - jet.heading) }, { x: fx, y: under.y - S.ground + WALK.eye, z: fz, yaw: -0.5, pitch: -0.03, fov: lens(EYE.lens.walk) }, 0.5 * Math.hypot(S.span, S.long) + 2);
    if (E.calm) S.take.sec = 0.01;
    opens(); to('out');
  }
  function opens() {
    const { simHold } = runtime;
    simHold?.add('foot');
    runtime.autopilot?.disengage?.(); runtime.escort = null;
    foot.on = true; foot.target = null; foot.touchdown = null; foot.k = S.k; S.place = foot.place?.();
    G?.reset(); words.begin(); hands.listen();
  }
  /** What both have in common. Answers where the picture is taken from now, in the axes of the aircraft's course. */
  function prepare(straight) {
    const { flight, camera, origin } = runtime, view = renderView(flight), F = AIRFRAMES[flight.cfg.aircraftId] ?? AIRFRAMES.fighter;
    S.id = flight.cfg.aircraftId; S.exit = exitOf(S.id); S.k = mercatorScale(flight.latDeg); S.base = { x: view.pos.x, z: view.pos.z, k: S.k };
    const facts = aircraftFacts(S.id); S.span = facts.spanM; S.long = facts.lengthM; S.eye = facts.eye;
    S.H = holdOf({ approach: gearOf(S.id).approach, roll: F.roll, eng: F.eng, spanM: facts.spanM });
    const path = flight.path ?? view.pitch ?? 0;
    Object.assign(jet, createJet(), { y: view.pos.y, heading: flight.track ?? view.heading, bank: wrap(view.bank), pitch: path, speed: Math.max(25, flight.speed), vy: Math.max(25, flight.speed) * Math.sin(path) });
    S.from = { ...jet }; Object.assign(before, jet);
    { const h = 1 / STEPS.hz, flat = Math.cos(path) * jet.speed * h; jet.x += Math.sin(jet.heading) * flat; jet.y += jet.vy * h; jet.z -= Math.cos(jet.heading) * flat; } // what is drawn is a step behind
    Object.assign(drawn, jet);
    Object.assign(S, { now: 0, tick: 0, straight, keeps: 0, looked: -9, high: -1e4, floor: Math.max(flight.groundElev ?? 0, -500), done: false, sits: null, out: 0, rises: 0, parked: null, solids: [], run: null, guided: false, leans: 0, cut: false });
    floors.fill(S.floor); ring.fill(-1e4); surface.forget(); clock.reset(); hands.leave();
    Object.assign(c, createCanopy()); Object.assign(p, { x: 0, y: jet.y, z: 0 }); Object.assign(last, p); under.y = S.floor;
    E.calm = readReducedMotion(); E.knock = E.shake = E.sag = E.roll = 0; E.free();
    // Where the picture is taken from now, in the axes of the aircraft's course.
    const aspect = camera?.aspect ?? 16 / 9, start = { x: 0, y: 2, z: 20, yaw: 0, pitch: -0.1, fov: camera?.fov ?? 50 };
    S.aspect = aspect; S.spot = chaseSpot(facts, aspect);
    if (camera) {
      const X = (camera.position.x + (origin?.anchor.x ?? 0) - view.pos.x) / S.k, Y = camera.position.y - view.pos.y, Z = (camera.position.z + (origin?.anchor.z ?? 0) - view.pos.z) / S.k, s = Math.sin(jet.heading), co = Math.cos(jet.heading);
      angles.setFromQuaternion(fromScene(camera.quaternion, getTrueScaleK(), q), 'YXZ');
      Object.assign(start, { x: co * X + s * Z, y: Y, z: -s * X + co * Z, yaw: wrap(-angles.y - jet.heading), pitch: angles.x });
      camera0 = camera; near0 = camera.near;
      head.set(X, view.pos.y + Y, Z);
    }
    E.lens = start.fov; E.yaw = wrap(start.yaw + jet.heading); E.pitch = start.pitch;
    return start;
  }

  const api = {
    begin, climb, S, E, body, b, c, jetNow: jet, up, sit, rescue,
    /** Once a picture, before anybody asks where the player is. */
    frame(delta, { halted = false, cmd = null } = {}) {
      if (!foot.on) return keeps(delta, cmd);
      try { S.runs = true; run(Math.min(Math.max(delta, 0), 0.1), halted); } catch (error) { rescue(error); } finally { S.runs = false; }
      hear(delta);
    },
    updateCamera(_, camera) {
      try {
        camera.position.set(absX(pose.x), pose.y, absZ(pose.z));
        q.setFromEuler(angles.set(pose.pitch, -pose.yaw, -pose.roll, 'YXZ'));
        toScene(q, getTrueScaleK(), camera.quaternion);
        if (Math.abs(camera.fov - pose.fov) > 1e-3) { camera.fov = pose.fov; camera.updateProjectionMatrix(); }
        setNear(camera, pose.near);
      } catch (error) { rescue(error); }
    },
    dispose() { sound?.dispose(); noise?.dispose(); picture.used = 0; },
    back() { if (!foot.on) return false; state?.key?.('escape'); return true; },
  };
  return api;

  function run(dt, halted) {
    const { flight } = runtime;
    foot.dt = halted ? 0 : dt; // of this picture he has lived so much: what hangs on him stands still while the game rests
    foot.events.length = 0;
    foot.events.push(...early.splice(0));
    const hand = hands.read(dt, G?.up ? G.fov : E.lens, EYE.hand);
    if (halted) { hand.pressed.length = 0; return; }
    if (foot.place && foot.place() !== S.place) return gone();
    S.now += dt; S.tick++; S.out += dt; foot.since += dt;
    for (const name of hand.pressed.splice(0)) { if (G && foot.mode === 'walk' && G.key(name)) continue; state?.key?.(name); if (!foot.on) return; }
    if (!['sill', 'out', 'in'].includes(foot.mode) && foot.phase !== 'flies') E.turn(hand.dx, hand.dy);
    const walking = foot.mode === 'walk' || foot.mode === 'touch' || foot.phase === 'calls' || foot.mode === 'out' || foot.mode === 'in';
    if (walking) { Object.assign(under, body.on); S.over = 0; } else plumb();
    breathe(dt, S.over, walking);
    if (S.parked) idle(dt); else scout();
    if (S.run?.line && foot.mode === 'sill') light();
    S.guided = !!S.run && guides(S.run, dt, Math.abs(hand.side) > 0.05 || hand.w > 0.05 || hand.s > 0.05, p.y - SHOULDER - S.run.aim.y); if (!S.guided && S.run) S.run.hand = {};
    if (foot.phase === 'calls') seek();
    if (!foot.on) return;
    const { steps: n, alpha } = clock.advance(dt), h = 1 / STEPS.hz;
    S.alpha = alpha;
    for (let i = 0; i < n; i++) {
      Object.assign(last, p);
      if (foot.jet.phase === 'track') { Object.assign(before, jet); Object.assign(jet, track.rows[Math.min(track.n++, track.rows.length - 1)]); } else flyJet(h);
      state.step?.(h, hand);
    }
    between(jet, alpha);
    hang(mix(last.x, p.x, alpha), mix(last.y, p.y, alpha), mix(last.z, p.z, alpha));
    if (S.sits != null) return sit(S.sits);
    state.frame?.(dt, hand);
    if (!foot.on) return;
    E.thrown = null;
    state.see(dt, hand);
    if (!foot.on) return;
    X?.tells(dt);
    if (G) { spot.set(absX(head.x), head.y, absZ(head.z)); G.frame(dt, hand, spot, E.lens); }
    E.see(head.x, head.y, head.z, S.k, pose); X?.turns(pose); G?.picture(pose);
    if (![pose.x, pose.y, pose.z, pose.yaw, pose.pitch, jet.x, jet.y, jet.z].every(Number.isFinite)) throw Error(`no place in the state ${foot.mode}`);
    publish(flight, dt);
    S.points = hand.point; words.tell(dt); felt.update(dt);
    if (X?.X.act && foot.mode === 'sill') foot.lid = X.X.open; else lid(foot.mode === 'sill' || foot.jet.phase === 'after' || (S.parked && foot.mode !== 'in') ? 1 : 0, dt);
    if (WORLD) foot.down = stepDown(foot.down ?? 0, foot, dt);
    picture.used = lag(picture.used, SHADE, 0.5, dt); // within some six seconds, while he falls: nobody sees the shade change
  }
  function lid(to, dt) { foot.lid = lag(foot.lid, to, to ? 5 : 2.4, dt); if (!to && foot.lid < 0.003) foot.lid = 0; }
  function hear(dt = 0) { try { sound?.update(); noise?.update(dt); } catch (error) { console.warn('[foot] sound', error); sound.dispose(); } }
  /** An aircraft nobody sits in: its engines run down. */
  function idle(dt) {
    const { flight } = runtime, core = flight.dynamics?.core;
    if (!core) return;
    core.spool = lag(core.spool, 0, 0.4, dt); core.demand = 0; flight.engineSpool = flight.enginePower = 0.1 + 0.9 * core.spool ** 0.55;
  }
  function publish(flight, dt) {
    const down = foot.mode === 'walk' || foot.mode === 'touch' || foot.phase === 'calls' || foot.mode === 'out' || foot.mode === 'in', y = down ? shown.y - SHOULDER : shown.y;
    foot.pos.set(absX(shown.x), y, absZ(shown.z));
    foot.eye.set(absX(pose.x), pose.y, absZ(pose.z));
    foot.look.yaw = wrap(E.yaw - foot.yaw); foot.look.pitch = pose.pitch;
    foot.agl = Math.max(0, shown.y - SHOULDER - under.y);
    foot.surface = down ? body.on.kind : under.kind;
    Object.assign(foot.stride, { done: (body.way - (1 - S.alpha) * body.speed / STEPS.hz) / body.long, long: body.long, next: body.foot > 0 ? 0 : 1 });
    if (!S.parked) away.show(drawn, S.base, SPOOL[foot.jet.phase] ?? 0.6, dt);
    const j = foot.jet; j.pos.copy(away.pos); j.heading = drawn.heading; j.pitch = drawn.pitch; j.bank = drawn.bank; j.speed = drawn.speed;
    const speed = foot.vel.length();
    flight.pos.copy(foot.pos);
    flight.heading = E.yaw; flight.pitch = 0; flight.bank = 0; flight.speed = speed;
    flight.agl = flight.pos.y - flight.groundElev; flight.boosting = false; flight.turnRate = 0;
  }
  /** After he has sat down again: the turn he found is held until he touches the stick. */
  function keeps(dt, cmd) {
    if (foot.events.length) { foot.events.length = 0; hear(); }
    if (S.last) { S.last = false; runtime.flight.away = null; }
    words.hint(dt, foot.free?.() ?? false);
    if (foot.lid) lid(0, dt);
    if (foot.down) foot.down = stepDown(foot.down, foot, dt);
    if (picture.used) { picture.used = lag(picture.used, 0, 0.5, dt); if (picture.used < 0.003) picture.used = 0; }
    if (!S.keeps || !cmd) return;
    if (runtime.address?.phase) { S.keeps = 0; return; } // round a house the aircraft flies its own circle, and would take this for a hand on the stick
    S.kept += dt;
    if (S.kept > 14 || Math.abs(cmd.turn) > 0.08 || Math.abs(cmd.pitch) > 0.08 || cmd.roll) { S.keeps = 0; return; }
    S.lean = clamp((S.lean ?? S.keeps / 1.4) + 0.9 * (S.keeps - runtime.flight.bank) * dt, -0.9, 0.9);
    cmd.turn = S.lean * (1 - soft((S.kept - 11) / 3));
  }
}
