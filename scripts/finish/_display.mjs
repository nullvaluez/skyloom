/** What a paint looks like on the screen, without a graphics card: flyDisplay() of image/display.js spelled out in numbers, for level ground in the shade of a clear sky. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../../lib/fly/finish/image/display.js', import.meta.url), 'utf8').replaceAll('\r\n', '\n'), body = source.slice(source.indexOf('vec3 flyDisplay('), source.indexOf('\n}`;', source.indexOf('vec3 flyDisplay(')));
/** Of the shader's words: when they change, this file has to follow them. */
export const words = createHash('sha256').update(body).digest('hex').slice(0, 12), SPELLED = '551f10a7cf88';

const mix = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const soft = (x) => (x > 30 ? x : Math.log(1 + Math.exp(x))), LW = [0.2126, 0.7152, 0.0722];
export const lum = (c, i = 0) => LW[0] * c[i] + LW[1] * c[i + 1] + LW[2] * c[i + 2];

/** x: light, linear. o: displayAt(). cast: the shade's red and blue as the pass gets them. around: luminance of what is round it. By day, nothing golden: 0..255. */
export function onScreen(x, o, { exposure, cast, around }) {
  x = x.map((v, i) => Math.max(v, 0) * exposure * [o.whiteR, 1, o.whiteB][i]);
  const a = Math.log2(Math.max(around * exposure, 1e-5) / 0.18), b = Math.log2(Math.max(lum(x), 1e-6) / 0.18), k = 2 ** (o.form * clamp(b - a, -1.2, 1.2) * smooth(-0.5, 1, b) - o.room * Math.min(0.4 * soft((a - 1.7) / 0.4), 1.6) * smooth(0.5, 2, b));
  x = x.map((v) => v * k); const dim = smooth(-2.5, 1, Math.log2(Math.max(lum(x), 1e-6) / 0.18)); x = x.map((v, i) => v * mix(cast[i], 1, dim));
  const m = Math.max(...x, 1e-6), t = x.map((v) => { let q = Math.log2(Math.max(v, 1e-6) / 0.18); q += (1 - o.toeS) * 0.45 * soft((o.toeAt - q) / 0.45); return q - o.top * 0.5 * soft((q - o.topAt) / 0.5); });
  let c = t.map((q) => 1 / (1 + (1 / o.v0 - 1) * 2 ** (-o.n * q))); const top = Math.max(...c), fire = smooth(0.5, 0.8, 1 - x[2] / Math.max(x[0], 1e-6)), up = smooth(0.15, 0.75, top);
  const own = mix(o.hueLow, o.hueHigh + o.hueFire * fire, up) * (1 - 0.65 * smooth(0.1, 0.6, 1 - Math.max(x[0], x[1]) / Math.max(x[2], 1e-6))) * (1 - smooth(o.fireAt, o.fireAt + 3, Math.log2(m / 0.18)));
  c = c.map((v, i) => mix(v, top * (x[i] / m) ** mix(1 / 2.2, o.keep, up), own));
  const y = lum(c), hi = Math.max(...c), lo = Math.min(...c), blue = smooth(0, 0.12, c[2] - Math.max(c[0], c[1])), green = smooth(0, 0.06, c[1] - c[2]) * smooth(-0.04, 0.04, c[1] - c[0]);
  const s = (o.color + o.blue * blue + o.green * green) * (1 - 0.35 * (hi - lo) / Math.max(hi, 1e-4)), room = Math.max(Math.min(0.98 * y / Math.max(y - lo, 1e-4), (1 - y) / Math.max(hi - y, 1e-4)), 0);
  return c.map((v) => 255 * clamp(y + (v - y) * Math.min(s, room)));
}
