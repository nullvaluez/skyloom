/** What a pilot's landings leave behind: how many there were (the first three get a word of advice) and the softest of every aircraft on every runway, sink in m/s. In the browser only. */
export const KEY = 'fly-landings-v1';
const MOST = 300; // runways kept, the newest
let book;

/** What of a saved book is one, from here or from a backup. */
export function validateLandings(v) {
  const out = { version: 1, n: 0, best: {} };
  if (v?.version !== 1) return out;
  out.n = Number.isInteger(v.n) && v.n > 0 ? v.n : 0;
  for (const [k, sink] of Object.entries(v.best ?? {}).slice(-MOST)) if (k.length < 60 && Number.isFinite(sink) && sink >= 0 && sink < 20) out.best[k] = sink;
  return out;
}

function open() {
  if (book) return book;
  try { book = validateLandings(JSON.parse(globalThis.localStorage?.getItem(KEY) ?? 'null')); } catch { book = validateLandings(null); /* blocked or damaged: begin again */ }
  return book;
}
export const landingsFlown = () => open().n;

/** One landing more. True if it beats an earlier one of this aircraft on this runway; the first there beats nobody. */
export function keepLanding(runway, aircraft, sink) {
  const { best } = open();
  const key = `${runway}/${aircraft}`;
  const before = best[key];
  book.n++;
  if (!(before <= sink)) {
    delete best[key]; // the newest stands last
    best[key] = +sink.toFixed(2);
  }
  try { globalThis.localStorage?.setItem(KEY, JSON.stringify({ version: 1, n: book.n, best: Object.fromEntries(Object.entries(best).slice(-MOST)) })); } catch { /* this session only */ }
  return before > sink;
}
