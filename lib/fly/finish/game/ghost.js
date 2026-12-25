/**
 * A rival one can see. Two kinds, one shape: at(sec, out) writes { x, y, z, heading, climb, bank, on } in course metres.
 * `Trace` replays a recorded run, `Pace` flies the line itself at the speed of a medal.
 */
const HZ = 10;
const MOST = 900; // samples kept; a long run keeps every second one
const RES = 0.5; // m
const GONE = -128; // in place of a bank: the aircraft is being set back, nobody wants to see that again

export class Recorder {
  constructor() { this.reset(); }
  reset() { this.rows = []; this.due = 0; this.was = null; }
  /** sec: the run's clock after this step; p in course metres; bank in rad, NaN while a rewind has the aircraft. */
  add(sec, p, bank) {
    const now = { sec, x: p.x, y: p.y, z: p.z, bank };
    const was = this.was ?? now;
    while (this.due <= sec) {
      const t = sec > was.sec ? Math.max(0, (this.due - was.sec) / (sec - was.sec)) : 1;
      this.rows.push(was.x + (p.x - was.x) * t, was.y + (p.y - was.y) * t, was.z + (p.z - was.z) * t, was.bank + (bank - was.bank) * t);
      this.due += 1 / HZ;
    }
    this.was = now;
  }
  /** A string for the save: 7 bytes a sample. */
  pack() {
    const n = this.rows.length / 4;
    const skip = Math.max(1, Math.ceil(n / MOST));
    const m = Math.floor((n - 1) / skip) + 1;
    const buf = new DataView(new ArrayBuffer(m * 7));
    const clip = (v, l) => Math.max(-l, Math.min(l, Math.round(v)));
    for (let i = 0; i < m; i++) {
      const o = i * skip * 4;
      for (let j = 0; j < 3; j++) buf.setInt16(i * 7 + j * 2, clip(this.rows[o + j] / RES, 32767), true);
      buf.setInt8(i * 7 + 6, Number.isNaN(this.rows[o + 3]) ? GONE : clip((this.rows[o + 3] / Math.PI) * 127, 127));
    }
    return { hz: HZ / skip, data: toBase64(new Uint8Array(buf.buffer)) };
  }
}

export class Trace {
  constructor({ hz, data }) {
    this.hz = hz;
    this.b = new DataView(fromBase64(data).buffer);
    this.n = Math.floor(this.b.byteLength / 7);
    this.sec = (this.n - 1) / hz;
  }
  value(i, j) { return this.b.getInt16(Math.max(0, Math.min(this.n - 1, i)) * 7 + j * 2, true) * RES; }
  at(sec, out) {
    out.on = this.n > 3 && sec >= 0 && sec <= this.sec;
    const u = Math.max(0, Math.min(this.n - 1.001, sec * this.hz));
    const i = Math.floor(u);
    const t = u - i;
    const v = [0, 0, 0];
    const g = [0, 0, 0];
    for (let j = 0; j < 3; j++) {
      const a = this.value(i - 1, j);
      const b = this.value(i, j);
      const c = this.value(i + 1, j);
      const d = this.value(i + 2, j);
      v[j] = b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
      g[j] = 0.5 * (c - a + 2 * t * (2 * a - 5 * b + 4 * c - d) + 3 * t * t * (3 * (b - c) + d - a));
    }
    [out.x, out.y, out.z] = v;
    out.heading = Math.atan2(g[0], -g[2]);
    out.climb = Math.atan2(g[1], Math.hypot(g[0], g[2]) || 1);
    const bank = (k) => this.b.getInt8(Math.max(0, Math.min(this.n - 1, k)) * 7 + 6);
    const from = bank(i);
    const to = bank(i + 1);
    if (from === GONE || to === GONE) out.on = false;
    else out.bank = ((from + (to - from) * t) / 127) * Math.PI;
    return out;
  }
}

/** The pace of a time: the bot's splits, stretched to it, along the line. */
export class Pace {
  constructor(line, gates, splits, stretch) {
    this.line = line;
    this.t = Array.from(splits, (ms) => (ms / 1000) * stretch);
    this.s = gates.map((g) => g.s);
    this.sec = this.t.at(-1);
    this.i = 0;
  }
  at(sec, out) {
    const { t, s, line } = this;
    const last = t.length - 1;
    out.on = sec >= 0 && sec <= this.sec;
    let i = this.i <= last - 1 && t[this.i] <= sec ? this.i : 0;
    while (i < last - 1 && t[i + 1] < sec) i++;
    this.i = i;
    // Distance over time, smooth in speed as well (Hermite with the slopes of the neighbours).
    const h = t[i + 1] - t[i];
    const slope = (k) => { const a = Math.max(0, k - 1); const b = Math.min(last, k + 1); return (s[b] - s[a]) / (t[b] - t[a]); };
    const u = Math.max(0, Math.min(1, (sec - t[i]) / h));
    const m0 = slope(i) * h;
    const m1 = slope(i + 1) * h;
    const u2 = u * u;
    const u3 = u2 * u;
    const at = s[i] * (2 * u3 - 3 * u2 + 1) + m0 * (u3 - 2 * u2 + u) + s[i + 1] * (3 * u2 - 2 * u3) + m1 * (u3 - u2);
    const v = (s[i + 1] - s[i]) / h;
    line.at(at, out);
    line.dir(at, d);
    line.bend(at, k);
    out.heading = Math.atan2(d.x, -d.z);
    out.climb = Math.asin(Math.max(-1, Math.min(1, d.y)));
    out.bank = Math.atan2((k.x * -d.z + k.z * d.x) * v * v, 9.81 * Math.max(0.05, Math.hypot(d.x, d.z)));
    out.s = at;
    return out;
  }
}
const d = {};
const k = {};

const CODE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    s += CODE[n >> 18] + CODE[(n >> 12) & 63] + (i + 1 < bytes.length ? CODE[(n >> 6) & 63] : '=') + (i + 2 < bytes.length ? CODE[n & 63] : '=');
  }
  return s;
}
export function fromBase64(text) {
  const clean = text.replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  for (let i = 0, o = 0; i < clean.length; i += 4) {
    const n = [0, 1, 2, 3].reduce((v, j) => (v << 6) | Math.max(0, CODE.indexOf(clean[i + j] ?? 'A')), 0);
    for (let j = 16; j >= 0 && o < out.length; j -= 8) out[o++] = (n >> j) & 255;
  }
  return out;
}
