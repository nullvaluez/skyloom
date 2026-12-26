import { crept } from './still-way.js';

/** The photograph of the title that flies (still-alive.worker.js): one at a time. `behind(id, now)`: seconds of flight it has covered over that place, where the live camera goes on. */
export const alive = { id: null, began: 0, behind(id, now = performance.timeOrigin + performance.now()) { return id && id === this.id && this.began ? crept((now - this.began) / 1000) : 0; } };

/** Puts it on `canvas`, over the photograph and in its place. sharp: how many pixels the screen has across. Returns what ends it. */
export function wake(canvas, still, id, { sharp, craft }) {
  const { land, far, cut, shot, near } = still.alive, width = Object.keys(land).map(Number).sort((a, b) => a - b).find((w) => w >= sharp * 0.72) ?? Math.max(...Object.keys(land).map(Number));
  const url = (u) => new URL(u, location.href).href, worker = new Worker(new URL('./still-alive.worker.js', import.meta.url), { type: 'module' }), box = canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2), size = [Math.max(2, Math.round(box.width * dpr)), Math.max(2, Math.round(box.height * dpr))];
  worker.onmessage = ({ data }) => { if (data.began) { alive.id = id; alive.began = data.began; canvas.dataset.on = ''; } else { console.warn('the photograph stays still', data.error); worker.terminate(); } };
  worker.onerror = (event) => { event.preventDefault?.(); worker.terminate(); };
  const off = canvas.transferControlToOffscreen(); worker.postMessage({ canvas: off, size, land: url(land[width]), far: url(far), craft: craft ? url(still.alive.craft) : null, cut, shot, near, aspect: 32 / 9, night: still.sunElDeg < -6 ? 1 : 0 }, [off]);
  return () => { worker.terminate(); delete canvas.dataset.on; if (alive.id === id) alive.id = null; };
}
