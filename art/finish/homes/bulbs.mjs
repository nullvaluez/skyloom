// node art/finish/homes/bulbs.mjs: where the small lights hang on NATURE's trees, public/finish/homes/bulbs.bin.
// Four rows (maple and beech without leaves, oak, birch, spruce) of 768 bulbs: x and z in crown radii, y in heights, all / 1.3 as in trees.js, and a dice.
// Each bulb keeps as far as it can from those before it, so the first hundred are the whole tree, seen from farther off.
// The spruce wears its string as a town does it: wound from foot to tip in even turns, close on the outside of its needles.
import fs from 'node:fs';
const at = (p) => new URL(`../../../public/finish/${p}`, import.meta.url), { forms } = JSON.parse(fs.readFileSync(at('nature/trees/trees.json'))), file = fs.readFileSync(at('nature/trees/trees.bin')), bin = file.buffer.slice(file.byteOffset, file.byteOffset + file.length);
export const ROWS = ['beech-bare', 'oak-bare', 'birch-bare', 'spruce'], BULBS = 768;
let seed = 20261225; const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const out = new Int16Array(ROWS.length * BULBS * 4);
ROWS.forEach((name, row) => {
  const { r, h, levels } = forms[name], [n, m, p, , , kind, idx] = levels[0], pos = new Int16Array(bin, p, n * 4), what = new Uint8Array(bin, kind, n * 4), index = new Uint16Array(bin, idx, m), green = name === 'spruce';
  const P = (i) => [0, 1, 2].map((c) => (pos[i * 4 + c] / 32767) * 1.3), tri = []; let sum = 0;
  if (green) { // how wide the crown is at each height, without its steps
    const wide = new Float32Array(41); for (let i = 0; i < n; i++) { const [x, y, z] = P(i), k = Math.max(0, Math.min(40, Math.round(y * 40))); wide[k] = Math.max(wide[k], Math.hypot(x, z)); }
    const at = (y) => { let s = 0, w = 0; for (let k = 0; k < 41; k++) { const g = Math.exp(-(((k / 40 - y) / 0.06) ** 2)); s += g * wide[k]; w += g; } return (s / w) * 0.93; }, TURNS = 17, low = 0.07, steps = []; let long = 0;
    for (let i = 0; i <= 4000; i++) { const y = low + (0.985 - low) * (i / 4000), a = TURNS * 6.2832 * (i / 4000) ** 0.86, d = at(y), q = [Math.cos(a) * d, y, Math.sin(a) * d], o = steps.at(-1)?.[1]; if (o) long += Math.hypot((q[0] - o[0]) * r, (q[1] - o[1]) * h, (q[2] - o[2]) * r); steps.push([long, q]); }
    for (let i = 0; i < BULBS; i++) { const want = (((i + 0.5) * 0.6180339887) % 1) * long, q = steps.find(([s]) => s >= want)[1]; out.set([(q[0] / 1.3) * 32767, (q[1] / 1.3) * 32767, (q[2] / 1.3) * 32767, rnd() * 32767], (row * BULBS + i) * 4); }
    console.log(name, 'one string of', long.toFixed(0), 'm'); return;
  }
  for (let t = 0; t < m; t += 3) {
    const v = [index[t], index[t + 1], index[t + 2]], wood = what[v[0] * 4] < 128; if (!wood) continue;
    const [a, b, c] = v.map(P), y = (a[1] + b[1] + c[1]) / 3; if (y > 0.74 || y < 0.01) continue;
    const e = [0, 1, 2].map((q) => (b[q] - a[q]) * (q === 1 ? h : r)), f = [0, 1, 2].map((q) => (c[q] - a[q]) * (q === 1 ? h : r)), area = Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]);
    if (area > 1e-6) { sum += area ** 0.75; tri.push([sum, a, b, c]); }
  }
  const pick = () => { const q = rnd() * sum; let lo = 0, hi = tri.length - 1; while (lo < hi) { const mid = (lo + hi) >> 1; if (tri[mid][0] < q) lo = mid + 1; else hi = mid; } const [, a, b, c] = tri[lo]; let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; } return [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * u + (c[k] - a[k]) * v); };
  const done = [];
  for (let i = 0; i < BULBS; i++) {
    let best = null, most = -1;
    for (let k = 0; k < 14; k++) { const q = pick(); let near = Infinity; for (const o of done) near = Math.min(near, ((q[0] - o[0]) * r) ** 2 + ((q[1] - o[1]) * h) ** 2 + ((q[2] - o[2]) * r) ** 2); if (near > most) { most = near; best = q; } }
    done.push(best); const l = Math.hypot(best[0], best[2]) || 1, off = 0.05 / r; // a hand off the bark
    out.set([(best[0] + (best[0] / l) * off) / 1.3 * 32767, best[1] / 1.3 * 32767, (best[2] + (best[2] / l) * off) / 1.3 * 32767, rnd() * 32767], (row * BULBS + i) * 4);
  }
  console.log(name, tri.length, 'faces, lowest', Math.min(...done.map((q) => q[1])).toFixed(2), 'highest', Math.max(...done.map((q) => q[1])).toFixed(2));
});
fs.writeFileSync(at('homes/bulbs.bin'), Buffer.from(out.buffer)); console.log(out.byteLength, 'bytes');
