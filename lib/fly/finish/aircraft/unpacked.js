import { unpack } from './unpack.js';

/**
 * unpacked('hero' | 'traffic' | 'near', path) -> Promise of what unpack.js reads from the file, off the main thread. One worker for
 * all of them, which goes when it has rested for a while. Where it does not start (memory), the page does the work itself.
 */
const REST_MS = 8000;
const jobs = new Map(); // id -> { kind, url, resolve, reject }
let worker = null;
let last = 0;
let rest = 0;

const here = ({ kind, url, resolve, reject }) => unpack(kind, url).then(resolve, reject);
function stop() {
  worker?.terminate();
  worker = null;
}
function start() {
  worker = new Worker(new URL('./unpack.worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data: { id, out, error } }) => {
    const job = jobs.get(id);
    jobs.delete(id);
    if (error) job.reject(new Error(error));
    else job.resolve(out);
    if (!jobs.size) rest = setTimeout(stop, REST_MS);
  };
  worker.onerror = (event) => {
    event.preventDefault?.();
    stop();
    const all = [...jobs.values()];
    jobs.clear();
    all.forEach(here);
  };
}
export const unpacked = (kind, path) => new Promise((resolve, reject) => {
  const job = { kind, url: new URL(path, location.href).href, resolve, reject };
  clearTimeout(rest);
  try { if (!worker) start(); } catch { here(job); return; }
  jobs.set(++last, job);
  worker.postMessage({ id: last, kind, url: job.url });
});
