import { strokesOf, advance, textUnits, TRACK } from '../../cockpit/font.js';
import { Sheet, Tile, box, chance, cloud, linear, mix, paint, step } from './brush.js';

/**
 * The paint of the one aircraft beside us, a centimetre a texel, made for it while it comes near: its own doors, its
 * own passengers, its own dirt. `job` says what it is (near/job.js); the measures are metres in the frame of the family
 * table, stations count from the nose. Which way round: v runs from the keel up the right side over the crown and down the left.
 */
const TAU = 2 * Math.PI;
const GREY = linear(0.1, 0.098, 0.093), SOOT = linear(0.05, 0.044, 0.038), RUST = linear(0.16, 0.115, 0.07), OIL = linear(0.07, 0.055, 0.045), ALU = linear(0.57, 0.58, 0.6), PALE = linear(0.4, 0.4, 0.39), RED = linear(0.36, 0.035, 0.03), PANE = linear(0.012, 0.014, 0.018), SHADE = linear(0.31, 0.295, 0.26), TITAN = linear(0.2, 0.185, 0.17);
const JOINT = { wide: 0.006, ink: 0.5, deep: 0.4 }, LAP = { wide: 0.005, ink: 0.42, lap: 1.1 }, GAP = { wide: 0.011, ink: 0.7, deep: 1.6 }, HATCH = { wide: 0.005, ink: 0.5, deep: 0.4 };
const table = (xs, ys) => (x) => { let i = 1; while (i < xs.length - 1 && xs[i] < x) i++; const k = Math.min(1, Math.max(0, (x - xs[i - 1]) / (xs[i] - xs[i - 1]))); return mix(ys[i - 1], ys[i], k); };

/**
 * The sheet with everything on it that has no colour of its own to choose: near/flown.js goes on from here, in greys. half: only the
 * hull (0, the upper half of the sheet) or only the rest (1); two workers then paint side by side, so each half of a flown one has its own dice.
 */
export function coatSheet(job, half) {
  const sheet = new Sheet(), rand = chance(job.seed * 7919 + 17), wear = 0.65 + 0.5 * rand(), dice = job.design ? chance(job.seed * 7919 + 71) : rand, c = Object.fromEntries(Object.entries(job.colors).map(([k, v]) => [k, job.design ? v : paint(v)]));
  const tiles = half === 1 ? [] : [hull(sheet, job, c, rand, wear)];
  if (half !== 0) tiles.push(...wings(sheet, job, c, dice, wear), ...fins(sheet, job, c, dice, wear), nacelle(sheet, job, c, dice, wear), belly(sheet, job, c, dice, wear), ...small(sheet, job, c, dice, wear));
  for (const t of tiles) t.close();
  return { sheet, tiles };
}
export function paintCoat(job) { const { sheet, tiles } = coatSheet(job); return sheet.bake(tiles); }

// ------------------------------------------------------------------------------------------------ the hull
export function frameOf({ body, length, plug, add }) {
  const [half, top, bot, mid] = ['half', 'top', 'bot', 'mid'].map((k) => table(body.s, body[k])), whole = length + add[0] + add[1];
  const there = (b) => b + (b > plug[0] ? add[0] : 0) + (b > plug[1] ? add[1] : 0); // where a station of the family's mesh is on this one
  const back = (s) => (s <= plug[0] + Math.max(0, add[0]) ? Math.min(s, plug[0]) : s <= plug[1] + add[0] + Math.max(0, add[1]) ? Math.min(s - add[0], plug[1]) : s - add[0] - add[1]);
  const girth = (s) => { const b = back(s), a = half(b), h = (top(b) - bot(b)) / 2; return Math.PI * (3 * (a + h) - Math.sqrt((3 * a + h) * (a + 3 * h))); };
  /** v of a height on a side (1 right, -1 left) */
  const vOf = (s, y, side) => { const b = back(s), m = mid(b), t = Math.min(1, Math.max(-1, (y - m) / (y > m ? top(b) - m : m - bot(b)))), a = Math.acos(-t) / TAU; return side > 0 ? a : 1 - a; };
  return { half, top, bot, mid, whole, there, back, girth, vOf };
}

/** The colours of an airline that does not exist, as far away (traffic-surface.js, SCHEME): how much of the fin's colour and of the ribbon. */
function scheme(job, whole, hh, t) {
  const inside = (d) => Math.min(1, Math.max(0, 0.5 - d * 90)), { style, win } = job, nose = job.nose * 0.62;
  if (style < 0) return null;
  if (style < 3) return (s, y) => { const d = s - whole * 0.8 - (hh - y) * (style === 1 ? -0.55 : 0.9); t[0] = inside(-d); t[1] = inside(Math.abs(d + 0.75) - 0.26); };
  if (style < 5) return (s, y) => { const line = -0.42 + 1.55 * step(0.5, 1.02, s / whole) ** 1.4 + (style === 4 ? 0.35 * step(0.16, 0, s / whole) : 0), d = y - line * hh; t[0] = inside(d); t[1] = inside(Math.abs(d - 0.2) - 0.065); };
  if (style === 5) return (s, y) => { const u = s / whole, w = 0.3 + 0.55 * step(0.45, 0.95, u); t[0] = s > nose ? inside(Math.abs(y - win.y - 0.25 * step(0.5, 1, u)) - w) : 0; t[1] = s > nose ? inside(Math.abs(y - win.y + w + 0.16) - 0.05) : 0; };
  if (style === 6) return (s, y) => { const d = s - whole * 0.66 - (hh - y) * 0.8; t[0] = inside(Math.abs(d) - 0.85); t[1] = inside(Math.abs(d + 1.75) - 0.35); };
  return null;
}

function hull(sheet, job, c, rand, wear) {
  const F = frameOf(job), { whole, there, vOf } = F, { win } = job, hh = job.high / 2, T = new Tile(sheet, 'hull', 0, whole, F.girth), n = job.nose;
  // Where the skins meet: rings at the frames, laps along the stringers.
  const rings = [0.25, 0.56, 0.93].map((k) => k * n), tail = job.length - job.tail; for (let b = n * 0.93; (b += job.win.pitch * (5 + Math.floor(rand() * 3))) < job.length - 2.2;) rings.push(b);
  const joints = [...new Set([...rings.map(there), job.plug[0], job.plug[0] + add0(job), there(job.plug[1] + 0.01)].filter((s) => s > 0 && s < whole - 1.4))].sort((a, b) => a - b);
  const laps = [0.088, 0.16, null, null, 0.365, 0.445], belt = [win.y - 0.52, win.y + 0.50];
  const vs = laps.map((v, i) => (s, side) => (i === 2 || i === 3 ? vOf(s, belt[i - 2], side) : side > 0 ? v : 1 - v));

  // The coat itself.
  const mixOf = [0, 0], livery = scheme(job, whole, hh, mixOf), columns = Array.from({ length: T.w }, (_, i) => { const s = T.x(i), b = F.back(s), m = F.mid(b); let plate = 0; while (plate < joints.length && joints[plate] < s) plate++; return { s, b, a: F.half(b), up: F.top(b) - m, down: m - F.bot(b), m, plate, frame: Math.cos((s / win.pitch) * TAU) * 0.5 + 0.5, along: s / whole, tube: step(n * 0.5, n, b) * step(job.length - 3, tail + 2, b), belt: [vOf(s, belt[0], 1), vOf(s, belt[1], 1)] }; });
  const tone = Array.from({ length: joints.length + 1 }, () => Array.from({ length: 16 }, () => rand() - 0.5)), line = job.line == null ? null : job.line * hh, grey = 0.57 * hh, pale = (c.body[0] + c.body[1] + c.body[2]) / 3 > 165;
  for (let j = 0; j < T.h; j++) {
    const v = T.v(j), co = -Math.cos(v * TAU), side = v < 0.5 ? 1 : -1, w = side > 0 ? v : 1 - v, stringer = Math.cos(v * TAU * 64) * 0.5 + 0.5, crown = step(0.55, 1, co), keel = step(-0.35, -1, co), row = T.at(0, j);
    for (let i = 0; i < T.w; i++) {
      const q = columns[i], y = q.m + (co > 0 ? q.up : q.down) * co, t = row + i, k = t * 4, { s } = q;
      let r = c.body[0], g = c.body[1], b = c.body[2];
      const lay = (to, m) => { if (m > 0) { r += (to[0] - r) * m; g += (to[1] - g) * m; b += (to[2] - b) * m; } }, inside = (d) => Math.min(1, Math.max(0, 0.5 - d * 90));
      if (line != null) lay(c.belly, inside(y - line));
      lay(c.radome, inside(q.b - 0.25 * n));
      if (livery) { livery(s, y); lay(c.fin, mixOf[0]); lay(c.accent, mixOf[1]); }
      if (job.cheat && q.b > 0.6 * n && q.b < win.to + 2) lay(c.accent, inside(Math.abs(y - win.y + win.h / 2 + 0.09) - 0.05));
      if (pale) { const under = inside(y + grey) * 0.92; r *= 1 - 0.21 * under; g *= 1 - 0.19 * under; b *= 1 - 0.16 * under; }
      // Every plate has had a life of its own.
      const plate = (w < 0.088 ? 0 : w < 0.16 ? 1 : w < q.belt[0] ? 2 : w < q.belt[1] ? 3 : w < 0.365 ? 4 : w < 0.445 ? 5 : 6) + (side > 0 ? 8 : 0), age = tone[q.plate][plate];
      const cloudy = cloud(s * 5 + 40, v * 230) - 0.5, fine = cloud(s * 22, v * 900) - 0.5;
      const k0 = 1 + age * 0.055 + cloudy * 0.085 * wear + fine * 0.04, warm = 1 + (0.004 * crown + 0.014 * keel) * wear;
      sheet.col[k] = r * k0 * warm; sheet.col[k + 1] = g * k0; sheet.col[k + 2] = b * k0 * (2 - warm); sheet.col[k + 3] = 255;
      // Washed gloss: a low sun and the horizon run along it as we slide past; dull on top, where dust lies, and on the oily keel.
      sheet.gloss[t] = 255 * (0.115 + 0.05 * age + 0.17 * crown * wear + 0.2 * keel * wear + 0.05 * cloudy);
      // Cabin pressure pushes the skin out between frames and stringers; the plates with the windows are too thick for that.
      const bulge = plate % 8 === 3 ? 0.15 : 0.5 + age;
      sheet.high[t] = q.tube * bulge * 0.55 * (1 - q.frame * q.frame) * (1 - stringer * stringer) + (cloud(s * 9, v * 130 + 77) - 0.5) * 2.4 + (cloud(s * 3.1 + 11, v * 52) - 0.5) * 5;
    }
  }

  // Joints: never one line through the whole ship, the laps of two sections stand a hand's breadth apart.
  const edges = [0.6, ...joints, whole - 1.2];
  for (let i = 1; i < edges.length; i++) for (const side of [1, -1]) vs.forEach((at, l) => { if ((l < 2 && i > edges.length - 3) || ((l === 2 || l === 3) && edges[i] < 0.95 * n)) return; const off = (((i * 7 + l * 3) % 5) - 2) * 0.0016; T.seam(edges[i - 1], edges[i], (s) => at(s, side) + off, { ...LAP, ink: 0.26 + 0.3 * rand() }); });
  for (const s of joints) { T.rib(s, 0, 1, { ...JOINT, ink: 0.36 + 0.24 * rand() }); T.rib(s, 0, 1, { wide: 0.06, ink: 0.03 }); }
  T.rib(there(0.25 * n), 0, 1, { wide: 0.009, ink: 0.6, deep: 0.8 });
  for (let i = 0; i < 6; i++) T.seam(0.16, 0.22 * n, (i + 0.5) / 6, { wide: 0.012, ink: 0.55, color: ALU, lap: 0.5 });

  // What the crew of the ground opens.
  const hatch = (b, y, side, a, h, r = 0.03, o = HATCH) => { const s = there(b), v = vOf(s, y, side); T.frame(s, v, a / 2, h / 2, r, o); T.round(s, v, a / 2, h / 2, (t, dx, dy) => { if (box(dx, dy, a / 2, h / 2, r) < 0) sheet.dark(t, 0.975); }); };
  const nose = job.gear, keel = (b, dy, a, h) => { const s = there(b), v = dy / F.girth(s); T.frame(s, ((v % 1) + 1) % 1, a / 2, h / 2, 0.05, GAP); };
  keel(nose - 0.95, 0.19, 2.2, 0.36); keel(nose - 0.95, -0.19, 2.2, 0.36); keel(nose + 0.42, 0, 0.5, 0.62);
  for (const [b, y, side, a, h] of [[0.52 * n, -0.62 * hh, 1, 0.55, 0.42], [0.60 * n, -0.80 * hh, -1, 0.5, 0.5], [0.92 * n, -0.70 * hh, -1, 0.62, 0.46], [n + 1.5, -0.55 * hh, -1, 0.4, 0.3], [n + 0.4, -0.5 * hh, 1, 0.3, 0.24], [tail + 1.4, -0.45 * hh, -1, 0.42, 0.34], [tail + 2.6, -0.1 * hh, 1, 0.3, 0.4], [tail + 3.8, 0.02 * hh, -1, 0.5, 0.36], [job.length - 3.2, 0.42 * hh, 1, 0.9, 0.34], [job.length - 3.2, 0.42 * hh, -1, 0.9, 0.34], [tail - 1.2, -0.5 * hh, -1, 0.26, 0.26]]) hatch(b, y, side, a, h, 0.04);
  for (const [b, w, h, y] of job.cargo) { // on the right side only
    const s = there(b), v = vOf(s, y, 1); T.frame(s, v, w / 2, h / 2, 0.1, GAP); T.frame(s, v, w / 2 - 0.05, h / 2 - 0.05, 0.07, { wide: 0.004, ink: 0.14 });
    T.round(s - 0.1 * w, v - (h / 2 - 0.14) / F.girth(s), 0.17, 0.05, (t, dx, dy) => { if (box(dx, dy, 0.15, 0.035, 0.03) < 0) { sheet.dark(t, 0.45); sheet.high[t] -= 6; } });
    for (let i = 0; i < 9; i++) T.streak(s + (rand() - 0.5) * w, v - (h / 2 + 0.01) / F.girth(s), -(0.25 + rand() * 0.6), 0.02, 0.05, 0.16 * wear * rand(), GREY, i, true);
  }
  // The plates of the static ports and the feet of the probes, bare round their holes, red lines round them.
  for (const side of [1, -1]) {
    for (const [b, y, r] of [[0.66 * n, -0.36 * hh, 0.085], [0.70 * n, -0.36 * hh, 0.085], [0.40 * n, -0.16 * hh, 0.06], [0.44 * n, -0.30 * hh, 0.06], [0.60 * n, -0.12 * hh, 0.08]]) { const s = there(b), v = vOf(s, y, side); T.round(s, v, 0.16, 0.16, (t, dx, dy, k) => { const d = Math.hypot(dx, dy) - r; sheet.put(t, ALU, Math.min(1, Math.max(0, 0.5 - d * k)) * 0.8, 0.32, 0.75); sheet.line(t, d - 0.012, k, { wide: 0.008, ink: 0.4, color: RED }); }); T.streak(s + r, v, 0.7 + rand(), 0.03, 0.07, 0.2, GREY, b); }
  }

  // Doors, and the band round them that a fireman looks for.
  job.doors.forEach(([b, w, exit, sill, h], n0) => {
    for (const side of [1, -1]) {
      const s = there(b), up = side, g = F.girth(s), v = vOf(s, sill + h / 2, side), at = (dy) => v + (up * dy) / g;
      T.round(s, v, w / 2 + 0.2, h / 2 + 0.2, (t, dx, dy, k) => {
        const d = box(dx, dy, w / 2, h / 2, exit ? 0.1 : 0.15);
        sheet.put(t, GREY, 0.62 * Math.min(1, Math.max(0, (0.025 - Math.abs(d - 0.07)) * k + 0.5)), 0.3);
        if (d < 0) sheet.high[t] += Math.min(1, -d / 0.02) * 1.2;
        sheet.line(t, d, k, { ...GAP, wide: 0.014 }); sheet.line(t, d - 0.012, k, { wide: 0.006, ink: 0.35, color: PALE });
      });
      const lever = (dx, dy, a, h_) => T.round(s + dx, at(dy), a + 0.03, h_ + 0.03, (t, x, y_, k) => { const d = box(x, y_, a, h_, 0.02); sheet.dark(t, 1 - 0.68 * Math.min(1, Math.max(0, 0.5 - d * k))); if (d < 0) sheet.high[t] -= 5; if (Math.abs(y_) < 0.012 && Math.abs(x) < a * 0.8) sheet.put(t, ALU, 0.7, 0.3, 0.7); });
      if (exit) lever(0, h / 2 - 0.09, 0.09, 0.03);
      else {
        lever(w / 2 - 0.2, -0.08, 0.12, 0.05); T.frame(s, at(h / 2 - 0.16), 0.13, 0.045, 0.02, HATCH);
        for (const dy of [-0.32 * h, 0.3 * h]) T.round(s - w / 2 - 0.03, at(dy), 0.06, 0.09, (t, dx, dy_, k) => sheet.put(t, PALE, 0.55 * Math.min(1, Math.max(0, 0.5 - box(dx, dy_, 0.035, 0.07, 0.02) * k)), 0.3, 0.4));
        T.round(s, at(-h / 2 - 0.06), w / 2 + 0.03, 0.05, (t, dx, dy, k) => sheet.put(t, ALU, 0.8 * Math.min(1, Math.max(0, 0.5 - box(dx, dy, w / 2, 0.03, 0.01) * k)), 0.36, 0.8)); // the sill
        // The bridge has rubbed there every day, and the rain has run off the sill.
        const rub = (side < 0 && n0 === 0 ? 0.34 : 0.10) * wear;
        T.round(s, at(-h / 2 - 0.1), 1.3, 0.5, (t, dx, dy) => { const d = dy * up, q = Math.exp(-(dx * dx) / 0.55) * step(0.5, 0.02, Math.abs(d + 0.05)) * step(0.35, 0.8, cloud(dx * 40 + 9, d * 60 + n0 * 31)); if (q > 0.01) sheet.dirt(t, rub * q, GREY); });
      }
      for (let i = 0; i < 6; i++) T.streak(s + (rand() - 0.5) * w, at(-h / 2 - 0.02), -up * (0.3 + rand() * 0.8), 0.015, 0.05, 0.2 * wear * rand(), GREY, i + n0 * 7, true);
    }
  });

  cabin(T, sheet, job, F, rand, wear);
  if (!job.design) marks(T, sheet, job, F, c);

  // Dirt: what drips from the ship runs aft along its keel, what falls on it runs down its sides.
  for (let i = 0; i < 150; i++) { const s = 2 + rand() * (whole - 6), v = ((0.5 + (rand() - 0.5) * 0.34) + 0.5) % 1; T.streak(s, v, 1 + rand() * 4.5, 0.012 + rand() * 0.02, 0.03 + rand() * 0.08, 0.3 * rand() * wear, rand() < 0.2 ? RUST : rand() < 0.4 ? OIL : GREY, i); }
  for (const [b, dy, k] of [[0.36 * job.length, 0.2, 0.5], [0.60 * job.length, 0.3, 0.75], [0.62 * job.length, -0.25, 0.6], [0.74 * job.length, -0.3, 0.6]]) for (let i = 0; i < 5; i++) { const s = there(b) + i * 0.05, v = ((dy + (rand() - 0.5) * 0.06) / F.girth(s) + 1) % 1; T.streak(s, v, 3 + rand() * 4, 0.03, 0.10, k * 0.6 * wear, i % 2 ? RUST : OIL, i); }
  for (let i = 0; i < 260; i++) { const s = 2.4 + rand() * (whole - 7), side = rand() < 0.5 ? 1 : -1, w = 0.445 - rand() * 0.12; T.streak(s, side > 0 ? w : 1 - w, -side * (0.4 + rand() * 1.5), 0.008, 0.02 + rand() * 0.04, 0.11 * rand() * wear, GREY, i, true); }
  for (const s of joints) for (let i = 0; i < 16; i++) T.streak(s, rand(), 0.15 + rand() * 0.9, 0.01, 0.02 + rand() * 0.03, 0.10 * rand() * wear, GREY, i);
  for (const [k, a] of [[0.215, 0.1], [0.40, 0.1], [0.69, 0.1], [job.dome ?? 0.56, 0.55]]) { const s = there(k * job.length); for (let i = 0; i < 6; i++) T.streak(s + 0.1, 0.5 + ((rand() - 0.5) * a) / F.girth(s), 0.8 + rand() * 2.2, 0.02, 0.05, 0.16 * wear, GREY, i); }
  // The hole of the auxiliary engine: bare metal, then soot.
  T.rib(whole - 1.15, 0, 1, GAP);
  T.round(whole - 0.35, 0.5, 0.85, 9, (t, dx) => { const s = whole - 0.35 + dx; sheet.put(t, TITAN, 0.85 * step(whole - 0.62, whole - 0.55, s), 0.4, 0.75); });
  for (let i = 0; i < 40; i++) T.streak(whole - 0.1, rand(), -(0.4 + rand() * 1.6), 0.03, 0.10, 0.5 * rand(), SOOT, i);
  return T;
}
const add0 = (job) => job.add[0] + 1e-4;

/** The windows: a rim, the pane, and behind it a shade somebody has pulled down, or somebody. The picture by night lies in the gloss of the pane (near/material.js). */
function cabin(T, sheet, job, F, rand, wear) {
  const { win } = job, { there, vOf, girth } = F, row = (from, to, y) => {
    for (let s = from + win.pitch / 2; s < to; s += win.pitch) if (!job.doors.some(([b, w]) => Math.abs(there(b) - s) < w / 2 + win.pitch * 0.45 + win.w * 0.1)) for (const side of [1, -1]) window_(s, y, side, win.w, win.h, 0.55);
  };
  const window_ = (s, y, side, w, h, round) => {
    const v = vOf(s, y, side), r = Math.min(w, h) * 0.5 * (win.oval ? 0.95 : round), a = rand(), down = a < 0.36 ? 0 : a > 0.86 ? 1 : 0.12 + rand() * 0.75, lit = rand() > 0.22 ? 0.62 + 0.38 * rand() : 0.04 * rand(), head = rand() < 0.5 ? (rand() - 0.5) * 0.09 : null, tall = 0.05 + rand() * 0.05, tint = 0.9 + 0.2 * rand();
    T.round(s, v, w / 2 + 0.07, h / 2 + 0.07, (t, dx, dy_, k) => {
      const dy = dy_ * side, d = box(dx, dy, w / 2, h / 2, r), rim = Math.min(1, Math.max(0, (0.022 - d) * k + 0.5)), pane = Math.min(1, Math.max(0, 0.5 - d * k));
      if (rim <= 0) return;
      sheet.dark(t, 1 - rim * (0.20 + 0.16 * step(-h / 2, h / 2, dy))); sheet.high[t] -= 3 * step(0.03, 0, d);
      if (pane <= 0) return;
      const up = dy / h + 0.5, line = 1 - down, shut = Math.min(1, Math.max(0, (up - line) * h * k + 0.5)) * (down > 0), lip = step(0.03, 0.012, Math.abs(up - line)) * (down > 0 && down < 1), deep = step(0.03, 0, -d);
      const day = PANE.map((p, i) => mix(p + 26 * step(0.3, 0, up) * (1 - deep), SHADE[i] * (0.62 + 0.38 * step(1.1, 0.4, up)) * tint, shut * (1 - 0.5 * deep)) * (1 - 0.35 * lip));
      let glow = lit * (0.55 + 0.45 * up) * (1 - 0.35 * deep); if (head != null) glow *= 1 - 0.86 * step(0.012, -0.012, Math.hypot(dx - head, (dy + h / 2 - tall - 0.02) * 0.8) - 0.078);
      const i = t * 4; sheet.tint(t, day, pane); sheet.col[i + 3] = 255 * (1 - pane); sheet.metal[t] *= 1 - pane;
      sheet.gloss[t] = mix(sheet.gloss[t], 255 * mix(glow, 0.32 * lit, shut), pane); sheet.high[t] = mix(sheet.high[t], 0, pane);
    });
    for (let i = 0; i < 2; i++) T.streak(s + (rand() - 0.5) * w, v - (side * (h / 2 + 0.03)) / girth(s), -side * (0.15 + rand() * 0.5), 0.01, 0.025, 0.13 * wear * rand(), GREY, i + s, true);
  };
  if (job.freighter) return;
  row(win.from, there(win.to), win.y);
  if (win.row2) row(win.row2.from, there(win.row2.to), win.row2.y);
  for (const [b, , exit] of job.doors) for (const side of [1, -1]) window_(there(b), win.y, side, exit ? win.w : 0.17, exit ? win.h : 0.24, exit ? 0.55 : 0.9);
}

/** Strokes of the cockpit's own lettering, `cap` metres high; on the right side they run toward the nose. fn(texel, share) puts the ink. */
export function letters(T, text, x, v, cap, bold, side, up, fn) {
  const u = cap / 6, wide = textUnits(text) * u; let from = -textUnits(text) / 2;
  for (const ch of text) {
    const lines = strokesOf(ch) ?? [], mid = (from + advance(ch) / 2) * u; from += advance(ch) + TRACK;
    T.round(x - side * mid, v, 4.4 * u, 4.6 * u, (t, dx, dy_, k) => {
      const px = (-side * dx) / u + advance(ch) / 2, py = (dy_ * up) / u + 3; let best = 1e9;
      for (const l of lines) for (let i = 1; i < l.length; i++) { const [ax, ay] = l[i - 1], bx = l[i][0] - ax, by = l[i][1] - ay, q = bx * bx + by * by, w = q ? Math.min(1, Math.max(0, ((px - ax) * bx + (py - ay) * by) / q)) : 0; best = Math.min(best, (px - ax - w * bx) ** 2 + (py - ay - w * by) ** 2); }
      const share = Math.min(1, Math.max(0, (bold / 2 - Math.sqrt(best) * u) * k + 0.5)); if (share > 0) fn(t, share);
    });
  }
  return wide;
}

/** A picture (the airline's title, its fin) laid over a tile. at(dx, dy) -> its own x and y, 0..1 from the upper left. */
export function lay(T, sheet, pic, x, v, a, b, at) {
  T.round(x, v, a, b, (t, dx, dy) => {
    const [u, w] = at(dx, dy); if (u < 0 || u >= 1 || w < 0 || w >= 1) return;
    const px = u * pic.w - 0.5, py = w * pic.h - 0.5, i = Math.max(0, Math.floor(px)), j = Math.max(0, Math.floor(py)), fx = px - i, fy = py - j; let r = 0, g = 0, bl = 0, al = 0;
    for (const [p, q, k] of [[i, j, (1 - fx) * (1 - fy)], [i + 1, j, fx * (1 - fy)], [i, j + 1, (1 - fx) * fy], [i + 1, j + 1, fx * fy]]) { if (p >= pic.w || q >= pic.h) continue; const o = (q * pic.w + p) * 4, z = pic.data[o + 3] * k; r += pic.data[o] * z; g += pic.data[o + 1] * z; bl += pic.data[o + 2] * z; al += z; }
    if (al > 1) sheet.put(t, paint([r / al, g / al, bl / al]), Math.min(1, al / 255), 0.12);
  });
}

function marks(T, sheet, job, F, c) {
  const { win } = job, { there, vOf, girth } = F, ink = (color) => (t, k) => sheet.put(t, color, k, 0.24), above = win.y + win.h / 2;
  for (const side of [1, -1]) {
    const s = there(job.length - job.tail - 1.9), v = vOf(s, above + 0.36, side);
    letters(T, job.reg, s, v, 0.34, 0.062, side, side, ink(job.dark ? linear(0.62, 0.62, 0.62) : linear(0.045, 0.05, 0.06)));
    if (job.title) {
      const [s0, s1] = job.titleAt.map(there), scale = Math.min((s1 - s0) / job.title.w, job.titleHigh / job.title.h), a = (scale * job.title.w) / 2, b = (scale * job.title.h) / 2, at = s0 + a;
      lay(T, sheet, job.title, at, vOf(at, above + 0.2 + b * 0.94, side), a, b, (dx, dy) => [0.5 - (side * dx) / (2 * a), 0.5 - (side * dy) / (2 * b)]);
    }
  }
}

// ------------------------------------------------------------------------------------------------ wings and tail
function wings(sheet, job, c, rand, wear) {
  const { wing: W, semi } = job, chord = table(W.map((r) => r[0]), W.map((r) => r[2])), kink = W[1][0], x0 = 0.8 * W[0][0], out = (w) => kink + (semi - kink) * w, metal = linear(0.56, 0.57, 0.59), body = c.wing;
  return ['wing-up', 'wing-low'].map((name) => {
    const T = new Tile(sheet, name, x0, semi, chord), top = name === 'wing-up', tone = Array.from({ length: 400 }, () => rand() - 0.5), slats = [0.3 * kink, out(0.015), out(0.25), out(0.49), out(0.72), out(0.95)];
    T.every((t, x, v) => {
      const ch = chord(x), bay = Math.floor((x + 0.42 * v * ch) / 0.68), part = v < 0.13 ? 0 : v < 0.24 ? 1 : v < 0.40 ? 2 : v < 0.6 ? 3 : v < 0.73 ? 4 : 5, age = tone[(bay * 7 + part * 31 + (top ? 0 : 200)) % 400];
      const n1 = cloud(x * 6, v * ch * 9) - 0.5, n2 = cloud(x * 46, v * ch * 5) - 0.5, k = (1 + age * 0.05 + n1 * 0.07 * wear + n2 * 0.05) * (v > 0.17 && v < 0.6 ? (top ? 0.80 : 0.94) : 1);
      sheet.lay(t, [body[0] * k, body[1] * k, body[2] * k * 1.005], 0.36 + 0.1 * age + 0.1 * n1);
      const bare = step(0.088, 0.080, v); if (bare > 0) sheet.put(t, metal.map((m) => m * (1 + n1 * 0.10 + n2 * 0.05)), bare, 0.24 + 0.16 * (n1 + 0.5) * wear, 0.92);
      sheet.high[t] = (v > 0.15 && v < 0.6 ? 0.5 * (0.5 + age) * (Math.cos(((x + 0.42 * v * ch) / 0.68) * TAU) * 0.5 + 0.5) : 0) + n1 * 2.2;
    });
    const at = (x) => (v) => x - 0.42 * (v - 0.14) * chord(x) * (x > kink * 0.8 ? 1 : 0.3);
    for (let i = 1; i < slats.length; i++) T.seam(slats[i - 1], slats[i], top ? 0.13 : 0.045, { ...GAP, wide: top ? 0.008 : 0.006, ink: 0.55 });
    for (const s of slats) T.rib(s, 0, 0.13, { ...GAP, ink: 0.6 });
    for (let x = 0.5 * kink; x < semi - 0.6; x += 2.05) T.rib(at(x), 0.14, 0.6, { ...JOINT, ink: 0.28 });
    for (const v of [0.165, 0.33, 0.47, 0.6]) T.seam(x0, semi, v, { ...(v === 0.33 || v === 0.47 ? LAP : JOINT), ink: 0.3 });
    // Flaps, aileron, and above them the panels that rise to brake.
    T.seam(0.2 * kink, out(0.6), 0.73, { ...GAP, wide: 0.014 }); T.seam(out(0.655), out(0.93), 0.745, { ...GAP, wide: 0.009 });
    for (const x of [0.97 * kink, out(0.02), out(0.6), out(0.655), out(0.93)]) T.rib(x, 0.73, 1, GAP);
    if (top) {
      const lids = [[0.5 * kink, 0.93 * kink], ...[0, 1, 2, 3].map((i) => [out(0.05 + 0.1275 * i), out(0.05 + 0.1275 * (i + 1))])];
      for (const [a, b] of lids) { T.seam(a, b, 0.6, { ...GAP, wide: 0.009 }); T.seam(a, b, 0.712, { ...GAP, wide: 0.012 }); T.rib(a, 0.6, 0.712, GAP); T.rib(b, 0.6, 0.712, GAP); const k = 0.96 + 0.08 * rand(); T.round((a + b) / 2, 0.656, (b - a) / 2, 0.06 * chord((a + b) / 2), (t) => sheet.dark(t, k)); for (let i = 0; i < 9; i++) T.streak(a + rand() * (b - a), 0.715, 0.5 + rand() * 1.1, 0.02, 0.05, 0.3 * wear * rand(), rand() < 0.4 ? OIL : GREY, i, true); }
      // Where one may walk, and the way out over the wing.
      const edge = { wide: 0.03, ink: 0.55, color: linear(0.06, 0.06, 0.06) }; T.seam(x0, 0.86 * kink, 0.15, edge); T.seam(x0, 0.86 * kink, 0.585, edge); T.rib(0.86 * kink, 0.15, 0.585, edge);
      T.round(W[0][0] + 0.95, 0.5, 0.55, 0.5 * chord(2), (t, dx, dy) => { if (dy > -0.32 * chord(2)) sheet.put(t, linear(0.17, 0.175, 0.18), 0.5 + 0.2 * (cloud(dx * 300, dy * 300) - 0.5), 0.75); });
      T.frame(out(0.42), 0.3, 0.09, 0.09, 0.09, HATCH);
    } else {
      for (let x = 0.62 * kink; x < out(0.93); x += 0.74) for (const v of [0.29, 0.44]) { T.frame(x, v + 0.02 * (x > kink), 0.24, 0.14, 0.13, { ...HATCH, wide: 0.007, ink: 0.42 }); T.frame(x, v + 0.02 * (x > kink), 0.28, 0.18, 0.17, { wide: 0.004, ink: 0.12 }); }
      for (let i = 0; i < 14; i++) T.streak(job.engine.x + (rand() - 0.5) * 1.1, 0.42 + rand() * 0.2, 1 + rand() * 1.6, 0.05, 0.12, 0.45 * wear * rand(), SOOT, i, true); // behind the engine
      if (!job.design && !/^N\d/.test(job.reg)) for (const side of [1]) letters(T, job.reg.replace('-', ''), out(0.24), 0.42, 0.9, 0.15, side, -1, (t, k) => sheet.put(t, linear(0.05, 0.055, 0.065), k * 0.9, 0.35));
    }
    for (const s of slats) for (let i = 0; i < 3; i++) T.streak(s + (rand() - 0.5) * 0.3, top ? 0.13 : 0.05, 0.3 + rand() * 0.9, 0.012, 0.03, 0.34 * wear * rand(), OIL, i, true);
    for (let i = 0; i < 230; i++) { const x = x0 + rand() * (semi - x0), v = rand() < 0.5 ? 0.6 : 0.73 + rand() * 0.02; T.streak(x, rand() < 0.4 ? 0.14 + rand() * 0.4 : v, 0.25 + rand() * 1.2, 0.01, 0.025 + rand() * 0.03, 0.2 * wear * rand(), rand() < 0.3 ? OIL : GREY, i, true); }
    T.seam(x0, semi, 0.992, { wide: 0.02, ink: 0.2 });
    return T;
  });
}

// The signs of airlines that do not exist, as far away (traffic-surface.js, EMBLEM): how much of the ink stands at x, y.
const inside = (d) => Math.min(1, Math.max(0, 0.5 - d * 22)), EMBLEMS = [
  (x, y) => inside(Math.abs(Math.hypot(x, y) - 0.86) - 0.11),
  (x, y) => inside(Math.hypot(x, y) - 0.84) * (1 - inside(Math.hypot(x - 0.36, y - 0.16) - 0.74)),
  (x, y) => inside(Math.max(Math.abs(x) + y * 0.52 - 0.6, -y - 0.78 + Math.abs(x) * 0.75)),
  (x, y) => { const s = (((y + x * 0.55) / 0.62) % 1 + 1) % 1; return inside((0.5 - Math.abs(s - 0.5)) * 0.62 - 0.14) * inside(Math.max(Math.abs(x), Math.abs(y)) - 1.1); },
  (x, y) => inside(Math.abs(x - y * 0.7) - 0.42),
];

function fins(sheet, job, c, rand, wear) {
  const { fin, stab } = job, metal = linear(0.56, 0.57, 0.59), out = [];
  const emblem = EMBLEMS[job.mark], ink = (c.fin[0] + c.fin[1] + c.fin[2]) / 3 > 145 ? c.accent : (job.seed * 0.317) % 1 > 0.5 ? c.accent : c.body;
  for (const [name, side] of [['fin-left', -1], ['fin-right', 1]]) {
    // Across runs the chord, down it the height from the root to the tip; the chord shrinks, so a metre along it is not the same everywhere.
    const long = fin.high, wide = (v) => mix(fin.root, fin.tip, v), T = new Tile(sheet, name, 0, 1, () => long), z = (u, v) => fin.sweep * v * long + u * wide(v), hinge = 0.69;
    T.every((t, u, v) => {
      const y = v * long, x = z(u, v), n1 = cloud(x * 6 + 30, y * 6) - 0.5, plate = Math.floor(y / 1.45 + (u > hinge ? 0.4 : 0)) * 3 + (u > hinge ? 2 : u > 0.36 ? 1 : 0), k = 1 + (((plate * 37) % 11) / 11 - 0.5) * 0.03 + n1 * 0.045 * wear;
      sheet.lay(t, c.fin.map((q) => q * k), 0.2 + 0.06 * n1); sheet.high[t] = n1 * 2.2;
      if (emblem) sheet.put(t, ink, emblem((u - 0.41) * 4.4 * side, (v - 0.56) * 6), 0.2);
      if (job.art) {
        const at = job.artAt, p = at ? 0.5 - (side * (x - at.x)) / at.size : side < 0 ? u : 1 - u, q = at ? 0.5 - (y - at.y) / at.size : 1 - v;
        if (p >= 0 && p < 1 && q >= 0 && q < 1) { const o = (Math.floor(q * job.art.h) * job.art.w + Math.floor(p * job.art.w)) * 4, a = job.art.data[o + 3] / 255; if (a > 0) sheet.put(t, paint([job.art.data[o], job.art.data[o + 1], job.art.data[o + 2]]), a, 0.2); }
      }
      if (job.fin.bare) sheet.put(t, metal, step(0.052, 0.046, u), 0.26, 0.9);
    });
    // Lines in metres: the tile's own scale along the chord is that of its middle.
    const lines = (at, v0, v1, o) => { for (let j = Math.floor(v0 * T.h); j < v1 * T.h; j++) { const v = T.v(j), k = T.w / wide(v), i0 = at(v) * T.w; for (let i = Math.max(0, Math.floor(i0 - 3)); i <= Math.min(T.w - 1, i0 + 3); i++) sheet.line(T.at(i, j), (i + 0.5 - i0) / k, k, o); } };
    lines(() => hinge, 0.02, 0.965, { ...GAP, wide: 0.02 }); lines(() => 0.36, 0, 1, { ...JOINT, ink: 0.25 }); lines(() => 0.09, 0, 1, { ...JOINT, ink: 0.4 });
    for (const v of [0.02, 0.33, 0.62, 0.965]) { const j = Math.floor(v * T.h); for (let i = 0; i < T.w; i++) for (let d = -1; d <= 1; d++) if ((v > 0.9 || i > hinge * T.w || v === 0.33) && j + d >= 0) sheet.line(T.at(i, j + d), d / (T.h / long), T.h / long, { ...JOINT, ink: 0.5 }); }
    for (let i = 0; i < 40; i++) { const v = rand(), u = rand() < 0.5 ? hinge : 0.1 + rand() * 0.8, j0 = v * T.h, go = (0.3 + rand() * 0.9) / wide(v), k = 0.12 * wear * rand(); for (let i1 = 0; i1 < go * T.w && u * T.w + i1 < T.w; i1++) for (let d = -2; d <= 2; d++) { const j = Math.round(j0) + d; if (j >= 0 && j < T.h) sheet.dirt(T.at(Math.floor(u * T.w + i1), j), k * Math.exp(-2.4 * (i1 / (go * T.w))) * Math.exp((-d * d) / 1.6), GREY); } }
    out.push(T);
  }
  for (const name of ['stab-up', 'stab-low']) {
    const chord = (x) => mix(stab.root, stab.tip, x / stab.semi), T = new Tile(sheet, name, 0, stab.semi, chord);
    T.every((t, x, v) => { const n1 = cloud(x * 7, v * chord(x) * 7 + 90) - 0.5, bay = Math.floor((x + 0.4 * v) / 0.9), k = (1 + ((((bay * 5 + (v > 0.68 ? 3 : 0)) * 37) % 11) / 11 - 0.5) * 0.04 + n1 * 0.06 * wear) * 0.96; sheet.lay(t, c.wing.map((q, i) => mix(q, c.body[i], 0.45) * k), 0.32 + 0.08 * n1); sheet.put(t, metal, step(0.066, 0.058, v), 0.26 + 0.1 * n1, 0.9); sheet.high[t] = n1 * 2; });
    T.seam(0.08 * stab.semi, 0.97 * stab.semi, 0.68, { ...GAP, wide: 0.014 }); T.seam(0, stab.semi, 0.12, JOINT); T.rib(0.97 * stab.semi, 0.68, 1, GAP); for (const x of [0.3, 0.55, 0.8]) T.rib(x * stab.semi, 0.12, 0.68, JOINT);
    for (let i = 0; i < 50; i++) T.streak(rand() * stab.semi, 0.68 * (rand() < 0.6 ? 1 : rand()), 0.3 + rand() * 0.7, 0.01, 0.03, 0.2 * wear * rand(), GREY, i, true);
    out.push(T);
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ engine, belly and what is small
function nacelle(sheet, job, c, rand, wear) {
  const { d, len } = job.engine, T = new Tile(sheet, 'nacelle', 0, len, () => Math.PI * d * 0.95);
  T.every((t, s, v) => {
    const u = s / len, co = -Math.cos(v * TAU), n1 = cloud(s * 7, v * 60) - 0.5, plate = (u < 0.17 ? 0 : u < 0.52 ? 1 : u < 0.86 ? 2 : 3) * 2 + (v < 0.5 ? 0 : 1), k = 1 + (((plate * 29) % 7) / 7 - 0.5) * 0.035 + n1 * 0.05 * wear;
    sheet.lay(t, c.nacelle.map((q) => q * k), 0.2 + 0.06 * n1 + 0.12 * step(0.2, -1, co) * wear); sheet.high[t] = n1 * 2.4 + 0.4 * Math.cos(v * TAU * 24) * step(0.2, 0.3, u) * step(0.86, 0.8, u);
    sheet.put(t, linear(0.24, 0.23, 0.215), step(0.93, 0.945, u), 0.4, 0.7); sheet.put(t, ALU, step(0.036, 0.03, u), 0.2, 0.92);
  });
  for (const [u, o] of [[0.17, GAP], [0.52, { ...GAP, wide: 0.016 }], [0.86, JOINT], [0.93, JOINT]]) T.rib(u * len, 0, 1, o);
  T.seam(0.17 * len, 0.86 * len, 0.002, { ...GAP, wide: 0.014 }); T.seam(0.17 * len, 0.86 * len, 0.5, GAP); // halves that open like the lid of a box, latched below
  for (let i = 0; i < 4; i++) T.round((0.22 + 0.085 * i) * len, 0.0, 0.07, 0.05, (t, dx, dy, k) => sheet.put(t, ALU, 0.7 * Math.min(1, Math.max(0, 0.5 - box(dx, dy, 0.055, 0.03, 0.015) * k)), 0.35, 0.8));
  T.frame(0.36 * len, 0.27, 0.14, 0.10, 0.02, HATCH); T.frame(0.30 * len, 0.72, 0.10, 0.14, 0.02, HATCH); T.frame(0.62 * len, 0.3, 0.2, 0.14, 0.03, HATCH);
  T.rib(0.2 * len, 0.06, 0.44, { wide: 0.03, ink: 0.5, color: RED }); T.rib(0.2 * len, 0.56, 0.94, { wide: 0.03, ink: 0.5, color: RED }); // keep away from here
  for (let i = 0; i < 90; i++) { const low = rand() < 0.5; T.streak((rand() < 0.4 ? 0.17 : rand() < 0.6 ? 0.52 : rand()) * len, low ? (rand() * 0.16 + 0.92) % 1 : rand(), 0.4 + rand() * 1.6, 0.012, 0.05, (low ? 0.4 : 0.14) * wear * rand(), low && rand() < 0.5 ? OIL : GREY, i); }
  return T;
}

function belly(sheet, job, c, rand, wear) {
  const [s0, s1] = job.belly, T = new Tile(sheet, 'belly', s0, s1, () => 8.2), under = c.body.map((q, i) => mix(q, [q * 0.79, q * 0.81, q * 0.84][i], 0.92));
  T.every((t, s, v) => { const n1 = cloud(s * 6, v * 80) - 0.5, plate = Math.floor((s - s0) / 1.35) * 5 + Math.floor(Math.abs(v - 0.5) * 9), k = 1 + (((plate * 41) % 13) / 13 - 0.5) * 0.045 + n1 * 0.07 * wear, low = step(0.24, 0.02, Math.min(v, 1 - v)); sheet.lay(t, (job.line != null ? c.belly : under).map((q) => q * k), 0.28 + 0.16 * low * wear + 0.06 * n1); sheet.dirt(t, 0.12 * low * wear * (0.5 + cloud(s * 2.2, v * 160)), GREY); sheet.high[t] = n1 * 2.4; });
  for (let s = s0 + 1.35; s < s1 - 0.6; s += 1.35) T.rib(s, 0, 1, { ...JOINT, ink: 0.42 });
  for (const v of [0.11, 0.2, 0.8, 0.89]) T.seam(s0 + 0.5, s1 - 0.5, v, { ...JOINT, ink: 0.4 });
  const m = job.main;
  for (const g of [1, -1]) { T.frame(m, (g * 0.095 + 1) % 1, 0.85, 0.72, 0.12, GAP); T.round(s0 + 1.5, (g * 0.13 + 1) % 1, 0.45, 0.2, (t, dx, dy) => { const a = 0.05 + 0.13 * step(-0.42, 0.42, dx), q = step(a, a - 0.03, Math.abs(dy)) * step(0.43, 0.4, Math.abs(dx)); sheet.put(t, linear(0.012, 0.012, 0.013), q * step(-0.42, 0.3, dx), 0.6); sheet.high[t] -= 8 * q; }); T.round(m - 1.5, (g * 0.16 + 1) % 1, 0.3, 0.2, (t, dx, dy) => { if (box(dx, dy, 0.28, 0.16, 0.03) < 0) sheet.dark(t, Math.abs(((dx * 14) % 1) - 0.5) < 0.24 ? 0.35 : 0.7); }); }
  for (let i = 0; i < 130; i++) { const v = (rand() * 0.42 + 0.79) % 1; T.streak(s0 + rand() * (s1 - s0 - 1.5), v, 0.6 + rand() * 3, 0.014, 0.05 + rand() * 0.06, 0.42 * wear * rand(), rand() < 0.35 ? OIL : rand() < 0.3 ? RUST : GREY, i); }
  return T;
}

function small(sheet, job, c, rand, wear) {
  const plain = (T, color, rough, k = 1) => (T.every((t, x, v) => { const n = cloud(x * 30, v * 40) - 0.5; sheet.lay(t, color.map((q) => q * k * (1 + n * 0.05 * wear)), rough + 0.05 * n); sheet.high[t] = n; }), T), out = [];
  for (const name of ['tip-out', 'tip-in']) { const T = plain(new Tile(sheet, name, 0, 1, () => 2.4), c.fin, 0.2); T.every((t, u) => sheet.put(t, ALU, step(0.05, 0.042, u), 0.26, 0.9)); T.rib(0.7, 0, 1, { ...JOINT, wide: 0.01 }); out.push(T); }
  const P = plain(new Tile(sheet, 'pylon', 0, 4, () => 1), c.body, 0.26, 0.93); for (const x of [0.9, 1.9, 2.9]) P.rib(x, 0, 1, JOINT); P.frame(1.4, 0.5, 0.2, 0.15, 0.03, HATCH); for (let i = 0; i < 24; i++) P.streak(rand() * 3, rand(), 0.4 + rand() * 1.2, 0.02, 0.05, 0.3 * wear * rand(), rand() < 0.5 ? OIL : SOOT, i); out.push(P);
  const K = plain(new Tile(sheet, 'track', 0, 3, () => 1.6), c.wing, 0.34); K.rib(1.7, 0, 1, GAP); K.seam(0.2, 2.8, 0.5, JOINT); for (let i = 0; i < 20; i++) K.streak(1 + rand() * 1.4, rand(), 0.5 + rand(), 0.02, 0.06, 0.35 * wear * rand(), OIL, i); out.push(K);
  out.push(plain(new Tile(sheet, 'plain', 0, 1, () => 1), c.body, 0.24));
  return out;
}
