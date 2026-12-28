/**
 * The light in the wing (lib/fly/finish/foot/kit/cloth-glsl.js) beside a path tracer's: the same wing under the same four suns, in linear light, as medians of
 * nine cells by four stretches of the chord (fixtures/kit-light.json, made in Cycles). Then the same wing as the game shows it, with its own dyes and an eye that gets used
 * to it: no brighter or darker than so much, and sewn. That the dyes of the game are still those of the path tracer's cloth says verify-kit.mjs. Draws in a browser through the stand (chromium), so it needs a card or its stand-in.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const { open } = createRequire(import.meta.url)('./kit-stand.cjs'), T = JSON.parse(readFileSync(new URL('./fixtures/kit-light.json', import.meta.url), 'utf8'));
let bad = 0;
const check = (name, ok, detail = '') => { if (!ok) bad++; process.exitCode = bad ? 1 : 0; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === '' ? '' : `: ${detail}`}`); };
const median = (l) => l.toSorted((a, b) => a - b)[l.length >> 1], light = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], [w, h] = T.size;

const stand = await open(), shoot = async (more) => { const raw = await stand.take({ size: T.size, samples: 6, raw: true, empty: true, look: T.look, fov: T.fov, canopy: { film: 9, way: 0 }, settle: 2, ...more }), picture = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)); return ([x, y], i) => picture[((h - 1 - y) * w + x) * 4 + i]; };
// As the game shows it: before any of the path tracer's cloth has been on it.
const HOUSE = [[0.86, 0.86, 0.83], [0.020, 0.085, 0.270], [0.86, 0.33, 0.03], [0.5, 0.5, 0.5]], shown = {}, USED = [0.45, 0.95]; // so many times as bright as it is: 0.61 to 0.70 on 28 December
for (const [name, laid] of Object.entries(T.lights)) {
  const at = await shoot({ laid, paints: HOUSE }), Y = (p) => light([0, 1, 2].map((i) => at(p, i))); shown[name] = T.groups.map((g) => median(g.at.map(Y)));
  // Across the border of two cells: somewhere between their middles lies a seam, darker than both.
  const mid = (g) => [0, 1].map((a) => g.at.reduce((s, p) => s + p[a], 0) / g.at.length), sewn = []; for (const g of T.groups) { const o = T.groups.find((q) => q.cell === g.cell + 1 && q.v[0] === g.v[0]); if (!o) continue; const a = mid(g), b = mid(o), line = Array.from({ length: 41 }, (_, i) => Y([0, 1].map((k) => Math.round(a[k] + ((b[k] - a[k]) * i) / 40)))); sewn.push(Math.min(...line.slice(8, 33)) / Math.min(median(line.slice(0, 8)), median(line.slice(33)))); }
  check(`${name}: a seam between every two cells, in the game's own light`, median(sewn) < 0.93, `${median(sewn).toFixed(2)} of the darker cell beside it`);
}
for (const [name, laid] of Object.entries(T.lights)) {
  const at = await shoot({ laid, nylon: T.nylon, ramp: T.ramp });
  const ratios = T.groups.map((g) => light([0, 1, 2].map((i) => median(g.at.map((p) => at(p, i))))) / light(g.light[name])), off = T.groups.map((g, i) => [ratios[i], `cell ${g.cell + 1} at ${g.v[0]}`]).filter(([r]) => !(r > 0.5 && r < 2)), all = median(ratios);
  const share = (c) => c.map((x) => x / (c[0] + c[1] + c[2])), hue = T.groups.map((g) => { const a = share([0, 1, 2].map((i) => median(g.at.map((p) => at(p, i))))), b = share(g.light[name]); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); });
  check(`${name}: as bright as the path tracer says, cell by cell`, all > 0.8 && all < 1.2 && off.length <= 2, `${all.toFixed(2)} in the middle, ${Math.min(...ratios).toFixed(2)} to ${Math.max(...ratios).toFixed(2)}${off.length ? `, off: ${off.map(([r, n]) => `${n} ${r.toFixed(2)}`)}` : ''}`);
  check(`${name}: and of the same colour`, median(hue) < 0.07 && Math.max(...hue) < 0.3, `shares of red, green and blue differ by ${median(hue).toFixed(3)} in the middle, ${Math.max(...hue).toFixed(2)} at most`);
  const eye = T.groups.map((g, i) => shown[name][i] / light([0, 1, 2].map((c) => median(g.at.map((p) => at(p, c))))));
  check(`${name}: and the eye that gets used to it makes no other picture of it`, median(eye) > USED[0] && median(eye) < USED[1], `${median(eye).toFixed(2)} times as bright as it is`);
}
await stand.close();
process.exit(process.exitCode);
