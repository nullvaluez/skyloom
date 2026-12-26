import { RAD, tremor } from './marks.js';

/** The Mustang's round dials, 256 px each: matt black, cream figures, radium green where it had to be read by night. */
const FACE = [0.012, 0.012, 0.011], CREAM = [0.86, 0.83, 0.70], RADIUM = [0.72, 0.86, 0.52], RED = [0.85, 0.12, 0.07], GREY = [0.42, 0.41, 0.37];
const C = 128;
const needle = (b, turns, r, w, color = RADIUM, tail = 20) => { const a = (turns + tremor.by) * 2 * Math.PI; b.line(C - Math.sin(a) * tail, C + Math.cos(a) * tail, C + Math.sin(a) * r, C - Math.cos(a) * r, w, color); };
const hub = (b, r = 11) => { b.disc(C, C, r + 3, FACE); b.disc(C, C, r, [0.05, 0.05, 0.048]); };
/** Marks on a circle. from, sweep: turns, clockwise from the top. */
function ring(b, from, sweep, big, small, label, size = 21) {
  for (let i = 0; i <= big * small; i++) {
    const a = (from + (sweep * i) / (big * small)) * 2 * Math.PI;
    const main = i % small === 0;
    b.line(C + Math.sin(a) * 118, C - Math.cos(a) * 118, C + Math.sin(a) * (main ? 98 : 107), C - Math.cos(a) * (main ? 98 : 107), main ? 5 : 2.5, main ? RADIUM : CREAM);
    if (main && label) { const t = label(i / small); if (t) b.text(t, C + Math.sin(a) * 78, C - Math.cos(a) * 78, size, CREAM); }
  }
}
const face = (b, title, unit) => { b.box(0, 0, 256, 256, FACE); if (title) b.text(title, C, 166, 13, CREAM); if (unit) b.text(unit, C, 184, 11, GREY); };
const clamp = (x, a, z) => Math.min(z, Math.max(a, x));

export const WARBIRD = {
  'w-speed'(b, m) {
    face(b, 'AIRSPEED', 'MPH');
    ring(b, 0.05, 0.90, 7, 5, (i) => (i ? String(i * 100) : ''), 19);
    const mph = m.kt * 1.15078;
    const at = (v) => 0.05 + (0.90 * clamp(v, 0, 700)) / 700;
    b.arc(C, C, 113, at(505) * 2 * Math.PI, at(520) * 2 * Math.PI, 10, RED);
    needle(b, at(mph), 92, 6); hub(b);
  },
  'w-height'(b, m) {
    face(b, 'ALTITUDE', '1000 FT');
    ring(b, 0, 1, 10, 5, (i) => (i < 10 ? String(i) : ''));
    needle(b, m.ft / 100000, 46, 5, CREAM, 0); needle(b, m.ft / 10000, 62, 8, RADIUM, 0); needle(b, (m.ft % 1000) / 1000, 96, 4.5); hub(b);
  },
  'w-gyro'(b, m) {
    face(b);
    for (let i = -4; i <= 4; i++) { const d = (Math.round(m.hdg / 10) + i) * 10; const x = C + (d - m.hdg) * 3.4; b.line(x, 128, x, d % 30 ? 146 : 158, 4, CREAM); if (d % 30 === 0) { const q = ((d % 360) + 360) % 360; b.text(q % 90 ? String(q / 10) : 'NESW'[q / 90], x, 100, 30, RADIUM, 0, 1.15); } }
    b.box(0, 0, 256, 62, [0.03, 0.03, 0.028]); b.box(0, 178, 256, 78, [0.03, 0.03, 0.028]); b.line(C, 66, C, 174, 3, RED); b.text('DIRECTIONAL', C, 204, 13, GREY); b.text('GYRO', C, 222, 13, GREY);
  },
  'w-horizon'(b, m) {
    const s = Math.sin(m.bank);
    const c = Math.cos(m.bank);
    const drop = clamp((m.pitch / RAD) * 2.2, -62, 62);
    b.box(0, 0, 256, 256, [0.055, 0.062, 0.066]);
    b.half(C + s * drop, C + c * drop, -m.bank, 200, [0.022, 0.021, 0.019]);
    b.line(C - c * 100 + s * drop, C + s * 100 + c * drop, C + c * 100 + s * drop, C - s * 100 + c * drop, 5, RADIUM);
    for (const d of [-60, -30, 0, 30, 60]) { const a = d * RAD; b.line(C + Math.sin(a) * 118, C - Math.cos(a) * 118, C + Math.sin(a) * 100, C - Math.cos(a) * 100, d ? 3 : 5, CREAM); }
    b.line(C - Math.sin(m.bank) * 96, C - Math.cos(m.bank) * 96, C - Math.sin(m.bank) * 80, C - Math.cos(m.bank) * 80, 8, CREAM);
    b.line(C - 62, C, C - 16, C, 6, CREAM); b.line(C + 16, C, C + 62, C, 6, CREAM); b.disc(C, C, 5, CREAM);
  },
  'w-turn'(b, m) {
    face(b, 'TURN AND BANK', '2 MIN TURN');
    for (const q of [-1, 0, 1]) b.box(C + q * 46 - 7, 28 + q * q * 9, 14, 26, CREAM);
    const rate = clamp((9.81 * Math.tan(clamp(m.bank, -1.3, 1.3))) / Math.max(40, m.kt * 0.514) / (3 * RAD), -2.4, 2.4); // standard turns
    b.line(C, 138, C + Math.sin(rate * 0.42) * 92, 138 - Math.cos(rate * 0.42) * 92, 9, RADIUM);
    b.arc(C, 60, 156, 158 * RAD, 202 * RAD, 30, [0.09, 0.10, 0.075]); b.disc(C + clamp(-m.slip * 260, -46, 46), 215, 12, [0.02, 0.02, 0.02]); b.line(C - 15, 200, C - 15, 230, 2.5, CREAM); b.line(C + 15, 200, C + 15, 230, 2.5, CREAM);
  },
  'w-climb'(b, m) {
    face(b, 'CLIMB', '1000 FT / MIN');
    ring(b, 0.25, 1, 12, 2, (i) => { const n = [6, 5, 4, 3, 2, 1, 0]; return i < 12 ? String(n[Math.abs(i - 6)]) : ''; }, 19);
    needle(b, 0.75 + (clamp(m.vsFpm / 1000, -6, 6) / 6) * 0.5, 92, 6); hub(b);
  },
  'w-boost'(b, m) {
    face(b, 'MANIFOLD', 'IN HG');
    ring(b, 0.04, 0.92, 7, 5, (i) => String(10 + i * 10), 19);
    const inches = 13 + 48 * m.spool + 6 * m.burner;
    const at = (v) => 0.04 + (0.92 * clamp(v - 10, 0, 70)) / 70;
    b.arc(C, C, 113, at(61) * 2 * Math.PI, at(67) * 2 * Math.PI, 10, RED); b.arc(C, C, 113, at(26) * 2 * Math.PI, at(46) * 2 * Math.PI, 7, [0.25, 0.60, 0.22]);
    needle(b, at(inches), 92, 6); hub(b);
  },
  'w-rpm'(b, m) {
    face(b, 'TACHOMETER', 'RPM X 100');
    ring(b, 0.62, 0.76, 9, 5, (i) => (i % 2 ? '' : String(i * 5)), 21);
    const rpm = 900 + 2100 * Math.sqrt(clamp(m.spool, 0, 1));
    needle(b, 0.62 + (0.76 * rpm) / 4500, 92, 6); hub(b);
  },
  'w-clock'(b, m) {
    face(b, null, null); b.text('UTC', C, 172, 15, GREY);
    ring(b, 0, 1, 12, 5, (i) => (i ? String(i) : ''));
    const [h, n] = m.clock ? m.clock.slice(0, 5).split(':').map(Number) : [0, 0];
    needle(b, (h % 12) / 12 + n / 720, 54, 9, RADIUM, 0); needle(b, n / 60, 88, 6, RADIUM, 0); hub(b, 8);
  },
  'w-air'(b, m) {
    face(b, 'OUTSIDE AIR', 'DEG C');
    ring(b, 0.62, 0.76, 4, 5, (i) => String(-50 + i * 25), 22);
    needle(b, 0.62 + (0.76 * clamp(m.oat + 50, 0, 100)) / 100, 90, 7); hub(b);
  },
  'w-load'(b, m) {
    face(b, 'ACCEL', 'G');
    ring(b, 0.55, 0.9, 6, 4, (i) => String(-4 + i * 3), 22);
    needle(b, 0.55 + (0.9 * clamp(m.g + 4, 0, 18)) / 18, 90, 7); hub(b);
  },
};
Object.assign(WARBIRD, {
  'w-terrain'(b, m) {
    face(b, 'TERRAIN', 'FT X 100');
    ring(b, 0.55, 0.9, 5, 4, (i) => String(i * 10), 22);
    b.arc(C, C, 113, 0.55 * 2 * Math.PI, 0.64 * 2 * Math.PI, 10, RED);
    needle(b, 0.55 + (0.9 * clamp(m.agl / 100, 0, 50)) / 50, 90, 7); hub(b);
  },
  'w-cabin'(b, m) { // no pressure cabin: it is as high as the aircraft
    face(b, 'CABIN', '1000 FT');
    ring(b, 0.55, 0.9, 4, 5, (i) => String(i * 10), 22);
    needle(b, 0.55 + (0.9 * clamp(m.ft / 1000, 0, 40)) / 40, 90, 7); hub(b);
  },
});
export const WARBIRD_RULES = {
  'w-terrain': [15, (m) => [Math.min(5000, m.agl) / 12]], 'w-cabin': [2, (m) => [m.ft / 100]],
  'w-speed': [30, (m) => [m.kt * 2]], 'w-height': [30, (m) => [m.ft / 2]], 'w-gyro': [30, (m) => [m.hdg * 6]], 'w-horizon': [60, (m) => [m.pitch * 250, m.bank * 220]], 'w-turn': [30, (m) => [m.bank * 200, m.slip * 500, m.kt / 4]],
  'w-climb': [30, (m) => [m.vsFpm / 12]], 'w-boost': [30, (m) => [m.spool * 300, m.burner * 40]], 'w-rpm': [30, (m) => [m.spool * 300]], 'w-clock': [1, (m) => [m.clock]], 'w-air': [2, (m) => [m.oat * 4]], 'w-load': [30, (m) => [m.g * 24]],
};
