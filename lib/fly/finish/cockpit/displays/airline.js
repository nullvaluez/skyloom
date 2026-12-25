import { textUnits } from '../font.js';
import { AMBER, ball, comma, CYAN, DIM, GREEN, INK, MAGENTA, PANE, RAD, RED, rose, RULE, tape, three, WHITE, wings } from './marks.js';

/** The Stratoliner's pages: attitude with a side list, map with contacts, engines, and the figures of the mode control. */
const near = [];
const signed = (n) => `${n < 0 ? '-' : '+'}${comma(Math.abs(n))}`;

function engine(b, x, y, r, m) {
  const at = (t) => (-120 + 210 * Math.min(1.08, Math.max(0, t))) * RAD;
  b.arc(x, y, r, at(0), at(1), 4, WHITE); b.arc(x, y, r, at(1), at(1.08), 8, AMBER);
  b.arc(x, y, r * 0.55, at(0), at(m.spool), r * 0.9, [0.13, 0.17, 0.20]);
  b.line(x, y, x + Math.sin(at(m.spool)) * r, y - Math.cos(at(m.spool)) * r, 5, WHITE);
  b.line(x + Math.sin(at(m.throttle)) * r, y - Math.cos(at(m.throttle)) * r, x + Math.sin(at(m.throttle)) * (r + 14), y - Math.cos(at(m.throttle)) * (r + 14), 6, GREEN);
  b.box(x + 6, y - r - 6, 92, 38, INK); b.box(x + 6, y - r - 6, 92, 38, WHITE, 0, 2); b.text((m.spool * 100).toFixed(1), x + 52, y - r + 13, 21, WHITE, 0, 1.1);
}

export const AIRLINE = {
  efis(b, m) {
    b.box(0, 0, 1024, 640, INK);
    const cx = 336;
    const cy = 268;
    ball(b, 136, 66, 400, 404, m, 9, 0.34);
    b.clip(136, 66, 400, 404);
    b.arc(cx, cy, 176, -60 * RAD, 60 * RAD, 3, WHITE);
    for (const d of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) { const a = d * RAD; const l = d % 30 ? 10 : 18; b.line(cx + Math.sin(a) * 176, cy - Math.cos(a) * 176, cx + Math.sin(a) * (176 + l), cy - Math.cos(a) * (176 + l), 3, WHITE); }
    for (const q of [-1, 1]) b.line(cx - Math.sin(m.bank) * 172, cy - Math.cos(m.bank) * 172, cx - Math.sin(m.bank + q * 0.07) * 153, cy - Math.cos(m.bank + q * 0.07) * 153, 5, WHITE);
    const fx = cx + (m.fpvX / RAD) * 9;
    const fy = cy - (m.fpvY / RAD) * 9;
    b.arc(fx, fy, 12, 0, 6.2832, 4, WHITE); b.line(fx - 30, fy, fx - 12, fy, 4, WHITE); b.line(fx + 12, fy, fx + 30, fy, 4, WHITE); b.line(fx, fy - 12, fx, fy - 24, 4, WHITE);
    wings(b, cx, cy, 0.85);
    tape(b, 16, 84, 104, 368, m.kt, 10, 31, -1, 'KT');
    tape(b, 552, 84, 118, 368, m.ft, 100, 31, 1, 'FT');
    b.clip(0, 0, 1024, 640);
    // heading: the top of a rose
    const r = 210;
    b.clip(116, 482, 440, 152);
    b.arc(cx, 720, r, 0, 6.2832, 3, WHITE);
    for (let i = -7; i <= 7; i++) {
      const d = (Math.round(m.hdg / 5) + i) * 5;
      const a = (d - m.hdg) * RAD;
      const l = d % 10 ? 10 : 18;
      b.line(cx + Math.sin(a) * r, 720 - Math.cos(a) * r, cx + Math.sin(a) * (r - l), 720 - Math.cos(a) * (r - l), 3, WHITE);
      if (d % 30 === 0) b.text(String((((d / 10) % 36) + 36) % 36), cx + Math.sin(a) * (r - 38), 720 - Math.cos(a) * (r - 38), 20, WHITE);
    }
    b.line(cx, 506, cx - 11, 488, 4, WHITE); b.line(cx, 506, cx + 11, 488, 4, WHITE);
    b.text(`${three(m.hdg)} MAG`, cx, 610, 20, MAGENTA);
    b.clip(0, 0, 1024, 640);
    b.box(136, 14, 400, 38, PANE); b.text(m.mode, cx, 33, 21, GREEN);
    b.text(`${m.mach.toFixed(3).slice(1)} M`, 68, 486, 21, WHITE); b.text(`${signed(Math.round(m.vsFpm / 50) * 50)}`, 612, 486, 21, Math.abs(m.vsFpm) > 80 ? GREEN : DIM);
    if (m.agl < 2500) { b.box(cx - 66, 420, 132, 40, [...INK, 0.8], 4); b.text(comma(m.agl), cx, 440, 26, m.agl < 500 ? AMBER : WHITE); }
    // what else a pilot asks for
    b.line(694, 14, 694, 626, 2, RULE);
    const rows = [['TIME', m.clock], ['NEAR', m.place], ['LAT', m.lat], ['LON', m.lon], ['WIND', m.wind.replace('WIND ', '')], ['OUTSIDE', `${Math.round(m.oat)}°C`], ['GROUND', `${Math.round(m.gs)} KT`], ['TRACK', three(m.trk)]];
    rows.forEach(([t, v], i) => { b.text(t, 716, 42 + i * 74, 16, CYAN, -1); b.text(v, 716, 74 + i * 74, Math.min(24, 1700 / textUnits(v)), WHITE, -1); }); // a long name gets smaller letters
  },
  mfd(b, m) {
    b.box(0, 0, 1024, 640, INK);
    rose(b, 330, 334, 266, m, [8, 58, 640, 574]);
    b.clip(0, 0, 1024, 640);
    b.box(0, 0, 1024, 46, PANE); b.text(`GS ${Math.round(m.gs)}`, 18, 23, 19, WHITE, -1); b.text(`TRK ${three(m.trk)}`, 330, 23, 19, GREEN); b.text(`${m.range} NM`, 640, 23, 19, WHITE, 1);
    b.line(664, 58, 664, 626, 2, RULE);
    b.text('TRAFFIC', 688, 82, 18, CYAN, -1); b.text('NM', 872, 82, 14, DIM, 1); b.text('FT', 1004, 82, 14, DIM, 1);
    near.length = 0;
    for (const t of m.traffic) near.push([Math.hypot(t.e, t.n), t]);
    near.sort((a, c) => a[0] - c[0]);
    near.slice(0, 6).forEach(([d, t], i) => {
      const y = 126 + i * 50;
      const c = Math.abs(t.dh) < 300 && d < 5000 ? AMBER : WHITE;
      b.tilted(700, y, 14, 14, Math.PI / 4, c); b.text(three(Math.atan2(t.e, t.n) / RAD), 776, y, 21, WHITE, 1); b.text((d / 1852).toFixed(1), 872, y, 21, WHITE, 1); b.text(signed(Math.round(t.dh * 0.328084) * 10), 1004, y, 21, c, 1);
    });
    if (!near.length) b.text('NONE', 844, 190, 20, DIM);
    b.line(676, 430, 1012, 430, 2, RULE);
    b.text('CABIN', 688, 462, 18, CYAN, -1); b.text(`${comma(Math.round(m.cabinKft * 100) * 10)} FT`, 1004, 462, 21, WHITE, 1);
    b.text('LOAD', 688, 512, 18, CYAN, -1); b.text(`${m.g.toFixed(2)} G`, 1004, 512, 21, m.g > 2 ? AMBER : WHITE, 1);
    b.text('THROTTLE', 688, 562, 18, CYAN, -1); b.text(`${Math.round(m.throttle * 100)} %`, 1004, 562, 21, WHITE, 1);
  },
  eicas(b, m) {
    b.box(0, 0, 512, 384, INK);
    b.text(`TAT ${signed(Math.round(m.oat + 0.18 * (m.oat + 273) * m.mach * m.mach))}°C`, 18, 26, 18, WHITE, -1); b.text('THRUST', 494, 26, 18, CYAN, 1);
    engine(b, 128, 158, 84, m); engine(b, 344, 158, 84, m);
    b.line(14, 262, 498, 262, 2, RULE);
    const gear = m.gear > 0.98 ? ['DOWN', GREEN] : m.gear < 0.02 ? ['UP', WHITE] : ['MOVING', AMBER];
    b.text('GEAR', 24, 300, 18, CYAN, -1); b.box(118, 278, 124, 44, gear[1], 0, 3); b.text(gear[0], 180, 300, 22, gear[1]);
    b.text('FLAPS', 276, 300, 18, CYAN, -1); b.text(m.flap < 0.03 ? 'UP' : String(Math.round(m.flap * 30)), 490, 300, 22, m.flap < 0.03 ? WHITE : GREEN, 1);
    b.text('ALTITUDE', 24, 352, 18, CYAN, -1); b.text(`${comma(m.ft)} FT`, 490, 352, 22, WHITE, 1);
  },
  mcp(b, m) {
    b.box(0, 0, 1024, 32, [0.006, 0.007, 0.008]);
    // Each window stands over its knob.
    for (const [x, t] of [[185, String(Math.round(m.kt))], [470, three(m.hdg)], [755, signed(Math.round(m.vsFpm / 100) * 100)], [940, comma(Math.round(m.ft / 100) * 100)]]) b.text(t, x, 16, 23, WHITE, 0, 1.2);
  },
  eicas2: (b, m) => tapes(b, m, 2),
  eicas4: (b, m) => tapes(b, m, 4),
};
AIRLINE.mcp4 = AIRLINE.mcp;
/** Engines as upright tapes, one a lever, with wheels and flaps beside them: the heavy aircraft's square page, 512 x 464. */
function tapes(b, m, n) {
  b.box(0, 0, 512, 464, INK);
  b.text(`TAT ${signed(Math.round(m.oat + 0.18 * (m.oat + 273) * m.mach * m.mach))}°C`, 18, 26, 18, WHITE, -1); b.text(m.mode, 494, 26, 18, GREEN, 1);
  const top = 108, h = 236, step = n === 4 ? 82 : 128, x0 = n === 4 ? 46 : 78;
  for (let i = 0; i < n; i++) {
    const x = x0 + i * step;
    b.box(x - 34, 52, 68, 34, INK); b.box(x - 34, 52, 68, 34, WHITE, 0, 2); b.text((m.spool * 100).toFixed(1), x, 70, 19, WHITE, 0, 1.1);
    b.box(x - 9, top, 18, h, [0.08, 0.10, 0.12]); b.box(x - 9, top + h * (1 - m.spool), 18, h * m.spool, [0.62, 0.68, 0.70]);
    b.line(x - 16, top, x + 16, top, 4, RED); b.line(x - 14, top + h * 0.06, x + 14, top + h * 0.06, 4, AMBER);
    const y = top + h * (1 - m.throttle); b.line(x + 12, y, x + 27, y - 9, 4, GREEN); b.line(x + 12, y, x + 27, y + 9, 4, GREEN);
    b.text(String(i + 1), x, top + h + 22, 18, CYAN);
  }
  const rx = 348;
  b.line(rx, 48, rx, 366, 2, RULE);
  const gear = m.gear > 0.98 ? ['DOWN', GREEN] : m.gear < 0.02 ? ['UP', WHITE] : ['MOVING', AMBER];
  [['GEAR', ...gear], ['FLAPS', m.flap < 0.03 ? 'UP' : String(Math.round(m.flap * 30)), m.flap < 0.03 ? WHITE : GREEN], ['THRUST', `${Math.round(m.throttle * 100)} %`, WHITE], ['LOAD', `${m.g.toFixed(2)} G`, WHITE]].forEach(([t, v, c], i) => { b.text(t, rx + 16, 66 + i * 80, 15, CYAN, -1); b.text(v, rx + 16, 96 + i * 80, 23, c, -1, 1.1); });
  b.line(14, 382, 498, 382, 2, RULE); b.text('ALTITUDE', 18, 404, 15, CYAN, -1); b.text(`${comma(m.ft)} FT`, 18, 434, 22, WHITE, -1); b.text('CABIN', 494, 404, 15, CYAN, 1); b.text(`${comma(Math.round(m.cabinKft * 100) * 10)} FT`, 494, 434, 22, WHITE, 1);
}
/** A wristwatch: steel, black, the hour of the flight. */
AIRLINE.watch = (b, m) => {
  b.box(0, 0, 256, 256, [0.012, 0.014, 0.018]);
  for (let i = 0; i < 60; i++) { const a = i * 6 * RAD; const l = i % 5 ? 6 : i % 15 ? 20 : 26; b.line(128 + Math.sin(a) * 116, 128 - Math.cos(a) * 116, 128 + Math.sin(a) * (116 - l), 128 - Math.cos(a) * (116 - l), i % 5 ? 2 : 7, WHITE); }
  b.box(172, 114, 34, 28, WHITE, 2); b.text(m.clock ? m.clock.slice(0, 2) : '', 189, 128, 16, INK, 0, 1.2);
  const [h, n] = m.clock ? m.clock.slice(0, 5).split(':').map(Number) : [10, 9];
  const hand = (t, r, w, c = WHITE) => { const a = t * 2 * Math.PI; b.line(128 - Math.sin(a) * 14, 128 + Math.cos(a) * 14, 128 + Math.sin(a) * r, 128 - Math.cos(a) * r, w, c); };
  hand((h % 12) / 12 + n / 720, 62, 12); hand(n / 60, 98, 8); hand((m.time % 60) / 60, 104, 2.5, AMBER); b.disc(128, 128, 8, WHITE);
};
const flight = (m) => [m.pitch * 900, m.bank * 500, m.kt * 6, m.ft * 0.6, m.hdg * 16, m.vsFpm / 25, m.fpvY * 900, m.fpvX * 900, m.agl < 2500 ? m.agl / 4 : 0, m.mode, m.mach * 1000, m.night * 40, m.tick];
export const AIRLINE_RULES = {
  efis: [60, flight], mfd: [30, (m) => [m.hdg * 10, m.east / 40, m.north / 40, m.tick, m.gs, m.g * 50, m.throttle * 100]],
  watch: [4, (m) => [m.time * 4]],
  eicas: [15, (m) => [m.spool * 400, m.throttle * 200, m.gear * 50, m.flap * 30, m.ft / 10, m.oat]], mcp: [10, (m) => [m.kt, m.hdg, m.vsFpm / 100, m.ft / 100]],
};
Object.assign(AIRLINE_RULES, { mcp4: AIRLINE_RULES.mcp, eicas2: AIRLINE_RULES.eicas, eicas4: AIRLINE_RULES.eicas });
