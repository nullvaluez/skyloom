/** FINISH_FLIGHT: the sound graph, passing traffic and the score, played on a clockwork AudioContext that only writes down what it is told. */
import fs from 'node:fs';
import { createStage, imp } from './fixtures/flight-stage.mjs';

const { Vector3 } = await import('three');
const { FlightAudio } = await imp('finish/flight/audio/flight-audio.js');
const { beatsFor, voicing } = await imp('finish/flight/audio/score.js');

let bad = 0;
const check = (name, ok, detail = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === '' ? '' : `: ${detail}`}`); };
const AUDIO = new URL('../../public/finish/flight/audio/', import.meta.url);

// ---- the clockwork ----
const wrong = [];
let now = 0;
let nodes = 0;
class Param {
  constructor(value = 0) { this.value = value; this.last = value; }
  set(value, at) {
    if (!Number.isFinite(value) || !(at === undefined || Number.isFinite(at))) wrong.push(new Error(`${value} at ${at}`).stack.split('\n').slice(3, 5).join(' '));
    this.last = value;
    return this;
  }
  setValueAtTime(v, t) { return this.set(v, t); }
  setTargetAtTime(v, t, tau) { if (!(tau > 0)) wrong.push(`tau ${tau}`); return this.set(v, t); }
  linearRampToValueAtTime(v, t) { return this.set(v, t); }
  exponentialRampToValueAtTime(v, t) { return this.set(v, t); }
  cancelScheduledValues() { return this; }
}
const played = []; // { name, at }: short sounds and notes, as they start
const running = new Set();
const PARAMS = ['gain', 'pan', 'frequency', 'Q', 'delayTime', 'playbackRate', 'detune', 'threshold', 'knee', 'ratio', 'attack', 'release'];
function node(extra = {}) {
  nodes++;
  const n = { connect: (to) => to, disconnect() {}, addEventListener() {}, ...extra };
  for (const p of PARAMS) n[p] = new Param(p === 'gain' || p === 'playbackRate' ? 1 : 0);
  return n;
}
const source = () => node({
  start(at = now, from = 0) { this.at = Math.max(at, now); this.from = from; running.add(this); played.push(this); },
  stop(at = now) { this.until = at; },
});
const ctx = {
  state: 'running', destination: {}, sampleRate: 48000, get currentTime() { return now; },
  decodeAudioData: async () => ({ sampleRate: 48000, getChannelData: () => new Float32Array(48000 * 110) }),
  createBuffer: (n, length) => ({ length, copyToChannel() {} }),
};
for (const kind of ['Gain', 'BiquadFilter', 'Delay', 'StereoPanner', 'DynamicsCompressor', 'ChannelMerger', 'Convolver']) ctx[`create${kind}`] = () => node();
ctx.createBufferSource = source;
ctx.createOscillator = source;
globalThis.fetch = async (url) => {
  const file = new URL(url.split('/').at(-1), AUDIO);
  const ok = fs.existsSync(file);
  return { ok, status: ok ? 200 : 404, json: async () => JSON.parse(fs.readFileSync(file, 'utf8')), arrayBuffer: async () => new ArrayBuffer(8) };
};
const settled = async (test) => { for (let i = 0; i < 200 && !test(); i++) await new Promise((q) => setTimeout(q, 5)); return test(); };
async function audioFor(r) {
  const audio = new FlightAudio();
  audio.muted = false;
  audio._ensure(ctx);
  audio.recording.load = () => {};
  await settled(() => audio.ready);
  return { audio, hear: (extra = {}) => audio.hear(r.s, r.flight, r.chase.around, 1 / 60, true, extra) };
}
const table = JSON.parse(fs.readFileSync(new URL('audio.json', AUDIO), 'utf8'));
const band = JSON.parse(fs.readFileSync(new URL('band.json', AUDIO), 'utf8'));
const nameOf = (from, list) => Object.entries(list).find(([, e]) => Math.abs(e.from - from) < 1e-4)?.[0];

// ---- 0. the sailplane's variometer ----
{
  const { Vario } = await imp('finish/flight/audio/vario.js');
  const beeps = (climb) => {
    const at = [];
    const v = new Vario(Object.assign(Object.create(ctx), { createGain: () => { const n = node(); const { gain } = n; const set = gain.setTargetAtTime.bind(gain); gain.setTargetAtTime = (level, t, tau) => { if (level) at.push(t); return set(level, t, tau); }; return n; } }), {});
    for (let i = 0; i < 300; i++) { now += 0.035; v.update(climb, 0.1); }
    return [at.length / (300 * 0.035), v.tone.frequency.last];
  };
  const [none, slow, quick] = [-1, 1, 4].map(beeps);
  check('a sailplane hears nothing while it sinks, and quicker, higher beeps the better it climbs', none[0] === 0 && slow[0] > 2 && quick[0] > 1.7 * slow[0] && quick[1] > 1.3 * slow[1], `${slow[0].toFixed(1)} a second at ${slow[1].toFixed(0)} Hz, ${quick[0].toFixed(1)} at ${quick[1].toFixed(0)}`);
}
// ---- 1. everything that can happen has a sound, and no number is ever broken ----
{
  const r = createStage({ y: 300 });
  const { audio, hear } = await audioFor(r);
  const wheels = [0, 1, 2].map(() => ({ load: 1, skid: 0.8 }));
  const things = { 'burner-on': 'light', 'burner-off': 'shut', 'sonic-up': 'boom', 'gear-down': 'gear-down', touchdown: 'strut', bounce: 'strut', liftoff: 'strut', tyre: 'bang', 'nose-down': 'strut', splash: 'splash', scrape: 'impact', wake: 'wake', rewind: 'rewind', whoosh: 'whoosh' };
  const silent = [];
  const twice = () => { r.run(3 / 60, {}, () => { now += 1 / 60; hear(); }); };
  for (const [type, cue] of Object.entries(things)) {
    for (const seated of [false, true]) {
      r.store.f35PilotSeat = seated;
      twice();
      played.length = 0;
      r.run(1 / 60, {});
      r.s.events.push({ type, distM: 30, side: 1, sink: 2, kind: 'runway', force: 0.6 });
      now += 0.05;
      hear();
      if (!played.some((p) => nameOf(p.from, table.cues)?.startsWith(cue))) silent.push(`${type} ${seated ? 'in the seat' : 'outside'}`);
    }
  }
  check('burner, boom, gear, landing, bounce, burst tyre, water, scrape, wake, rewind and a passing wall all sound, inside and outside', silent.length === 0, silent.join(', '));
  Object.assign(r.s, { wheels, grounded: true, surface: 'runway' });
  r.s.surf.gear = 1;
  now += 0.05;
  hear();
  await settled(() => audio.wheels);
  now += 0.05;
  hear();
  check('wheels roll and squeal', audio.wheels && audio.loops.roll.level.gain.last > 0.2 && audio.loops.skid.level.gain.last > 0.1, audio.wheels && `${audio.loops.roll.level.gain.last.toFixed(2)}, ${audio.loops.skid.level.gain.last.toFixed(2)}`);
  const missing = [...fs.readFileSync(new URL('../../lib/fly/finish/flight/audio/flight-audio.js', import.meta.url), 'utf8').matchAll(/cue\('([a-z-]+\d?)'/g)].map((m) => m[1]).filter((n) => !table.cues[n]);
  check('every short sound the code asks for is in the file', missing.length === 0, missing.join(', '));
  played.length = 0;
  for (const distanceM of [400, 2000, 7000, 30000]) audio.thunder({ distanceM, bearingRad: 1 }, r.s);
  const heard = played.map((p) => [nameOf(p.from, table.cues), p.at - now]);
  check('thunder: three voices by distance, as late as sound is, and none from beyond the horizon', heard.map(([name]) => name).join(' ') === 'thunder-1 thunder-2 thunder-3' && Math.abs(heard[1][1] - 2000 / 340) < 0.01, heard.map(([name, wait]) => `${name} after ${wait.toFixed(1)} s`).join(', '));
}

// ---- 1b. a hard turn, as the pilot's body tells it ----
for (const seated of [true, false]) {
  const r = createStage({ y: 900 });
  r.store.f35PilotSeat = seated;
  r.run(2, {});
  const { audio, hear } = await audioFor(r);
  const flown = (sec, cmd) => {
    played.length = 0;
    let dull = Infinity;
    r.run(sec, cmd, () => { now += 1 / 60; hear(); dull = Math.min(dull, audio.ear.frequency.last); });
    return { names: played.map((p) => nameOf(p.from, table.cues)).filter(Boolean), dull };
  };
  const calm = flown(4, { turn: 0.3 });
  const hard = flown(7, { turn: 1, pitch: 0.7, boost: true });
  const after = flown(4, {});
  const count = (list, name) => list.names.filter((n) => n.startsWith(name)).length;
  const where = seated ? 'in the seat' : 'from outside';
  check(`a hard turn ${where}: the suit fills, one gulp of air, changed every three seconds, the airframe groans, the heart beats and the world goes dull`,
    count(calm, 'gulp') + count(calm, 'groan') === 0 && count(hard, 'suit-in') === 1 && count(hard, 'gulp') === 1 && [1, 2].includes(count(hard, 'hold')) && count(hard, 'groan') > 2 && count(hard, 'heart') > 3 && hard.dull < (seated ? 1800 : 6000), `${hard.names.join(' ')}, down to ${hard.dull.toFixed(0)} Hz`);
  check(`and let go ${where}: the suit empties, he breathes out, once, and hears everything again`, count(after, 'suit-out') === 1 && count(after, 'relief') === 1 && count(after, 'gulp') + count(after, 'hold') === 0 && audio.ear.frequency.last > 19900 && calm.dull > 19900, after.names.join(' '));
}
// ---- 2. other aircraft ----
{
  const r = createStage({ y: 1000 });
  r.run(1, {});
  const { audio, hear } = await audioFor(r);
  const { k, s } = r;
  const track = (archetype, x, y, z, vE, vN) => ({ archetype, opacity: 1, fix1: { vE, vN, vUp: 0 }, rx: s.pos.x + x * k, ry: s.pos.y + y, ryd: s.pos.y + y, rz: s.pos.z + z * k });
  // Five about, all flying south at us; the glider and the one three kilometres off make no sound.
  const others = [track(0, 60, 0, -400, 0, -230), track(2, 200, 0, -300, 0, -60), track(6, 10, 0, -50, 0, -30), track(4, -300, 40, -900, 0, -240), track(3, 90, -40, 100, 0, -50), track(0, 0, 0, -3000, 0, -230)];
  hear({ others });
  await settled(() => audio.flybys?.loops);
  const pitches = [];
  let most = 0;
  for (let i = 0; i < 180; i++) {
    r.run(1 / 60, {});
    now += 1 / 60;
    for (const o of others) { o.rx += (o.fix1.vE / 60) * k; o.rz -= (o.fix1.vN / 60) * k; }
    hear({ others });
    const v = audio.flybys.voices.find((x) => x.track === others[0]);
    if (v) pitches.push([audio.flybys.place(others[0], s).closing, v.sources[0].playbackRate.last]);
    most = Math.max(most, audio.flybys.voices.filter((x) => x.track).length);
    if (audio.flybys.voices.some((x) => x.track === others[2] || x.track === others[5])) wrong.push('a glider or a far one has a voice');
  }
  const coming = pitches.filter(([c]) => c > 150).map(([, p]) => p);
  const going = pitches.filter(([c]) => c < -150).map(([, p]) => p);
  check('the three loudest aircraft have a voice, higher as they come and lower as they go', most === 3 && Math.min(...coming) > 1.3 && Math.max(...going) < 0.8, `${most} voices, ${Math.min(...coming).toFixed(2)} and ${Math.max(...going).toFixed(2)} times the pitch`);
  now += 0.05;
  hear({ others: [] });
  check('and fall silent with the sky empty', audio.flybys.voices.every((v) => !v.track));
}

// ---- 3. the quiet piece of free flight ----
{
  const { setFlightSetting } = await imp('finish/flight/settings.js');
  const r = createStage({ y: 900 });
  r.run(0.5, {});
  const { audio, hear } = await audioFor(r);
  const fly = (sec, extra = {}) => { for (let i = 0; i < sec * 30; i++) { r.run(1 / 30, {}, null, 30); now += 1 / 30; hear(extra); } };
  played.length = 0;
  fly(20);
  const silent = !audio.score.band;
  setFlightSetting('music', 'always');
  fly(1);
  fly(5);
  await settled(() => audio.score.band?.ready);
  const start = now;
  fly(52);
  const notes = played.filter((p) => p.at > start && nameOf(p.from, band)).length;
  const after = audio.score.calm;
  check('music on runs only: free flight is silent; always: one piece of fifty seconds after an arrival, then minutes of nothing', silent && notes > 60 && !after.notes && after.next - now > 120, `${notes} notes, the next in ${(after.next - now).toFixed(0)} s`);
  after.next = now;
  fly(12);
  const going = !!after.notes;
  const run = { state: 'running', ringCount: 12, missed: 0, next: { ...r.s.pos } };
  r.s.events.push({ type: 'ring', i: 0 });
  now += 0.05;
  hear({ run });
  check('a run takes the band over', going && !after.notes && audio.score.playing);
  setFlightSetting('music', 'runs');
}

// ---- 4. the score ----
{
  const inKey = new Set([1, 2, 4, 6, 7, 9, 11]);
  let last;
  let far = 0;
  for (const chord of [[50, 62, 69, 74], [47, 62, 66, 74], [43, 62, 67, 71], [40, 59, 64, 71], [45, 61, 64, 73], [42, 61, 66, 78], [50, 69, 74, 86]]) {
    const v = voicing(chord, last);
    const kinds = new Set(chord.map((n) => n % 12));
    if (new Set(v).size !== 4 || v.some((n) => !kinds.has(n % 12) || !inKey.has(n % 12))) wrong.push(`chord ${chord} as ${v}`);
    if (last) far = Math.max(far, v.reduce((sum, n, i) => sum + Math.abs(n - last[i]), 0) / 4);
    last = v;
  }
  check('four voices, all notes of the chord, a step or two from the last ones', far < 4.1, `${far.toFixed(1)} semitones a voice at most`);
  check('at any pace the beat stays between 75 and 135 a minute', [0.8, 1.3, 1.7, 2, 2.35, 3, 3.6, 4.5, 7, 12].every((t) => { const bpm = (60 * beatsFor(t)) / t; return bpm > 74 && bpm < 136; }));
  check('all notes of the band are there', ['pad-50', 'lead-74', 'pluck-57', 'bass-31', 'kick', 'clap', 'hat', 'open', 'shake-1', 'tom-3', 'tick', 'crash', 'rise', 'drop', 'hall'].every((n) => band[n]));

  // Thirty rings, flown evenly, slowly, and by somebody who cannot make up his mind.
  for (const [name, gap] of [['at gold pace', () => 2.35], ['a third slower', () => 3.1], ['unevenly', (i) => 2.1 + 0.9 * Math.abs(Math.sin(i * 1.3))]]) {
    const r = createStage({ y: 300 });
    r.run(0.5, {});
    const { audio, hear } = await audioFor(r);
    const { s } = r;
    const run = { state: 'armed', ringCount: 30, missed: 0, next: { ...s.pos } };
    let at = 6;
    const times = Array.from({ length: 30 }, (_, i) => (at += i ? gap(i) : 0));
    let i = 0;
    let clock = 0;
    const off = [];
    let hush = null;
    let back = null;
    let most = 0;
    hear({ run });
    await settled(() => audio.score.band?.ready);
    const before = nodes;
    while (clock < times.at(-1) + 6) {
      r.run(1 / 60, {});
      clock += 1 / 60;
      now += 1 / 60;
      if (i < 30 && clock >= times[i]) {
        const { beat, count, playing } = audio.score;
        if (i > 1 && playing && i !== 13 && i !== 14) off.push(Math.abs(count - beat) / audio.score.tempo);
        if (i === 13) run.missed++;
        else s.events.push({ type: 'ring', i, clean: true, chord: [50, 62, 69, 74] });
        i++;
        if (i === 1) run.state = 'running';
        if (i === 30) { run.state = 'finished'; s.events.push({ type: 'run-finish', medal: 'gold' }); }
      }
      const sec = (i < 30 ? times[i] - clock : 0) * (1 + 0.05 * Math.sin(clock * 2));
      Object.assign(run.next, { x: s.pos.x + s.vel.x * sec * s.k, y: s.pos.y + s.vel.y * sec, z: s.pos.z + s.vel.z * sec * s.k });
      hear({ run });
      if (i === 14) hush = Math.min(hush ?? 1, audio.score.band.out.gain.last);
      if (i === 15) back = audio.score.band.out.gain.last;
      for (const p of running) if ((p.until ?? Infinity) < now) running.delete(p);
      most = Math.max(most, audio.score.held?.length ?? 0);
    }
    const worst = Math.max(...off) * 1000;
    check(`${name}: every ring falls on a beat`, worst < 90, `${worst.toFixed(0)} ms at most`);
    check(`${name}: a missed ring is heard, the next one brings the band back, and it ends`, hush < 0.7 && back === 1 && !audio.score.playing && most <= 5 && nodes - before < 9000, `${hush}, ${back}, ${nodes - before} notes and their nodes`);
  }
  // A replay of a run has no next ring to fly to, but a recording that knows them all.
  const r = createStage({ y: 300 });
  r.run(0.5, {});
  const { audio, hear } = await audioFor(r);
  const early = audio.tune();
  check('the band is made ready before a film begins', early === false && await settled(() => audio.tune()));
  const marks = Array.from({ length: 8 }, (_, i) => ({ type: 'ring', i, t: r.s.t + 1 + i * 2.4 }));
  const t0 = r.s.t;
  const off = [];
  for (let clock = 0; clock < 19; clock += 1 / 60) {
    const t = t0 + clock;
    r.run(1 / 60, {});
    Object.assign(r.s, { mode: 'replay', t, dt: 1 / 60 });
    r.s.events.length = 0;
    const m = marks.find((e) => e.t > t - 1 / 60 && e.t <= t);
    if (m) { if (m.i > 1) off.push(Math.abs(audio.score.count - audio.score.beat) / audio.score.tempo); r.s.events.push(m); }
    now += 1 / 60;
    hear({ marks });
    if (clock < 0.02) await settled(() => audio.score.band?.ready);
  }
  check('in a replay the score plays to the recorded rings', off.length === 6 && Math.max(...off) < 0.05, `${(1000 * Math.max(...off)).toFixed(0)} ms at most`);
}
check('no broken number ever reached the sound card', wrong.length === 0, [...new Set(wrong)].slice(0, 3).join(' | '));
process.exitCode = bad ? 1 : 0;
