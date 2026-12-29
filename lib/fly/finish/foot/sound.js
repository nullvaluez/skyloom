import { breath } from '../arrival/wind.js';
import { clamp, mix, smooth } from './calc.js';
import { OPENS } from './canopy.js';

/**
 * What one hears of oneself out of the aircraft (FINISH_FOOT.sound), on the desk of the flight (runtime.audio): the wind that tears at the edge and roars in the fall, sleeves,
 * the lines running out, the blow, the cells filling, the slider coming down, and then nothing but a breath of air. What belongs to the parachute and what lasts are files of our
 * own (art/finish/foot/build-sound.py); steps, the edge and the hook are made here. The aircraft itself, the town and the birds are the flight's own sounds: they go by the distance.
 */
const FROM = '/finish/foot/sound/', LOOPS = ['fall', 'suit', 'lines'];
/** The opening, by the second of the film the cloth is shown by: what sounds, how loud, to which side; how far it goes along with a cloth in a hurry (1: it ends with it). */
export const SCORE = [
  [0.001, 'pull', 0.32, 0.3, 0], [OPENS.start, 'rip', 0.66, 0, 1], [OPENS.taut, 'snatch', 1.15, 0, 0.2], [OPENS.taut + 0.12, 'creak-1', 0.15, -0.2, 0.3],
  [OPENS.catches + 0.03, 'fill', 1.3, 0, 0.35], [1.7, 'slider', 0.5, 0, 1], [2.25, 'creak-2', 0.1, 0.2, 0.3], [OPENS.ends[0], 'cell-1', 0.5, -0.5, 0.2], [OPENS.ends[1], 'cell-2', 0.46, 0.5, 0.2], [4.7, 'breath', 0.08, 0, 0],
];
/** How the wind stands for a moment, each as an amplitude: the roar of the fall, the sleeves, the lines that sing once one hangs; pace: how high the roar is. speed: m/s of the air past one. */
export function windOf({ mode, film = 0, speed = 0, since = 9, own = false, open = 0 }) {
  const u = clamp(speed / 55, 0, 1.6), pace = 0.74 + 0.3 * u;
  if (mode === 'sill' && own) return { fall: 0, suit: 0.06 * open, lines: 0, pace: 1 }; // exit/noise.js: every aircraft has an air of its own
  if (mode === 'sill') return { fall: 0.48 * smooth(0, 0.45, since) * mix(0.6, 1, clamp(speed / 90, 0, 1)), suit: 0.1 * smooth(0.2, 0.8, since), lines: 0, pace: 1.05 };
  if (mode !== 'fall' && mode !== 'open' && mode !== 'canopy') return { fall: 0, suit: 0, lines: 0, pace: 0.8 };
  // Once he has thrown he stands up into the wind, and it thins: so one hears the lines go. With the first cells it is cut off.
  const thins = mode === 'fall' ? 1 : 1 - 0.55 * smooth(0.08, 0.5, film), cloth = mode === 'fall' ? 0 : smooth(OPENS.catches, 2.3, film), hangs = mode === 'fall' ? 0 : smooth(2.6, 4.6, film);
  return { fall: 0.56 * u ** 1.3 * thins * (1 - cloth) + 0.16 * cloth * smooth(16, 32, speed), suit: 0.2 * smooth(18, 55, speed) * (1 - cloth), lines: hangs * (0.095 + 0.13 * smooth(9, 24, speed)), pace };
}
/** Steps and what they fall on: [Hz of the band, s it lasts, loudness, grains]. */
const GROUND = { grass: [700, 0.09, 0.5, 2], leaves: [2600, 0.12, 0.6, 5], sand: [900, 0.12, 0.42, 3], snow: [1700, 0.14, 0.5, 6], gravel: [2300, 0.11, 0.8, 5], tar: [1500, 0.05, 0.75, 1], concrete: [1800, 0.045, 0.8, 1], roof: [1100, 0.07, 0.8, 1], water: [900, 0.3, 0.9, 4] };
const LOUD = 0.5; // of what is made here

export function createFootSound({ runtime, foot }) {
  let desk = null, dead = false;
  const level = { fall: 0, suit: 0, lines: 0 };
  let table = null, bringing = null, was = 0, lent = false; // lent: this opening has a recorded one over it (../encounters/sound.js), and gives a part of itself for it

  /** The files, once, long before one jumps; without them one still hears what is made here. */
  function bring() {
    const { ctx, decoder } = runtime.audio ?? {}, reads = ctx ?? decoder;
    if (!reads?.decodeAudioData || dead) return null;
    return (bringing ??= Promise.all([fetch(`${FROM}sound.json`).then((r) => r.json()), ...['cues', 'loops'].map((n) => fetch(`${FROM}${n}.ogg`).then((r) => r.arrayBuffer()).then((b) => reads.decodeAudioData(b)))])
      .then(([told, cues, loops]) => { table = { ...told, files: { cues, loops } }; }).catch((error) => console.warn('[foot] no sounds', error)));
  }
  function build() {
    const { audio } = runtime, ctx = audio?.ctx;
    if (!ctx || dead) return null;
    try {
      const n = ctx.sampleRate * 3, one = breath(n, 3), two = breath(n, 4), air = ctx.createBuffer(2, one.length, ctx.sampleRate), out = audio.outside ?? ctx.destination, all = ctx.createGain(), wind = {};
      air.copyToChannel(one, 0); air.copyToChannel(two, 1);
      all.gain.value = LOUD; all.connect(out);
      foot.steps = all; // the walls of the place answer to it (world/sound.js)
      return { ctx, air, all, out, wind };
    } catch (error) { dead = true; console.warn('[foot] no sound', error); return null; }
  }
  /** What lasts runs from the first jump on, in silence. */
  function runs() {
    const { ctx, wind, out } = desk;
    for (const name of LOOPS) { const { from, sec } = table.loops[name], source = ctx.createBufferSource(), gain = ctx.createGain(); Object.assign(source, { buffer: table.files.loops, loop: true, loopStart: from, loopEnd: from + sec }); gain.gain.value = 0; source.connect(gain); gain.connect(out); source.start(0, from); wind[name] = { source, gain }; }
  }
  /** One of the files' short sounds; late: s ago it should have begun. */
  function say(name, loud, side, pace, late) {
    const { ctx, out } = desk, at = table.cues[name], source = ctx.createBufferSource(), gain = ctx.createGain(), pan = ctx.createStereoPanner(), gone = late * pace;
    if (gone > at.sec - 0.05) return;
    source.buffer = table.files.cues; source.playbackRate.value = pace; gain.gain.value = loud; pan.pan.value = side;
    source.connect(gain); gain.connect(pan); pan.connect(out); source.onended = () => pan.disconnect(); source.start(0, at.from + gone, at.sec - gone);
  }
  /** The opening goes by the cloth one sees, not by a clock: whoever's game stands still for a moment hears it go on where it was. */
  function plays({ film, rate = 1, side: way = 1 }) {
    const detail = runtime.audio?.detail;
    if (film < was) was = 0;
    if (film > was) for (const [at, name, loud, side, along] of SCORE) if (at > was && at <= film) {
      if (name === 'rip') lent = detail?.opens({ rate, late: (film - at) / rate }) === true;
      say(name, loud * (lent ? detail.leaves(name) : 1) * (name === 'breath' ? 1 : 0.85 + 0.3 * (rate - 1)), side * way, rate ** along * (along === 1 ? 1 : 0.97 + 0.06 * Math.random()), (film - at) / rate);
    }
    was = film;
  }
  /** A burst of air: from Hz to Hz in sec, so loud, after wait s. */
  function burst(from, to, sec, loud, { wait = 0, q = 0.9, rise = 0.008, pan = 0 } = {}) {
    const { ctx, air, all } = desk, t = ctx.currentTime + wait, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner?.();
    s.buffer = air; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + sec);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(loud, t + rise); g.gain.exponentialRampToValueAtTime(0.0001, t + sec);
    s.connect(f); f.connect(g);
    if (p) { p.pan.value = pan; g.connect(p); p.connect(all); } else g.connect(all);
    s.start(t, Math.random() * 2); s.stop(t + sec + 0.05);
  }
  /** A blow one feels: a low note that falls. */
  function thud(hz, sec, loud, wait = 0) {
    const { ctx, all } = desk, t = ctx.currentTime + wait, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(hz, t); o.frequency.exponentialRampToValueAtTime(0.5 * hz, t + sec);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(loud, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + sec);
    o.connect(g); g.connect(all); o.start(t); o.stop(t + sec + 0.05);
  }
  function step(kind, loud, pan = 0) {
    const [hz, sec, how, grains] = GROUND[kind] ?? GROUND.grass;
    thud(kind === 'grass' || kind === 'sand' ? 85 : 120, 0.07, 0.16 * loud * how);
    for (let i = 0; i < grains; i++) burst(hz * (0.8 + 0.5 * Math.random()), 0.55 * hz, sec * (0.7 + 0.6 * Math.random()), 0.3 * loud * how / Math.sqrt(grains), { wait: i ? sec * Math.random() : 0, pan });
  }
  /** The levels of what lasts: told only when they change. */
  function sets(w) {
    const { ctx, wind } = desk, t = ctx.currentTime;
    for (const name of LOOPS) {
      const v = w[name] * (runtime.audio?.detail?.leaves(name) ?? 1);
      if (wind[name] && (Math.abs(v - level[name]) > 0.004 || (v === 0) !== (level[name] === 0))) { level[name] = v; wind[name].gain.gain.setTargetAtTime(v, t, name === 'lines' ? 0.3 : 0.06); wind[name].source.playbackRate.setTargetAtTime(name === 'lines' ? 0.72 + 0.022 * foot.canopy.speed : w.pace, t, 0.12); }
    }
  }
  const ANSWERS = {
    sill: () => { if (foot.exit?.kind) return; burst(500, 1600, 0.7, 0.55, { rise: 0.12 }); thud(70, 0.16, 0.3); },
    out: () => burst(900, 350, 0.8, 0.5, { rise: 0.05 }),
    bump: () => { thud(80, 0.2, 0.5); burst(900, 300, 0.25, 0.3); },
    touch: ({ level: how, sink = 1, surface }) => {
      if (how === 'splash') { thud(60, 0.35, 0.6); burst(1500, 300, 0.9, 0.8, { rise: 0.02 }); return; }
      thud(78, 0.18, clamp(0.25 + 0.12 * sink, 0, 0.9)); step(surface, 1.4);
      if (how === 'slide') burst(900, 260, 1.7, 0.5, { rise: 0.1 });
    },
    /** Over a fence: hands and boots in the wire, a rattle for each. */
    climb: ({ sec }) => { for (const [at, loud] of [[0, 0.5], [0.2, 0.34], [0.42, 0.42], [0.6, 0.26]]) { burst(2900, 1900, 0.16, loud, { wait: at * sec, q: 5, pan: at === 0.2 ? -0.3 : 0.25 }); burst(5200, 3600, 0.1, 0.5 * loud, { wait: at * sec + 0.03, q: 7 }); thud(105, 0.06, 0.2 * loud, at * sec); } },
    step: ({ surface, run = 0, foot: side }) => step(surface, 0.55 + 0.5 * run, side === 'l' ? -0.18 : 0.18),
    down: () => burst(420, 160, 0.9, 0.16, { rise: 0.3 }),
    balloon: () => burst(300, 900, 1.3, 0.22, { rise: 0.6 }),
    hook: () => { thud(150, 0.5, 0.7); burst(700, 2600, 1.4, 0.7, { rise: 0.3, q: 1.4 }); },
    rise: () => burst(260, 1500, 2.4, 0.35, { rise: 1.6 }),
    seat: () => thud(64, 0.14, 0.3),
  };
  bring();
  return {
    level,
    /** Once a picture, after the pilot has moved. */
    update() {
      const w = windOf({ mode: foot.on ? foot.mode : 'seat', film: foot.canopy.film, speed: foot.mode === 'fall' ? foot.fall.speed : foot.mode === 'open' || foot.mode === 'canopy' ? foot.canopy.speed : foot.vel.length(), since: foot.since, own: !!foot.exit?.set || foot.exit?.phase === 'down', open: foot.exit?.open ?? 0 });
      if (!foot.on && !foot.events.length) { if (desk && (level.fall || level.suit || level.lines)) sets(w); return; }
      desk ??= build();
      if (!desk) return;
      if (!table) bring(); else if (!desk.wind.fall) runs();
      sets(w);
      if (table && (foot.mode === 'open' || foot.mode === 'canopy')) plays(foot.canopy); else was = 0;
      for (const e of foot.events) ANSWERS[e.type]?.(e);
    },
    dispose() { dead = true; if (!desk) return; try { for (const n in desk.wind) { desk.wind[n].source.stop(); desk.wind[n].gain.disconnect(); } desk.all.disconnect(); } catch { /* the context is gone */ } desk = null; },
  };
}
