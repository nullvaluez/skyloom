/**
 * The ink of the flight view follows the light behind it: paint with a dark edge
 * over dark ground, dark ink over cloud and snow. Measured on real frames (screens.md 4.5): paint on
 * white cloud reaches 3 to one and looks dirty, dark ink 9 to one and looks printed.
 */
export const INK = {
  toDark: 0.56, toLight: 0.42, // linear brightness under a group; the gap and the dwell stop flutter
  smallToDark: 0.3, smallToLight: 0.21, // small text has no room for a dark edge: it takes dark ink sooner
  dwellSec: 0.35, fadeSec: 0.22, lumaSec: 0.2,
  one: { dwellSec: 1.1, fadeSec: 0.9 }, // speed, height and heading turn together, and slowly
  edge: [0.74, 0.98], edgeFrom: 0.05, edgeTo: 0.4,
};
const smooth = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** Linear brightness under a rectangle in 0..1 of the screen, from a w x h grid, row 0 at the bottom. The brighter cells count more: they decide whether paint can be read. */
export function lumaUnder(grid, x0, y0, x1, y1) {
  if (!grid?.ready) return 0.2;
  const { data, w, h } = grid;
  const cx0 = Math.max(0, Math.min(w - 1, Math.floor(x0 * w)));
  const cx1 = Math.max(cx0, Math.min(w - 1, Math.floor(x1 * w)));
  const cy0 = Math.max(0, Math.min(h - 1, Math.floor((1 - y1) * h)));
  const cy1 = Math.max(cy0, Math.min(h - 1, Math.floor((1 - y0) * h)));
  let sum = 0;
  let max = 0;
  let n = 0;
  for (let y = cy0; y <= cy1; y++) {
    for (let x = cx0; x <= cx1; x++) {
      const v = data[y * w + x];
      sum += v;
      if (v > max) max = v;
      n++;
    }
  }
  return 0.6 * (sum / n) + 0.4 * max;
}

/** One group's ink. `mode` is playerSettings().hudInk: 'auto', 'light' (never dark) or 'strong' (never dark, solid edge). */
export class Ink {
  constructor(pace = INK) {
    this.pace = pace;
    this.luma = null;
    this.dark = false; // the state the fade runs to
    this.wait = 0;
    this.flip = 0; // 0 paint, 1 dark ink
    this.edge = INK.edge[0];
    this.changes = 0;
  }

  /** glare: the brightest thing under it, where that is not what decides: a dark edge must hold there too. */
  step(luma, dt, mode = 'auto', small = false, glare = luma) {
    const first = this.luma == null, k = 1 - Math.exp(-dt / INK.lumaSec);
    this.luma = first ? luma : this.luma + (luma - this.luma) * k;
    this.glare = first ? glare : this.glare + (glare - this.glare) * k;
    const want = mode === 'auto' && this.luma > (small ? (this.dark ? INK.smallToLight : INK.smallToDark) : this.dark ? INK.toLight : INK.toDark);
    if (first) { this.dark = want; this.flip = want ? 1 : 0; }
    this.wait = want === this.dark ? 0 : this.wait + dt;
    if (this.wait >= this.pace.dwellSec || (mode !== 'auto' && this.dark)) {
      this.dark = want;
      this.wait = 0;
      this.changes++;
    }
    const step = dt / this.pace.fadeSec;
    this.flip = this.dark ? Math.min(1, this.flip + step) : Math.max(0, this.flip - step);
    const t = smooth((this.glare - INK.edgeFrom) / (INK.edgeTo - INK.edgeFrom));
    this.edge = mode === 'strong' ? 1 : INK.edge[0] + (INK.edge[1] - INK.edge[0]) * t;
    return this;
  }
}
