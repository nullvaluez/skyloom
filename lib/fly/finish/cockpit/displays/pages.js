import { PAGES, PAINTED } from './atlas.js';
import { AMBER, ball, comma, CYAN, DIM, GREEN, INK, PANE, RAD, RED, rose, RULE, tape, three, tremor, WHITE, wings } from './marks.js';
import { drawPanorama, panoramaSteps } from './panorama.js';
import { AIRLINE, AIRLINE_RULES } from './airline.js';
import { WARBIRD, WARBIRD_RULES } from './warbird.js';
import { JET, JET_RULES } from './jet.js';
import { LIGHT, LIGHT_RULES } from './light.js';

/** What each display page shows. Pixels of the page, y down. Every value comes from `m` (state.js); nothing is invented. */
const DRAW = {
  pcd: drawPanorama,
  pfd(b, m) {
    b.box(0, 0, 768, 768, INK);
    ball(b, 16, 72, 736, 516, m, 11, 0.30);
    b.clip(0, 0, 768, 768);
    const cx = 384;
    const cy = 330;
    b.arc(cx, cy, 212, -60 * RAD, 60 * RAD, 3, WHITE);
    for (const d of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) { const a = d * RAD; const l = d % 30 ? 12 : 22; b.line(cx + Math.sin(a) * 212, cy - Math.cos(a) * 212, cx + Math.sin(a) * (212 + l), cy - Math.cos(a) * (212 + l), 3, WHITE); }
    const a = -m.bank; // the pointer stays with the sky
    for (const q of [-1, 1]) b.line(cx + Math.sin(a) * 208, cy - Math.cos(a) * 208, cx + Math.sin(a + q * 0.06) * 188, cy - Math.cos(a + q * 0.06) * 188, 5, AMBER);
    b.clip(180, 80, 408, 500);
    const fx = cx + (m.fpvX / RAD) * 11;
    const fy = cy - (m.fpvY / RAD) * 11;
    b.arc(fx, fy, 13, 0, 6.2832, 4, GREEN); b.line(fx - 34, fy, fx - 13, fy, 4, GREEN); b.line(fx + 13, fy, fx + 34, fy, 4, GREEN); b.line(fx, fy - 13, fx, fy - 27, 4, GREEN);
    wings(b, cx, cy, 1);
    tape(b, 28, 130, 122, 400, m.kt, 10, 29, -1, 'KT');
    tape(b, 612, 130, 132, 400, m.ft, 100, 29, 1, 'FT');
    // vertical speed beside the height tape
    b.clip(560, 130, 60, 400);
    const vs = Math.max(-1, Math.min(1, m.vsFpm / 6000));
    b.line(600, 330, 600, 330 - vs * 190, 7, Math.abs(m.vsFpm) > 80 ? CYAN : DIM);
    for (let i = -3; i <= 3; i++) b.line(592, 330 - i * 63, 606, 330 - i * 63, 2, WHITE);
    b.clip(0, 588, 768, 180);
    b.box(0, 588, 768, 180, PANE);
    for (let i = -7; i <= 7; i++) {
      const d = (Math.round(m.hdg / 5) + i) * 5;
      const x = cx + (d - m.hdg) * 11;
      b.line(x, 594, x, d % 10 ? 606 : 618, 3, WHITE);
      if (d % 10 === 0 && Math.abs(x - cx) > 70) b.text(three(d), x, 644, 21, WHITE);
    }
    b.box(cx - 54, 614, 108, 60, INK, 5); b.box(cx - 54, 614, 108, 60, CYAN, 5, 3); b.text(three(m.hdg), cx, 644, 32, CYAN, 0, 1.1);
    b.clip(0, 0, 768, 768);
    b.text(`${m.vsFpm >= 0 ? '+' : ''}${comma(Math.round(m.vsFpm / 50) * 50)} FPM`, 740, 716, 21, Math.abs(m.vsFpm) > 80 ? CYAN : DIM, 1);
    b.text(`G ${m.g.toFixed(1)}`, 28, 716, 21, m.g > 6 ? AMBER : WHITE, -1);
    b.box(0, 0, 768, 62, PANE); b.line(0, 63, 768, 63, 2, RULE);
    b.text('ATT', 28, 32, 21, CYAN, -1); b.text(m.mode, cx, 32, 21, GREEN); b.text(`M ${m.mach.toFixed(2)}`, 740, 32, 21, WHITE, 1);
    if (m.agl < 2500) { b.box(cx - 78, 532, 156, 46, [...INK, 0.8], 5); b.text(`R ${comma(m.agl)}`, cx, 555, 24, m.agl < 500 ? AMBER : GREEN); }
  },
  nav(b, m) {
    b.box(0, 0, 768, 768, INK);
    const cx = 384;
    rose(b, cx, 404, 296, m, [0, 62, 768, 706]);
    b.clip(0, 0, 768, 768);
    b.box(0, 712, 768, 56, [...INK, 0.8]);
    b.box(cx - 52, 74, 104, 50, INK, 5); b.box(cx - 52, 74, 104, 50, CYAN, 5, 3); b.text(three(m.hdg), cx, 99, 27, CYAN, 0, 1.1);
    b.box(0, 0, 768, 62, PANE); b.line(0, 63, 768, 63, 2, RULE);
    b.text('MAP', 28, 32, 21, CYAN, -1); b.text(m.place, cx, 32, 21, WHITE); b.text(`${m.range} NM`, 740, 32, 21, WHITE, 1);
    b.text(`TRK ${three(m.trk)}`, 28, 740, 21, WHITE, -1); b.text(`GS ${Math.round(m.gs)}`, 740, 740, 21, GREEN, 1);
  },
  stby(b, m) {
    b.box(0, 0, 384, 384, INK);
    ball(b, 78, 30, 228, 270, m, 5.4, 0.32);
    b.clip(0, 0, 384, 384);
    wings(b, 192, 165, 0.72);
    b.box(0, 138, 78, 54, INK); b.box(2, 138, 76, 54, WHITE, 4, 3); b.text(String(Math.round(m.kt)), 40, 165, 24, WHITE);
    b.box(306, 138, 78, 54, INK); b.box(306, 138, 76, 54, WHITE, 4, 3); b.text(comma(m.ft), 344, 165, m.ft >= 9999.5 ? 13 : 15, WHITE);
    b.text(three(m.hdg), 192, 342, 30, WHITE);
  },
  ufc(b, m) {
    b.box(0, 0, 512, 176, [0.008, 0.022, 0.016]);
    b.text(m.lat, 22, 40, 27, GREEN, -1); b.text(m.lon, 490, 40, 27, GREEN, 1);
    b.text(`OAT ${Math.round(m.oat)}°`, 22, 90, 27, GREEN, -1); b.text(m.wind, 490, 90, 27, GREEN, 1);
    b.text(`TIME ${m.clock}`, 22, 140, 27, GREEN, -1); b.text(`HDG ${three(m.hdg)}`, 490, 140, 27, GREEN, 1);
  },
};
/** A round dial: 270 degrees of scale from the lower left. */
function dial(value, min, max, marks, label, warn = Infinity) {
  return (b) => {
    b.box(0, 0, 256, 256, [0.010, 0.011, 0.012]);
    const at = (t) => (-135 + 270 * Math.min(1.02, Math.max(-0.02, t))) * RAD;
    if (Number.isFinite(warn)) b.arc(128, 128, 112, at((warn - min) / (max - min)), at(1), 8, RED);
    for (let i = 0; i <= marks * 2; i++) {
      const t = i / (marks * 2);
      const a = at(t);
      b.line(128 + Math.sin(a) * 116, 128 - Math.cos(a) * 116, 128 + Math.sin(a) * (i % 2 ? 104 : 96), 128 - Math.cos(a) * (i % 2 ? 104 : 96), i % 2 ? 3 : 5, WHITE);
      if (i % 2 === 0) { const n = min + (max - min) * t; b.text(max < 3 ? n.toFixed(1) : String(Math.round(n)), 128 + Math.sin(a) * 73, 128 - Math.cos(a) * 73, 20, WHITE); }
    }
    b.text(label, 128, 216, 17, DIM);
    const a = at((value - min) / (max - min)) + 2 * Math.PI * tremor.by;
    b.line(128 - Math.sin(a) * 22, 128 + Math.cos(a) * 22, 128 + Math.sin(a) * 88, 128 - Math.cos(a) * 88, 8, WHITE);
    b.disc(128, 128, 15, [0.05, 0.05, 0.055]);
  };
}
DRAW.dial0 = (b, m) => dial(m.g, -4, 10, 7, 'G', 9)(b);
DRAW.dial1 = (b, m) => dial(m.spool * 100, 0, 100, 5, '% RPM')(b);
DRAW.dial2 = (b, m) => dial(m.mach, 0, 2, 4, 'MACH')(b);
DRAW.dial4 = (b, m) => dial(m.cabinKft, 0, 40, 4, 'CABIN KFT', 25)(b);
DRAW.dial3 = (b, m) => {
  b.box(0, 0, 256, 256, [0.010, 0.011, 0.012]);
  for (let i = -5; i <= 5; i++) {
    const d = (Math.round(m.hdg / 10) + i) * 10;
    const x = 128 + (d - m.hdg) * 3.1;
    b.line(x, 150, x, d % 30 ? 166 : 178, 4, WHITE);
    if (d % 30 === 0) { const q = ((d % 360) + 360) % 360; b.text(q % 90 ? String(q / 10) : 'NESW'[q / 90], x, 118, 32, WHITE, 0, 1.2); }
  }
  b.line(128, 70, 128, 190, 4, AMBER);
};

Object.assign(DRAW, AIRLINE, WARBIRD, JET, LIGHT, { isfd: DRAW.stby, cdu: DRAW.ufc });

/** How often a page may redraw, and what must have moved: half a pixel is the least anybody can see. */
const RULES = {
  pcd: [60, panoramaSteps],
  pfd: [60, (m) => [m.pitch * 1200, m.bank * 700, m.kt * 6, m.ft * 0.6, m.hdg * 20, m.vsFpm / 25, m.g * 20, m.fpvY * 1200, m.fpvX * 1200, m.agl < 2500 ? m.agl / 4 : 0, m.mode, m.mach * 100, m.night * 40]],
  nav: [30, (m) => [m.hdg * 10, m.east / (m.range * 4), m.north / (m.range * 4), m.tick, m.gs]],
  stby: [30, (m) => [m.night * 40, m.pitch * 600, m.bank * 300, m.kt, m.ft / 4, m.hdg]],
  ufc: [2, (m) => [m.clock, m.oat, m.lat, m.lon, Math.round(m.hdg)]],
  dial0: [30, (m) => [m.g * 30]], dial1: [30, (m) => [m.spool * 200]], dial2: [15, (m) => [m.mach * 150]], dial3: [30, (m) => [m.hdg * 6]], dial4: [2, (m) => [m.cabinKft * 10]],
};
Object.assign(RULES, AIRLINE_RULES, WARBIRD_RULES, JET_RULES, LIGHT_RULES, { isfd: RULES.stby, cdu: RULES.ufc });
const OWN_NIGHT = /^[ws]-/;
const OTHERS = 2; // pages a frame beside the first one
const last = new WeakMap();
/** Queues the pages that have something new to show: the first of `names` whenever it has, the others in turns, so that a frame never paints them all. */
const NEEDLES = /^(j-(?!radar|clock|adi|hsi)|w-(?!clock|horizon|gyro)|dial)/; // what hangs on a spindle, not on a gyroscope
export function drawPages(batch, names, m, now) {
  let memory = last.get(batch);
  if (!memory) last.set(batch, (memory = { turn: 0, pages: {} }));
  const paint = (name) => {
    const [hz, watch] = RULES[name];
    const saved = (memory.pages[name] ??= { at: -Infinity, seen: [] });
    if (now - saved.at < 1000 / hz - 2) return 0;
    const { seen, at } = saved;
    const shakes = m.shake > 0.03 && NEEDLES.test(name);
    let same = !shakes && seen.night === Math.round(m.night * 24);
    seen.night = Math.round(m.night * 24);
    watch(m).forEach((value, i) => { const q = typeof value === 'number' ? Math.round(value) : value; if (seen[i] !== q) { seen[i] = q; same = false; } });
    if (same) return 0;
    saved.at = now;
    const [x, y, w, h] = PAGES[name];
    batch.origin(x, y);
    batch.clip(0, 0, w, h);
    batch.tint = PAINTED.test(name) && !OWN_NIGHT.test(name) ? m.dial : null;
    tremor.by = shakes ? 0.007 * m.shake * (Math.sin(now * 0.071 + x) + 0.6 * Math.sin(now * 0.127 + 2 * x)) : 0;
    DRAW[name](batch, m);
    tremor.by = 0;
    batch.tint = null;
    return at > 0 ? 1 : 0; // the very first picture of a page does not wait
  };
  paint(names[0]);
  const n = names.length - 1;
  const from = memory.turn;
  for (let i = 0, left = OTHERS; i < n && left > 0; i++) {
    const k = (from + i) % n;
    if (paint(names[k + 1])) { left--; memory.turn = k + 1; }
  }
}
