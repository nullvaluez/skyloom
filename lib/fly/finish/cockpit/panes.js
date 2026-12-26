import { ATLAS, PAGES, PAINTED } from './displays/atlas.js';

/**
 * Where the lit pages stand in the cabin, read out of the model: each pane as a middle and two half sides, metres in
 * cabin axes, and the same three on the picture of the pages. They are lamps by night, and what the canopy mirrors.
 */
export const PANES = 6;
const DISPLAY = 2.5; // kinds of glow from here on are pages (material.js)

/** The largest panes of an interior, at most PANES: [{ page, at, u, v, uv: [x, y, half width, half height] }]. pages: what it shows. */
export function panesOf({ info, arrays, index }, pages) {
  const { position, aUv, aAlb } = arrays, { centre, half, glow, opaque } = info;
  const at = (i) => [0, 1, 2].map((k) => centre[k] + (position[i * 4 + k] / 32767) * half[k]), uvAt = (i) => [aUv[i * 2] / 65535, aUv[i * 2 + 1] / 65535];
  const rects = pages.map((name) => { const [x, y, w, h] = PAGES[name]; return { name, x: x / ATLAS.width, y: 1 - (y + h) / ATLAS.height, w: w / ATLAS.width, h: h / ATLAS.height }; }); // pages count from the top, pictures from the foot
  const found = [], second = info.v === 2;
  for (let t = 0; t < opaque; t += 3) {
    const a = index[t];
    if (!(glow[aAlb[a * 4 + 3]] > DISPLAY)) continue;
    const [A, B, C] = [a, index[t + 1], index[t + 2]].map((i) => ({ p: at(i), t: uvAt(i) }));
    const mid = [0, 1].map((k) => (A.t[k] + B.t[k] + C.t[k]) / 3), r = rects.find((q) => mid[0] > q.x && mid[0] < q.x + q.w && mid[1] > q.y && mid[1] < q.y + q.h);
    if (second && r && PAINTED.test(r.name)) for (const i of [a, index[t + 1], index[t + 2]]) aAlb[i * 4 + 2] = 255; // a painted dial lies in the light of its place, a screen has its own (material.js)
    const du = [B.t[0] - A.t[0], C.t[0] - A.t[0]], dv = [B.t[1] - A.t[1], C.t[1] - A.t[1]], det = du[0] * dv[1] - du[1] * dv[0];
    if (!r || Math.abs(det) < 1e-9) continue;
    const e = B.p.map((x, k) => x - A.p[k]), f = C.p.map((x, k) => x - A.p[k]);
    const U = e.map((x, k) => (x * dv[1] - f[k] * dv[0]) / det), V = e.map((x, k) => (f[k] * du[0] - x * du[1]) / det); // metres a unit of the picture
    const middle = A.p.map((x, k) => x + U[k] * (r.x + r.w / 2 - A.t[0]) + V[k] * (r.y + r.h / 2 - A.t[1]));
    if (found.some((q) => q.page === r.name && Math.hypot(...q.at.map((x, k) => x - middle[k])) < 0.03)) continue;
    found.push({ page: r.name, at: middle, u: U.map((x) => (x * r.w) / 2), v: V.map((x) => (x * r.h) / 2), uv: [r.x + r.w / 2, r.y + r.h / 2, r.w / 2, r.h / 2] });
  }
  const size = (q) => Math.hypot(...q.u) * Math.hypot(...q.v) / (0.1 + Math.hypot(...q.at)) ** 2;
  return found.sort((a, b) => size(b) - size(a)).slice(0, PANES);
}
