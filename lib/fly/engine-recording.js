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

  async load(ctx, bus) {
    const profile = this.profile;
    if (!profile || this.voice || this.pending || ctx.currentTime < this.retryAt) return;
    const request = new AbortController();
    this.pending = request;
    try {
      const response = await fetch(profile.url, { signal: request.signal });
      if (!response.ok) throw Error('Engine recording unavailable');
      const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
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

  update(ctx, power, fullPower, cockpit, distanceM) {
    const voice = this.voice;
    if (!voice) return;
    const t = ctx.currentTime;
    const demand = Math.max(0, Math.min(1, power));
    // Enter an airborne flight already at its trim power. Subsequent changes
    // spool up or wind down in audio-clock time, independent of render rate.
    const previous = voice.spool ?? demand;
    const timeConstant = demand > previous ? 1.15 : 1.85;
    const spool = demand + (previous - demand) * Math.exp(-(t - voice.updatedAt) / timeConstant);
    voice.spool = spool;
    voice.updatedAt = t;

    // At low power the intake fan is distinct. The core carries cruise, and
    // augmented exhaust opens only on an actual full-power command.
    const exhaust = fullPower ? Math.max(0, (spool - 0.72) / 0.28) : 0;
    voice.fan.gain.gain.setTargetAtTime(0.36 - 0.13 * spool, t, 0.1);
    voice.core.gain.gain.setTargetAtTime(0.07 + 1.34 * Math.pow(spool, 1.3), t, 0.1);
    voice.exhaust.gain.gain.setTargetAtTime(1.05 * exhaust, t, 0.18);
    voice.fan.source.playbackRate.setTargetAtTime(0.86 + 0.25 * spool, t, 0.15);
    voice.core.source.playbackRate.setTargetAtTime(0.87 + 0.2 * spool, t, 0.15);
    voice.exhaust.source.playbackRate.setTargetAtTime(0.96 + 0.095 * spool, t, 0.15);

    const perspective = cockpit ? 0.54 : Math.min(1, Math.sqrt(45 / Math.max(1, distanceM)));
    voice.gain.gain.setTargetAtTime(perspective, t, 0.15);
    voice.filter.frequency.setTargetAtTime(cockpit ? 1350 + 750 * spool : 6000 + 5700 * spool, t, 0.18);
  }
}
