import '../../pace/give-back.js';
import { isImageryGap } from '../../../imagery-gap.js';
import { fetchTile } from '../../pace/lines.js';
import { STORE, createSource } from '../source.js';
import { ROOFS, jobs } from './roofs.jobs.js';

/** The hand that asks the laser beside the page. { id, job, input } in; { id, part } on the way, { id, done } or { id, fault } at the end, as the workshop speaks (../../pace/workshop.js). done.ms.open: until it could begin. */
const PHOTO = 'https://server.arcgisonline.com/arcgis/rest/services/World_Imagery/MapServer/tile', PAGE = 256; let pen = null;
/** A page of the photograph at zoom 19, RGBA; null where it is not that fine. The browser keeps it. */
async function picture(x, y) {
  const res = await fetchTile(`${PHOTO}/19/${y}/${x}`, { mode: 'cors', credentials: 'omit', priority: 'high', cache: 'force-cache', signal: AbortSignal.timeout(9000) }); if (res.status === 404 || res.status === 204) return null; if (!res.ok) throw new Error(`photo ${res.status}`);
  const blob = await res.blob(); if (await isImageryGap(blob)) return null; const image = await createImageBitmap(blob); pen ??= new OffscreenCanvas(PAGE, PAGE).getContext('2d', { willReadFrequently: true }); pen.drawImage(image, 0, 0, PAGE, PAGE); image.close(); return pen.getImageData(0, 0, PAGE, PAGE).data;
}
const born = performance.now(), open = (name) => globalThis.caches?.open(name).catch(() => null), source = createSource({ store: open(STORE.name) }), store = open(ROOFS.name);
self.onmessage = async ({ data: { id, job, input } }) => {
  const begun = Math.round(performance.now()); try { const done = await jobs[job](input, { fetch: (...a) => fetch(...a), said: (part) => self.postMessage({ id, part }), source, store, picture }); self.postMessage({ id, done: { ...done, ms: { open: begun, script: Math.round(born), ...done.ms } } }); } catch (error) { self.postMessage({ id, fault: String(error?.message ?? error) }); }
};
