import { clamp, wrap } from '../calc.js';
import { STAYS, VOICES, answerOf, bedsNear, callsNear, overThere, workNear } from './heard.js';

/**
 * The place, heard: voices that come from where they are, whoever calls and wherever one turns one's head, beds of wind and rain round both ears, a
 * machine or children a few gardens on, and the walls that answer. It says what heard.js reckons, on the desk of the flight (runtime.audio), beside the
 * land's own sounds. The files are ours (art/finish/foot/world/build-place.py) and come when somebody leaves his aircraft.
 */
const FROM = '/finish/foot/world/', EVERY = 0.25, LOUD = { calls: 1.7, beds: 1.05, work: 1.1, wet: 0.9 }, MOST = 9, FRESH = 24; // s between two looks; voices at once; s in which whoever has just come down out of the wind hears three times as much call
const BEDS = { twigs: 0.5, leaves: 0.5, needles: 0.55, street: 0.46, rain: 0.62, hush: 0.13, fans: 0.42 };

export function createPlaceSound({ runtime, foot, dice = Math.random }) {
  let desk = null, table = null, bringing = null, dead = false, since = 0, level = 0, fresh = 0;
  const calls = {}, work = {}, beds = {}, seats = {}, live = [], said = { last: null, n: 0, calls, beds, work };

  function bring() {
    const { ctx, decoder } = runtime.audio ?? {}, reads = ctx ?? decoder; if (!reads?.decodeAudioData || dead) return;
    bringing ??= Promise.all([fetch(`${FROM}sounds.json`).then((r) => r.json()), ...['calls', 'work', 'beds'].map((n) => fetch(`${FROM}${n}.ogg`).then((r) => r.arrayBuffer()).then((b) => reads.decodeAudioData(b)))])
      .then(([told, a, b, c]) => { table = { ...told, files: { calls: a, work: b, beds: c } }; }).catch((error) => console.warn('[foot] the place is silent', error));
  }
  /** Walls that answer: a few of them soon and clear, the rest a tail that dies away. */
  function answer(ctx, sec, bright) {
    const rate = ctx.sampleRate, n = Math.floor(rate * sec), b = ctx.createBuffer(2, n, rate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let low = 0; const k = 1 - Math.exp((-2 * Math.PI * bright) / rate); for (let i = 0; i < n; i++) { const t = i / n; low += k * (2 * dice() - 1 - low); d[i] = t < 0.02 ? 0 : low * (1 - t) ** 2 * Math.exp(-4.2 * t); } for (let j = 0; j < 5; j++) { const at = Math.floor(rate * (0.021 + 0.05 * dice() + 0.03 * j * sec)); for (let i = 0; i < 40 && at + i < n; i++) d[at + i] += (0.55 - 0.08 * j) * Math.exp(-i / 9) * (dice() < 0.5 ? -1 : 1); } }
    return b;
  }
  function build() {
    const { audio } = runtime, ctx = audio?.ctx; if (!ctx || dead) return null;
    try {
      const all = ctx.createGain(), wet = ctx.createGain(), room = ctx.createConvolver(), into = ctx.createGain(); all.gain.value = 0; wet.gain.value = 0;
      into.connect(room).connect(wet).connect(all); all.connect(audio.outside ?? ctx.destination);
      return { ctx, all, wet, room, into, beds: {}, work: {}, echo: '' };
    } catch (error) { dead = true; console.warn('[foot] no sound of the place', error); return null; }
  }
  const glide = (p, v, s) => p.setTargetAtTime(v, desk.ctx.currentTime, s);
  /** A piece of the scene as the head has it now: right, up, behind; and how far off. */
  function heardFrom(o, ear) { const k = foot.k ?? 1, dx = (o.x - ear.x) / k, dy = o.y - ear.y, dz = (o.z - ear.z) / k, d = Math.max(0.5, Math.hypot(dx, dy, dz)), s = Math.sin(ear.yaw), c = Math.cos(ear.yaw); return { x: (c * dx + s * dz) / d, y: dy / d, z: (-s * dx + c * dz) / d, d }; }
  function chain(o, far, loud) {
    const { ctx, all, into } = desk, dull = ctx.createBiquadFilter(), gain = ctx.createGain(), side = ctx.createPanner(), send = ctx.createGain();
    dull.type = 'lowpass'; dull.frequency.value = far.dull; gain.gain.value = loud; side.panningModel = 'HRTF'; side.rolloffFactor = 0; send.gain.value = 0.75;
    dull.connect(gain).connect(side).connect(all); gain.connect(send).connect(into); return { o, dull, gain, side, send };
  }
  function turnTo(c, ear, now = false) { const q = heardFrom(c.o, ear), { side } = c, t = desk.ctx.currentTime; for (const [p, v] of [[side.positionX, q.x], [side.positionY, q.y], [side.positionZ, q.z]]) if (now || !p.setTargetAtTime) p.value = v; else p.setTargetAtTime(v, t, 0.03); return q; }
  const drop = (c) => { try { c.source.stop(); } catch { /* it has ended */ } c.side.disconnect(); c.send.disconnect(); };

  /** Where one of a kind is now: the same tree for a while, then another; chimes and flagpoles never move. */
  function seat(kind, ear, t, place) {
    const [, near, far, up] = VOICES[kind], k = foot.k ?? 1, s = seats[kind], stays = STAYS[kind];
    if (s && t < s.until && Math.hypot(s.x - ear.x, s.z - ear.z) / k < 2.2 * far) return s;
    const a = 2 * Math.PI * dice(), d = near + (far - near) * dice() ** 1.6, x = ear.x + Math.sin(a) * d * k, z = ear.z - Math.cos(a) * d * k;
    return (seats[kind] = { x, z, y: (place.land?.(x, z) ?? ear.ground) + up * (0.6 + 0.6 * dice()), until: t + (stays ? stays[0] + (stays[1] - stays[0]) * dice() : 0) });
  }
  /** One voice. o: where, or none: from its own seat. */
  function say(kind, ear, t, place, { o = null, loud = 1 } = {}) {
    const v = VOICES[kind]; if (!desk || !table || !v || live.length >= MOST) return false;
    const name = v[0][Math.floor(dice() * v[0].length)], at = table.calls[name], spot = o ?? seat(kind, ear, t, place); if (!at) return false;
    const { d } = heardFrom(spot, ear), far = overThere(d, place.snow), c = chain(spot, far, LOUD.calls * v[4] * far.loud * loud), { ctx } = desk, source = (c.source = ctx.createBufferSource()), rate = 1 + v[5] * (2 * dice() - 1);
    source.buffer = table.files.calls; source.playbackRate.value = rate; source.connect(c.dull); turnTo(c, ear, true); c.until = t + at.sec / rate + d / 340 + 0.6;
    source.onended = () => { c.until = -1; }; source.start(ctx.currentTime + d / 340, at.from, at.sec); live.push(c); said.last = kind; said.n++; return true;
  }
  function loop(file, name) { const { ctx } = desk, at = table[file][name], source = ctx.createBufferSource(); Object.assign(source, { buffer: table.files[file], loop: true, loopStart: at.from, loopEnd: at.from + at.sec }); source.start(0, at.from + dice() * at.sec); return source; }
  function lies(name, v) {
    const file = table.beds[name] ? 'beds' : 'work', want = LOUD.beds * BEDS[name] * v; let b = desk.beds[name]; if (!b && want < 0.004) return;
    if (!b) { const gain = desk.ctx.createGain(); gain.gain.value = 0; b = desk.beds[name] = { gain, source: loop(file, name) }; b.source.connect(gain).connect(desk.all); }
    glide(b.gain.gain, want, 0.5);
  }
  /** A machine or children: asked once in a while whether they are at it, then for some minutes, from one place. */
  function works(name, likely, ear, t, place) {
    let w = desk.work[name]; if (!w || t > w.until) { if (w?.c) { glide(w.c.gain.gain, 0, 0.8); const old = w.c; setTimeout(() => drop(old), 4000); }
      const on = dice() < likely, a = 2 * Math.PI * dice(), d = (name === 'play' ? 90 : 70) + 130 * dice(), k = foot.k ?? 1; w = desk.work[name] = { until: t + (on ? 60 + 160 * dice() : 40 + 90 * dice()), c: null, born: t };
      if (on) { const x = ear.x + Math.sin(a) * d * k, z = ear.z - Math.cos(a) * d * k, c = (w.c = chain({ x, z, y: (place.land?.(x, z) ?? ear.ground) + 1 }, overThere(d, place.snow), 0)); c.source = loop('work', name); c.source.connect(c.dull); turnTo(c, ear, true); } }
    if (!w.c) return; const { d } = turnTo(w.c, ear), far = overThere(d, place.snow); glide(w.c.gain.gain, LOUD.work * (name === 'play' ? 0.75 : 1) * far.loud, 0.6); glide(w.c.dull.frequency, far.dull, 0.6);
  }

  return {
    said,
    /** Something that has just happened at a place: birds that go up, a dog that barks because one comes near. */
    say(kind, ear, t, place, o) { return desk && table && level > 0.02 ? say(kind, ear, t, place, o) : false; },
    /** The files, for whoever has left his seat: a hundred megabytes once they are read. */
    bring,
    /** His feet have touched. */
    arrived() { fresh = FRESH; },
    /** Once a picture. ear: { x, y, z, yaw, ground } absolute; place: what heard.js asks, and land(x, z) */
    update(ear, place, down, t, dt) {
      if (!(down > 0)) { if (desk && level) { level = 0; glide(desk.all.gain, 0, 0.3); } return; }
      desk ??= build(); if (!desk) return; if (!table) { bring(); return; }
      if (foot.steps && desk.steps !== foot.steps) { desk.steps = foot.steps; foot.steps.connect(desk.into); }
      const want = down ** 1.5 * (runtime.audio.places?.quiet ?? 1); if (Math.abs(want - level) > 0.004) { level = want; glide(desk.all.gain, want, 0.15); }
      for (let i = live.length - 1; i >= 0; i--) { const c = live[i]; if (t > c.until) { drop(c); live.splice(i, 1); } else turnTo(c, ear); }
      since += dt; if (since < EVERY) return; const step = Math.min(since, 1); since = 0;
      fresh = Math.max(0, fresh - step); callsNear(place, calls); for (const k in calls) if (dice() < (calls[k] * step * (fresh > 0 ? 3 : 1)) / 60) say(k, ear, t, place);
      bedsNear(place, beds); for (const k in beds) lies(k, beds[k]);
      workNear(place, work); for (const k in work) works(k, work[k], ear, t, place);
      const { wet, sec, bright } = answerOf(place), echo = `${Math.round(sec * 4)}/${Math.round(bright / 900)}`; if (echo !== desk.echo) { desk.echo = echo; desk.room.buffer = answer(desk.ctx, sec, bright); } glide(desk.wet.gain, LOUD.wet * wet, 0.6);
    },
    dispose() { dead = true; if (!desk) return; try { for (const c of live) drop(c); for (const n in desk.beds) desk.beds[n].source.stop(); for (const n in desk.work) if (desk.work[n].c) drop(desk.work[n].c); desk.all.disconnect(); } catch { /* the context is gone */ } desk = null; },
  };
}
export const bearing = (from, to) => clamp(wrap(to - from), -Math.PI, Math.PI);
