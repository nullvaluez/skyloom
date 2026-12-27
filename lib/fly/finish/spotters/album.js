/**
 * The prints one was given, the last forty, in the browser's own database: { id, place, stand, name, at, word, why, rank,
 * score, kt, bank, aircraft, blob }. Whoever has no such database (a private window) keeps them for the visit only.
 */
const NAME = 'skyloom-prints', STORE = 'prints', MOST = 40;
const COUNT = 'fly-spotters-prints'; // how many there are, for the journal's page before the database has answered
let opened = null, visit = [];
const listeners = new Set();
export function subscribePrints(fn) { listeners.add(fn); return () => listeners.delete(fn); }

const open = () => (opened ??= new Promise((ok, no) => {
  const ask = indexedDB.open(NAME, 1);
  ask.onupgradeneeded = () => ask.result.createObjectStore(STORE, { keyPath: 'id' });
  ask.onsuccess = () => ok(ask.result);
  ask.onerror = ask.onblocked = () => no(ask.error);
}));
const run = (db, mode, work) => new Promise((ok, no) => { const t = db.transaction(STORE, mode), r = work(t.objectStore(STORE)); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); });

/** Newest first. */
export async function prints() {
  try { return (await run(await open(), 'readonly', (s) => s.getAll())).sort((a, b) => b.at - a.at); } catch { return [...visit]; }
}
export const givenCount = () => { try { return Number(localStorage.getItem(COUNT)) || visit.length; } catch { return visit.length; } };
/** The best one of every place, best first. */
export const bestPrints = (all) => Object.values(all.reduce((by, p) => { const was = by[p.place]; if (!was || p.rank * 2 + p.score > was.rank * 2 + was.score) by[p.place] = p; return by; }, {})).sort((a, b) => b.rank * 2 + b.score - a.rank * 2 - a.score);

export async function keepPrint(pass, canvas, blob) {
  const one = { id: `${pass.at}-${pass.stand.id}`, place: pass.place.id, name: pass.place.name, stand: pass.stand.name, at: pass.at, word: pass.word, why: pass.why, rank: pass.rank, score: pass.score, kt: pass.kt, bank: pass.bank, size: [canvas.width, canvas.height], blob };
  visit = [one, ...visit].slice(0, 6);
  try {
    const db = await open();
    await run(db, 'readwrite', (s) => s.put(one));
    // The best of a place stays, however old it is.
    const all = await prints(), best = new Set(bestPrints(all).map((p) => p.id)), gone = all.slice(MOST).filter((p) => !best.has(p.id));
    try { localStorage.setItem(COUNT, String(all.length - gone.length)); } catch { /* full */ }
    if (gone.length) await run(db, 'readwrite', (s) => { for (const p of gone) s.delete(p.id); });
  } catch { /* the visit keeps it */ }
  for (const fn of listeners) fn();
}
