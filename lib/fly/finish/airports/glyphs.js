/**
 * Runway numerals and letters after FAA AC 150/5340-1: 20 by 60 ft, strokes of 5 ft. Drawn as strokes and kept as a
 * distance, 8 x 2 cells of 64 x 128, .5 on the outline, 4 m either way over the whole range. Row 0 is the bottom.
 */
const arc = (x, y, r, from, to) => Array.from({ length: 13 }, (_, i) => { const a = ((from + ((to - from) * i) / 12) * Math.PI) / 180; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; });
const flip = (lines) => lines.map((l) => l.map(([x, y]) => [20 - x, 60 - y]));
const SIX = [[...arc(10, 50, 7.5, 15, 180), ...arc(10, 10, 7.5, 180, 360), ...arc(10, 27, 7.5, 0, 180)]];
const GLYPHS = [
  [[...arc(10, 50, 7.5, 0, 180), ...arc(10, 10, 7.5, 180, 360), [17.5, 50]]],
  [[[10, 2.5], [10, 57.5], [4.5, 50]]],
  [[...arc(10, 50, 7.5, 175, 0), [17.2, 43], [3, 6], [3, 2.5], [17.5, 2.5]]],
  [[...arc(10, 50, 7.5, 170, 0), [17.5, 40], [15, 33.5], [8, 31.5]], [[8, 31.5], [15, 29], [17.5, 22], ...arc(10, 10, 7.5, 0, -170)]],
  [[[13.5, 2.5], [13.5, 57.5], [2.5, 19], [17.5, 19]]],
  [[[17, 57.5], [4, 57.5], [3.2, 33.5], ...arc(10, 28, 7.5, 140, 0), ...arc(10, 10, 7.5, 0, -170)]],
  SIX,
  [[[2.5, 57.5], [17.5, 57.5], [7, 2.5]]],
  [[...arc(10, 50.2, 6.8, 0, 180), ...arc(10, 39.3, 6.8, 180, 360), [16.8, 50.2]], [...arc(10, 24, 7.5, 0, 180), ...arc(10, 10, 7.5, 180, 360), [17.5, 24]]],
  flip(SIX),
  [[[2.5, 57.5], [2.5, 2.5], [17.5, 2.5]]],
  [[[2.5, 2.5], [2.5, 57.5], [9, 57.5], ...arc(10, 50, 7.5, 90, 0), ...arc(10, 38, 7.5, 0, -90), [2.5, 30.5]], [[9, 30.5], [17.5, 2.5]]],
  [[...arc(10, 50, 7.5, 5, 180), ...arc(10, 10, 7.5, 180, 355)]],
];
const INDEX = { L: 10, R: 11, C: 12 };
export const CELLS = [8, 2], CELL = [64, 128];

export function glyphAtlas() {
  const w = CELLS[0] * CELL[0], out = new Uint8Array(w * CELLS[1] * CELL[1]), FOOT = 0.3048;
  GLYPHS.forEach((lines, g) => {
    const gx = (g % 8) * CELL[0], gy = Math.floor(g / 8) * CELL[1];
    for (let j = 0; j < CELL[1]; j++) for (let i = 0; i < CELL[0]; i++) {
      const x = (((i + 0.5) / CELL[0] - 0.125) / 0.75) * 20, y = (((j + 0.5) / CELL[1] - 0.0625) / 0.875) * 60;
      let d = 1e9;
      for (const l of lines) for (let k = 1; k < l.length; k++) {
        const [ax, ay] = l[k - 1], dx = l[k][0] - ax, dy = l[k][1] - ay, t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
        d = Math.min(d, Math.hypot(x - ax - dx * t, y - ay - dy * t));
      }
      out[(gy + j) * w + gx + i] = Math.round(255 * Math.min(1, Math.max(0, 0.5 + ((2.5 - d) * FOOT) / 8)));
    }
  });
  return out;
}

/** "22L" as the three numbers the shader unpacks. The FAA paints 4L where ICAO paints 04L. */
export function designator(name, faa) {
  const m = /^(\d{1,2})([LRC]?)$/.exec(name ?? '');
  if (!m) return 0;
  const n = Number(m[1]), tens = Math.floor(n / 10), first = tens || !faa ? tens + 1 : 0;
  return first + 32 * ((n % 10) + 1) + 1024 * (m[2] ? INDEX[m[2]] + 1 : 0);
}
