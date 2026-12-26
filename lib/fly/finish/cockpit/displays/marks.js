/** Colours and marks the display pages share. Pixels of the page, y down. */
export const WHITE = [0.90, 0.95, 0.97], DIM = [0.52, 0.62, 0.68], CYAN = [0.36, 0.86, 0.98], GREEN = [0.36, 1, 0.58], AMBER = [1, 0.72, 0.20], MAGENTA = [0.98, 0.52, 0.96], RED = [1, 0.25, 0.18];
export const INK = [0.012, 0.020, 0.028], PANE = [0.030, 0.050, 0.066], RULE = [0.24, 0.36, 0.43];
/** The ball's two fields by day and by night: full colour on a flight deck, two steps darker with thin lines in a fighter, where the world outside must stay the brightest thing. */
export const DECK = { sky: [0.16, 0.45, 0.80], soil: [0.50, 0.30, 0.15], skyNight: [0.055, 0.165, 0.33], soilNight: [0.215, 0.122, 0.060], line: 3, chart: 1 };
export const CALM = { sky: [0.070, 0.215, 0.41], soil: [0.235, 0.145, 0.080], skyNight: [0.034, 0.105, 0.215], soilNight: [0.135, 0.080, 0.042], line: 2, chart: 0.62 };
export const RAD = Math.PI / 180;
/** by: how far a needle stands beside its figure this moment, turns, because the panel shakes (pages.js). */
export const tremor = { by: 0 };
export const three = (d) => String(((Math.round(d) % 360) + 360) % 360).padStart(3, '0');
export const comma = (n) => (n < 0 ? '-' : '') + String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+$)/g, ',');

/** By night the two big fields of the ball sink towards ink, so the page never outshines the city. */
const field = (day, night, n) => day.map((c, i) => c + (night[i] - c) * n);
export function ball(b, x, y, w, h, m, scale, ladder) {
  const { look } = m;
  const cx = x + w / 2;
  const cy = y + h / 2;
  b.clip(x, y, w, h);
  b.box(x, y, w, h, field(look.sky, look.skyNight, m.night));
  const s = Math.sin(m.bank);
  const c = Math.cos(m.bank);
  const at = (u, v) => [cx + c * u + s * v, cy - s * u + c * v]; // u along the horizon to the right, v down, turned with the world
  const drop = (m.pitch / RAD) * scale;
  const [hx, hy] = at(0, drop);
  b.half(hx, hy, -m.bank, 300, field(look.soil, look.soilNight, m.night));
  const seg = (u, v, u2, v2, width, color) => { const p = at(u, v); const q = at(u2, v2); b.line(p[0], p[1], q[0], q[1], width, color); };
  seg(-w, drop, w, drop, look.line, WHITE);
  for (let d = -90; d <= 90; d += 5) {
    const v = drop - d * scale;
    if (!d || Math.abs(v) > h * ladder) continue;
    const u = d % 10 ? w * 0.045 : w * 0.095;
    seg(-u, v, u, v, look.line, WHITE);
    if (d % 10 === 0) for (const q of [-1, 1]) { const p = at(q * (u + 26), v); b.text(String(Math.abs(d)), p[0], p[1], 17, WHITE); }
  }
}
export function wings(b, cx, cy, k) {
  for (const [w, c] of [[11, INK], [6, AMBER]]) for (const q of [-1, 1]) { b.line(cx + q * 118 * k, cy, cx + q * 46 * k, cy, w * k, c); b.line(cx + q * 46 * k, cy, cx + q * 46 * k, cy + 18 * k, w * k, c); }
  b.disc(cx, cy, 5 * k, AMBER);
}
export function tape(b, x, y, w, h, value, step, px, side, label) {
  const mid = y + h / 2;
  b.clip(x, y, w, h);
  b.box(x, y, w, h, [...INK, 0.55]);
  const edge = side < 0 ? x + w : x;
  const n0 = Math.round(value / step);
  for (let i = -6; i <= 6; i++) {
    const n = n0 + i;
    if (n < 0) continue;
    const v = mid + (value / step - n) * px;
    b.line(edge, v, edge + side * (n % 2 ? 10 : 18), v, 3, WHITE);
    if (n % 2 === 0) b.text(comma(n * step), side < 0 ? x + w - 24 : x + 24, v, 18, WHITE, side < 0 ? 1 : -1);
  }
  b.clip(x - 8, y - 40, w + 16, h + 80);
  b.box(x - 4, mid - 27, w + 8, 54, INK, 5);
  b.box(x - 4, mid - 27, w + 8, 54, GREEN, 5, 3);
  b.text(comma(value), x + w / 2, mid, value >= 9999.5 ? 21 : 25, GREEN, 0, 1.1);
  b.text(label, x + w / 2, y - 18, 17, WHITE);
}
/** The world from above, heading up: a compass rose of radius r round (cx, cy), places and traffic inside it. */
export function rose(b, cx, cy, r, m, clip) {
  const h = m.hdg * RAD;
  b.clip(...clip);
  if (m.chart) { const tone = m.look.chart * (1 - 0.45 * m.night); b.map(cx, cy, (r * m.chart.half) / (m.range * 1852), h, m.chart, [tone, tone, tone]); }
  b.arc(cx, cy, r, 0, 6.2832, 3, WHITE);
  for (const k of [1 / 3, 2 / 3]) b.arc(cx, cy, r * k, 0, 6.2832, 2, m.chart ? DIM : RULE);
  for (let d = 0; d < 360; d += 10) {
    const a = d * RAD - h;
    const l = d % 30 ? 12 : 22;
    b.line(cx + Math.sin(a) * r, cy - Math.cos(a) * r, cx + Math.sin(a) * (r - l), cy - Math.cos(a) * (r - l), d % 30 ? 2 : 4, WHITE);
    if (d % 30 === 0) b.text(d % 90 ? String(d / 10) : 'NESW'[d / 90], cx + Math.sin(a) * (r - 46), cy - Math.cos(a) * (r - 46), d % 90 ? 21 : 26, d ? WHITE : AMBER, 0, d % 90 ? 1 : 1.2);
  }
  const k = r / (m.range * 1852);
  const spot = (e, n) => [cx + (Math.cos(h) * e - Math.sin(h) * n) * k, cy - (Math.sin(h) * e + Math.cos(h) * n) * k]; // metres east and north
  const named = [];
  for (const p of m.places) {
    const [x, y] = spot(p.e, p.n);
    if (Math.hypot(x - cx, y - cy) > r - 60 || Math.hypot(x - cx, y - cy) < 44 || named.some((o) => Math.abs(o - y) < 34)) continue;
    named.push(y);
    b.box(x - 6, y - 6, 12, 12, CYAN, 0, 3); b.text(p.name, x + (x > cx ? -14 : 14), y - 18, 17, WHITE, x > cx ? 1 : -1);
  }
  for (const t of m.traffic) {
    const [x, y] = spot(t.e, t.n);
    if (Math.hypot(x - cx, y - cy) > r - 8) continue;
    const c = Math.abs(t.dh) < 300 && Math.hypot(t.e, t.n) < 5000 ? AMBER : GREEN;
    b.tilted(x, y, 14, 14, Math.PI / 4, c); b.text(`${t.dh < 0 ? '-' : '+'}${String(Math.min(99, Math.round(Math.abs(t.dh) * 0.0328))).padStart(2, '0')}`, x, y + (t.dh < 0 ? 22 : -22), 14, c);
  }
  b.line(cx, cy - 26, cx, cy - r + 60, 3, MAGENTA);
  b.line(cx, cy - 20, cx, cy + 26, 7, WHITE); b.line(cx - 22, cy + 4, cx + 22, cy + 4, 7, WHITE); b.line(cx - 10, cy + 22, cx + 10, cy + 22, 5, WHITE);
}
