import { FINISH_FLIGHT_DETAIL_CFG } from '../../finish-line.js';
import { clamp, smooth } from '../flight/core.js';

const FROM = '../../encounters/audio/'; // seen from the sounds of the flight
const BANKS = {
  jet: ['jet-exhaust', 'cockpit-air'], landing: ['tire-roll', 'main-gear', 'nose-gear'],
  foot: ['freefall-air', 'line-air', 'opening-detail', 'canopy-gust-1', 'canopy-gust-2'],
};
/** What a layer takes over: so much less of the game's own sound, once the files are there. */
const TAKES = {
  exhaust: ['jet', 0.6], tear: ['jet', 0.4], cabin: ['jet', 0.25],
  chirp: ['landing', 0.15], thump: ['landing', 0.4], tyres: ['landing', 0.3],
  fall: ['foot', 0.07], lines: ['foot', 0.4], rip: ['foot', 0.15], snatch: ['foot', 0.1], fill: ['foot', 0.15], slider: ['foot', 0.25],
};
/** Levels set by measurement on the game's own desk: a layer changes what a moment is made of, not how loud it is. */
const MIX = { exhaust: 0.18, burner: 0.32, lights: 0.9, cockpit: 0.08, rough: 0.05, roll: 0.15, touch: 0.2, hard: 0.44, seat: 0.7, fall: 0.15, lines: 0.068, opening: 0.5, cloth: 0.3 };
const HASTE = 1.35; // a parachute in more of a hurry keeps its own blow: played so fast, the whole of it would sound an octave higher
const CLOTH = { from: 4.4, work: 0.55, both: 0.3, hand: 0.5, moved: 1, rest: 3.2 }; // s of the film from which it is a wing; how hard it works, how far both brakes and how far one hand are down when one hears it; s after a hand has moved; s until it is heard again
const AGAIN = 30; // s until files that did not come are asked for once more
const NO = Promise.resolve(false);
const real = (v, or = 0) => (Number.isFinite(v) ? v : or); // whoever tells the audio thread NaN gets an error, in the middle of a picture

/** How hard the wing works: by the load, beside the one it hangs still with, and by how fast it rolls. */
const works = (c) => 0.72 * Math.abs(real(c?.load, 1) - 1) + 0.38 * Math.abs(real(c?.bankV));

/**
 * What lasts, for the moment that is shown: name -> [level, pitch]. foot: runtime.foot; jet: an engine of that kind, and somebody in the aircraft; dry: the wheels stand on dry paving; v: m/s they roll;
 * aft: how much of what comes out of the back reaches this ear.
 */
export function layers({ s, flight, foot = null, jet = false, dry = false, v = 0, quiet = false, aft = 1 }) {
  const { canopy: c, mode } = foot ?? {}, out = !quiet && !!foot?.on, sits = !quiet && !out, seat = !!s.view?.inside, falls = mode === 'fall';
  const spool = clamp(real(flight.engineSpool), 0, 1), eas = real(s.eas), film = real(c?.film), speed = real(falls ? foot.fall?.speed : c?.speed);
  const shakes = clamp(0.5 * real(s.turb) + 0.65 * Math.abs(real(s.ride?.load)) + 0.25 * real(s.ride?.lively) + 0.35 * smooth(4, 22, real(s.wake)), 0, 1);
  return {
    'jet-exhaust': [sits && jet && !seat ? (MIX.exhaust + MIX.burner * clamp(real(s.reheat), 0, 1)) * smooth(0.52, 1, spool) * real(aft) : 0, 0.86 + 0.22 * spool],
    'cockpit-air': [sits && jet && seat ? (MIX.cockpit + MIX.rough * shakes) * smooth(12, 100, eas) : 0, 0.92 + 0.12 * clamp(eas / 200, 0, 1) + 0.022 * shakes],
    'tire-roll': [sits && dry && s.grounded ? MIX.roll * smooth(1, 44, real(v)) : 0, 0.68 + 0.48 * clamp(real(v) / 80, 0, 1)],
    'freefall-air': [out && (falls || mode === 'open') ? MIX.fall * smooth(12, 54, speed) * (falls ? 1 : 1 - smooth(1.1, 2.35, film)) : 0, 0.77 + 0.29 * clamp(speed / 55, 0, 1)],
    'line-air': [out && (mode === 'open' || mode === 'canopy') ? MIX.lines * smooth(2.6, 4.6, film) * (0.64 + clamp(speed / 25, 0, 1) + 0.4 * clamp(works(c), 0, 1)) : 0, 0.8 + 0.38 * clamp(speed / 23, 0, 1)],
  };
}

/**
 * Ten sounds over those the game makes by itself (FINISH_FLIGHT_DETAIL; art/finish/encounters/build-sound.py): five that last and five that happen, on the desk of the flight (../flight/audio/flight-audio.js),
 * which loads this only when the switch is on. Every bank comes when it is wanted, and until it is there, or if it never comes, the game sounds as it does without: what the layers take over (leaves())
 * is given up only for files that are decoded.
 */
export function flightDetail(audio) {
  const { ctx } = audio, banks = {}, files = {}, loops = {}, ones = new Set(), told = new Map(), played = {};
  const BUS = { 'jet-exhaust': audio.engine, 'cockpit-air': audio.inside, 'tire-roll': audio.engine, 'freefall-air': audio.outside, 'line-air': audio.outside };
  const cloth = { work: 0, both: 0, hand: 0, moved: -99, at: -99, loud: 0, turn: 0 }; // the wing in the last picture, when a hand moved, when it was heard last and how loud
  const burner = { at: 0, slow: null }; // slow: the reheat of a second or two ago
  let gone = false;

  function prepare(kind) {
    const bank = (banks[kind] ??= { ready: false, coming: null, again: 0 });
    if (bank.coming) return bank.coming;
    if (gone || FINISH_FLIGHT_DETAIL_CFG[kind] !== true || ctx.currentTime < bank.again) return NO;
    const names = BANKS[kind];
    return (bank.coming = Promise.all(['sound.json', ...names.map((n) => `${n}.ogg`)].map((n) => audio.fetchSound(FROM + n))).then(([table, ...buffers]) => {
      if (gone) return false;
      names.forEach((n, i) => { files[n] = { ...table[n], buffer: buffers[i] }; });
      return (bank.ready = true);
    }).catch((error) => {
      console.warn('flight detail', error); // and all goes on as without it
      Object.assign(bank, { coming: null, again: ctx.currentTime + AGAIN });
      return false;
    }));
  }
  const on = (kind) => banks[kind]?.ready === true && !gone;
  /** What is left of a sound of the game: 1, or less where a layer stands over it. much: 0..1, how much of the layer there is. */
  const leaves = (name, much = 1) => (on(TAKES[name]?.[0]) ? 1 - TAKES[name][1] * clamp(real(much), 0, 1) : 1);

  /** One of the five that happen, `late` s of it already over. False where there is nothing to hear. */
  function one(name, { level, side = 0, rate = 1, late = 0, to }) {
    const file = files[name];
    if (gone || !file || !(level > 0) || !(rate > 0) || !Number.isFinite(side) || !(late >= 0 && late < file.sec - 0.05)) return false;
    const source = ctx.createBufferSource(), gain = ctx.createGain(), pan = ctx.createStereoPanner(), voice = { source, gain };
    source.buffer = file.buffer; source.playbackRate.value = rate; gain.gain.value = level; pan.pan.value = clamp(side, -1, 1);
    source.connect(gain).connect(pan).connect(to);
    source.onended = () => { ones.delete(voice); pan.disconnect(); };
    source.start(0, late);
    ones.add(voice); played[name] = (played[name] ?? 0) + 1;
    return true;
  }
  /** The time has jumped: what was sounding belongs to another moment. What lasts goes on by itself. */
  function cut() {
    const t = ctx.currentTime;
    for (const { source, gain } of ones) { gain.gain.setTargetAtTime(0, t, 0.012); source.stop(t + 0.06); }
    ones.clear();
    Object.assign(cloth, { work: 9, both: 9, hand: 9, moved: -99 }); // nothing begins in this picture
    burner.slow = null;
  }
  /** A burner that lights blows harder for a moment than it burns: 0..1. */
  function lights(reheat, pace) {
    const t = ctx.currentTime, sec = clamp(t - burner.at, 0, 0.2) * pace;
    burner.at = t; burner.slow = burner.slow === null ? reheat : burner.slow + (reheat - burner.slow) * (1 - Math.exp(-sec / 1.5));
    return Math.max(0, reheat - burner.slow);
  }
  /** One order to the audio thread for each number that has changed. */
  function tell(param, value, sec) {
    const was = told.get(param) ?? 0;
    if (value === was || Math.abs(value - was) < 0.004 * Math.abs(was)) return;
    told.set(param, value); param.setTargetAtTime(value, ctx.currentTime, sec);
  }
  function start(name) {
    const { buffer, from, sec } = files[name], source = ctx.createBufferSource(), gain = ctx.createGain();
    Object.assign(source, { buffer, loop: true, loopStart: from, loopEnd: from + sec }); gain.gain.value = 0;
    source.connect(gain).connect(BUS[name]); source.start(0, from);
    return (loops[name] = { source, gain });
  }

  /**
   * The cloth over him is heard when his own hands move it: a brake that comes down, both of them in the flare, and above all the swing when a turn is let go. The loads of the opening are no such thing
   * (they are still there at 4.4 s of the film, and are not told from a gust), and nothing else moves this parachute: canopy.js knows no gusts.
   * The louder it is, the sooner it may follow the last one.
   */
  function moves(c) {
    const t = ctx.currentTime, left = real(c.left), right = real(c.right), hand = Math.max(left, right, real(c.front)), both = Math.min(left, right), work = works(c), rolls = 1.2 * (right - left) - real(c.bank); // rolls: rad, how far it still has to go where the hands want it
    if (Math.abs(hand - cloth.hand) > 0.01) cloth.moved = t;
    const begins = (key, now, at) => now >= at && cloth[key] < at;
    const swings = begins('work', work, CLOTH.work) && t - cloth.moved < CLOTH.moved, flares = begins('both', both, CLOTH.both), pulls = begins('hand', hand, CLOTH.hand);
    Object.assign(cloth, { work, both, hand });
    const loud = swings ? clamp(work + 0.4 * Math.abs(rolls), 0, 1) : flares ? 0.8 : pulls ? 0.45 : 0;
    if (!loud || real(c.film) < CLOTH.from || t - cloth.at < (CLOTH.rest * cloth.loud) / loud) return;
    const way = flares ? 0 : Math.sign(Math.trunc(4 * (swings ? rolls : right - left)));
    if (!way) cloth.turn = 1 - cloth.turn;
    if (one(`canopy-gust-${way < 0 || (!way && cloth.turn) ? 1 : 2}`, { level: MIX.cloth * loud, side: 0.35 * way, rate: (1.06 - 0.12 * loud) * (0.97 + 0.06 * Math.random()), to: audio.outside })) Object.assign(cloth, { at: t, loud });
  }

  return {
    prepare, on, leaves, cut,
    /** Every set of numbers (FlightAudio.hear). pace: how fast the time runs in a replay. */
    update(input) {
      const { foot, quiet, pace = 1 } = input, slow = clamp(real(pace, 1), 0.35, 2) ** 0.7, now = layers(input);
      now['jet-exhaust'][0] *= 1 + MIX.lights * lights(clamp(real(input.s.reheat), 0, 1), real(pace, 1));
      for (const [name, [level, pitch]] of Object.entries(now)) {
        const loop = loops[name] ?? (level > 0 && files[name] ? start(name) : null);
        if (!loop) continue;
        tell(loop.gain.gain, level, 0.072); tell(loop.source.playbackRate, pitch * slow, 0.09);
      }
      if (!quiet && foot?.on && foot.mode === 'canopy') moves(foot.canopy);
    },
    /** A wheel meets dry paving (../landing/sound.js touch()): 0 left, 1 right, 2 the nose. sink m/s; rate: by the weight on it; fast: 0..1, how fast the rubber has to run. True where it is heard. */
    contact: ({ index, sink, inside = false, rate = 1, fast = 1 }) => on('landing') && [0, 1, 2].includes(index) && one(index === 2 ? 'nose-gear' : 'main-gear', {
      level: (MIX.touch + MIX.hard * smooth(0.45, 3.4, real(sink))) * (index === 2 ? 0.49 : 1) * (inside ? MIX.seat : 1) * (0.35 + 0.65 * real(fast)),
      side: [-0.39, 0.39, 0][index], rate: [0.988, 1.017, 1][index] * rate, to: inside ? audio.inside : audio.engine }),
    /** The bag has left the back (../foot/sound.js), `late` s ago: lines, harness, cells and slider in one piece. True where it is heard. */
    opens: ({ rate = 1, late = 0 }) => on('foot') && rate <= HASTE && one('opening-detail', { level: MIX.opening, rate, late: Math.max(0, real(late)) * rate, to: audio.outside }),
    /** Another aircraft, another place, the title: silence. */
    reset() { cut(); for (const { gain } of Object.values(loops)) tell(gain.gain, 0, 0.03); },
    /** For scripts: what is there, what lasts and how loud, what was heard how often, how many voices are up. */
    get stats() { return { ready: Object.keys(banks).filter(on), loops: Object.fromEntries(Object.entries(loops).map(([n, { gain }]) => [n, told.get(gain.gain) ?? 0])), played: { ...played }, up: ones.size }; },
    dispose() {
      if (gone) return;
      cut(); gone = true;
      for (const { source, gain } of Object.values(loops)) { source.stop(); gain.disconnect(); }
    },
  };
}
