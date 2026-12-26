import { RAD, tremor } from './marks.js';

/** Dials of the older jets, 256 px each: white figures on black, needles that end in orange, and one green tube. */
const FACE = [0.010, 0.011, 0.012], WHITE = [0.90, 0.91, 0.88], GREY = [0.46, 0.48, 0.48], TIP = [1, 0.42, 0.08], RED = [0.92, 0.10, 0.06], GREEN = [0.30, 0.78, 0.34], YELLOW = [0.95, 0.72, 0.10];
const C = 128, FULL = 2 * Math.PI;
const clamp = (x, a, z) => Math.min(z, Math.max(a, x));
const hub = (b, r = 12) => { b.disc(C, C, r + 3, FACE); b.disc(C, C, r, [0.05, 0.052, 0.055]); };
function needle(b, turns, r = 96, w = 8, tail = 24) {
  turns += tremor.by;
  const x = Math.sin(turns * FULL);
  const y = -Math.cos(turns * FULL);
  b.line(C - x * tail, C - y * tail, C + x * r, C + y * r, w, WHITE);
  b.line(C + x * r * 0.55, C + y * r * 0.55, C + x * r, C + y * r, w, TIP);
}
/** A face: scale over `sweep` turns from `from`, clockwise from the top; label(i) at every long mark; bands: [from value, to value, colour]. */
function face(b, { title, unit, from = 0.625, sweep = 0.75, big, small = 5, label, size = 23, bands = [], range }) {
  b.box(0, 0, 256, 256, FACE);
  const at = (t) => from + sweep * t;
  for (const [lo, hi, color] of bands) b.arc(C, C, 115, at((lo - range[0]) / (range[1] - range[0])) * FULL, at((hi - range[0]) / (range[1] - range[0])) * FULL, 8, color);
  for (let i = 0; i <= big * small; i++) {
    if (sweep === 1 && i === big * small) break;
    const a = at(i / (big * small)) * FULL;
    const main = i % small === 0;
    b.line(C + Math.sin(a) * 118, C - Math.cos(a) * 118, C + Math.sin(a) * (main ? 97 : 107), C - Math.cos(a) * (main ? 97 : 107), main ? 5 : 2.5, WHITE);
    if (main) { const t = label(i / small); if (t) b.text(t, C + Math.sin(a) * 75, C - Math.cos(a) * 75, size, WHITE, 0, 1.15); }
  }
  if (title) b.text(title, C, 174, 15, GREY);
  if (unit) b.text(unit, C, 194, 12, GREY);
}
/** One pointer over a plain scale. */
const gauge = (read, spec) => (b, m) => { face(b, spec); const t = (read(m) - spec.range[0]) / (spec.range[1] - spec.range[0]); needle(b, (spec.from ?? 0.625) + (spec.sweep ?? 0.75) * clamp(t, -0.02, 1.02)); hub(b); };
const digits = (n) => (b, x, y, v, h = 24) => { const w = n * h * 0.95 + 14; b.box(x - w / 2, y - h * 0.86, w, h * 1.72, [0.03, 0.032, 0.034], 3); b.text(String(Math.max(0, Math.round(v))).padStart(n, '0'), x, y, h, WHITE, 0, 1.1); };

const G = [0.26, 1, 0.42], G2 = [0.10, 0.42, 0.18];
export const JET = {
  'j-speed'(b, m) {
    face(b, { title: 'KNOTS', from: 0.03, sweep: 0.94, big: 8, small: 5, label: (i) => String(i), range: [0, 800], bands: [[780, 800, RED]] });
    digits(3)(b, C, 92, m.kt); needle(b, 0.03 + (0.94 * clamp(m.kt, 0, 810)) / 800); hub(b);
  },
  'j-height'(b, m) {
    face(b, { title: 'FEET', from: 0, sweep: 1, big: 10, small: 5, label: (i) => String(i), range: [0, 1000] });
    digits(5)(b, C, 92, Math.round(m.ft / 20) * 20, 21); needle(b, (m.ft % 1000) / 1000, 96, 7); hub(b);
  },
  'j-adi'(b, m) {
    const s = Math.sin(m.bank);
    const c = Math.cos(m.bank);
    const drop = (m.pitch / RAD) * 2.9;
    const at = (u, v) => [C + c * u + s * v, C - s * u + c * v];
    b.box(0, 0, 256, 256, [0.40, 0.44, 0.46]); // grey over black, as on a real ball
    const [hx, hy] = at(0, drop);
    b.half(hx, hy, -m.bank, 260, [0.030, 0.028, 0.026]);
    const seg = (u, v, u2, v2, w, color) => { const p = at(u, v); const q = at(u2, v2); b.line(p[0], p[1], q[0], q[1], w, color); };
    seg(-200, drop, 200, drop, 4, WHITE);
    for (let d = -80; d <= 80; d += 10) {
      const v = drop - d * 2.9;
      if (!d || Math.abs(v) > 84) continue;
      const ink = d > 0 ? [0.03, 0.03, 0.03] : WHITE;
      seg(-26, v, 26, v, 3, ink);
      if (d % 20 === 0) for (const q of [-1, 1]) { const p = at(q * 42, v); b.text(String(Math.abs(d)), p[0], p[1], 15, ink); }
    }
    b.arc(C, C, 122, 0, FULL, 18, FACE);
    for (const d of [-90, -60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60, 90]) { const a = d * RAD; b.line(C + Math.sin(a) * 126, C - Math.cos(a) * 126, C + Math.sin(a) * (d % 30 ? 116 : 112), C - Math.cos(a) * (d % 30 ? 116 : 112), d % 30 ? 2.5 : 5, WHITE); }
    b.line(C - s * 108, C - c * 108, C - s * 92, C - c * 92, 9, TIP);
    for (const [w, color] of [[11, FACE], [6, TIP]]) { for (const q of [-1, 1]) b.line(C + q * 20, C, C + q * 64, C, w, color); b.disc(C, C, w * 0.8, color); }
  },
  'j-hsi'(b, m) {
    b.box(0, 0, 256, 256, FACE);
    for (let d = 0; d < 360; d += 5) {
      const a = d * RAD - m.hdg * RAD;
      const l = d % 30 ? (d % 10 ? 7 : 12) : 18;
      b.line(C + Math.sin(a) * 114, C - Math.cos(a) * 114, C + Math.sin(a) * (114 - l), C - Math.cos(a) * (114 - l), d % 10 ? 2 : 3.5, WHITE);
      if (d % 30 === 0) b.text(d % 90 ? String(d / 10) : 'NESW'[d / 90], C + Math.sin(a) * 80, C - Math.cos(a) * 80, d % 90 ? 20 : 26, WHITE, 0, 1.15);
    }
    const a = (m.trk - m.hdg) * RAD; // where the aircraft goes over the ground
    b.line(C + Math.sin(a) * 60, C - Math.cos(a) * 60, C + Math.sin(a) * 104, C - Math.cos(a) * 104, 6, GREEN);
    b.line(C, C - 34, C, C + 32, 7, TIP); b.line(C - 24, C - 2, C + 24, C - 2, 7, TIP); b.line(C - 11, C + 26, C + 11, C + 26, 6, TIP);
    b.line(C, 4, C, 20, 7, TIP);
  },
  'j-climb': gauge((m) => m.vsFpm / 1000, { title: 'CLIMB', unit: '1000 FPM', from: 0.29, sweep: 0.92, big: 6, small: 4, label: (i) => String(Math.abs(6 - i * 2)), range: [-6, 6] }),
  'j-aoa': gauge((m) => m.aoa / RAD, { title: 'ANGLE', unit: 'OF ATTACK', big: 6, small: 5, label: (i) => String(-5 + i * 5), range: [-5, 25], bands: [[10, 16, YELLOW], [20, 25, RED]] }),
  'j-mach': gauge((m) => m.mach, { title: 'MACH', big: 5, small: 4, label: (i) => (i * 0.4).toFixed(1), size: 21, range: [0, 2], bands: [[1.8, 2, RED]] }),
  'j-g': gauge((m) => m.g, { title: 'G', big: 7, small: 2, label: (i) => String(-4 + i * 2), range: [-4, 10], bands: [[8, 10, RED]] }),
  'j-rpm': gauge((m) => m.spool * 100, { title: '% RPM', big: 5, small: 4, label: (i) => String(i * 2), range: [0, 100], bands: [[60, 94, GREEN], [96, 100, RED]] }),
  'j-nozzle': gauge((m) => m.burner * 100, { title: 'REHEAT', unit: '%', big: 4, small: 5, label: (i) => String(i * 25), size: 20, range: [0, 100] }),
  'j-cabin': gauge((m) => m.cabinKft, { title: 'CABIN', unit: '1000 FT', big: 5, small: 5, label: (i) => String(i * 10), range: [0, 50], bands: [[25, 50, YELLOW]] }),
  'j-radar': gauge((m) => Math.min(50, m.agl / 100), { title: 'RADAR ALT', unit: '100 FT', big: 5, small: 5, label: (i) => String(i * 10), range: [0, 50], bands: [[0, 5, YELLOW]] }),
  'j-air': gauge((m) => m.oat, { title: 'OUTSIDE', unit: 'DEG C', big: 4, small: 5, label: (i) => String(-60 + i * 30), size: 20, range: [-60, 60] }),
  'j-clock'(b, m) {
    face(b, { from: 0, sweep: 1, big: 12, small: 5, label: (i) => (i ? String(i) : '12'), size: 20, range: [0, 12] });
    b.text('UTC', C, 170, 14, GREY);
    const [h, n] = m.clock ? m.clock.slice(0, 5).split(':').map(Number) : [0, 0];
    for (const [t, r, w] of [[(h % 12) / 12 + n / 720, 52, 9], [n / 60, 86, 6]]) b.line(C, C, C + Math.sin(t * FULL) * r, C - Math.cos(t * FULL) * r, w, WHITE);
    hub(b, 8);
  },
  /** The tube: the sky ahead as a fan, contacts and places in it, everything in one green. */
  crt(b, m) {
    b.box(0, 0, 384, 384, [0.004, 0.018, 0.008]);
    const [x0, y0, r] = [192, 318, 240];
    const wide = 60 * RAD;
    for (const k of [1 / 3, 2 / 3, 1]) b.arc(x0, y0, r * k, -wide, wide, 2.5, G2);
    for (const a of [-60, -30, 0, 30, 60]) b.line(x0, y0, x0 + Math.sin(a * RAD) * r, y0 - Math.cos(a * RAD) * r, 2, G2);
    const h = m.hdg * RAD;
    const k = r / (m.range * 1852);
    const spot = (e, n) => { const ahead = (Math.sin(h) * e + Math.cos(h) * n) * k; const aside = (Math.cos(h) * e - Math.sin(h) * n) * k; return Math.hypot(ahead, aside) < r && Math.abs(Math.atan2(aside, ahead)) < wide ? [x0 + aside, y0 - ahead] : null; };
    const beam = (((m.time * 0.45) % 2) - 1) * (Math.floor(m.time * 0.225) % 2 ? 1 : -1) * wide;
    b.line(x0, y0, x0 + Math.sin(beam) * r, y0 - Math.cos(beam) * r, 5, [0.16, 0.70, 0.28]);
    const named = []; // one name a line: two of them over each other say nothing
    for (const p of m.places) { const q = spot(p.e, p.n); if (q && q[1] > 92 && !named.some((y) => Math.abs(y - q[1]) < 26)) { named.push(q[1]); b.box(q[0] - 7, q[1] - 7, 14, 14, G, 0, 3); b.text(p.name, q[0] + (q[0] > x0 ? -14 : 14), q[1] - 16, 15, G, q[0] > x0 ? 1 : -1); } }
    for (const t of m.traffic) { const q = spot(t.e, t.n); if (q) { b.box(q[0] - 9, q[1] - 5, 18, 10, G); b.text(String(Math.round((t.dh + m.ft * 0.3048) * 0.00328)), q[0] + 20, q[1], 15, G, -1); } }
    b.text(`${m.range} NM`, 350, 52, 17, G, 1); b.text(String(Math.round(m.hdg) % 360).padStart(3, '0'), x0, 52, 25, G, 0, 1.1); b.text(`GS ${Math.round(m.gs)}`, 34, 52, 17, G, -1);
    b.text(m.mode, 44, 338, 18, G, -1); b.text(m.clock, 340, 338, 18, G, 1);
  },
};
JET['j-rpm2'] = JET['j-rpm'];

const round = (read, k, hz = 30) => [hz, (m) => [read(m) * k]];
export const JET_RULES = {
  'j-speed': round((m) => m.kt, 2), 'j-height': round((m) => m.ft, 0.5), 'j-adi': [60, (m) => [m.pitch * 330, m.bank * 220]], 'j-hsi': [30, (m) => [m.hdg * 6, m.trk * 3]], 'j-climb': round((m) => m.vsFpm, 0.08),
  'j-aoa': round((m) => m.aoa, 1100), 'j-mach': round((m) => m.mach, 180), 'j-g': round((m) => m.g, 30), 'j-rpm': round((m) => m.spool, 300), 'j-rpm2': round((m) => m.spool, 300), 'j-nozzle': round((m) => m.burner, 250),
  'j-cabin': round((m) => m.cabinKft, 10, 2), 'j-radar': round((m) => Math.min(5000, m.agl), 0.1, 15), 'j-air': round((m) => m.oat, 4, 2), 'j-clock': [1, (m) => [m.clock]], crt: [30, (m) => [m.time * 30]],
};
