import { Vector3 } from 'three';
import { clamp, lag, mix, smooth } from '../calc.js';
import { rowOf } from './table.js';

/**
 * What one hears at the door of one's own aircraft (FINISH_FOOT.sound and .exits), on the desk of the flight. Six kinds of torn air (art/finish/foot/exits/build-sound.py), one for each way out; the type
 * itself says how deep its cabin hums, how fast the air beats over its opening and how loud it is (table.js), so no two sound alike. The engines are the flight's own: shut in, they are
 * heard through the wall (view.shut, flight-audio.js); with the door they come in.
 */
const FROM = '/finish/foot/exits/sound/';
const BASS = { liner: 6.5, stairs: 5.5, ramp: 2, cockpit: 7, mustang: 6, cessna: 5, glider: 2, hatch: 0 }; // dB more under 150 Hz: what one feels in the chest at an open door; the bomber's floor hums there by itself
export const AIR = { liner: 'gale', stairs: 'gale', ramp: 'bay', cockpit: 'howl', mustang: 'howl', cessna: 'strut', glider: 'thin', hatch: 'bottle' };
const LOUD = { full: 0.95, from: 117, soft: 38, most: 1.25 }; // amplitude at so many dB(A); so many real dB are ten of ours: whoever steps from a sailplane into an airliner is not to reach for the knob
/** How the air at a door stands: loop, amplitude, pitch, and how deep and how fast it beats. open: 0..1; wind: 1 at the speed the type is left at. */
export function airOf(id, { open = 0, wind = 1 } = {}) {
  const row = rowOf(id), [hum, roll] = row.hz, slow = hum < 13, wide = row.door[0];
  return {
    name: AIR[row.way], bass: BASS[row.way], level: 10 ** (-0.011 * BASS[row.way]) * smooth(0, 0.7, open) * Math.min(LOUD.most, LOUD.full * 10 ** ((row.db[1] - LOUD.from) / LOUD.soft) * clamp(wind, 0.4, 1.5) ** 1.6),
    rate: clamp((0.95 / wide) ** 0.30 * (0.82 + 0.18 * wind), 0.62, 1.35), beat: slow ? hum : roll, deep: slow ? 0.42 : row.way === 'cessna' || row.way === 'glider' ? 0.24 : 0.36, tone: clamp(roll * 9, 90, 900),
  };
}
/** The engine he falls past, body metres (the fans and nozzles of the models, the left one next to the body), and m at which it is as loud as an open door, by its thrust. It passes him at 8 to 20 m, a second or two after the leap. */
const ENGINES = {
  fighter: [-1.4, 0, 7.4, 12], military: [-1.2, 0, 6.3, 11], 'warbird-jet': [0, 0, 5.3, 10], 'warbird-prop': [0, 0, -4, 4], prop: [0, 0, -3.7, 3], bizjet: [-2, 0.5, 3.1, 7], airliner: [-9.7, -2.4, -7.8, 12], cargo: [-11.7, -3.3, -10.5, 12], 'flying-wing': [-2.5, 0.5, 1, 8], f35: [0, -0.1, 5.1, 12], c17: [-7.9, 0.6, -9.8, 12], concorde: [-4.7, -2.2, 13.3, 20], bane: [-3, 0.5, 2, 9], shrike: [-1.5, -0.1, 8.1, 12],
  a220: [-5.5, -1.6, -4.2, 8], a320: [-5.8, -2.4, -5, 8], a330: [-9.4, -2.8, -5.9, 13], a350: [-10.5, -2.4, -5.3, 14], b737: [-4.9, -1.7, -5.6, 8], b757: [-7.3, -2.3, -6, 10], b767: [-7.8, -2.9, -4.5, 12], b777: [-9.7, -2.6, -7.1, 16], b787: [-9.9, -2.6, -4.6, 13], business: [-2.1, 0.5, 4, 6], crj: [-2.5, 0.6, 8.4, 7], ejet: [-5, -1.5, -3.5, 8],
};
const PASS = { air: { fan: 'bay', ab: 'gale', prop: 'strut' }, loud: { fan: 1.25, ab: 1.3, prop: 0.6 }, falls: 1.3, most: 1.2, sec: 6, sound: 343 }; // how fast it goes with the distance; s after the leap; m/s
/** How it roars d m away, and at what pitch while it comes nearer (below 0) or goes, m/s. */
export function passOf(id, d, goes = 0) { const { eng } = rowOf(id); return !ENGINES[id] ? null : { name: PASS.air[eng], level: PASS.loud[eng] * Math.min(PASS.most, (ENGINES[id][3] / Math.max(1, d)) ** PASS.falls), rate: 0.86 * clamp(1 / (1 + goes / PASS.sound), 0.74, 1.35) }; }
/** How loud each thing that is done there, to which side, and after how many seconds. */
const DONE = {
  lever: [['lever', 0.55, 0.1]], bolt: [['bolt', 0.8, 0]], stop: [['stop', 0.85, 0.5]], step: [['step', 0.36, 0]], grips: [['step', 0.24, -0.15]], canopy: [['canopy', 0.6, 0]], slides: [['slides', 0.75, 0]], torn: [['torn', 1.05, 0]], bang: [['bang', 1.25, 0]], cord: [['cord', 1.2, 0]],
  shot: [['shot', 1.35, 0]], parts: [['bolt', 0.7, 0]], locks: [], rolls: [], struck: [], ramp: [['ramp', 0.75, 0]], relay: [['relay', 0.4, 0.3]], bell: [['bell', 0.42, 0.3], ['relay', 0.4, 0.3]], gas: [['gas', 0.9, 0]], hangs: [['stop', 0.3, 0]], gone: [['torn', 0.55, 0]], falls: [['falls', 0.95, -0.2]], dump: [['dump', 0.6, 0], ['pop', 0.35, 0]], masks: [['masks', 0.5, 0]],
};

export function createNoise({ runtime, foot }) {
  let desk = null, table = null, bringing = null, dead = false, now = null, near = 0, was = null, pace = 0; const at = new Vector3();
  /** The files, once, as soon as the way out is there. */
  function bring() {
    const { ctx, decoder } = runtime.audio ?? {}, reads = ctx ?? decoder;
    if (!reads?.decodeAudioData || dead) return;
    bringing ??= Promise.all([fetch(`${FROM}sound.json`).then((r) => r.json()), ...['cues', 'loops'].map((n) => fetch(`${FROM}${n}.ogg`).then((r) => r.arrayBuffer()).then((b) => reads.decodeAudioData(b)))])
      .then(([told, cues, loops]) => { table = { ...told, files: { cues, loops } }; }).catch((error) => console.warn('[foot] no sounds at the door', error));
  }
  /** loop -> a hill where the opening rings -> more of its depth -> its beat -> how loud */
  function build() {
    const { audio } = runtime, ctx = audio?.ctx; if (!ctx || dead) return null;
    try {
      const hill = ctx.createBiquadFilter(), deep = ctx.createBiquadFilter(), beat = ctx.createGain(), swing = ctx.createGain(), clock = ctx.createOscillator(), level = ctx.createGain(), out = audio.effects ?? audio.outside ?? ctx.destination; // at his own ears, not outside of the wall
      hill.type = 'peaking'; hill.Q.value = 0.8; hill.gain.value = 6; level.gain.value = 0; swing.gain.value = 0; deep.type = 'lowshelf'; deep.frequency.value = 150; hill.connect(deep); deep.connect(beat); beat.connect(level); level.connect(out); clock.connect(swing); swing.connect(beat.gain); clock.start();
      return { ctx, hill, deep, beat, swing, clock, level, out, source: null };
    } catch (error) { dead = true; console.warn('[foot] no sound at the door', error); return null; }
  }
  function runs(name) {
    if (now === name) return; const { ctx } = desk; desk.source?.stop(); now = name; const { from, sec } = table.loops[name], s = (desk.source = ctx.createBufferSource());
    Object.assign(s, { buffer: table.files.loops, loop: true, loopStart: from, loopEnd: from + sec }); s.connect(desk.hill); s.start(0, from);
  }
  /** Out, and the engine goes by over his head: a second voice, as near as it is, to the side it is on, higher while it comes and lower when it goes. */
  function passes(x, dt) {
    const s = runtime.flightState, out = foot.mode === 'fall' && foot.since < PASS.sec && x?.id && ENGINES[x.id] && s?.view?.eye; if (!out) { if (desk?.engine) { desk.engine.gain.gain.setTargetAtTime(0, desk.ctx.currentTime, 0.12); if ((desk.engine.rests = (desk.engine.rests ?? 0) + dt) > 0.8) { desk.engine.source.stop(); desk.engine.side.disconnect(); desk.engine = null; } } was = null; return; }
    const { ctx } = desk, t = ctx.currentTime, d = at.fromArray(ENGINES[x.id]).applyQuaternion(s.q).sub(s.view.eye).length(); pace = was === null ? 0 : lag(pace, clamp((d - was) / Math.max(1e-3, dt), -160, 160), 12, dt); was = d; const p = passOf(x.id, d, pace);
    if (!desk.engine) { const { from, sec } = table.loops[p.name], source = ctx.createBufferSource(), low = ctx.createBiquadFilter(), gain = ctx.createGain(), side = ctx.createStereoPanner(); Object.assign(source, { buffer: table.files.loops, loop: true, loopStart: from, loopEnd: from + sec }); low.type = 'lowshelf'; low.frequency.value = 220; low.gain.value = 5; gain.gain.value = 0; source.connect(low); low.connect(gain); gain.connect(side); side.connect(desk.out); source.start(0, from + 0.4 * sec); desk.engine = { source, gain, side }; }
    desk.engine.rests = 0; desk.engine.gain.gain.setTargetAtTime(p.level * smooth(0, 0.25, foot.since) * smooth(PASS.sec, PASS.sec - 1.5, foot.since), t, 0.04); desk.engine.source.playbackRate.setTargetAtTime(p.rate, t, 0.05); desk.engine.side.pan.setTargetAtTime(clamp(0.85 * at.dot(s.view.right) / Math.max(1, d), -0.85, 0.85), t, 0.05);
  }
  function say(name, loud, side = 0, wait = 0, pace = 1) {
    const { ctx, out } = desk, at = table.cues[name], s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner(); s.buffer = table.files.cues; s.playbackRate.value = pace * (0.97 + 0.06 * Math.random()); g.gain.value = loud; p.pan.value = side;
    s.connect(g); g.connect(p); p.connect(out); s.onended = () => p.disconnect(); s.start(ctx.currentTime + wait, at.from, at.sec);
  }
  bring();
  return {
    /** J, and the door does not go: a hand at a handle that is locked, twice, and the lock holds. */
    knocks() { if (!table) return bring(); desk ??= build(); if (!desk) return undefined; say('bolt', 0.95, -0.1, 0, 0.86); say('bolt', 0.7, -0.1, 0.13, 0.93); say('lever', 0.6, -0.1, 0.02, 1.1); return undefined; },
    /** Once a picture, after the pilot has moved. dt: s of it. */
    update(dt) {
      const x = foot.exit, on = foot.on && x && x.phase !== 'seat', view = runtime.flightState?.view;
      if (view) view.shut = on && x.inside ? 1 - smooth(0, 0.45, x.open) : 0;
      near = lag(near, on && (x.inside || foot.mode === 'fall') ? (foot.mode === 'fall' ? 0 : 1) : 0, foot.mode === 'fall' ? 4.5 : 14, dt); // it goes away with the aircraft
      if (!on && near < 0.002 && !foot.events.length && !desk?.engine) { if (desk?.source) { desk.source.stop(); desk.source = null; now = null; } return; }
      if (!table) return bring();
      desk ??= build(); if (!desk) return;
      if (x?.id) {
        const a = airOf(x.id, { open: x.open, wind: x.open > 0 ? x.blast / x.open : 1 }), t = desk.ctx.currentTime; if (a.level > 0.001) runs(a.name);
        desk.level.gain.setTargetAtTime(a.level * near, t, 0.03); desk.clock.frequency.setTargetAtTime(a.beat, t, 0.1); desk.swing.gain.setTargetAtTime(a.deep, t, 0.1); desk.hill.frequency.setTargetAtTime(a.tone, t, 0.1); desk.deep.gain.setTargetAtTime(a.bass, t, 0.1); desk.source?.playbackRate.setTargetAtTime(a.rate, t, 0.1);
      }
      passes(on ? x : null, dt);
      for (const e of foot.events) if (e.type === 'exit') {
        for (const [name, loud, side] of DONE[e.what] ?? []) say(name, loud * mix(1, e.hard ?? 1, 0.5), side);
        if (e.what === 'cracks') say('cracks', 0.55 + 0.6 * (e.hard ?? 1), 0, 0, e.pressed > 6 ? 0.9 : 1);
      }
    },
    dispose() { dead = true; if (!desk) return; try { desk.source?.stop(); desk.clock.stop(); desk.level.disconnect(); } catch { /* the context is gone */ } desk = null; },
  };
}
