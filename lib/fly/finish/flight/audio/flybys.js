import { Vector3 } from 'three';
import { clamp, smooth } from '../core.js';

/**
 * Other aircraft, heard from the camera: the three loudest of the live traffic. Each sounds from where it was when
 * the sound left it, so a jet is ahead of its own roar; the pitch falls as it passes; its intake sings from ahead,
 * its exhaust roars from behind.
 */
const VOICES = 3;
const REACH = 2400; // m
const SOUND = 340; // m/s
const LOOK = 0.3; // s between two looks for louder ones
/** By traffic archetype (aircraft-processor.worker.js FLY_ARCHETYPES): what it sounds like, how loud, how high. */
const KINDS = [['jet', 1, 0.9], ['jet', 0.7, 1.15], ['prop', 0.5, 1], ['rotor', 0.8, 1], ['jet', 1.7, 1.05], ['jet', 1.25, 0.8], null, ['prop', 0.2, 1.8], ['prop', 0.5, 1],
  ['prop', 0.9, 0.85], ['jet', 1.3, 1.1], ['prop', 1.1, 0.7], ['prop', 0.9, 0.75]];
export const FLYBY_LOOPS = ['jet-front', 'jet-back', 'prop', 'rotor'];
const at = new Vector3();
const vel = new Vector3();
const to = new Vector3();
const eyeVel = new Vector3();

export class Flybys {
  /** out: the node they all sound into; loops: { name: { buffer, from, sec } }. */
  constructor(ctx, out) {
    this.ctx = ctx;
    this.loops = null;
    this.wait = 0;
    this.voices = Array.from({ length: VOICES }, () => {
      const front = ctx.createGain();
      const back = ctx.createGain();
      const far = ctx.createBiquadFilter();
      const level = ctx.createGain();
      const side = ctx.createStereoPanner();
      far.type = 'lowpass';
      far.Q.value = 0.3;
      level.gain.value = 0;
      front.connect(far);
      back.connect(far);
      far.connect(level).connect(side).connect(out);
      return { front, back, far, level, side, track: null, sources: [], near: false, freeAt: 0 };
    });
  }

  /** Where one is heard from: distance, direction to it and pitch, for a camera at s.pos + eye that moves with eyeVel. */
  place(track, s) {
    const { vE = 0, vN = 0, vUp = 0 } = track.fix1 ?? {};
    vel.set(vE, vUp || 0, -vN);
    at.set((track.rx - s.pos.x) / s.k, (track.ryd ?? track.ry) - s.pos.y, (track.rz - s.pos.z) / s.k).sub(s.view.eye);
    to.copy(at);
    for (let i = 0; i < 3; i++) to.copy(at).addScaledVector(vel, -to.length() / SOUND);
    const far = Math.max(12, to.length());
    to.divideScalar(far);
    const speed = vel.length();
    return {
      far, ahead: speed > 5 ? -vel.dot(to) / speed : 0, pan: to.dot(s.view.right),
      pitch: clamp((SOUND + eyeVel.dot(to)) / Math.max(90, SOUND + vel.dot(to)), 0.55, 2.1), closing: eyeVel.dot(to) - vel.dot(to), speed,
    };
  }

  /** items: runtime.traffic.items. riding: the camera flies with the player. gain: the mix. cue: plays one of the short sounds. */
  update(s, items, { riding, gain, cue }) {
    const { ctx } = this;
    const t = ctx.currentTime;
    if (!this.loops) return;
    eyeVel.copy(s.vel).multiplyScalar(riding ? 1 : 0);
    const loud = (track) => {
      const kind = KINDS[track.archetype];
      if (!kind || !track.fix1 || track.opacity < 0.5) return 0;
      const d = Math.hypot((track.rx - s.pos.x) / s.k - s.view.eye.x, (track.ryd ?? track.ry) - s.pos.y - s.view.eye.y, (track.rz - s.pos.z) / s.k - s.view.eye.z);
      return d > REACH ? 0 : kind[1] / (d + 40);
    };
    if (t > this.wait) {
      this.wait = t + LOOK;
      const held = this.voices.map((v) => v.track);
      // One that sounds is not dropped for another that is hardly louder.
      const best = items.map((track) => [loud(track) * (held.includes(track) ? 1.4 : 1), track]).filter(([l]) => l > 0).sort((a, b) => b[0] - a[0]).slice(0, VOICES).map(([, track]) => track);
      for (const v of this.voices) if (v.track && !best.includes(v.track)) this.drop(v, t);
      for (const track of best) {
        if (held.includes(track)) continue;
        const v = this.voices.find((x) => !x.track && t > x.freeAt);
        if (v) this.take(v, track, t);
      }
    }
    for (const v of this.voices) {
      if (!v.track) continue;
      const [kind, level, rate] = KINDS[v.track.archetype] ?? KINDS[8];
      const p = this.place(v.track, s);
      const lobe = Math.exp(-(((Math.acos(clamp(-p.ahead, -1, 1)) - 0.7) / 0.7) ** 2));
      const jet = kind === 'jet';
      v.front.gain.setTargetAtTime(jet ? 0.2 + 0.8 * smooth(-0.2, 0.8, p.ahead) : 1, t, 0.05);
      v.back.gain.setTargetAtTime(jet ? 0.35 + 0.9 * lobe : 0, t, 0.05);
      v.far.frequency.setTargetAtTime(clamp(21000 / (1 + p.far / 150) ** 0.95, 700, 18000), t, 0.05);
      v.level.gain.setTargetAtTime(gain * level * (62 / (p.far + 12)) ** 1.3 * smooth(REACH, 0.8 * REACH, p.far) * smooth(1, 25, p.speed), t, 0.05);
      v.side.pan.setTargetAtTime(clamp(0.9 * p.pan, -1, 1), t, 0.05);
      for (const source of v.sources) source.playbackRate.setTargetAtTime(rate * p.pitch, t, 0.05);
      // One that goes by close by: the air it pushes.
      if (v.near && p.closing < 0 && p.far < 110) cue('whoosh-3', { level: 0.7 * smooth(120, 25, p.far) * smooth(40, 160, Math.abs(p.speed)), pan: p.pan, rate: 0.7 });
      v.near = p.closing > 0;
    }
  }
  take(v, track, t) {
    const kind = (KINDS[track.archetype] ?? KINDS[8])[0];
    v.track = track;
    v.near = false;
    v.sources = (kind === 'jet' ? [['jet-front', v.front], ['jet-back', v.back]] : [[kind, v.front]]).map(([name, into]) => {
      const { buffer, from, sec } = this.loops[name];
      const source = this.ctx.createBufferSource();
      Object.assign(source, { buffer, loop: true, loopStart: from, loopEnd: from + sec });
      source.connect(into);
      source.start(t, from + Math.random() * sec);
      return source;
    });
  }
  drop(v, t) {
    v.level.gain.cancelScheduledValues(t);
    v.level.gain.setTargetAtTime(0, t, 0.08);
    for (const source of v.sources) source.stop(t + 0.45);
    v.sources = [];
    v.track = null;
    v.freeAt = t + 0.45;
  }
  /** Nobody flies, or the picture jumped: silence. */
  quiet() {
    for (const v of this.voices) if (v.track) this.drop(v, this.ctx.currentTime);
    this.wait = 0;
  }
}
