import { createClip } from './clip.js';
import { clamp } from './core.js';
import { FilmWords } from './film-words.js';
import { cutReel } from './reel.js';

const LAST = 25; // s shown when nobody asks for more
const DARK = 0.18; // s the picture takes to go black before the jump back
const WAIT = 0.9; // s at most in the dark, for land that has to come back
const BAND = 2.6; // and for the score of a short film, which begins with its first cut

/**
 * runtime.replay: the last part of the flight as a film. The recording moves the aircraft while the simulation is
 * held, the director films it, and closing it gives the pilot the aircraft exactly where it stood.
 *   state 'off' 'loading' 'playing' 'paused'   t t0 t1 (s, the clock of runtime.flightState)   rate   ended   shot
 *   open({ from, to }) or, without a span, what `offer` names (GAME: the run just flown; gift.js: the short film), or else the last seconds
 *   open({ reel: true }) or toggleReel(): half a minute that cuts itself to the score (reel.js); t, t0 and t1 are then the film's own
 *   play() pause() seek(t) setRate(r) nextShot() setShot(id or null) close() subscribe(fn)
 *   clip: the film or a still of it as a file (clip.js)
 */
export function createReplay({ runtime, flight, state: s, recording, puppet, director }) {
  const listeners = new Set();
  const tell = () => listeners.forEach((fn) => fn());
  const set = (patch) => { Object.assign(replay, patch); tell(); };
  let clock = 0;
  let from = 0; // the moment shown in the frame before
  let jumped = false;
  let asked = null; // { from, to } of open()
  const release = () => {
    replay.taken = false;
    runtime.simHold.remove('replay');
    if (runtime.traffic) runtime.traffic.shiftSec = 0;
    set({ state: 'off', ended: false, reel: null, words: null });
  };
  const flightTime = (t) => (replay.reel ? replay.reel.moment(t) : t);
  /** Lay out what was asked for: a stretch of the flight, or the short film. */
  function lay() {
    replay.reel = asked.reel ? cutReel(recording) : null;
    replay.words = null;
    if (replay.reel) {
      Object.assign(replay, { t: 0, t0: 0, t1: replay.reel.sec });
      director.join(replay.reel.parts);
    } else {
      replay.t1 = clamp(asked.to ?? Infinity, recording.t0 + 1, recording.t1);
      replay.t = replay.t0 = clamp(asked.from ?? replay.t1 - LAST, recording.t0, replay.t1 - 1);
      director.compose(replay.t0, replay.t1);
    }
    from = replay.t;
  }

  /** Think about the cameras for up to `ms`. Once all of them are known there is a place for the words. */
  function plan(ms) {
    const done = director.prepare(ms);
    if (done && replay.reel) replay.words ??= new FilmWords(replay.reel, (i, t) => director.boxAt(i, t));
    return done;
  }

  const replay = {
    state: 'off', t: 0, t0: 0, t1: 0, rate: 1, ended: false,
    taken: false, // the recording moves the aircraft
    reel: null, // the short film, while that is what plays
    words: null, // and what it says (film-words.js)
    get shot() { return director.id; }, // on the screen
    get own() { return director.own; }, // picked for the whole film, or null: the director's cut
    get canReplay() { return recording.t1 - recording.t0 > 3; },
    get marks() { return recording.marks; },
    /** The film as it is cut: { id, name, from }. */
    get shots() { return director.queue.map(({ shot, from: at }, i) => ({ id: shot.id, name: shot.name, from: replay.reel?.parts[i].from ?? at })); },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    offer: null,
    open(span = replay.offer ?? {}) {
      if (replay.state !== 'off' || !replay.canReplay) return false;
      asked = span;
      runtime.simHold.add('replay');
      set({ state: 'loading', rate: 1, ended: false });
      return true;
    },
    /** At the end of the frame that was still flown. The camera of that frame records it, so that the film ends in the very moment the flight goes on from. */
    take() {
      puppet.take();
      replay.taken = true;
      clock = 0;
      jumped = false;
    },
    play() {
      if (replay.state !== 'paused') return;
      if (replay.ended) replay.seek(replay.t0);
      set({ state: 'playing', ended: false });
    },
    pause() { if (replay.state === 'playing') set({ state: 'paused' }); },
    seek(t) {
      if (replay.state === 'off') return;
      replay.t = from = clamp(t, replay.t0, replay.t1);
      director.cut = true;
      set({ ended: false });
    },
    setRate(rate) { set({ rate: clamp(rate, 0.1, 1) }); },
    nextShot() { director.nextShot(); tell(); },
    setShot(id) { director.setShot(id); tell(); },
    /** The short film instead of the whole, and back. */
    toggleReel() {
      if (replay.state === 'off' || replay.state === 'loading' || replay.clip.busy) return;
      asked = replay.reel ? { ...asked, reel: false } : { ...asked, reel: true };
      clock = DARK;
      jumped = false;
      set({ state: 'loading', ended: false });
    },
    /** Back to the aircraft, this instant: whoever closes it may already be holding the stick. */
    close() {
      if (replay.state === 'off') return;
      replay.clip.stop(false);
      puppet.give();
      director.home(replay.ended);
      release();
    },
    /** Let go without touching the aircraft: somebody has just put it elsewhere. */
    quit() {
      if (replay.state === 'off') return;
      replay.clip.stop(false);
      puppet.drop();
      director.stop();
      release();
    },

    /** One frame of it. Returns the wall clock of the moment shown, or null while the picture still goes dark over the live flight. */
    update(dt) {
      s.dt = 0;
      s.events.length = 0;
      if (replay.state === 'loading') {
        clock += dt;
        if (clock < DARK) return null;
        if (!jumped) {
          jumped = true;
          lay();
        }
        const done = plan(6); // ms a frame, nobody sees them
        const far = Math.hypot(s.pos.x - puppet.live.x, s.pos.z - puppet.live.z) / s.k;
        const tuned = !replay.reel || runtime.audio?.tune?.() !== false;
        if (clock > DARK + (tuned ? WAIT : BAND) || (done && tuned && clock > DARK + 0.12 && (far < 2500 || runtime.terraStats?.sharp))) set({ state: 'playing' });
      } else {
        plan(1.2);
        if (replay.state === 'playing') {
          advance(dt * replay.rate);
          if (replay.t >= replay.t1) set({ state: 'paused', ended: true });
        }
      }
      if (replay.reel) director.piece = replay.reel.parts.indexOf(replay.reel.part(replay.t));
      const wall = recording.read(flightTime(replay.t));
      puppet.show(recording.aside);
      return wall;
    },
  };
  function advance(dt) {
    const { reel } = replay;
    const was = flightTime(replay.t);
    const piece = reel?.part(replay.t);
    replay.t = Math.min(replay.t1, replay.t + dt * (reel ? 1 : director.tempo(replay.t)));
    const now = piece === reel?.part(replay.t) ? flightTime(replay.t) : was; // a cut to another moment: nothing has moved in between
    s.dt = now - was;
    const between = (a, b) => (e) => e.t > a && e.t <= b;
    s.events.push(...recording.marks.filter(between(was, now)));
    // The short film has the bars of its score instead of the rings of the flight.
    if (reel) s.events.splice(0, Infinity, ...s.events.filter((e) => e.type !== 'ring' && e.type !== 'run-finish'), ...reel.marks.filter(between(from, replay.t)));
    from = replay.t;
  }
  replay.clip = createClip({ runtime, replay, tell });
  return replay;
}
