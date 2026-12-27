/**
 * The wheels of an aircraft on a runway, on the audio thread: the joints of its slabs, counted by the way that is rolled,
 * so that the beat slows down with the aircraft and nothing else does; and the groan of the brakes, a disc that sticks
 * and slips. lib/fly/finish/landing/sound.js sets the numbers and builds nothing while it rolls.
 * Outputs: 0 joints, 1 groan. speed m/s; load, nose, foot 0..1; rough 1 = grass; pitch 1 = a fighter, lower for a heavy one.
 */
const GROAN = 0.3; // so that a full foot is as loud as the other voices of the ground, -20 dB
const SLAB = 7.6; // m, and the way between two bumps of a meadow about a third of it
const chance = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** A body that rings after a blow. */
class Bell {
  constructor(f, d, gain) { const w = (2 * Math.PI * f) / sampleRate; const r = Math.exp(-d / sampleRate); this.a = 2 * r * Math.cos(w); this.b = -r * r; this.g = gain * Math.sin(w); this.y = this.z = 0; }
  run(x) { let y = this.a * this.y + this.b * this.z + this.g * x; if (Math.abs(y) < 1e-9) y = 0; this.z = this.y; this.y = y; return y; }
}

registerProcessor('landing-wheels', class extends AudioWorkletProcessor {
  static get parameterDescriptors() { return ['speed', 'load', 'nose', 'foot', 'rough', 'pitch', 'base'].map((name) => ({ name, defaultValue: name === 'pitch' ? 1 : name === 'base' ? 10 : 0, automationRate: 'k-rate' })); }
  constructor() { super(); this.x = 0; this.n = [0, 0]; this.next = [SLAB, SLAB]; this.push = [[0, 0], [0, 0]]; this.turn = 0; this.wander = 0; this.t = 0; this.tune(1); }
  tune(pitch) {
    this.pitch = pitch;
    this.legs = [1, 1.42].map((k) => [[58, 26, 1], [97, 38, 0.6], [171, 62, 0.34], [342, 110, 0.16]].map(([f, d, g]) => new Bell(f * k * pitch, d, g)));
    this.disc = [[236, 210, 0.5], [548, 260, 0.36], [930, 330, 0.2]].map(([f, d, g]) => new Bell(f * pitch, d, g));
  }
  process(_, [[joints], [groan]], p) {
    const v = p.speed[0]; const soft = p.rough[0];
    if (p.pitch[0] !== this.pitch) this.tune(p.pitch[0]);
    this.quiet = v < 0.05 ? (this.quiet || 0) + 1 : 0;
    if (this.quiet > 300 || !groan) return true;
    const load = [p.load[0], p.nose[0]]; const step = v / sampleRate; const width = 0.0022 * sampleRate;
    const bites = p.foot[0] * smooth(30, 9, v) * smooth(0.1, 1.4, v); const f = 176 * this.pitch * (0.6 + 0.5 * Math.min(1, v / 13));
    for (let i = 0; i < joints.length; i++) {
      this.x += step;
      let out = 0;
      for (let k = 0; k < 2; k++) { // 0 the main wheels, 1 the nose wheel, which meets every joint first
        if (this.x > this.next[k]) {
          const n = ++this.n[k]; const hard = 0.4 + 0.9 * chance(n);
          this.push[k] = [width, (load[k] * (k ? 0.5 : 1) * (0.34 + 0.66 * Math.min(1, v / 45)) * hard * (soft ? 1.3 : n % 4 ? 0.8 : 1.35)) / width];
          this.next[k] += soft ? 1.2 + 2.6 * chance(n + 0.5) : SLAB;
          if (this.x - this.next[k] > 60) this.next[k] = this.x + SLAB + (k ? 0 : p.base[0]);
        }
        const blow = this.push[k][0] > 0 ? (this.push[k][0]--, this.push[k][1]) : 0;
        for (const bell of this.legs[k]) out += bell.run(blow);
      }
      joints[i] = 0.4 * Math.tanh(1.1 * out);
      if (bites < 0.002) { groan[i] = 0; continue; }
      this.wander += (Math.random() - 0.5) * 0.02 - this.wander * 0.0004;
      this.turn = (this.turn + (f * (1 + 0.5 * this.wander)) / sampleRate) % 1;
      const slip = this.turn < 0.83 ? (2 * this.turn) / 0.83 - 1 : 1 - (2 * (this.turn - 0.83)) / 0.17; // sticks, and lets go
      let sound = 0.5 * slip;
      for (const bell of this.disc) sound += bell.run(slip * 0.03);
      groan[i] = 0.5 * Math.tanh(GROAN * sound * bites * (0.75 + 1.6 * Math.abs(this.wander)));
    }
    return true;
  }
});
