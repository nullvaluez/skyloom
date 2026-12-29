/**
 * What is painted on lorries and buses one stands beside (cars.js): rivets and the bulges of the sheet between them, the dots of a sign, numbers, tape, and what one sees through the panes of a bus.
 * All of it by place in the car's own metres (x right, y up, -z ahead), no picture is loaded.
 */
const SIGNS = {
  0: '01110 10001 10011 10101 11001 10001 01110', 1: '00100 01100 00100 00100 00100 00100 01110', 2: '01110 10001 00001 00010 00100 01000 11111', 3: '11111 00010 00100 00010 00001 10001 01110', 4: '00010 00110 01010 10010 11111 00010 00010',
  5: '11111 10000 11110 00001 00001 10001 01110', 6: '00110 01000 10000 11110 10001 10001 01110', 7: '11111 00001 00010 00100 01000 01000 01000', 8: '01110 10001 10001 01110 10001 10001 01110', 9: '01110 10001 10001 01111 00001 00010 01100',
  A: '01110 10001 10001 11111 10001 10001 10001', C: '01110 10001 10000 10000 10000 10001 01110', D: '11100 10010 10001 10001 10001 10010 11100', E: '11111 10000 10000 11110 10000 10000 11111', I: '01110 00100 00100 00100 00100 00100 01110', L: '10000 10000 10000 10000 10000 10000 11111',
  M: '10001 11011 10101 10101 10001 10001 10001', N: '10001 10001 11001 10101 10011 10001 10001', O: '01110 10001 10001 10001 10001 10001 01110', P: '11110 10001 10001 11110 10000 10000 10000', R: '11110 10001 10001 11110 10100 10010 10001', S: '01111 10000 10000 01110 00001 00001 11110',
  T: '11111 00100 00100 00100 00100 00100 00100', W: '10001 10001 10001 10101 10101 10101 01010', X: '10001 10001 01010 00100 01010 10001 10001', Y: '10001 10001 10001 01010 00100 00100 00100', ' ': '00000 00000 00000 00000 00000 00000 00000',
};
/** Where a bus says it goes: words for anywhere, no line of any real town. */
const WORDS = ['CENTRAL', 'STATION', 'EXPRESS', 'TERMINAL', 'DOWNTOWN', 'CITY'], KEYS = Object.keys(SIGNS), bits = (t) => { const b = t.replaceAll(' ', ''); return `uvec2(${parseInt(b.slice(0, 20), 2)}u, ${parseInt(b.slice(20), 2)}u)`; };

export const TRUCK_GLSL = /* glsl */ `
const uvec2 CB_SIGNS[${KEYS.length}] = uvec2[](${KEYS.map((k) => bits(SIGNS[k])).join(', ')});
const int CB_WORDS[${WORDS.length * 8}] = int[](${WORDS.flatMap((w) => [...w.padEnd(8)].map((c) => KEYS.indexOf(c))).join(', ')});
/** Is there a dot of sign n in column x, 0..4 from the left, and row y, 0..6 from above? */
float cbDot(int n, ivec2 q) { if (n < 0 || q.x < 0 || q.x > 4 || q.y < 0 || q.y > 6) return 0.; int i = q.y * 5 + q.x; uvec2 s = CB_SIGNS[n]; return float(i < 20 ? s.x >> uint(19 - i) & 1u : s.y >> uint(34 - i) & 1u); }
int cbDigit(int number, int i, int n) { for (int k = i; k < n - 1; k++) number /= 10; return number % 10; }
float cbSeg(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0., 1.)); }
/** Of a bow about c: from is where its middle points, open: how much of it there is, as the cosine of half its angle. */
float cbBow(vec2 p, vec2 c, float r, vec2 from, float open) { vec2 q = p - c; float l = length(q); if (dot(q, from) >= open * l) return abs(l - r); float s = sqrt(1. - open * open); vec2 side = vec2(-from.y, from.x) * s; return min(length(q - r * (from * open + side)), length(q - r * (from * open - side))); }
/** How far a point is from the middle of the stroke of a figure 1 high and .56 wide, as on a road sign. */
float cbFigure(int n, vec2 p) {
  if (n == 9) { p = vec2(.56, 1.) - p; n = 6; }
  if (n == 0) { vec2 q = abs(p - vec2(.28, .5)) - vec2(0., .22); return abs(length(vec2(q.x, max(q.y, 0.))) - .20); }
  if (n == 1) return min(cbSeg(p, vec2(.32, .08), vec2(.32, .92)), cbSeg(p, vec2(.32, .92), vec2(.13, .76)));
  if (n == 2) return min(min(cbBow(p, vec2(.28, .71), .205, vec2(.18, .984), -.17), cbSeg(p, vec2(.465, .62), vec2(.08, .08))), cbSeg(p, vec2(.08, .08), vec2(.49, .08)));
  if (n == 3) return min(cbBow(p, vec2(.27, .705), .200, vec2(.75, .66), -.60), cbBow(p, vec2(.27, .295), .215, vec2(.75, -.66), -.60));
  if (n == 4) return min(min(cbSeg(p, vec2(.38, .08), vec2(.38, .92)), cbSeg(p, vec2(.38, .92), vec2(.06, .30))), cbSeg(p, vec2(.06, .30), vec2(.51, .30)));
  if (n == 5) return min(min(cbSeg(p, vec2(.46, .92), vec2(.14, .92)), cbSeg(p, vec2(.14, .92), vec2(.11, .52))), cbBow(p, vec2(.265, .33), .235, vec2(.87, -.02), -.62));
  if (n == 6) return min(abs(length(p - vec2(.28, .30)) - .215), cbBow(p, vec2(.92, .30), .855, vec2(-.94, .34), .942));
  if (n == 7) return min(cbSeg(p, vec2(.07, .92), vec2(.49, .92)), cbSeg(p, vec2(.49, .92), vec2(.20, .08)));
  return min(abs(length(p - vec2(.28, .715)) - .185), abs(length(p - vec2(.28, .295)) - .215));
}
/** A painted number of n digits, high metres high: p from its lower left corner (m), px: a pixel (m). 0..1: how much paint. */
float cbNumber(vec2 p, int number, int n, float high, float px) {
  vec2 g = p / high; if (px > .16 * high || g.y < -.1 || g.y > 1.1 || g.x < -.1 || g.x > float(n) * .70) return 0.;
  int k = clamp(int(g.x / .70), 0, n - 1); float soft = max(px / high, .012); return smoothstep(soft, -soft, cbFigure(cbDigit(number, k, n), g - vec2(float(k) * .70, 0.)) - .074);
}
/** The sign of a bus: its number large, where it goes smaller, in lamps 12.5 mm apart. p from the middle of the sign (m); wide: is there room for the word? -> how much light, 1: a lamp that burns. */
float cbSignLight(vec2 p, float dice, bool wide, float px) {
  vec2 g = vec2(p.x + (wide ? .955 : .225), .131 - p.y) / .0125; ivec2 c = ivec2(floor(g)); int line = 1 + int(fract(dice * 57.3) * 98.), word = int(fract(dice * 23.9) * ${WORDS.length}.) * 8; float on = 0.;
  if (c.x >= 0 && c.y >= 0) { int k = c.x / 18; if (k < 2) on = k == 0 && line < 10 ? 0. : cbDot(cbDigit(line, k, 2), ivec2(c.x % 18, c.y) / 3); else if (wide && c.x > 45 && c.y > 3) { int l = (c.x - 46) / 12; if (l < 8) on = cbDot(CB_WORDS[word + l], ivec2((c.x - 46) % 12, c.y - 4) / 2); } }
  float lens = smoothstep(.46, .30, length(fract(g) - .5)), far = px / .0125; return mix(on * mix(lens, .45, smoothstep(.3, .8, far)), wide ? .10 : .13, smoothstep(1.2, 3.5, far));
}
/**
 * Sheets on posts: every so many metres (post) a post behind the sheet, two rows of rivets on it, a joint on every second one; between them the sheet is never quite flat. q: along and up (m); lo, hi: the rails it ends at.
 * -> how the sheet leans along and up, and how dark it is there.
 */
vec3 cbSheet(vec2 q, float post, float lo, float hi, float px, float dice) {
  float i = floor(q.x / post + .5), x = q.x - i * post, near = 1. - smoothstep(.0022, .0065, px); vec2 lean = vec2(.010 * sin(6.2831853 * x / post), 0.) + .020 * (vec2(cbNoise(q * vec2(2.1, 1.3) + dice * 91.), cbNoise(q * vec2(1.7, 1.9) + 40. + dice * 57.)) - .5); float dark = 1.;
  bool joint = mod(i, 2.) < .5; float line = joint ? (1. - smoothstep(.0012, .0012 + px, abs(x))) * min(1., .0024 / px) : 0.; dark -= .75 * line;
  for (int k = 0; k < 2; k++) { // rivets on the post, then along both rails
    vec2 c = k == 0 ? vec2(abs(x) - (joint ? .020 : 0.), (fract(q.y / .076) - .5) * .076) : vec2((fract(q.x / .102) - .5) * .102, min(abs(q.y - lo - .022), abs(hi - .022 - q.y))); if (k == 0 && (q.y < lo + .03 || q.y > hi - .03)) continue;
    float d = length(c), in_ = 1. - smoothstep(.0062, .0074, d); vec2 way = k == 0 ? vec2(c.x * sign(x), c.y) : vec2(c.x, c.y * (abs(q.y - lo) < abs(hi - q.y) ? sign(q.y - lo - .022) : sign(q.y - hi + .022)));
    lean += way / .0066 * .75 * in_ * near; dark -= .30 * near * (1. - in_) * smoothstep(.0115, .0070, d) + (1. - near) * .025 * smoothstep(.03, .0, d);
  }
  float streak = cbNoise(vec2(q.x * 38. + dice * 700., q.y * .9)) * cbNoise(vec2(q.x * 7., 3.)); dark -= .20 * streak * streak * smoothstep(hi, lo, q.y); return vec3(lean, dark);
}

// ---- through a pane of a bus -----------------------------------------------------------------------------------------------------------------
float cbBlock(vec3 p, vec3 d, vec3 c, vec3 h) { vec3 a = (c - p) / d, b = abs(h / d); float n = max(max(a.x - b.x, a.y - b.y), a.z - b.z), f = min(min(a.x + b.x, a.y + b.y), a.z + b.z); return n < f && f > 0. ? max(n, 0.) : 1e3; }
float cbBall(vec3 p, vec3 d, vec3 c, vec3 r) { vec3 o = (p - c) / r, e = d / r; float a = dot(e, e), b = dot(o, e), q = b * b - a * (dot(o, o) - 1.); return q < 0. ? 1e3 : (-b - sqrt(q)) / a > 0. ? (-b - sqrt(q)) / a : 1e3; }
/** The light on something round behind a pane: from the lamps over it and the window beside it, s: on which side that is. */
float cbRound(vec3 n, float s) { return .16 + .42 * max(n.y, 0.) + .38 * max(n.x * s, 0.) + .10 * max(-n.z, 0.); }
/** Where on a head that looks ahead hair grows: over the brow, behind the ears, down to the neck. */
float cbHair(vec3 n) { return smoothstep(-.07, .09, max(n.y - .46, min(n.z - .02 - .25 * n.y, n.y + .62))); }
vec3 cbLit; // what shines behind a pane by itself, by night
/** Seats in rows, whoever sits on them, bars to hold on to, lamps along the ceiling, the panes opposite. p: on the pane, d: the way the look goes on; lit: 0..1 its lamps burn; rides: it is on its way. -> what one sees by the light of the day, against the light of the sky. */
vec3 cbRide(vec3 p, vec3 d, float lit, bool rides, float dice) {
  d += vec3(lessThan(abs(d), vec3(1e-4))) * 1e-4; vec3 t = (vec3(d.x > 0. ? 1.21 : -1.21, d.y > 0. ? 2.68 : .42, d.z > 0. ? 5.5 : -5.98) - p) / d; float far = min(t.x, min(t.y, t.z)); vec3 q = p + d * far, c, glow = vec3(0.); float open = 0.;
  if (far == t.y) { c = d.y > 0. ? vec3(.27) : vec3(.045, .045, .05); if (d.y > 0.) glow = vec3(4.) * smoothstep(.075, .05, abs(abs(q.x) - .66)) * step(fract(q.z / 1.45), .90); }
  else if (far == t.x) { float u = fract((q.z + 4.38) / 1.46); open = step(1.38, q.y) * step(q.y, 2.42) * step(.045, u) * step(u, .955); float card = floor(q.z / .7); c = q.y > 2.44 ? mix(vec3(.30), .10 + .16 * cbHash(vec2(card, 3.)) + .10 * vec3(cbHash(vec2(card, 5.)), cbHash(vec2(card, 7.)), cbHash(vec2(card, 9.))), step(.06, fract(q.z / .7))) : vec3(.13, .14, .15); }
  else { open = d.z < 0. ? step(1.12, q.y) * step(q.y, 2.44) : 0.; c = vec3(.10); }
  float row = floor((p.z + 3.35) / .78), way = d.z > 0. ? 1. : -1.;
  for (int i = -1; i < 7; i++) {
    float r = row + way * float(i), z = r * .78 - 3.0; if (r < 0. || r > 10.) continue; float up = z > 2.0 ? .24 : 0.;
    for (int k = 0; k < 4; k++) {
      float s = k < 2 ? -1. : 1., x = s * ((k & 1) == 0 ? .52 : .96); if (s > 0. && z > -.75 && z < 1.35) continue; // the door
      float h = cbHash(vec2(r * 7. + float(k), floor(dice * 977.))), a = cbBlock(p, d, vec3(x, 1.02 + up, z + .20), vec3(.205, .42, .035)); if (a < far) { far = a; open = 0.; glow = vec3(0.); c = vec3(.030, .045, .085) * (.6 + .5 * smoothstep(.9, 1.4, p.y + d.y * a - up)); }
      if (!rides || h > .42) continue; vec3 at = vec3(x, 1.50 + up + .07 * fract(h * 71.), z + .03);
      a = cbBall(p, d, at + vec3(0., .12, 0.), vec3(.080, .115, .095)); if (a < far) { far = a; open = 0.; glow = vec3(0.); vec3 n = (p + d * a - at - vec3(0., .12, 0.)) / vec3(.080, .115, .095); c = mix(mix(vec3(.21, .13, .095), vec3(.07, .04, .028), fract(h * 5.3)), vec3(.022, .016, .013) * (1. + 2.5 * fract(h * 13.)), cbHair(n)) * cbRound(n, s); }
      a = cbBall(p, d, at - vec3(0., .01, -.01), vec3(.052, .10, .055)); if (a < far) { far = a; open = 0.; glow = vec3(0.); c = mix(vec3(.21, .13, .095), vec3(.07, .04, .028), fract(h * 5.3)) * .22; }
      a = cbBall(p, d, at - vec3(0., .30, 0.), vec3(.215, .30, .14)); if (a < far) { far = a; open = 0.; glow = vec3(0.); vec3 n = (p + d * a - at + vec3(0., .30, 0.)) / vec3(.215, .30, .14); c = mix(vec3(.030, .032, .038), mix(vec3(.07, .085, .12), vec3(.16, .10, .07), fract(h * 41.)), fract(h * 17.) * fract(h * 29.)) * cbRound(n, s); }
    }
    vec2 m = p.xz - vec2((mod(r, 2.) - .5) * .56, z + .20); float e = dot(d.xz, d.xz), b = dot(m, d.xz), g = b * b - e * (dot(m, m) - .00036), a = (-b - sqrt(max(g, 0.))) / e; if (g > 0. && a > 0. && a < far && p.y + d.y * a > .5) { far = a; open = 0.; glow = vec3(0.); c = vec3(.52, .36, .03); } // a bar from floor to ceiling
  }
  { float a = cbBlock(p, d, vec3(-.72, 1.25, -4.62), vec3(.46, .86, .02)); if (a < far) { far = a; open = 0.; glow = vec3(0.); c = vec3(.07); } } // the wall behind who drives
  if (rides) { vec3 at = vec3(-.66, 1.72, -5.12); float a = cbBall(p, d, at, vec3(.082, .118, .098)); if (a < far) { far = a; open = 0.; glow = vec3(0.); vec3 n = (p + d * a - at) / vec3(.082, .118, .098); c = mix(vec3(.19, .12, .085), vec3(.026, .019, .015), cbHair(n)) * cbRound(n, -1.); } a = cbBall(p, d, at - vec3(0., .42, 0.), vec3(.24, .31, .15)); if (a < far) { far = a; open = 0.; glow = vec3(0.); c = vec3(.028, .042, .080) * cbRound((p + d * a - at + vec3(0., .42, 0.)) / vec3(.24, .31, .15), -1.); } }
  float deep = .10 + .24 * exp(-far * .6); cbLit = lit * vec3(1., .90, .72) * (glow + c * (1.35 + .5 * smoothstep(1.2, 2.6, p.y + d.y * far))) * (1. - open) * .34;
  return mix(c * deep, mix(vec3(.085, .095, .075), vec3(.30, .33, .37), smoothstep(-.02, .06, d.y)) * .24, open);
}
`;
