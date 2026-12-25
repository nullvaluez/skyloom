/**
 * The game's light and picture for view.mjs, so that what is tuned there looks the same in flight: sun, moon and sky of
 * an hour (cinema-environment.js), light in the shade and exposure (finish/image/skylight.js, called as it is), glare
 * (finish/image/lens.js), the eye (eye.js) and the display curve (display.js), their GLSL written out in JavaScript.
 */
import { register } from 'node:module';
register('../../../scripts/_node-resolve.mjs', import.meta.url);
const { displayAt } = await import('../../../lib/fly/finish/image/display.js'), { frameData } = await import('../../../lib/fly/finish/image/frame-block.js'), { applySkylight, expose, picture } = await import('../../../lib/fly/finish/image/skylight.js');

const RAD = Math.PI / 180, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t, mix3 = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
export const towards = (az, el) => [Math.sin(az * RAD) * Math.cos(el * RAD), Math.sin(el * RAD), -Math.cos(az * RAD) * Math.cos(el * RAD)];

/** az, el: the sun, degrees; forward: the way one looks; agl: height of the eye; city: how much light a town sends up, 0 to 1. */
export function hourLight({ az, el, forward, agl, city }) {
  const day = smooth(-7, 12, el), night = 1 - smooth(-12, -2, el), golden = smooth(-5, 1, el) * (1 - smooth(8, 27, el)), sunDir = towards(az, el), up = el > -4;
  const keyColor = mix3(mix3([0.57, 0.72, 1], [1, 0.93, 0.78], day), [1, 0.68, 0.36], golden * 0.5), keyDir = up ? sunDir : towards(150, 45);
  const e = { sunDir, keyDir, keyColor, sun: mix(0.32, 6.2, day) * smooth(0, 2, Math.abs(el + 4)), overcast: 0, night, cityBounce: city, day };
  e.horizon = mix3(mix3([0.016, 0.029, 0.055], [0.24, 0.48, 0.85], day), [1.08, 0.49, 0.2], golden * 0.5); e.zenith = mix3([0.002, 0.0045, 0.014], [0.014, 0.085, 0.34], day);
  const back = new Array(16).fill(0); back[8] = -forward[0]; back[9] = -forward[1]; back[10] = -forward[2];
  applySkylight(e, { cinemaGeography: { aglM: agl } }); expose({ matrixWorld: { elements: back } }, 0, true);
  const amb = Array.from({ length: 5 }, (_, i) => [...frameData.amb.slice(i * 4, i * 4 + 3)]), s = Math.hypot(keyDir[0], keyDir[2]) || 1;
  return {
    ...e, el, facing: picture.facing, exposure: picture.exposure, sunE: keyColor.map((v) => v * e.sun),
    /** Irradiance from sky and lit ground on a surface that faces n. */
    ambient([x, y, z]) { const a = (x * keyDir[0] + z * keyDir[2]) / s, yy = y * y, xx = a * a, rest = Math.max(0, 1 - yy - xx); return [0, 1, 2].map((i) => yy * amb[y > 0 ? 0 : 1][i] + xx * amb[a > 0 ? 2 : 3][i] + rest * amb[4][i]); },
    /** Radiance of the clear sky in a direction. */
    sky(d) { const dim = 1 - 0.6 * night, t = clamp(d[1]) ** 0.46, f = Math.max(0, d[0] * sunDir[0] + d[1] * sunDir[1] + d[2] * sunDir[2]), glow = golden * (0.9 * f ** 12 + 0.35 * f ** 3); return [0, 1, 2].map((i) => mix(e.horizon[i], e.zenith[i], t) * dim + glow * [1, 0.55, 0.22][i]); },
  };
}

/** Scene light to 8-bit pixels: glare, exposure, curve, colour. */
export function develop(scene, W, H, light, gain = 1) {
  const o = displayAt(light.el), g = light.exposure * gain, { wide, widest } = glare(scene, W, H, 11.5 / g, o.spread), out = Buffer.alloc(W * H * 3), lum = (r, v, b) => 0.2126 * r + 0.7152 * v + 0.0722 * b, stops = (l) => Math.log2(Math.max(l, 1e-6) / 0.18);
  // The eye: bright patches count by their brightness.
  const usual = o.level + 0.5 * light.facing; let sum = 0, all = 1e-6; for (let i = 0; i < widest.length; i += 3) { const l = Math.min((lum(widest[i], widest[i + 1], widest[i + 2]) * g) / 0.18, 2 ** (usual + 2)); sum += l * l; all += l; }
  const eye = 2 ** clamp(0.6 * (usual - Math.log2(Math.max(sum / all, 1e-4))), -0.9 - 0.7 * light.night, 0.6 - 0.2 * light.night);
  const white = [o.whiteR, 1, o.whiteB].map((v) => v * g * eye), shade = [o.shadeR, 1, o.shadeB], slope = 1 / o.v0 - 1, soft = (x) => (x > 30 ? x : Math.log1p(Math.exp(x))), c = [0, 0, 0];
  for (let i = 0; i < W * H; i++) {
    const x = [0, 1, 2].map((q) => Math.max(0, mix(scene[i * 3 + q], wide[i * 3 + q], o.glare)) * white[q]), a = stops(lum(...[0, 1, 2].map((q) => wide[i * 3 + q] * white[q]))), b = stops(lum(...x)), form = 2 ** (o.form * clamp(b - a, -1.2, 1.2) * smooth(-0.5, 1, b) - o.room * Math.min(0.4 * soft((a - 1.7) / 0.4), 1.6) * smooth(0.5, 2, b));
    for (let q = 0; q < 3; q++) x[q] *= form;
    const lit = smooth(-2.5, 1, stops(lum(...x)));
    for (let q = 0; q < 3; q++) x[q] *= mix(shade[q], 1, lit);
    const top0 = Math.max(x[0], x[1], x[2], 1e-6);
    for (let q = 0; q < 3; q++) { let t = Math.log2(Math.max(x[q], 1e-6) / 0.18); t += (1 - o.toeS) * 0.45 * soft((o.toeAt - t) / 0.45); c[q] = 1 / (1 + slope * 2 ** (-o.n * t)); }
    const top = Math.max(...c), fire = smooth(0.5, 0.8, 1 - x[2] / Math.max(x[0], 1e-6)), hue = mix(o.hueLow, o.hueHigh + o.hueFire * fire, smooth(0.15, 0.75, top)) * (1 - smooth(5, 8, Math.log2(top0 / 0.18)));
    for (let q = 0; q < 3; q++) c[q] = mix(c[q], top * (x[q] / top0) ** (1 / 2.2), hue);
    const y = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], mx = Math.max(...c), mn = Math.min(...c);
    const s = (o.color + o.blue * smooth(0, 0.12, c[2] - Math.max(c[0], c[1])) + o.green * smooth(0, 0.06, c[1] - c[2]) * smooth(-0.04, 0.04, c[1] - c[0])) * (1 - (0.35 * (mx - mn)) / Math.max(mx, 1e-4)), room = Math.max(0, Math.min((0.98 * y) / Math.max(y - mn, 1e-4), (1 - y) / Math.max(mx - y, 1e-4)));
    for (let q = 0; q < 3; q++) out[i * 3 + q] = Math.round(clamp(y + (c[q] - y) * Math.min(s, room)) * 255);
  }
  return out;
}
/** Down through halves, up again with a tent: a little of every point spread wide around it. */
function glare(from, W, H, top, spread) {
  const levels = [], used = clamp(Math.round(Math.log2(H / 5.6)), 5, 9); let src = from, w = W, h = H;
  for (let i = 0; i < used && Math.min(w, h) > 1; i++) {
    const tw = Math.max(1, w >> 1), th = Math.max(1, h >> 1), t = new Float32Array(tw * th * 3);
    for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) {
      let sum = 0; const c = [0, 0, 0];
      for (let b = -1; b < 3; b++) for (let a = -1; a < 3; a++) { const p = (clamp(2 * y + b, 0, h - 1) * w + clamp(2 * x + a, 0, w - 1)) * 3, v = [src[p], src[p + 1], src[p + 2]].map((q) => (i ? q : Math.min(q, top))), k = ((a === 0 || a === 1) && (b === 0 || b === 1) ? 3 : 1) * (i ? 1 : 1 / (1 + Math.max(...v))); sum += k; for (let q = 0; q < 3; q++) c[q] += v[q] * k; }
      for (let q = 0; q < 3; q++) t[(y * tw + x) * 3 + q] = c[q] / sum;
    }
    levels.push([t, tw, th]); src = t; w = tw; h = th;
  }
  const widest = levels[levels.length - 1][0], at = ([t, tw, th], x, y, q) => { const fx = clamp(x - 0.5, 0, tw - 1.001), fy = clamp(y - 0.5, 0, th - 1.001), i = Math.floor(Math.max(0, fx)), j = Math.floor(Math.max(0, fy)), u = Math.max(0, fx) - i, v = Math.max(0, fy) - j, I = Math.min(tw - 1, i + 1), J = Math.min(th - 1, j + 1); return mix(mix(t[(j * tw + i) * 3 + q], t[(j * tw + I) * 3 + q], u), mix(t[(J * tw + i) * 3 + q], t[(J * tw + I) * 3 + q], u), v); };
  for (let i = levels.length - 1; i > 0; i--) { const [t, tw, th] = levels[i - 1], sx = levels[i][1] / tw, sy = levels[i][2] / th; for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) for (let q = 0; q < 3; q++) { const p = (y * tw + x) * 3 + q; t[p] = mix(t[p], at(levels[i], (x + 0.5) * sx, (y + 0.5) * sy, q), spread); } }
  const out = new Float32Array(W * H * 3); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let q = 0; q < 3; q++) out[(y * W + x) * 3 + q] = at(levels[0], (x + 0.5) * levels[0][1] / W, (y + 0.5) * levels[0][2] / H, q);
  return { wide: out, widest };
}
