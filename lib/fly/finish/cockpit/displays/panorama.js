import { AMBER, ball, comma, CYAN, DIM, GREEN, INK, PANE, RAD, RED, rose, RULE, tape, three, WHITE, wings } from './marks.js';

/** The F-35A's one display: the map runs from edge to edge, attitude and engine lie on it as dark glass, a status line above. 1536 x 616. */
const W = 1536, H = 616, TOP = 50;
const near = [];

function pane(b, x, w, title, right) {
  b.clip(0, 0, W, H);
  b.box(x, TOP, w, H - TOP - 8, [...INK, 0.80], 9);
  b.text(title, x + 14, TOP + 20, 17, CYAN, -1);
  if (right) b.text(right, x + w - 14, TOP + 20, 17, WHITE, 1);
}

export function drawPanorama(b, m) {
  b.box(0, 0, W, H, INK);
  // The map lies under all of it, the aircraft in the middle.
  const mx = 496, mw = 544;
  rose(b, W / 2, 344, 226, m, [0, 0, W, H]);
  b.clip(0, 0, W, H);
  for (const [t, at, side, c] of [[`TRK ${three(m.trk)}`, mx + 8, -1, WHITE], [`GS ${Math.round(m.gs)}`, mx + mw - 8, 1, GREEN]]) { b.box(at - (side > 0 ? 116 : 8), 570, 124, 32, [...INK, 0.7], 5); b.text(t, at, 586, 20, c, side); }
  b.box(mx + mw - 92, TOP + 4, 92, 32, [...INK, 0.7], 5); b.text(`${m.range} NM`, mx + mw - 12, TOP + 20, 17, WHITE, 1);
  b.box(0, 0, W, 42, [...PANE, 0.94]);
  b.text(m.mode, 22, 21, 20, GREEN, -1); b.text(m.place, 330, 21, 20, WHITE); b.text(m.clock, 600, 21, 20, WHITE); b.text(m.wind, 900, 21, 20, WHITE); b.text(`${m.lat}  ${m.lon}`, W - 22, 21, 20, WHITE, 1);

  // Attitude
  const x = 8, w = 474, cx = x + w / 2, cy = 268;
  pane(b, x, w, 'ATT', m.agl < 2500 ? `R ${comma(m.agl)}` : '');
  ball(b, x + 4, 92, w - 8, 352, m, 8.2, 0.34);
  b.clip(x + 4, 92, w - 8, 352);
  b.arc(cx, cy, 142, -60 * RAD, 60 * RAD, 3, WHITE);
  for (const d of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) { const a = d * RAD; const l = d % 30 ? 9 : 17; b.line(cx + Math.sin(a) * 142, cy - Math.cos(a) * 142, cx + Math.sin(a) * (142 + l), cy - Math.cos(a) * (142 + l), 3, WHITE); }
  for (const q of [-1, 1]) b.line(cx - Math.sin(m.bank) * 138, cy - Math.cos(m.bank) * 138, cx - Math.sin(m.bank + q * -0.08) * 120, cy - Math.cos(m.bank + q * -0.08) * 120, 5, AMBER);
  const fx = cx + (m.fpvX / RAD) * 8.2;
  const fy = cy - (m.fpvY / RAD) * 8.2;
  b.arc(fx, fy, 11, 0, 6.2832, 4, GREEN); b.line(fx - 28, fy, fx - 11, fy, 4, GREEN); b.line(fx + 11, fy, fx + 28, fy, 4, GREEN); b.line(fx, fy - 11, fx, fy - 23, 4, GREEN);
  wings(b, cx, cy, 0.7);
  tape(b, x + 14, 136, 98, 264, m.kt, 10, 31, -1, 'KT');
  tape(b, x + w - 124, 136, 110, 264, m.ft, 100, 31, 1, 'FT');
  b.clip(x + 4, 450, w - 8, H - 458);
  for (let i = -6; i <= 6; i++) {
    const d = (Math.round(m.hdg / 5) + i) * 5;
    const u = cx + (d - m.hdg) * 8;
    b.line(u, 456, u, d % 10 ? 466 : 476, 3, WHITE);
    if (d % 10 === 0 && Math.abs(u - cx) > 58) b.text(three(d), u, 496, 18, WHITE);
  }
  b.box(cx - 44, 472, 88, 46, INK, 5); b.box(cx - 44, 472, 88, 46, CYAN, 5, 3); b.text(three(m.hdg), cx, 495, 25, CYAN, 0, 1.1);
  b.text(`M ${m.mach.toFixed(2)}`, x + 20, 566, 24, WHITE, -1); b.text(`G ${m.g.toFixed(1)}`, cx, 566, 24, m.g > 6 ? AMBER : WHITE); b.text(`${m.vsFpm >= 0 ? '+' : ''}${comma(Math.round(m.vsFpm / 50) * 50)}`, x + w - 20, 566, 24, Math.abs(m.vsFpm) > 80 ? CYAN : DIM, 1);

  // Engine
  const ex = 1054, ew = 474, ax = ex + 116, ay = 214, r = 88;
  pane(b, ex, ew, 'ENGINE', '');
  const at = (t) => (-135 + 270 * Math.min(1.5, Math.max(0, t)) / 1.5) * RAD;
  b.arc(ax, ay, r, at(0), at(1.5), 3, RULE); b.arc(ax, ay, r, at(1), at(1.5), 7, [...AMBER, 0.55]);
  b.arc(ax, ay, r - 12, at(0), at(m.spool), 13, GREEN);
  if (m.burner > 0.02) b.arc(ax, ay, r - 12, at(1), at(1 + m.burner * 0.5), 13, AMBER);
  for (const t of [0, 0.25, 0.5, 0.75, 1, 1.5]) b.line(ax + Math.sin(at(t)) * (r - 4), ay - Math.cos(at(t)) * (r - 4), ax + Math.sin(at(t)) * (r + 10), ay - Math.cos(at(t)) * (r + 10), 3, WHITE);
  b.text(String(Math.round(m.spool * 100 + m.burner * 50)), ax, ay, 34, WHITE, 0, 1.1); b.text('% THRUST', ax, ay + 62, 14, DIM);
  const rows = [['THROTTLE', `${Math.round(m.throttle * 100)} %`, WHITE], ['REHEAT', m.burner > 0.02 ? 'ON' : 'OFF', m.burner > 0.02 ? AMBER : DIM], ['OUTSIDE', `${Math.round(m.oat)}°C`, WHITE], ['CABIN', `${m.cabinKft.toFixed(1)} KFT`, m.cabinKft > 24 ? RED : WHITE], ['GEAR', m.gear > 0.98 ? 'DOWN' : m.gear < 0.02 ? 'UP' : 'MOVING', m.gear > 0.98 ? GREEN : m.gear < 0.02 ? DIM : AMBER]];
  rows.forEach(([t, v, c], i) => { b.text(t, ex + 230, 118 + i * 41, 15, DIM, -1); b.text(v, ex + ew - 18, 118 + i * 41, 20, c, 1); });

  // Contacts, the nearest first
  b.line(ex + 10, 326, ex + ew - 10, 326, 2, RULE);
  b.text('CONTACTS', ex + 14, 348, 17, CYAN, -1); b.text('BRG', ex + 214, 348, 14, DIM, 1); b.text('NM', ex + 334, 348, 14, DIM, 1); b.text('FT', ex + ew - 18, 348, 14, DIM, 1);
  near.length = 0;
  for (const t of m.traffic) near.push([Math.hypot(t.e, t.n), t]);
  near.sort((a, c) => a[0] - c[0]);
  near.slice(0, 5).forEach(([d, t], i) => {
    const y = 388 + i * 43;
    const c = Math.abs(t.dh) < 300 && d < 5000 ? AMBER : GREEN;
    b.tilted(ex + 28, y, 15, 15, Math.PI / 4, c);
    b.text(three(Math.atan2(t.e, t.n) / RAD), ex + 214, y, 22, WHITE, 1); b.text((d / 1852).toFixed(1), ex + 334, y, 22, WHITE, 1); b.text(`${t.dh < 0 ? '-' : '+'}${comma(Math.abs(Math.round(t.dh * 0.328084) * 10))}`, ex + ew - 18, y, 22, c, 1);
  });
  if (!near.length) b.text('NONE IN RANGE', ex + ew / 2, 470, 20, DIM);
}

/** Everything the page shows, in half-pixel steps. */
export const panoramaSteps = (m) => [m.pitch * 900, m.bank * 500, m.kt * 6, m.ft * 0.6, m.hdg * 16, m.vsFpm / 25, m.g * 20, m.fpvY * 900, m.fpvX * 900, m.agl < 2500 ? m.agl / 4 : 0, m.mode, m.mach * 100, m.night * 40, m.spool * 200, m.burner * 100, m.throttle * 100, m.gear * 50, m.east / (m.range * 4), m.north / (m.range * 4), m.tick, m.gs];
