import { EngineRecording } from '../../../engine-recording.js';
import { smooth } from '../core.js';

/**
 * The engine recordings with a direction: the intake sings ahead of the aircraft, the core sounds all round, the
 * exhaust roars loudest 35 degrees off the jet axis. Loudness and tone over distance are the taps' business
 * (flight-audio.js); this only says how the machine itself sounds from where the listener stands.
 */
export class EngineVoice extends EngineRecording {
  /** Fetch and decode it ahead of the first sound (flight-audio.js prepare). Null when that is done or under way. */
  prepare(decoder) {
    const { url } = this;
    if (!url || this.ahead?.url === url) return null;
    this.ahead = { url, buffer: super.bank(decoder, url) };
    return this.ahead.buffer;
  }
  async bank(ctx, url, signal) {
    const ready = this.ahead?.url === url ? await this.ahead.buffer.catch(() => null) : null;
    return ready ?? super.bank(ctx, url, signal);
  }
  /** power, spool: shaft speeds 0..1; reheat, strain 0..1; ahead: 1 before the nose, -1 behind the tail; pace: the rate of time; lent: what is left of the exhaust under a layer of its own (../../encounters/sound.js). */
  play(ctx, { power, spool, reheat, strain, ahead, pace, lent = 1 }) {
    const { voice, profile: p } = this;
    if (!voice) return;
    const t = ctx.currentTime;
    const wind = p.kind === 'airflow';
    const piston = p.kind === 'piston';
    const jet = !p.kind || p.kind === 'reheat';
    const load = jet ? reheat : Math.max(0, (spool - 0.68) / 0.32);
    const bite = wind ? 0 : strain * spool;
    const lobe = Math.exp(-(((Math.acos(Math.max(-1, Math.min(1, -ahead))) - 0.61) / 0.6) ** 2));
    const intake = 0.35 + 0.65 * smooth(-0.15, 0.8, ahead);
    const fan = wind ? 0.42 * spool : piston ? 0.55 * (1 - spool) : (0.36 - 0.13 * spool) * (jet ? 1.5 : 2) * intake;
    const core = (wind ? spool ** 1.5 : 0.07 + 1.34 * spool ** 1.3 + 0.24 * bite * (1 - load)) * (piston || wind ? 1 : 0.75 + 0.35 * lobe);
    voice.fan.gain.gain.setTargetAtTime(fan, t, 0.08);
    voice.core.gain.gain.setTargetAtTime(core, t, piston ? 0.05 : 0.08);
    voice.exhaust.gain.gain.setTargetAtTime((p.load ?? 1.05) * lent * load * (0.5 + 0.7 * lobe), t, jet ? 0.06 : 0.18);
    const pitch = ((p.pitch ?? 0.86) + (p.range ?? 0.25) * spool) * (piston ? 1 + 0.03 * strain * Math.sign(power - spool || 1) : 1);
    const slow = Math.max(0.35, pace) ** 0.7;
    voice.fan.source.playbackRate.setTargetAtTime(pitch * slow, t, piston ? 0.06 : 0.15);
    voice.core.source.playbackRate.setTargetAtTime((p.kind ? pitch : 0.87 + 0.2 * spool) * slow, t, piston ? 0.06 : 0.15);
    voice.exhaust.source.playbackRate.setTargetAtTime((p.kind ? 0.58 + 0.41 * pitch : 0.96 + 0.095 * spool) * slow, t, 0.15);
    voice.gain.gain.setTargetAtTime(p.level ?? 1, t, 0.1);
    voice.filter.frequency.setTargetAtTime(7000 + 9000 * spool + 2500 * bite, t, 0.18);
  }
}
