/** level: how loud a family is in the mix; send: how much of it goes into the hall; cut: its tone, Hz; pumped: it makes room for the kick. */
const BUSES = {
  pad: { level: 0.42, send: 0.3, cut: 1200, pumped: true },
  lead: { level: 0.4, send: 0.55, cut: 9000, pumped: true },
  pluck: { level: 0.4, send: 0.26, cut: 2400, pumped: true },
  bass: { level: 0.3, send: 0, cut: 900, pumped: true },
  drums: { level: 0.38, send: 0.07, cut: 19000 },
  fx: { level: 0.28, send: 0.25, cut: 15000 },
};

/** The players of the score: notes out of band.ogg (art/finish/flight/build-band.py), every family on a bus of its own. */
export class Band {
  constructor(ctx, out) {
    this.ctx = ctx;
    this.ready = false;
    this.coming = []; // { source, at } not heard yet
    const gain = (value, to) => {
      const g = ctx.createGain();
      g.gain.value = value;
      if (to) g.connect(to);
      return g;
    };
    this.out = gain(1, out);
    this.hall = ctx.createConvolver();
    this.hall.connect(gain(0.6, this.out));
    this.pump = [];
    this.buses = Object.fromEntries(Object.entries(BUSES).map(([name, b]) => {
      const level = gain(b.level, this.out);
      const tone = ctx.createBiquadFilter();
      tone.type = 'lowpass';
      tone.Q.value = 0.6;
      tone.frequency.value = b.cut;
      tone.connect(level);
      if (b.send) level.connect(gain(b.send, this.hall));
      const pump = gain(1, tone);
      if (b.pumped) this.pump.push(pump);
      return [name, { level, tone, in: pump }];
    }));
    // The plucks answer themselves, right, left, right, a dotted eighth apart.
    this.echoes = [-0.65, 0.65].map((pan) => {
      const delay = ctx.createDelay(1.2);
      const side = ctx.createStereoPanner();
      side.pan.value = pan;
      delay.connect(side).connect(this.buses.pluck.level);
      return delay;
    });
    const dull = ctx.createBiquadFilter();
    dull.type = 'lowpass';
    dull.frequency.value = 2600;
    this.buses.pluck.tone.connect(gain(0.34, this.echoes[0]));
    this.echoes[0].connect(gain(0.5, this.echoes[1]));
    this.echoes[1].connect(dull).connect(gain(0.42, this.echoes[0]));
  }
  /** fetchSound: flight-audio.js's, which keeps what it has decoded. */
  async load(fetchSound) {
    [this.table, this.buffer] = await Promise.all([fetchSound('band.json'), fetchSound('band.ogg')]);
    const { from, sec } = this.table.hall;
    const { sampleRate } = this.buffer;
    const hall = this.ctx.createBuffer(2, Math.floor(sec * sampleRate), sampleRate);
    for (const ch of [0, 1]) hall.copyToChannel(this.buffer.getChannelData(ch).subarray(Math.floor(from * sampleRate), Math.floor(from * sampleRate) + hall.length), ch);
    this.hall.buffer = hall;
    this.families = {};
    for (const [name, note] of Object.entries(this.table)) if (note.midi) (this.families[name.split('-')[0]] ??= []).push(note);
    this.ready = true;
  }
  source(note, rate) {
    const source = this.ctx.createBufferSource();
    source.buffer = this.buffer;
    source.playbackRate.value = rate;
    if (note.loop) Object.assign(source, { loop: true, loopStart: note.from, loopEnd: note.from + note.sec - 0.1 });
    return source;
  }
  /** The note of a family closest in pitch, and how fast to play it. */
  near(family, midi) {
    const note = this.families[family].reduce((a, b) => (Math.abs(b.midi - midi) < Math.abs(a.midi - midi) ? b : a));
    return [note, 2 ** ((midi - note.midi) / 12)];
  }
  /** One struck note, or a drum by its name. sec: let go after that long. */
  hit(what, at, { bus = 'drums', midi = null, level = 1, pan = 0, rate = 1, sec = null } = {}) {
    const [note, pitch] = midi == null ? [this.table[what], rate] : this.near(what, midi);
    const source = this.source(note, pitch);
    const gain = this.ctx.createGain();
    const side = this.ctx.createStereoPanner();
    const from = Math.max(at, this.ctx.currentTime);
    gain.gain.value = level;
    side.pan.value = pan;
    if (sec != null) gain.gain.setTargetAtTime(0, from + sec, 0.05);
    source.connect(gain).connect(side).connect(this.buses[bus].in);
    source.onended = () => side.disconnect();
    source.start(from, note.from, note.sec);
    if (sec != null) source.stop(from + sec + 0.35);
    this.coming = this.coming.filter((c) => c.at > this.ctx.currentTime);
    this.coming.push({ source, at: from });
  }
  /** A held note; let(tau, when) lets it go. wave: vibrato in cents. */
  hold(family, midi, at, { bus = family, level = 1, attack = 0.2, wave = 0 } = {}) {
    const { ctx } = this;
    const [note, rate] = this.near(family, midi);
    const source = this.source(note, rate);
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(level, at, attack / 2.5);
    source.connect(gain).connect(this.buses[bus].in);
    source.start(at, note.from + Math.random() * (note.sec - 0.2));
    let shake = null;
    if (wave) {
      // It comes a moment after the note, as a player's does.
      shake = ctx.createOscillator();
      const depth = ctx.createGain();
      shake.frequency.value = 5.1 + 0.3 * Math.random();
      depth.gain.value = 0;
      depth.gain.setTargetAtTime(wave, at + 0.45, 0.3);
      shake.connect(depth).connect(source.detune);
      shake.start(at);
    }
    source.onended = () => gain.disconnect();
    const voice = {
      midi,
      let(tau, when = ctx.currentTime) {
        gain.gain.cancelScheduledValues(when);
        gain.gain.setTargetAtTime(0, when, tau);
        source.stop(when + 7 * tau);
        shake?.stop(when + 7 * tau);
        return voice;
      },
    };
    return voice;
  }
  /** The kick is there: everything under it steps back for a moment. */
  duck(at, depth = 0.5) {
    for (const { gain } of this.pump) {
      gain.setTargetAtTime(1 - depth, at, 0.006);
      gain.setTargetAtTime(1, at + 0.045, 0.085);
    }
  }
  tone(bus, hz, sec = 0.4) {
    this.buses[bus].tone.frequency.setTargetAtTime(hz, this.ctx.currentTime, sec);
  }
  /** Take back what was planned and not heard yet. */
  cancel() {
    const now = this.ctx.currentTime;
    for (const { source, at } of this.coming) if (at > now + 0.004) source.stop();
    this.coming = [];
  }
}
