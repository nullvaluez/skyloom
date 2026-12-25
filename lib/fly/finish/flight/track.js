import { Euler, Quaternion, Vector3 } from 'three';
import { readAttitude } from './core.js';

/**
 * A stretch of flight that can be saved: a ghost, a best run, a course flown by the bot. Evenly spaced samples of
 * 12 bytes: the way since the last one in centimetres (scene axes, height true) and heading, pitch and bank.
 *   { v: 1, hz, n, at: [x, y, z] absolute scene position of the first sample, data: base64 }
 * 90 s at 10 Hz are 14 kB of text.
 */
const WORDS = 6;
const CM = 100;
const ANGLE = 32767 / Math.PI;
const keys = ['x', 'y', 'z'];
const euler = new Euler(0, 0, 0, 'YXZ');
const qb = new Quaternion();
const before = new Vector3();
const after = new Vector3();

/** From a recording (recording.js), the seconds t0 to t1 of its clock. `scratch` is any object createFlightState() made. */
export function packTrack(recording, t0, t1, scratch, hz = 10) {
  const n = Math.max(2, Math.round((t1 - t0) * hz) + 1);
  const words = new Int16Array(n * WORDS);
  recording.read(t0, scratch);
  const at = keys.map((k) => scratch.pos[k]);
  const sum = [...at];
  for (let i = 0; i < n; i++) {
    recording.read(Math.min(t1, t0 + i / hz), scratch);
    // The step is measured from the sum of the rounded steps, so that rounding never adds up.
    keys.forEach((k, j) => {
      const step = Math.round((scratch.pos[k] - sum[j]) * CM);
      words[i * WORDS + j] = step;
      sum[j] += step / CM;
    });
    [scratch.heading, scratch.pitch, scratch.bank].forEach((a, j) => { words[i * WORDS + 3 + j] = Math.round(a * ANGLE); });
  }
  let text = '';
  for (const byte of new Uint8Array(words.buffer)) text += String.fromCharCode(byte);
  return { v: 1, hz, n, at, data: btoa(text) };
}

/** Unpack once, then ask at(sec, into): fills pos, q, vel (true m/s), heading, pitch and bank of any object with pos, q and vel. */
export function openTrack(track) {
  const bytes = Uint8Array.from(atob(track.data), (c) => c.charCodeAt(0));
  const words = new Int16Array(bytes.buffer);
  const pos = new Float64Array(track.n * 3);
  const sum = [...track.at];
  for (let i = 0; i < track.n; i++) for (let j = 0; j < 3; j++) pos[i * 3 + j] = sum[j] += words[i * WORDS + j] / CM;
  const turn = (i, q) => q.setFromEuler(euler.set(words[i * WORDS + 4] / ANGLE, -words[i * WORDS + 3] / ANGLE, -words[i * WORDS + 5] / ANGLE, 'YXZ'));
  const seconds = (track.n - 1) / track.hz;
  return {
    seconds,
    at(sec, into, k = 1) {
      const f = Math.min(track.n - 1.000001, Math.max(0, sec * track.hz));
      const i = Math.floor(f);
      const u = f - i;
      const p = (o, axis) => pos[Math.min(track.n - 1, Math.max(0, i + o)) * 3 + axis];
      keys.forEach((key, a) => {
        // Through the samples in one smooth curve, with its own slope as the speed.
        const m0 = (p(1, a) - p(-1, a)) / 2;
        const m1 = (p(2, a) - p(0, a)) / 2;
        const d = p(1, a) - p(0, a);
        into.pos[key] = p(0, a) + u * (m0 + u * (3 * d - 2 * m0 - m1 + u * (m0 + m1 - 2 * d)));
        into.vel[key] = ((m0 + u * (2 * (3 * d - 2 * m0 - m1) + 3 * u * (m0 + m1 - 2 * d))) * track.hz) / (key === 'y' ? 1 : k);
      });
      turn(i, into.q);
      into.q.slerp(turn(Math.min(track.n - 1, i + 1), qb), u);
      readAttitude(into.q, into);
      return into;
    },
    /** Closest moment of the track to a scene point, s. `near`: where to look first, the answer of the frame before. */
    nearest(point, near = 0) {
      let best = Infinity;
      let sec = near;
      const from = Math.max(0, Math.floor((near - 3) * track.hz));
      for (let i = from; i < Math.min(track.n, from + 9 * track.hz); i++) {
        const d = before.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]).distanceToSquared(after.copy(point));
        if (d < best) { best = d; sec = i / track.hz; }
      }
      return sec;
    },
  };
}
