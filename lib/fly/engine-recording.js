import { reheatLevel } from './flight-character.js';

/** Independent, seamless fan, core and exhaust portions of one field-recording
 * bank. The sources run continuously so moving the throttle never restarts
 * a sample or repeats a takeoff. All three share perspective, mute and FX. */
function startBand(ctx, buffer, bus, start, end) {
  const source = ctx.createBufferSource();
  const gain = ctx.createGain();
  source.buffer = buffer;
  source.loopStart = start;
  source.loopEnd = end;
  source.loop = true;
  gain.gain.value = 0;
  source.connect(gain).connect(bus);
  source.onended = () => {
    source.disconnect();
    gain.disconnect();
  };
  source.start(ctx.currentTime, start);
  return { source, gain };
}

export class EngineRecording {
  constructor() {
    this.profile = null;
    this.pending = null;
    this.voice = null;
    this.retryAt = 0;
  }

  get url() {
    return this.profile?.url ?? null;
  }

  select(profile) {
    if (this.profile === profile) return;
    this.profile = profile;
    this.pending?.abort();
    this.pending = null;
    this.retryAt = 0;
    const voice = this.voice;
    this.voice = null;
    if (!voice) return;
    const now = voice.gain.context.currentTime;
    voice.gain.gain.setTargetAtTime(0, now, 0.02);
    const stopAt = now + 0.12;
    for (const band of [voice.fan, voice.core, voice.exhaust]) band.source.stop(stopAt);
    voice.exhaust.source.addEventListener('ended', () => {
      voice.filter.disconnect();
      voice.gain.disconnect();
    }, { once: true });
  }

  /** The recordings of one aircraft, decoded. */
  async bank(ctx, url, signal) {
    const response = await fetch(url, { signal });
    if (!response.ok) throw Error('Engine recording unavailable');
    return ctx.decodeAudioData(await response.arrayBuffer());
  }

  async load(ctx, bus) {
    const profile = this.profile;
    if (!profile || this.voice || this.pending || ctx.currentTime < this.retryAt) return;
    const request = new AbortController();
    this.pending = request;
    try {
      const buffer = await this.bank(ctx, profile.url, request.signal);
      if (request.signal.aborted) return;
      const { coreStart, exhaustStart } = profile;
      if (!(0 < coreStart && coreStart < exhaustStart && exhaustStart < buffer.duration)) {
        throw Error('Engine recording is missing a power band');
      }
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      filter.type = 'lowpass';
      filter.Q.value = 0.65;
      gain.gain.value = 0;
      filter.connect(gain).connect(bus);
      this.voice = {
        fan: startBand(ctx, buffer, filter, 0, coreStart),
        core: startBand(ctx, buffer, filter, coreStart, exhaustStart),
        exhaust: startBand(ctx, buffer, filter, exhaustStart, buffer.duration),
        filter, gain, spool: null, updatedAt: ctx.currentTime,
      };
    } catch {
      if (!request.signal.aborted) this.retryAt = ctx.currentTime + 30;
    } finally {
      if (this.pending === request) this.pending = null;
    }
  }

  quiet() {
    const voice = this.voice;
    if (!voice) return;
    voice.gain.gain.setTargetAtTime(0, voice.gain.context.currentTime, 0.07);
    voice.spool = null;
  }

  update(ctx, power, fullPower, cockpit, distanceM, delivered, strain = 0) {
    const voice = this.voice;
    if (!voice) return;
    const t = ctx.currentTime;
    const demand = Math.max(0, Math.min(1, power));
    // Live flights supply the sim spool. Standalone audio previews retain
    // the original audio-clock response when there is no flight model.
    const previous = voice.spool ?? demand;
    const timeConstant = demand > previous ? 1.15 : 1.85;
    const spool = delivered ?? (demand + (previous - demand) * Math.exp(-(t - voice.updatedAt) / timeConstant));
    voice.spool = spool;
    voice.updatedAt = t;

    // Reheat closes on release even at high airspeed. Conventional fans and
    // props blend load progressively. Whisper uses only recorded airflow.
    const p = this.profile;
    const wind = p.kind === 'airflow';
    const piston = p.kind === 'piston';
    const reheat = !p.kind || p.kind === 'reheat';
    const load = reheat ? reheatLevel(spool, fullPower)
      : Math.max(0, (spool - .68) / .32);
    const pitch = (p.pitch ?? .86) + (p.range ?? .25) * spool;
    const bite = wind ? 0 : strain * spool;
    voice.fan.gain.gain.setTargetAtTime(wind ? .42 * spool : piston ? .55 * (1 - spool) : .36 - .13 * spool, t, .1);
    const core = .07 + 1.34 * spool ** 1.3 + .16 * bite * (1 - load);
    voice.core.gain.gain.setTargetAtTime(wind ? spool ** 1.5 : core, t, piston ? .05 : .1);
    voice.exhaust.gain.gain.setTargetAtTime((p.load ?? 1.05) * load, t, reheat ? .1 : .18);
    voice.fan.source.playbackRate.setTargetAtTime(pitch, t, piston ? .06 : .15);
    voice.core.source.playbackRate.setTargetAtTime(p.kind ? pitch : .87 + .2 * spool, t, piston ? .06 : .15);
    voice.exhaust.source.playbackRate.setTargetAtTime(p.kind ? .58 + .41 * pitch : .96 + .095 * spool, t, .15);

    const perspective = cockpit ? (p.cabin ?? .54) : Math.min(1, Math.sqrt(45 / Math.max(1, distanceM)));
    voice.gain.gain.setTargetAtTime(perspective * (p.level ?? 1), t, .15);
    const insideHz = (piston || wind ? 1900 : 1350) + 750 * spool;
    voice.filter.frequency.setTargetAtTime(cockpit ? insideHz + 100 * bite : 6000 + 5700 * spool + 1250 * bite, t, .18);
  }
}
