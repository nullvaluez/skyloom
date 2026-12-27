import { quiet } from '../pace/quiet.js';

/**
 * Brightness of the shown picture on a small grid. A worker reads it back: whoever reads from the card
 * waits until the graphics process has done all it was given, also with a pixel buffer whose fence has
 * long passed (measured: up to two seconds of standstill in flight). How it reads so that the graphics
 * process does not wait either: hud-luma.worker.js.
 */
export const GRID_W = 128, GRID_H = 36; // half of what is read back in each direction, row 0 at the bottom
const LINEAR = Float32Array.from({ length: 256 }, (_, i) => {
  const c = i / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});

/** Brightness on the grid, from an RGBA8 picture of twice its size, row 0 at the bottom. */
export class Grid {
  constructor() {
    this.w = GRID_W;
    this.h = GRID_H;
    this.data = new Float32Array(this.w * this.h); // mean brightness, linear
    this.bytes = new Uint8Array(this.w * this.h * 16);
  }

  fill() {
    const { bytes, data, w, h } = this;
    const row = w * 8;
    const light = (q) => 0.2126 * LINEAR[bytes[q]] + 0.7152 * LINEAR[bytes[q + 1]] + 0.0722 * LINEAR[bytes[q + 2]];
    for (let i = 0; i < w * h; i++) {
      const j = Math.floor(i / w) * 2 * row + (i % w) * 8;
      data[i] = (light(j) + light(j + 4) + light(j + row) + light(j + row + 4)) / 4;
    }
    return this;
  }
}

export class LumaGrid extends Grid {
  constructor(renderer, everyMs = 90) {
    super();
    this.gl = renderer.getContext();
    this.everyMs = everyMs;
    this.ready = false;
    this.last = -Infinity;
    this.of = -Infinity; // when the picture was on the screen that the grid shows
    this.asked = false;
    this.fresh = null;
    this.reader = new Worker(new URL('./hud-luma.worker.js', import.meta.url), { type: 'module' });
    this.reader.onmessage = ({ data }) => { this.asked = false; this.fresh = data; };
  }

  /** At the start of a frame: what has come since the last one. */
  collect() {
    if (!this.fresh) return;
    this.bytes = this.fresh;
    this.fresh = null;
    this.fill();
    this.of = this.taken;
    this.ready = true;
  }

  /** Call when the picture is in the canvas and the HUD is not. */
  sample(now) {
    if (this.asked || now - this.last < this.everyMs || this.gl.isContextLost()) return;
    this.last = this.taken = now;
    this.asked = true;
    createImageBitmap(this.gl.canvas, { resizeWidth: this.w * 2, resizeHeight: this.h * 2, resizeQuality: 'medium', imageOrientation: 'flipY' })
      .then((picture) => this.reader.postMessage([picture, quiet.meter], [picture]), () => { this.asked = false; });
  }

  dispose() { this.reader.terminate(); }
}
