import { clamp } from '../flight/core.js';

/**
 * The surf as one hears it from a low aircraft: a roar that swells and falls with the crests that are breaking just then, and out of it
 * single breakers, each laid on a crest that is seen to go over (bed-map.js, breakersNear), as late as sound is. So it comes and goes
 * along a reef because the reef does. The sounds are ours (art/finish/sea/build-surf.py).
 */
const STRIP = '../../sea/surf', REACH_M = 620, SOUND = 340, MOST = 7; // so many single ones at once
const MIX = { roar: 0.62, one: 0.95 };
const KINDS = ['plunge-1', 'spill-1', 'plunge-2', 'spill-2'];

export class SurfVoice {
  /** audio: FlightAudio, whose `outside` it sounds into. */
  constructor(audio) { this.audio = audio; this.table = null; this.last = new Map(); this.alive = 0; this.dice = Math.random; this.stats = { roar: 0, breaks: 0, near: null }; }
  fetch() {
    return this.audio.later('surf', async () => {
      const { audio } = this, [table, strip] = await Promise.all([audio.fetchSound(`${STRIP}.json`), audio.fetchSound(`${STRIP}.ogg`)]), { ctx } = audio;
      const source = Object.assign(ctx.createBufferSource(), { buffer: strip, loop: true, loopStart: table.roar.from, loopEnd: table.roar.from + table.roar.sec });
      this.level = ctx.createGain(); this.level.gain.value = 0; this.dull = ctx.createBiquadFilter(); this.dull.type = 'lowpass'; this.dull.frequency.value = 2000; this.side = ctx.createStereoPanner();
      source.connect(this.dull).connect(this.level).connect(this.side).connect(audio.outside); source.start(0, table.roar.from); this.strip = strip; this.table = table;
    });
  }
  /**
   * near(reach, each): bed-map.js, breakersNear, from where the ear is. high: m over the water, right: the ear's right hand (x, z), quiet: the mix of the flight.
   * Returns how much surf there is, 0..1, for whoever lays a softer bed under the coast.
   */
  update(near, { high, right, quiet, glide }) {
    let sum = 0, beat = 0, east = 0, closest = Infinity; const calls = [];
    if (quiet > 0.01 && high < 700) near(REACH_M, (dx, dz, tall, since, id, crest) => {
      const far = Math.hypot(dx, dz, high), loud = (tall / 1.6) ** 1.2 / (1 + (far / 85) ** 1.7); sum += loud; beat += loud * Math.exp(-since / 3.4); east += loud * clamp((dx * right.x + dz * right.z) / Math.max(30, Math.hypot(dx, dz)), -1, 1); closest = Math.min(closest, far);
      const was = this.last.get(id); this.last.set(id, crest); if (was !== undefined && was !== crest && since < 1.2) calls.push({ far, loud, tall, pan: clamp((dx * right.x + dz * right.z) / Math.max(30, Math.hypot(dx, dz)), -1, 1) });
    });
    if (this.last.size > 900) this.last.clear();
    this.stats.near = closest; const some = clamp(sum / 1.4, 0, 1);
    if (!this.table) { if (some > 0.02) this.fetch(); return some; }
    const roar = quiet * MIX.roar * some ** 0.8 * (0.42 + 0.95 * (sum > 0 ? beat / sum : 0)); this.stats.roar = roar;
    glide(this.level.gain, roar, 0.35); glide(this.dull.frequency, clamp(9000 / (1 + closest / 70), 500, 9000), 0.4); glide(this.side.pan, sum > 0 ? 0.7 * (east / sum) : 0, 0.3);
    calls.sort((a, b) => b.loud - a.loud); for (const c of calls) if (this.alive < MOST && c.loud > 0.05) this.breaks(c, quiet);
    return some;
  }
  breaks({ far, loud, tall, pan }, quiet) {
    const { ctx, outside } = this.audio, r = this.dice, at = this.table[tall < 0.8 && r() < 0.6 ? 'out-1' : KINDS[Math.floor(r() * KINDS.length)]];
    const source = ctx.createBufferSource(), dull = ctx.createBiquadFilter(), gain = ctx.createGain(), side = ctx.createStereoPanner(); source.buffer = this.strip; source.playbackRate.value = clamp(1.16 - 0.10 * tall, 0.8, 1.15) * (0.93 + 0.14 * r());
    dull.type = 'lowpass'; dull.frequency.value = clamp(12000 / (1 + far / 110), 700, 12000); gain.gain.value = quiet * MIX.one * Math.min(1.1, loud ** 0.75); side.pan.value = 0.8 * pan;
    source.connect(dull).connect(gain).connect(side).connect(outside); this.alive++; source.onended = () => { this.alive--; side.disconnect(); };
    source.start(ctx.currentTime + far / SOUND + 0.12 * r(), at.from, at.sec); this.stats.breaks++;
  }
}
