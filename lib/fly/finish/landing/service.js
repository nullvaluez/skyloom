import { mercatorScale } from '../../coords.js';
import { flightSettings } from '../flight/settings.js';
import { gripOf } from '../physics/ground.js';
import { atmosphere, clamp, lag, smooth } from '../flight/core.js';
import { GEAR_HIGH } from '../physics/crew.js';
import { Ahead, stripOf } from './ahead.js';
import { createChute } from './chute.js';
import { foresee, lifts, needs } from './sense.js';

/** hold: s of Space until it means the runway ahead; keep: s until that stays when the key is let go; high: m over the land up to which it can; fast: times cruise speed over which nobody means to. */
export const LANDING = { fast: 1.35, hold: 0.2, keep: 0.9, high: 1300, turn: 0.4, calls: [500, 100, 50, 40, 30, 20, 10] };
const FT = 0.3048;
const RESERVE = 60; // m of runway that have to be left before anybody is offered a landing

/**
 * runtime.landing: everything one landing is, for whoever shows it, sounds it or films it. One key lands: Space, held
 * toward a runway, asks for the speed, the wheels and the flaps of a landing (physics/crew.js does the rest of the
 * work); on the ground it is the brake. Written once a frame by the referee, before the steps (intend) and after them.
 *
 *   phase   none · offer (a runway ahead that Space takes now; verdict 'no', why 'short': it is too short and Space stays a brake)
 *           approach · flare · roll · stopped · off (rolling for a take-off, until the wheels are 15 m up) · round (going round)
 *   strip   the place (ahead.js); along, cross m on it, height m of the wheels over it, error rad of the track to it, left m to its end
 *   speed, want   true airspeed and the one to land with, m/s; fast: how much too fast, 0.1 = ten in a hundred
 *   touch, stop   where the wheels will meet it and where the aircraft will stand: { along, sec, x, y, z }, touch.v m/s, stop.spare m left behind it
 *   needs, has    m this aircraft asks for and the strip gives
 *   verdict 'good' 'tight' 'no', why 'fast' 'high' 'short' null
 *   foot    0..1 of the brakes; holding: Space is down
 *   result  after the touch: { sink m/s, quality, along, cross, speed, spare (once it stands), sec }
 *   slow    0..1 of the long brake done; slot 0..1: speed, line, path and wheels are right; gees: g one is thrown forward with (- back)
 *   off     null, or where the wheels will leave it with full power from here: { along, spare, v there, nose: m/s it comes up at, x, y, z }: while it stands on a strip or rolls for a take-off
 *   gear    the lever of the wheels: { locked: 'fast' 'high' null, refused: s since it was tried all the same, kt, ft: its limits, warn 0..1: out and close to the limit, down }
 *   chute   0..1 of the brake parachute (chute.js)
 *   result.level  'butter' under .45 m/s, 'smooth' under 1, 'firm' under 2, 'hard'
 *   events  of this frame: { type: 'taken' | 'flaps' | 'wheels' (they start to move, to: 0..1) | 'slot' | 'doubt' (it will not work) | 'call' (ft) | 'touch' | 'chute' | 'chute-drop' | 'stopped' | 'off' | 'round' | 'refused' | 'stowed' }
 */
export function createLanding({ runtime }) {
  const ahead = new Ahead();
  const at = { along: 0, cross: 0 };
  const seen = { touch: {}, stop: {} };
  const now = { v: 0, along: 0, height: 0, down: false, length: 0, key: 0, kind: 'runway', wet: 0, helped: true, id: '' }; // for the foretelling
  const L = {
    phase: 'none', since: 0, strip: null, along: 0, cross: 0, height: 0, error: 0, left: 0, speed: 0, want: 0, fast: 0,
    touch: { along: 0, sec: 0, v: 0, x: 0, y: 0, z: 0 }, stop: { along: 0, sec: 0, spare: 0, x: 0, y: 0, z: 0 },
    needs: 0, has: 0, verdict: 'good', why: null, foot: 0, holding: false, result: null, events: [],
    slow: 0, slot: 0, gees: 0, off: null, chute: 0, gear: { locked: null, refused: Infinity, kt: 0, ft: Math.round(GEAR_HIGH / FT / 100) * 100, warn: 0, down: false },
    lands: null, choice: null, // for the crew: { key: 0..1 } while somebody lands; for the referee: the strip he has chosen, or let it find one
  };
  const hand = { key: 0 };
  const chute = createChute({ runtime });
  const off = { along: 0, spare: 0, v: 0, nose: 0, x: 0, y: 0, z: 0 };
  const levers = { flap: 0, gear: 0 };
  let from = 0; // m/s the long brake began at
  let right = 0; // s it has been in the slot, Infinity: told
  let wrong = 0;
  let fresh = true; // nothing foretold yet for this landing
  let hold = 0;
  let taken = false; // Space has been held long enough: it stays a landing
  let called = Infinity;
  let rolled = 0;
  let still = 0;
  const to = (phase) => {
    if (L.phase === phase) return;
    L.phase = phase;
    L.since = 0;
    L.lands = phase === 'approach' || phase === 'flare' ? hand : null;
    L.choice = L.lands || phase === 'roll' ? L.strip : null;
  };
  const say = (type, more) => L.events.push({ type, ...more });
  // The scene hands over its operations later than the areas are mounted: listen from the first frame on, not from here.
  let untap = null;
  const heard = (e) => {
    if (e.type !== 'touchdown' || !L.strip) return;
    const { flight } = runtime;
    L.strip.local(flight.pos.x, flight.pos.z, at);
    L.result = { sink: e.sink, level: e.sink < 0.45 ? 'butter' : e.sink < 1 ? 'smooth' : e.sink < 2 ? 'firm' : 'hard', quality: e.quality, along: at.along, cross: at.cross, speed: flight.speed, spare: null, sec: 0 };
    say('touch', L.result);
  };

  return Object.assign(L, {
    dispose() { untap?.(); },
    /** The lever of the wheels was pulled while it is locked. */
    refuse() { L.gear.refused = 0; say('refused', { why: L.gear.locked }); },

    /** Before the steps: may turn the command into one of a landing. */
    intend(dt, f, cmd) {
      L.events.length = 0;
      L.since += dt;
      const { core, crew } = f.dynamics;
      const { operations: ops, input, run, finishGame } = runtime;
      untap ??= ops.tapEvents(heard);
      L.holding = cmd.brake > 0.5;
      hand.key = cmd.brake;
      hold = L.holding ? hold + dt : 0;
      if (ops.grounded || core.down || L.phase === 'off') return; // the first metres belong to the take-off: away() ends it
      const slow = cmd.speedPreset === 'slow';
      const away = !!cmd.boost || cmd.speedPreset === 'boost' || crew.climbing > 0;
      const busy = ['armed', 'running'].includes(run?.state) && !finishGame?.session?.course?.runway; // on a line Space is a brake
      const lands = L.phase === 'approach' || L.phase === 'flare';
      if (lands) {
        // Another speed asked for, or up and away: round again.
        if (away || (taken && !slow)) {
          taken = false;
          if (L.height < 300) crew.climbing = 1e-3; // up and away as from a runway: nose up, wheels in
          say('round');
          to('round');
          if (slow && input) input.speedPreset = 'cruise';
          if (flightSettings().handling !== 'pilot') crew.climbing = Math.max(crew.climbing, 1); // up and away by itself, as after a take-off
          return;
        }
        if (!taken && !slow && !L.holding) { to('none'); return; } // a short touch of the brake was only that
        if (hold > LANDING.keep && !taken) {
          taken = true;
          if (input) input.speedPreset = 'slow';
        }
        cmd.speedPreset = 'slow';
        return;
      }
      if (L.phase === 'round' && L.since < 6) return;
      const strip = busy || away || core.eas > LANDING.fast * core.F.ias.cruise || f.agl > LANDING.high || runtime.deck?.near ? null : ahead.look(dt, f, core, f.cfg.aircraftId);
      L.strip = strip;
      if (!strip) { to('none'); return; }
      place(f, core);
      L.has = strip.length;
      L.needs = needs({ approach: L.want, stop: core.F.stop, grip: gripOf('runway', runtime.sky?.wetness ?? 0, 0.6 * L.want) });
      L.verdict = L.needs < L.has ? 'good' : L.needs * 0.8 < L.has ? 'tight' : 'no';
      L.why = L.verdict === 'no' ? 'short' : null;
      const turns = (Math.abs(L.error) * L.speed) / 7.8; // s to point down the runway
      const aside = L.cross + (Math.sin(L.error) * L.speed * turns) / 2; // m from its line by then
      const fits = Math.abs(L.error) < 0.5 && Math.abs(aside) < 30 + 0.32 * Math.max(0, -L.along - L.speed * (turns + 5)) && L.height < 60 + 0.12 * Math.max(0, 300 - L.along)
        && core.gamma < 0.1 && (L.along < 150 || L.height < 15); // who climbs is not about to land; further along nobody leads it down any more (crew.js), but as low as just after a take-off it sits down again
      const steers = Math.abs(cmd.turn) > 0.5 || Math.abs(cmd.roll || 0) > 0.1 || Math.abs(core.bank) > 0.8; // a hard turn is no landing
      if (steers) return to('none');
      if (fits && !L.why && L.phase !== 'offer') { // what will not work is never offered, not even for a moment
        tell(f, core, crew, false);
        if (seen.stop.spare < RESERVE) return to('none');
      }
      to(fits ? 'offer' : 'none');
      if (!fits || L.why || cmd.pitch > 0.6) return; // brake and pull is the tightest turn there is
      if (hold > L.since + 0.3 && core.eas > 1.1 * core.F.ias.cruise) return; // the brake was out before the runway came: at that speed it was meant as one
      if (!slow && hold <= LANDING.hold) { cmd.brake = 0; return; } // no slam before it is clear what is meant
      taken = slow;
      called = Infinity;
      from = Math.max(f.speed, L.want + 1);
      right = wrong = 0;
      fresh = true;
      L.result = null;
      cmd.speedPreset = 'slow';
      say('taken');
      to('approach');
    },

    /** After the steps: where it stands and how it will end. */
    after(dt, f) {
      const { core, crew } = f.dynamics;
      const { operations: ops } = runtime;
      const down = ops.grounded || core.down;
      chute.step(dt, f, L);
      L.gees = lag(L.gees, -core.ax, 10, dt);
      watch(dt, core, crew);
      if (away(dt, f, core, crew, ops, down)) return;
      if (down && !['roll', 'stopped'].includes(L.phase)) {
        if (!L.strip || !L.result || crew.climbing > 0) { if (L.phase !== 'none') to('none'); return; }
        rolled = still = 0;
        to('roll');
      }
      if (!L.strip || L.phase === 'none' || L.phase === 'round') return;
      place(f, core);
      const { wheels, F } = core;
      L.foot = down ? wheels.brake : L.holding ? 1 : 0;
      if (down) {
        rolled += dt;
        still = f.speed < 0.6 ? still + dt : 0;
        if (still > 0.4 && L.phase === 'roll') {
          Object.assign(L.result, { spare: L.left, sec: rolled });
          say('stopped', L.result);
          to('stopped');
        }
      } else {
        if (L.phase === 'roll' || L.phase === 'stopped') to(L.phase === 'roll' ? 'flare' : 'none'); // a hop
        if (L.phase === 'approach' && crew.flare > 0.3 && L.height < 30) to('flare');
        if (L.along > L.strip.length || Math.abs(L.error) > 1.3) { taken = false; if (runtime.input?.speedPreset === 'slow') runtime.input.speedPreset = 'cruise'; to('none'); return; }
        const ft = L.height / FT;
        const next = LANDING.calls.findLast((c) => ft <= c);
        if (next < called) {
          if (called !== Infinity && core.vel.y < -0.2 && L.phase !== 'offer') say('call', { ft: next });
          called = next;
        } else if (next === undefined) called = 1e6;
      }
      tell(f, core, crew, down);
      for (const key of ['touch', 'stop']) {
        const mark = L[key];
        const was = mark.along;
        Object.assign(mark, seen[key]);
        if (!fresh) mark.along = lag(was, mark.along, down ? 8 : 4, dt); // nothing jumps, not even at the touch
        L.strip.point(mark.along, 0, mark);
      }
      fresh = false;
      L.needs = needs({ approach: L.want, stop: F.stop, grip: gripOf('runway', now.wet, 0.6 * L.want) });
      L.has = L.strip.length;
      if (!down) {
        L.slow = clamp((from - L.speed) / Math.max(1, from - L.want), 0, 1);
        const beam = Math.atan2(L.height, 300 - L.along);
        L.slot = (1 - smooth(0.05, 0.1, Math.abs(L.fast))) * (1 - smooth(8, 20, Math.abs(L.cross) - 0.01 * Math.max(0, -L.along))) * (1 - smooth(0.08, 0.16, Math.abs(L.error)))
          * smooth(0.028, 0.036, beam) * (1 - smooth(0.085, 0.105, beam)) * smooth(0.9, 1, core.gear);
        right = L.slot > 0.7 ? right + dt : right === Infinity ? right : 0;
        if (right > 0.6 && right !== Infinity) { right = Infinity; say('slot'); }
      }
      const { spare } = L.stop;
      if (L.phase === 'offer') { // whether it is long enough, intend has said; too fast or too high for it by now: the offer goes at once
        if (spare < 0 && L.verdict !== 'no') to('none');
        return;
      }
      L.verdict = spare > 150 ? 'good' : spare > 0 ? 'tight' : 'no';
      L.why = L.verdict === 'good' ? null : L.needs > L.has ? 'short' : L.touch.v > 1.2 * L.want ? 'fast' : 'high';
      wrong = L.verdict === 'no' && !down ? wrong + dt : wrong === Infinity ? wrong : 0;
      if (wrong > 0.5 && wrong !== Infinity) { wrong = Infinity; say('doubt', { why: L.why }); }
    },
  });

  /** Where a landing from here ends, into `seen`. */
  function tell(f, core, crew, down) {
    now.v = L.speed;
    now.along = L.along;
    now.height = Math.max(0, L.height);
    now.down = down;
    now.length = L.strip.length;
    now.key = hand.key;
    now.wet = runtime.sky?.wetness ?? 0;
    now.kind = down ? core.wheels.ground.kind : 'runway';
    now.helped = flightSettings().handling !== 'pilot';
    now.id = f.cfg.aircraftId;
    foresee(now, core, crew, seen);
  }

  /** What the levers of flaps and wheels do, and whether that of the wheels is locked. */
  function watch(dt, core, crew) {
    const { gear } = L;
    for (const [key, type, now] of [['flap', 'flaps', core.flapTo], ['gear', 'wheels', core.gearTo]]) {
      if (Math.abs(now - levers[key]) > 0.2) say(type, { to: now });
      if (Math.abs(now - levers[key]) > 0.2 || !core.flapTo) levers[key] = now;
    }
    gear.locked = crew.locked(core);
    gear.refused += dt;
    gear.kt = Math.round((core.F.gearMax * 1.94384) / 5) * 5;
    gear.down = crew.gearDown;
    gear.warn = gear.down && !crew.gear.fixed ? smooth(0.92, 1, core.eas / core.F.gearMax) : 0;
    if (crew.stowed) { crew.stowed = false; say('stowed'); }
  }

  /** The take-off: where the wheels will leave the strip it stands on. True while one is under way. */
  function away(dt, f, core, crew, ops, down) {
    const goes = crew.climbing > 0;
    if (down && goes && L.phase !== 'off') {
      if (!L.strip && ops.profile && ops.airport) L.strip = stripOf(ops.airport, !!ops.reverse);
      if (L.strip) { to('off'); say('off'); }
      if (runtime.input?.speedPreset === 'slow') runtime.input.speedPreset = 'cruise'; // left over from the landing: let go of Shift it would mean slower
    }
    L.off = null;
    if (!L.strip || (L.phase !== 'off' && L.phase !== 'stopped')) return false;
    place(f, core);
    if (L.phase === 'off' && (L.height > 15 || L.left < 0 || (!goes && (!down || f.speed < 1)))) { to('none'); L.strip = null; return true; }
    if (down) {
      lifts(core, crew, off, L.left);
      off.along += L.along;
      off.spare = L.strip.length - off.along;
      L.strip.point(off.along, 0, off);
      L.off = off;
    }
    return L.phase === 'off';
  }

  function place(f, core) {
    const { strip } = L;
    strip.local(f.pos.x, f.pos.z, at);
    L.along = at.along;
    L.cross = at.cross;
    L.left = strip.length - at.along;
    L.height = f.pos.y - strip.point(clamp(at.along, 0, strip.length), 0, here).y - core.wheels.clearance;
    L.error = Math.atan2(Math.sin(Math.atan2(core.vel.x, -core.vel.z) - strip.heading), Math.cos(Math.atan2(core.vel.x, -core.vel.z) - strip.heading));
    L.speed = f.speed;
    const { gear, aim } = f.dynamics.crew;
    const holds = L.lands && aim ? aim : gear.approach;
    const want = holds / Math.sqrt(atmosphere(here.y, air).rho / 1.225); // as true speed at the height of the runway, or the number creeps on the way down
    L.want = L.since > 0 && Math.abs(want - L.want) < 6 ? lag(L.want, want, 0.6, 1 / 60) : want;
    L.fast = core.eas / holds - 1;
    L.scale = mercatorScale(f.latDeg || 0);
  }
}
const here = {};
const air = {};
