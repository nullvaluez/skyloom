import { AMBER, ball, comma, CYAN, DIM, GREEN, INK, MAGENTA, RAD, RED, rose, RULE, tape, three, WHITE, wings } from './marks.js';

/** Pages of the two light aircraft: the Skylark's pair of displays, the Whisper's dials and its little computer. */
const FULL = 2 * Math.PI;
const clamp = (x, a, z) => Math.min(z, Math.max(a, x));
const signed = (n, digits = 0) => `${n < 0 ? '-' : '+'}${Math.abs(n).toFixed(digits)}`;
const keys = (b, names) => { b.box(0, 606, 1024, 34, [0.02, 0.022, 0.025]); names.forEach((t, i) => t && b.text(t, 43 + i * 85.3, 623, 13, WHITE)); };

/** A round dial for an aircraft without an engine: black, white figures, coloured arcs. */
const FACE = [0.012, 0.012, 0.013];
function dial(b, m, { read, min, max, big, small = 5, from = 0.5, sweep = 0.92, label = String, bands = [], title, unit, size = 25 }) {
  b.box(0, 0, 256, 256, FACE);
  const at = (v) => (from + (sweep * (clamp(v, min - 0.02 * (max - min), max * 1.02) - min)) / (max - min)) * FULL;
  for (const [lo, hi, c, r = 114, w = 9] of bands) b.arc(128, 128, r, at(lo), at(hi), w, c);
  for (let i = 0; i <= big * small; i++) {
    if (sweep === 1 && i === big * small) break;
    const v = min + ((max - min) * i) / (big * small);
    const main = i % small === 0;
    const [x, y] = [Math.sin(at(v)), -Math.cos(at(v))];
    b.line(128 + x * 119, 128 + y * 119, 128 + x * (main ? 95 : 106), 128 + y * (main ? 95 : 106), main ? 5 : 2.5, WHITE);
    if (main) b.text(label(v), 128 + x * 72, 128 + y * 72, size, WHITE, 0, 1.15);
  }
  b.text(title, 128, 168, 15, DIM); b.text(unit, 128, 188, 13, DIM);
  const a = at(read(m));
  b.line(128 - Math.sin(a) * 26, 128 + Math.cos(a) * 26, 128 + Math.sin(a) * 100, 128 - Math.cos(a) * 100, 8, WHITE);
  b.disc(128, 128, 14, [0.05, 0.05, 0.055]);
}
const kmh = (m) => m.kt * 1.852;
const ms = (m) => m.vsFpm * 0.00508;

export const LIGHT = {
  /** Attitude from edge to edge, tapes on glass, the rose underneath. */
  'g-pfd'(b, m) {
    const cx = 512, cy = 238;
    ball(b, 0, cy - 420, 1024, 840, m, 9.4, 0.18);
    b.clip(0, 0, 1024, 640);
    b.arc(cx, cy, 170, -60 * RAD, 60 * RAD, 3, WHITE);
    for (const d of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) { const a = d * RAD; const l = d % 30 ? 10 : 18; b.line(cx + Math.sin(a) * 170, cy - Math.cos(a) * 170, cx + Math.sin(a) * (170 + l), cy - Math.cos(a) * (170 + l), 3, WHITE); }
    for (const q of [-1, 1]) b.line(cx - Math.sin(m.bank) * 166, cy - Math.cos(m.bank) * 166, cx - Math.sin(m.bank + q * 0.07) * 146, cy - Math.cos(m.bank + q * 0.07) * 146, 5, WHITE);
    const [fx, fy] = [cx + (m.fpvX / RAD) * 9.4, cy - (m.fpvY / RAD) * 9.4];
    b.arc(fx, fy, 11, 0, FULL, 4, GREEN); b.line(fx - 28, fy, fx - 11, fy, 4, GREEN); b.line(fx + 11, fy, fx + 28, fy, 4, GREEN); b.line(fx, fy - 11, fx, fy - 23, 4, GREEN);
    wings(b, cx, cy, 1);
    tape(b, 150, 84, 104, 310, m.kt, 10, 30, -1, 'KT');
    tape(b, 768, 84, 112, 310, m.ft, 100, 30, 1, 'FT');
    b.clip(0, 0, 1024, 640);
    const vs = clamp(m.vsFpm / 2000, -1, 1); // vertical speed beside the height
    b.box(884, 100, 26, 278, [...INK, 0.5], 4); for (let i = -2; i <= 2; i++) b.line(884, 239 - i * 62, 896, 239 - i * 62, 2, WHITE);
    b.tilted(900, 239 - vs * 124, 16, 16, Math.PI / 4, Math.abs(m.vsFpm) > 80 ? CYAN : DIM);
    // Rose on dark glass, half of it above the keys.
    const hy = 540, r = 128;
    b.clip(cx - 190, 396, 380, 210); b.disc(cx, hy, r + 14, [...INK, 0.72]); b.arc(cx, hy, r, 0, FULL, 2, WHITE);
    for (let d = 0; d < 360; d += 10) { const a = d * RAD - m.hdg * RAD; const l = d % 30 ? 9 : 16; b.line(cx + Math.sin(a) * r, hy - Math.cos(a) * r, cx + Math.sin(a) * (r - l), hy - Math.cos(a) * (r - l), 3, WHITE); if (d % 30 === 0) b.text(d % 90 ? String(d / 10) : 'NESW'[d / 90], cx + Math.sin(a) * (r - 34), hy - Math.cos(a) * (r - 34), 17, d ? WHITE : AMBER); }
    b.line(cx, hy - r + 48, cx, hy + 40, 5, MAGENTA); b.line(cx - 15, hy + 6, cx + 15, hy + 6, 5, WHITE); b.line(cx, hy - 14, cx, hy + 22, 5, WHITE);
    b.clip(0, 0, 1024, 640);
    b.box(cx - 42, 384, 84, 34, INK, 4); b.box(cx - 42, 384, 84, 34, WHITE, 4, 2); b.text(`${three(m.hdg)}°`, cx, 401, 20, WHITE, 0, 1.1);
    b.box(0, 0, 1024, 40, [...INK, 0.86]); b.text(m.place, 20, 20, 18, WHITE, -1); b.text(m.wind, 380, 20, 18, CYAN); b.text(`TRK ${three(m.trk)}°`, 640, 20, 18, MAGENTA); b.text(m.clock, 1004, 20, 18, WHITE, 1);
    for (const [x, y, t, v] of [[18, 430, 'OAT', `${Math.round(m.oat)}°C`], [18, 474, 'GS', `${Math.round(m.gs)} KT`], [18, 518, 'LOAD', `${m.g.toFixed(1)} G`]]) { b.box(x, y, 190, 36, [...INK, 0.66], 4); b.text(t, x + 12, y + 18, 14, DIM, -1); b.text(v, x + 178, y + 18, 18, WHITE, 1); }
    if (m.agl < 2500) { b.box(806, 430, 200, 36, [...INK, 0.66], 4); b.text('RADAR ALT', 818, 448, 14, DIM, -1); b.text(comma(m.agl), 994, 448, 18, m.agl < 500 ? AMBER : GREEN, 1); }
    keys(b, ['', 'INSET', '', 'PFD', 'OBS', 'CDI', '', 'XPDR', 'IDENT', 'TMR', 'NRST', 'ALERTS']);
  },
  /** The map from edge to edge, a strip of engine marks on its left. */
  'g-mfd'(b, m) {
    b.box(0, 0, 1024, 640, INK);
    rose(b, 606, 336, 236, m, [196, 0, 828, 640]);
    b.clip(0, 0, 1024, 640);
    b.box(0, 0, 196, 640, [0.020, 0.022, 0.026]); b.line(196, 0, 196, 640, 2, RULE);
    const at = (t) => (-125 + 250 * clamp(t, 0, 1.05)) * RAD;
    b.arc(98, 116, 74, at(0), at(1), 5, WHITE); b.arc(98, 116, 74, at(0.72), at(0.93), 9, GREEN); b.arc(98, 116, 74, at(0.98), at(1.05), 10, RED);
    const rpm = 700 + 2000 * m.spool; const a = at(rpm / 2750);
    b.line(98 - Math.sin(a) * 16, 116 + Math.cos(a) * 16, 98 + Math.sin(a) * 66, 116 - Math.cos(a) * 66, 6, WHITE); b.disc(98, 116, 8, WHITE);
    b.text('RPM', 98, 148, 14, DIM); b.text(String(Math.round(rpm / 10) * 10), 98, 178, 24, WHITE, 0, 1.15);
    const bar = (y, t, v, k, text) => { b.text(t, 16, y, 14, DIM, -1); b.text(text, 182, y, 16, WHITE, 1); b.box(16, y + 16, 166, 7, [0.10, 0.12, 0.13]); b.box(16, y + 16, 166 * k, 7, v); b.line(16 + 166 * k, y + 11, 16 + 166 * k, y + 28, 4, WHITE); };
    bar(236, 'THROTTLE', GREEN, clamp(m.throttle, 0, 1), `${Math.round(m.throttle * 100)} %`); bar(296, 'FLAPS', CYAN, clamp(m.flap, 0, 1), m.flap < 0.03 ? 'UP' : `${Math.round(m.flap * 30)}°`); bar(356, 'LOAD', m.g > 3.4 ? AMBER : GREEN, clamp((m.g + 1) / 5, 0, 1), `${m.g.toFixed(1)} G`); bar(416, 'BANK', Math.abs(m.bank) > 1.05 ? AMBER : GREEN, clamp(0.5 + m.bank / Math.PI, 0, 1), `${Math.round(Math.abs(m.bank) / RAD)}°`);
    b.line(16, 466, 182, 466, 2, RULE); for (const [i, t, v] of [[0, 'ALT', comma(m.ft)], [1, 'GS', `${Math.round(m.gs)} KT`], [2, 'TRK', `${three(m.trk)}°`]]) { b.text(t, 16, 494 + i * 36, 14, DIM, -1); b.text(v, 182, 494 + i * 36, 18, WHITE, 1); }
    b.box(212, 10, 260, 34, [...INK, 0.8], 5); b.text(`NEAR ${m.place}`, 224, 27, 16, CYAN, -1); b.box(906, 10, 104, 34, [...INK, 0.8], 5); b.text(`${m.range} NM`, 1000, 27, 17, WHITE, 1);
    b.box(882, 560, 128, 34, [...INK, 0.8], 5); b.text('HDG UP', 1000, 577, 15, DIM, 1);
    keys(b, ['ENGINE', '', 'MAP', '', 'INSET', '', 'DCLTR', '', 'CHKLIST', '', 'NRST', '']);
  },
  's-speed': (b, m) => dial(b, m, { read: kmh, min: 0, max: 300, big: 6, from: 0, sweep: 0.94, title: 'KM/H', unit: '', bands: [[90, 190, GREEN], [190, 270, AMBER], [88, 160, WHITE, 104, 5], [268, 273, RED, 110, 16]] }),
  's-height': (b, m) => { const h = m.ft * 0.3048; dial(b, m, { read: () => h % 1000, min: 0, max: 1000, big: 10, from: 0, sweep: 1, label: (v) => String(Math.round(v / 100) % 10), title: 'METRES', unit: 'X 100' }); b.box(92, 74, 72, 32, [0.05, 0.052, 0.055], 3); b.text(String(Math.floor(h / 1000)).padStart(2, '0'), 128, 90, 22, WHITE, 0, 1.1); },
  /** Reads from nine o'clock, up over the top and down under the bottom. */
  's-vario'(b, m) {
    b.box(0, 0, 256, 256, FACE);
    const at = (v) => (-90 + 32 * clamp(v, -5.2, 5.2)) * RAD;
    for (let i = -10; i <= 10; i++) { const a = at(i / 2); const main = i % 2 === 0; b.line(128 + Math.sin(a) * 119, 128 - Math.cos(a) * 119, 128 + Math.sin(a) * (main ? 95 : 106), 128 - Math.cos(a) * (main ? 95 : 106), main ? 5 : 2.5, WHITE); if (main) b.text(String(Math.abs(i / 2)), 128 + Math.sin(a) * 72, 128 - Math.cos(a) * 72, 24, WHITE, 0, 1.15); }
    b.arc(128, 128, 114, at(0.15), at(5), 6, GREEN); b.text('CLIMB', 152, 108, 14, DIM, -1); b.text('M/S', 152, 150, 13, DIM, -1);
    const a = at(ms(m));
    b.line(128 - Math.sin(a) * 26, 128 + Math.cos(a) * 26, 128 + Math.sin(a) * 100, 128 - Math.cos(a) * 100, 8, WHITE); b.disc(128, 128, 14, [0.05, 0.05, 0.055]);
  },
  's-load': (b, m) => dial(b, m, { read: (q) => q.g, min: -4, max: 8, big: 6, from: 0.56, sweep: 0.88, title: 'LOAD', unit: 'G', bands: [[5.3, 8, RED]] }),
  /** A pocket computer in its clip: the map, the climb now and over the last half minute. */
  oudie(b, m) {
    b.box(0, 0, 448, 576, INK);
    rose(b, 224, 330, 168, m, [0, 96, 448, 400]);
    b.clip(0, 0, 448, 576);
    const w = ms(m);
    b.box(0, 0, 448, 96, [0.02, 0.022, 0.026]); b.text('CLIMB', 20, 26, 15, DIM, -1); b.text(signed(w, 1), 20, 64, 34, w > 0.2 ? GREEN : w < -0.2 ? AMBER : WHITE, -1, 1.2); b.text('M/S', 176, 72, 14, DIM);
    b.text('HEIGHT', 428, 26, 15, DIM, 1); b.text(`${comma(Math.round(m.ft * 0.3048))} M`, 428, 64, 26, WHITE, 1, 1.15);
    b.box(0, 496, 448, 80, [0.02, 0.022, 0.026]); b.text('GROUND', 20, 518, 14, DIM, -1); b.text(`${Math.round(m.gs * 1.852)} KM/H`, 20, 550, 21, WHITE, -1); b.text('WIND', 428, 518, 14, DIM, 1); b.text(m.wind.replace('WIND ', ''), 428, 550, 21, CYAN, 1);
  },
};
const flight = (m) => [m.pitch * 900, m.bank * 500, m.kt * 6, m.ft * 0.6, m.hdg * 16, m.vsFpm / 25, m.fpvY * 900, m.fpvX * 900, m.agl < 2500 ? m.agl / 4 : 0, m.g * 10, m.night * 40, m.tick];
export const LIGHT_RULES = {
  'g-pfd': [60, flight], 'g-mfd': [30, (m) => [m.hdg * 10, m.east / (m.range * 4), m.north / (m.range * 4), m.tick, m.spool * 300, m.throttle * 100, m.g * 10, m.bank * 60, m.flap * 30]],
  's-speed': [30, (m) => [m.kt * 3]], 's-height': [30, (m) => [m.ft / 3]], 's-vario': [30, (m) => [m.vsFpm / 8]], 's-load': [30, (m) => [m.g * 30]],
  oudie: [15, (m) => [m.hdg * 6, m.east / (m.range * 6), m.north / (m.range * 6), m.tick, m.vsFpm / 20]],
};
