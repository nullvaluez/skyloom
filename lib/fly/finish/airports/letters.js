/**
 * Letters and digits for gate numbers and the signs beside the taxiways, drawn as strokes (no font file) in a box 10 wide
 * and 14 high, kept as a distance: 8 x 5 cells of 48 x 64, .5 on the outline.
 */
const arc = (x, y, rx, ry, from, to, n = 10) => Array.from({ length: n + 1 }, (_, i) => { const a = ((from + ((to - from) * i) / n) * Math.PI) / 180; return [x + Math.cos(a) * rx, y + Math.sin(a) * ry]; });
const O = [...arc(5, 9.2, 3.9, 3.8, 0, 180), ...arc(5, 4.8, 3.9, 3.8, 180, 360), [8.9, 9.2]];
const SHAPES = {
  0: [O], 1: [[[2.2, 10.4], [5.4, 13], [5.4, 1]]], 2: [[...arc(5, 9.3, 3.8, 3.7, 170, -20), [1.2, 1], [8.9, 1]]], 3: [[...arc(4.9, 10, 3.6, 3, 160, -80), [4.4, 7.2]], [[4.4, 7.2], ...arc(4.8, 4.1, 4, 3.1, 80, -165)]], 4: [[[7, 1], [7, 13], [1, 4.4], [9.4, 4.4]]],
  5: [[[8.4, 13], [2.2, 13], [1.6, 7.4], ...arc(4.9, 5, 3.9, 4, 130, -165)]], 6: [[[7.8, 12.6], ...arc(5.4, 8.2, 4.2, 4.8, 80, 180), ...arc(5, 4.7, 3.8, 3.7, 180, 540)]], 7: [[[1.2, 13], [8.8, 13], [3.8, 1]]], 8: [[...arc(5, 10.1, 3.4, 2.9, -90, 270)], [...arc(5, 4.2, 4, 3.2, 90, 450)]], 9: [[[2.2, 1.4], ...arc(4.6, 5.8, 4.2, 4.8, -100, 0), ...arc(5, 9.3, 3.8, 3.7, 0, 360)]],
  A: [[[0.9, 1], [5, 13], [9.1, 1]], [[2.4, 4.9], [7.6, 4.9]]], B: [[[1.6, 1], [1.6, 13], [5.4, 13], ...arc(5.4, 10.1, 3.1, 2.9, 90, -90, 7), [1.6, 7.2]], [[5.4, 7.2], ...arc(5.4, 4.1, 3.6, 3.1, 90, -90, 7), [1.6, 1]]], C: [[...arc(5.2, 9, 4, 4, 25, 180), ...arc(5.2, 5, 4, 4, 180, 335)]], D: [[[1.6, 1], [1.6, 13], [4.6, 13], ...arc(4.6, 9, 4.2, 4, 90, 0, 6), ...arc(4.6, 5, 4.2, 4, 0, -90, 6), [1.6, 1]]],
  E: [[[8.6, 13], [1.6, 13], [1.6, 1], [8.6, 1]], [[1.6, 7.2], [7.6, 7.2]]], F: [[[8.6, 13], [1.6, 13], [1.6, 1]], [[1.6, 7.1], [7.4, 7.1]]], G: [[...arc(5.1, 9, 4, 4, 30, 180), ...arc(5.1, 5, 4, 4, 180, 350), [9.1, 6.6], [5.6, 6.6]]], H: [[[1.5, 1], [1.5, 13]], [[8.5, 1], [8.5, 13]], [[1.5, 7.1], [8.5, 7.1]]], I: [[[5, 1], [5, 13]]], J: [[[7.6, 13], [7.6, 5], ...arc(4.4, 4.6, 3.2, 3.6, 0, -170, 8)]],
  K: [[[1.6, 1], [1.6, 13]], [[8.8, 13], [1.9, 6]], [[4.1, 8.3], [9, 1]]], L: [[[1.8, 13], [1.8, 1], [8.6, 1]]], M: [[[1, 1], [1, 13], [5, 5.4], [9, 13], [9, 1]]], N: [[[1.4, 1], [1.4, 13], [8.6, 1], [8.6, 13]]], O: [O], P: [[[1.6, 1], [1.6, 13], [5.4, 13], ...arc(5.4, 9.8, 3.4, 3.2, 90, -90, 7), [1.6, 6.6]]], Q: [O, [[5.8, 4], [9.2, 0.6]]], R: [[[1.6, 1], [1.6, 13], [5.4, 13], ...arc(5.4, 10, 3.3, 3, 90, -90, 7), [1.6, 7]], [[5.2, 7], [9, 1]]],
  S: [[...arc(5, 10, 3.6, 3, 30, 230), ...arc(5, 4.1, 3.9, 3.1, 60, -150)]], T: [[[0.9, 13], [9.1, 13]], [[5, 13], [5, 1]]], U: [[[1.4, 13], [1.4, 5], ...arc(5, 4.8, 3.6, 3.8, 180, 360), [8.6, 13]]], V: [[[1, 13], [5, 1], [9, 13]]], W: [[[0.6, 13], [2.8, 1], [5, 9.4], [7.2, 1], [9.4, 13]]], X: [[[1.2, 13], [8.8, 1]], [[8.8, 13], [1.2, 1]]], Y: [[[1, 13], [5, 6.8], [9, 13]], [[5, 6.8], [5, 1]]], Z: [[[1.2, 13], [8.8, 13], [1.2, 1], [8.8, 1]]],
  '-': [[[2.2, 7], [7.8, 7]]], '>': [[[1, 7], [9, 7]], [[5.4, 10.8], [9.2, 7], [5.4, 3.2]]],
};
const LIST = [...'0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ->'], ACROSS = 8, DOWN = 5;
export const LETTERS = { across: ACROSS, down: DOWN, w: 48, h: 64 };

export function letterAtlas() {
  const { w, h } = LETTERS, W = w * ACROSS, out = new Uint8Array(W * h * DOWN);
  LIST.forEach((c, g) => {
    const gx = (g % ACROSS) * w, gy = Math.floor(g / ACROSS) * h, lines = SHAPES[c];
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = ((i + 0.5) / w) * 12 - 1, y = ((j + 0.5) / h) * 16 - 1; let d = 1e9;
      for (const l of lines) for (let k = 1; k < l.length; k++) { const [ax, ay] = l[k - 1], dx = l[k][0] - ax, dy = l[k][1] - ay, t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); d = Math.min(d, Math.hypot(x - ax - dx * t, y - ay - dy * t)); }
      out[(gy + j) * W + gx + i] = Math.round(255 * Math.min(1, Math.max(0, 0.5 + (1.05 - d) / 4)));
    }
  });
  return out;
}
/** Up to four characters as one number, first one lowest; 0 is a blank. */
export const spell = (text) => { let n = 0; [...String(text ?? '').toUpperCase()].filter((c) => LIST.includes(c)).slice(0, 4).forEach((c, i) => { n += (LIST.indexOf(c) + 1) * 40 ** i; }); return n; };

/** float letters(float text, vec2 q, float ratio): q in 0..1 over a board `ratio` times as wide as high; how much of the pixel is ink. Needs uLetters. */
export const LETTERS_GLSL = /* glsl */ `
uniform sampler2D uLetters;
float letters(float text, vec2 q, float ratio) {
  int n = 0; vec4 c = vec4(0.); float t = text; for (int i = 0; i < 4; i++) { float k = mod(t, 40.); if (k < .5) break; c[i] = k; n++; t = floor(t / 40.); } if (n == 0) return 0.;
  float tall = min(.78, .92 * ratio / (float(n) * .80)), wide = tall * .75, x = (q.x - .5) * ratio + wide * float(n) * .5 * 1.04, i = floor(x / (wide * 1.04)); if (i < 0. || i >= float(n)) return 0.;
  vec2 p = vec2(x / (wide * 1.04) - i, (q.y - .5) / tall + .5); if (p.y < 0. || p.y > 1.) return 0.; float g = c[int(i)] - 1.;
  vec2 uv = (vec2(mod(g, ${ACROSS}.), floor(g / ${ACROSS}.)) + clamp(p, .02, .98)) / vec2(${ACROSS}., ${DOWN}.); float d = textureLod(uLetters, uv, 0.).r - .5, w = max(length(vec2(dFdx(q.y), dFdy(q.y))) / tall * 4., .01);
  return clamp(d / w + .5, 0., 1.);
}`;
