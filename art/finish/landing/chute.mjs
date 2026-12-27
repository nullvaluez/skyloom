/**
 * The brake parachute: its cloth and lines are flown here once, in small steps, and written down as three films of their
 * nodes, which Chute.jsx plays in a vertex program: `open` (out of the tail until it stands), `fly` (a loop, played by the
 * way rolled) and `fall` (let go at a run: sinks, folds, lies). Frame: metres of a canopy 5.4 m across; x right, y up,
 * z back; origin where the line leaves the aircraft, for `fall` the runway under it.
 *
 *   node art/finish/landing/chute.mjs            writes public/finish/landing/chute/chute.bin
 *   node art/finish/landing/chute.mjs look DIR   and draws sheets of all three into DIR
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const GORES = 20, COLS = GORES * 2, ROWS = 13, LINK = 3, UNIT = 1600;
const D0 = 7.9, VENT = 0.36, LINES = 8.4, RISER = 4, BRIDLE = 2.4;
const HUNG = COLS * ROWS, K = HUNG + GORES * LINK, RISE = K + 1, CROWN = RISE + 3, BAG = CROWN + 1, PILOT = BAG + 1;
const NODES = PILOT + 1;
const H = 1 / 2400, RHO = 1.225;
const HEIGHT = 2.7; // m of the tail over the runway, for `fall`
const at = (c, r) => (((c % COLS) + COLS) % COLS) * ROWS + r;
const line = (i, j) => HUNG + i * LINK + j; // j 0 next to the skirt
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const theta = (c) => ((c + 0.5) / COLS) * 2 * Math.PI;
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const waves = Array.from({ length: 26 }, (_, i) => { const len = 0.9 * 1.22 ** (i % 13), a = rnd() * 6.283; return { k: 6.283 / len, x: Math.cos(a) / len * 3, y: Math.sin(a) / len * 3, p: rnd() * 6.283, a: 0.35 + 0.65 * Math.min(1, len / 5), up: i % 2 }; });

class Canopy {
  constructor() {
    this.p = new Float64Array(NODES * 3); this.v = new Float64Array(NODES * 3); this.was = new Float64Array(NODES * 3); this.f = new Float64Array(NODES * 3);
    this.w = new Float64Array(NODES); // one over the mass: cloth with the air it carries along
    this.heavy = new Float64Array(NODES).fill(0.3); // how much of that mass has weight
    this.t = 0; this.wind = 26; this.gust = 0.075; this.fill = 0; this.anchor = [0, 0, 0]; this.ground = null; this.links = []; this.gorge = 1;
    const area = (Math.PI * (D0 / 2) ** 2) / HUNG;
    this.s = Array.from({ length: ROWS }, (_, r) => VENT + ((D0 / 2 - VENT) * r) / (ROWS - 1));
    this.w.fill(1 / (0.55 * area), 0, HUNG); this.w.fill(1 / 0.05, HUNG, K); this.w[K] = 1 / 0.8;
    for (let i = RISE; i < CROWN; i++) this.w[i] = 1 / 0.5;
    this.w[CROWN] = 1 / 0.3; this.w[BAG] = 1 / 1.2; this.w[PILOT] = 1 / 0.9;
    const link = (a, b, rest) => this.links.push([a, b, rest]);
    for (let i = 0; i < 3; i++) link(i ? RISE + i - 1 : -1, RISE + i, RISER / 4);
    link(RISE + 2, K, RISER / 4);
    for (let i = 0; i < GORES; i++) for (let j = LINK; j >= 0; j--) link(j === LINK ? K : line(i, j), j ? line(i, j - 1) : at(i * 2, ROWS - 1), LINES / (LINK + 1));
    const step = (D0 / 2 - VENT) / (ROWS - 1);
    for (let r = ROWS - 1; r > 0; r--) for (let c = 0; c < COLS; c++) link(at(c, r), at(c, r - 1), step);
    for (let r = 0; r < ROWS; r++) {
      const full = (2 * Math.PI * this.s[r]) / COLS, tape = r === ROWS - 1 ? 0.93 : 1; // the hem is a little short: it gathers the mouth
      for (let c = 0; c < COLS; c++) link(at(c, r), at(c + 1, r), full * tape);
    }
    for (let c = 0; c < COLS; c++) for (let r = 1; r < ROWS; r++) { const q = Math.hypot(step, (2 * Math.PI * (this.s[r] + this.s[r - 1])) / 2 / COLS) * 1.02; link(at(c, r), at(c + 1, r - 1), q); link(at(c + 1, r), at(c, r - 1), q); }
    for (let c = 0; c < COLS; c++) link(at(c, 0), CROWN, VENT);
    link(CROWN, BAG, 0.7); link(BAG, PILOT, BRIDLE - 0.7);
    this.free = new Uint8Array(NODES).fill(1);
    // Along the packed length: riser, lines, cloth from the hem to the crown.
    this.reach = new Float64Array(NODES);
    for (let i = 0; i < 3; i++) this.reach[RISE + i] = ((i + 1) * RISER) / 4;
    this.reach[K] = RISER;
    for (let i = 0; i < GORES; i++) for (let j = 0; j < LINK; j++) this.reach[line(i, j)] = RISER + (LINES * (LINK - j)) / (LINK + 1);
    for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) this.reach[at(c, r)] = RISER + LINES + step * (ROWS - 1 - r);
    this.reach[CROWN] = RISER + LINES + D0 / 2; this.reach[BAG] = this.reach[CROWN] + 0.7; this.reach[PILOT] = this.reach[CROWN] + BRIDLE;
  }
  /** Eddies in the wake of the aircraft, carried along by the wind: share of it sideways and up. */
  eddy(x, y, z, out) {
    out[0] = out[1] = 0;
    for (const e of waves) out[e.up] += e.a * Math.sin(e.k * (z - this.blown) + e.x * x + e.y * y + e.p);
    out[0] *= this.gust * 0.55; out[1] *= this.gust * 0.55;
    return out;
  }
  blown = 0;
  count = 0;
  calm = 0.35; // 1/s everything loses by itself
  airs = new Float64Array(NODES * 2);
  /** The eddies change slowly: looked up once in a dozen steps. */
  look() {
    const { p, airs } = this, e = [0, 0];
    for (let i = 0; i < K; i++) { if (i < HUNG && i % ROWS === ROWS - 1) continue; this.eddy(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], e); airs[i * 2] = e[0]; airs[i * 2 + 1] = e[1]; }
  }
  step() {
    const { p, v, f, w, was, free, airs } = this, q = 0.5 * RHO * this.wind ** 2, e = [0, 0];
    this.blown += this.wind * H;
    if (this.count++ % 12 === 0) this.look();
    f.fill(0);
    const { fill } = this;
    for (let c = 0; c < COLS; c++) {
      const d = (c + 1) % COLS;
      for (let r = 0; r < ROWS - 1; r++) {
        const i = (c * ROWS + r) * 3, j = (d * ROWS + r) * 3, k = i + 3, l = j + 3;
        const ax = p[l] - p[i], ay = p[l + 1] - p[i + 1], az = p[l + 2] - p[i + 2], bx = p[j] - p[k], by = p[j + 1] - p[k + 1], bz = p[j + 2] - p[k + 2];
        let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; // twice the area, outward
        const n = Math.hypot(nx, ny, nz) + 1e-12, area = n / 2; nx /= n; ny /= n; nz /= n;
        e[0] = airs[(c * ROWS + r) * 2]; e[1] = airs[(c * ROWS + r) * 2 + 1];
        const ux = e[0] * this.wind - (v[i] + v[l]) / 2, uy = e[1] * this.wind - (v[i + 1] + v[l + 1]) / 2, uz = this.wind - (v[i + 2] + v[l + 2]) / 2;
        const s = (r + 0.5) / (ROWS - 1), un = ux * nx + uy * ny + uz * nz;
        const full = smooth(fill * 1.5, fill * 1.5 - 0.45, s) * this.gorge;
        const beat = 1 + 0.5 * s * s * (e[0] * Math.cos(theta(c)) + e[1] * Math.sin(theta(c))) / Math.max(0.01, this.gust) * 0.8;
        const press = q * (1.05 - 0.32 * s * s) * full * beat + 0.7 * RHO * un * Math.abs(un) * 0.5 + 0.5 * un;
        const g = (press * area) / 4, drag = (0.02 * q * area) / 4;
        for (const o of [i, j, k, l]) { f[o] += nx * g; f[o + 1] += ny * g; f[o + 2] += nz * g + drag; }
      }
    }
    const pull = 0.5 * RHO * Math.max(0, this.wind - v[PILOT * 3 + 2]) ** 2 * 0.42;
    f[PILOT * 3 + 2] += pull; f[PILOT * 3] += pull * 0.12 * Math.sin(this.blown * 0.9); f[PILOT * 3 + 1] += pull * 0.12 * Math.cos(this.blown * 0.73);
    for (let i = HUNG; i < K; i++) { f[i * 3] += airs[i * 2] * q * 0.02; f[i * 3 + 1] += airs[i * 2 + 1] * q * 0.02; }
    const slow = 1 - this.calm * H;
    for (let i = 0; i < NODES; i++) {
      if (!free[i]) continue;
      const o = i * 3;
      for (let a = 0; a < 3; a++) { v[o + a] = (v[o + a] + f[o + a] * w[i] * H) * slow; was[o + a] = p[o + a]; }
      v[o + 1] -= 9.81 * this.heavy[i] * H;
      for (let a = 0; a < 3; a++) p[o + a] += v[o + a] * H;
    }
    for (const [a, b, rest] of this.links) {
      const o = a * 3, m = b * 3, wa = a < 0 || !free[a] ? 0 : w[a], wb = free[b] ? w[b] : 0;
      if (wa + wb === 0 || (a < 0 && this.loose)) continue;
      const px = a < 0 ? this.anchor[0] : p[o], py = a < 0 ? this.anchor[1] : p[o + 1], pz = a < 0 ? this.anchor[2] : p[o + 2];
      const dx = p[m] - px, dy = p[m + 1] - py, dz = p[m + 2] - pz, len = Math.hypot(dx, dy, dz);
      if (len <= rest) continue; // cloth and lines only pull
      const g = (len - rest) / len / (wa + wb);
      if (wa) { p[o] += dx * g * wa; p[o + 1] += dy * g * wa; p[o + 2] += dz * g * wa; }
      p[m] -= dx * g * wb; p[m + 1] -= dy * g * wb; p[m + 2] -= dz * g * wb;
    }
    if (this.ground) for (let i = 0; i < NODES; i++) {
      const o = i * 3, floor = this.ground(i);
      if (p[o + 1] < floor) { p[o + 1] = floor; const hold = Math.min(1, 7 * H); was[o] += (p[o] - was[o]) * hold * 5; was[o + 2] += (p[o + 2] - was[o + 2]) * hold * 5; }
    }
    for (let i = 0; i < NODES; i++) { if (!free[i]) continue; const o = i * 3; for (let a = 0; a < 3; a++) v[o + a] = (p[o + a] - was[o + a]) / H; }
    this.t += H;
  }
  /** m^2 it holds against the wind. */
  mouth() {
    let sum = 0;
    for (let c = 0; c < COLS; c++) { let far = 0; for (let r = 0; r < ROWS; r++) { const o = at(c, r) * 3; far = Math.max(far, Math.hypot(this.p[o] - this.p[CROWN * 3], this.p[o + 1] - this.p[CROWN * 3 + 1])); } sum += (far * far * Math.PI) / COLS; }
    return sum;
  }
}

const films = { open: { hz: 60, frames: [] }, fly: { hz: 30, frames: [] }, fall: { hz: 30, frames: [] }, rest: { hz: 15, frames: [] } };
const keep = (name, c, shift = [0, 0, 0]) => { const p = new Float32Array(NODES * 3); for (let i = 0; i < NODES; i++) for (let a = 0; a < 3; a++) p[i * 3 + a] = c.p[i * 3 + a] + shift[a]; films[name].frames.push(p); };

/** The bag flies back on the pilot chute; what has left it hangs between the aircraft and the bag. */
function fly() {
  const c = new Canopy(), START = 0.1, TAUT = 0.55, B = (RISER + LINES) / (TAUT - START) ** 2, area = [];
  c.free.fill(0);
  let bag = 0;
  const run = 6.8, every = Math.round(1 / 60 / H);
  c.wind = 30; c.gust = 0.05; c.calm = 1.5;
  for (let n = 0; c.t < 1.75; n++) {
    if (n % every === 0 && films.open.frames.length < 103) { keep('open', c); area.push(c.mouth()); }
    const { t } = c;
    if (!c.free[PILOT]) {
      bag = t < START ? 0 : B * (t - START) ** 2;
      const pilot = Math.max(bag + Math.min(BRIDLE, 26 * t), 0.05);
      for (let i = 0; i < NODES; i++) {
        if (c.free[i]) continue;
        const o = i * 3, l = c.reach[i], z = i === PILOT ? Math.min(l, pilot) : Math.min(l, bag), out = l <= bag;
        const wob = 0.05 * Math.sin(9 * t + z * 0.7) * Math.min(1, z / 5);
        const thick = i < HUNG ? (Math.floor(i / ROWS) % 2 ? 0.1 : 0.05) : i < K ? 0.02 : 0, // pleated: lines inside, cloth outside
           a = i < HUNG ? theta(Math.floor(i / ROWS)) : i < K ? theta(Math.floor((i - HUNG) / LINK) * 2) : 0;
        c.p[o] = Math.cos(a) * thick * (out ? 1 : 0.6) + wob; c.p[o + 1] = Math.sin(a) * thick * (out ? 1 : 0.6) + 0.12 * Math.sin(5 * t) * Math.min(1, z / 6); c.p[o + 2] = z;
        if (out && i !== PILOT) c.free[i] = 1; // where it hangs taut, no step further: whatever is pulled back in one step flies off
      }
      if (c.free[BAG]) c.free[PILOT] = 1;
    }
    c.fill = t < 0.6 ? 0 : Math.min(1, ((t - 0.6) / 0.46) ** 1.25);
    c.step();
  }
  // Steady: a second to forget how it opened, then a loop whose end runs into its beginning.
  c.wind = 26; c.gust = 0.075; c.calm = 0.35; c.fill = 1;
  while (c.t < 3.2) c.step();
  const blend = 30, long = Math.round(run * 30), raw = [], skip = Math.round(1 / 30 / H);
  for (let n = 0; raw.length < long + blend; n++) { if (n % skip === 0) raw.push(Float32Array.from(c.p)); c.step(); }
  for (let i = 0; i < long; i++) {
    const u = i < blend ? smooth(0, 1, i / blend) : 1;
    films.fly.frames.push(raw[i].map((x, j) => (u < 1 ? raw[i + long][j] * (1 - u) + x * u : x)));
  }
  const steady = raw.reduce((s, _, i) => s + (i % 10 ? 0 : 1), 0), open = c.mouth();
  return { c, area: area.map((a) => a / open), steady, open };
}

/** The air in it leaves through the slots, and a breeze finds its way back in. */
function breathe(c, t) {
  c.wind = 0.6 + 1.9 * smooth(2, 5, t);
  c.gorge = (30 * Math.exp(-t / 0.45)) / (1 + c.wind ** 2) + 0.55 * smooth(2.5, 5, t);
  c.calm = 0.35 + 2.5 * smooth(2.5, 4.5, t);
}

/** Let go at a run. The film stands on the runway: the air stands, the cloth still runs. */
function fall(c) {
  const V = 7.5;
  for (const from = c.t; c.t < from + 3;) { c.wind = 26 + (V - 26) * smooth(0, 2.2, c.t - from); c.gust = 0.05; c.ground = (i) => -HEIGHT + 0.02 + (i < HUNG ? 0.05 * Math.max(0, Math.sin(theta(Math.floor(i / ROWS)))) : 0); c.step(); }
  // From the axes of the aircraft to those of the runway.
  for (let i = 0; i < NODES; i++) { c.p[i * 3 + 1] += HEIGHT; c.v[i * 3 + 2] -= V; }
  c.gust = 0.4; c.loose = true;
  const floor = c.ground; c.ground = (i) => floor(i) + HEIGHT;
  const skip = Math.round(1 / 30 / H), from = c.t;
  for (let n = 0; films.fall.frames.length < 160; n++) {
    const t = c.t - from;
    breathe(c, t);
    if (n % skip === 0) keep('fall', c);
    c.step();
  }
  // And lies there in a light breeze, for as long as somebody looks: a loop again.
  const long = 60, blend = 15, raw = [], every = Math.round(1 / 15 / H);
  for (let n = 0; raw.length < long + blend; n++) { breathe(c, 9); if (n % every === 0) raw.push(Float32Array.from(c.p)); c.step(); }
  for (let i = 0; i < long; i++) films.rest.frames.push(raw[i].map((x, j) => (i < blend ? raw[i + long][j] + (x - raw[i + long][j]) * smooth(0, 1, i / blend) : x)));
}

/** Nodes of all films as 16 bit, each frame as the change from the one before, low bytes and high bytes apart, packed. */
function pack(names) {
  const all = names.flatMap((n) => films[n].frames), count = all.length * NODES * 3, low = new Uint8Array(count), high = new Uint8Array(count);
  let was = new Int16Array(NODES * 3), o = 0;
  for (const f of all) { const now = Int16Array.from(f, (x) => Math.round(Math.max(-20.4, Math.min(20.4, x)) * UNIT)); for (let i = 0; i < now.length; i++, o++) { const d = now[i] - was[i], z = (d << 1) ^ (d >> 31); low[o] = z & 255; high[o] = (z >> 8) & 255; } was = now; }
  return gzipSync(Buffer.concat([low, high]), { level: 9 });
}

const t0 = performance.now(), { c, area, open } = fly();
fall(c);
const names = ['open', 'fly', 'fall', 'rest'], file = pack(names), dir = new URL('../../../public/finish/landing/chute/', import.meta.url);
mkdirSync(dir, { recursive: true });
writeFileSync(new URL('chute.bin', dir), file);
console.log(`${NODES} nodes; ${names.map((n) => `${n} ${films[n].frames.length} at ${films[n].hz}`).join(', ')}; ${(file.length / 1024).toFixed(0)} kB; ${(performance.now() - t0).toFixed(0)} ms; open ${open.toFixed(1)} m^2 = ${(2 * Math.sqrt(open / Math.PI)).toFixed(2)} m`);
console.log('share open, every .05 s from .5 s:', area.filter((_, i) => i >= 30 && i % 3 === 0).map((a) => a.toFixed(2)).join(' '));
if (process.argv[2] === 'look') (await import('./chute-look.mjs')).look(films, process.argv[3], { COLS, GORES, LINK, ROWS });
