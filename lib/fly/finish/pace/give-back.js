/**
 * A worker gives back what it does not need. Import it first in every worker; not in the page, where 25 ms would be seen.
 *
 * Chrome gives a page and all its workers 4 GB of script memory together, and a worker that has once worked hard keeps its empty working
 * space for ever, 26 to 100 MB. With 46 workers 1.2 GB lay idle before the first jump; when ten builders of houses came on top over Cairo
 * the page was gone: out of memory, exit code 0xE0000008 (27 December). Nobody can ask Chrome to tidy up. But before it says that a
 * buffer cannot be given, it collects everything it can and shrinks that space: a worker of 66 MB held 2 after 25 ms. So one that has
 * rested asks for a buffer nobody can give: all buffers of a page have 16 GB, on every PC. Other browsers refuse at once and lose nothing.
 */
const NEVER = 31 * 2 ** 30, REST_MS = 2000, OFTEN_MS = 2500;
const HERE = typeof WorkerGlobalScope !== 'undefined' && globalThis instanceof WorkerGlobalScope && /Chrom(e|ium)\//.test(globalThis.navigator?.userAgent ?? '');
export const gaveBack = { n: 0, ms: 0, longest: 0, off: !HERE };

export function giveBack() {
  if (gaveBack.off) return;
  const t = performance.now();
  try { new ArrayBuffer(NEVER).transfer?.(0); gaveBack.off = true; } catch { /* as expected */ } // given after all: never again
  const ms = performance.now() - t; gaveBack.n++; gaveBack.ms += ms; gaveBack.longest = Math.max(gaveBack.longest, ms);
}

if (HERE) {
  let timer = 0, last = performance.now();
  const tidy = () => { last = performance.now(); giveBack(); };
  const soon = () => { clearTimeout(timer); timer = setTimeout(tidy, REST_MS); }, post = globalThis.postMessage.bind(globalThis);
  globalThis.addEventListener('message', soon);
  // One that never rests (three builders of homes held 434, 267 and 257 MB over Cairo) tidies up after an answer now and then.
  globalThis.postMessage = (...all) => { soon(); post(...all); if (performance.now() - last > OFTEN_MS) { last = performance.now(); setTimeout(tidy, 0); } };
  globalThis.__gaveBack = gaveBack; // for tools
}
