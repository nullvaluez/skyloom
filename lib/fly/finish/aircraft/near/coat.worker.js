import '../../pace/give-back.js';
import { drawAirlineTail, drawAirlineTitle } from '../../../airline-art.js';
import { paintCoat } from './coat.js';
import { paintFlown } from './flown.js';

/** What the canvas draws of an airline: its title cut to the letters, its fin. */
function pictures({ commercial, ...s }) {
  const canvas = new OffscreenCanvas(2048, 512), c = canvas.getContext('2d', { willReadFrequently: true });
  const plain = (text, color, size, x, y) => { c.fillStyle = color; c.font = `600 ${size}px Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, x, y, 2000); };
  if (commercial) drawAirlineTitle(c, s, 0, 0, 2048, 512); else plain(s.marking, s.colors.ink, 250, 1024, 256);
  const all = c.getImageData(0, 0, 2048, 512), at = [2048, 512, 0, 0];
  for (let y = 0; y < 512; y++) for (let x = 0; x < 2048; x++) if (all.data[(y * 2048 + x) * 4 + 3] > 8) { at[0] = Math.min(at[0], x); at[1] = Math.min(at[1], y); at[2] = Math.max(at[2], x + 1); at[3] = Math.max(at[3], y + 1); }
  const [x0, y0, x1, y1] = at, title = x1 > x0 ? { w: x1 - x0, h: y1 - y0, data: c.getImageData(x0, y0, x1 - x0, y1 - y0).data } : null;
  if (!commercial) return { title, art: null };
  c.clearRect(0, 0, 2048, 512); drawAirlineTail(c, s, 0, 0, 512, 512);
  return { title, art: { w: 512, h: 512, data: c.getImageData(0, 0, 512, 512).data } };
}

self.onmessage = ({ data: { id, job, mesh, half } }) => {
  try {
    if (mesh) { const { col, orm, nrm } = paintFlown(job, mesh, half); self.postMessage({ id, col, orm, nrm }, [col.buffer, orm.buffer, nrm.buffer]); return; }
    const { coat, skin } = paintCoat({ ...job, ...(job.scheme ? pictures(job.scheme) : {}) });
    self.postMessage({ id, coat, skin }, [coat.buffer, skin.buffer]);
  } catch (error) {
    self.postMessage({ id, error: String(error?.stack ?? error) });
  }
};
