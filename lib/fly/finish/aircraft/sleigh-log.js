const KEY = 'fly-sleigh-v1';

/** Whoever has flown beside it: [{ at, lat, lon, place }], the newest first. */
export function sleighLog() {
  try {
    const rows = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '[]');
    return Array.isArray(rows) ? rows.filter((r) => Number.isFinite(r?.at) && typeof r.place === 'string').slice(0, 60) : [];
  } catch { return []; }
}
export function rememberSleigh(row) {
  try { globalThis.localStorage?.setItem(KEY, JSON.stringify([row, ...sleighLog()].slice(0, 60))); } catch { /* a full or a closed store: it was there all the same */ }
}
/** For the journal's page of marks: one for every place where he has waved. */
export const sleighMarks = () => sleighLog().filter((r, i, all) => all.findIndex((q) => q.place === r.place) === i).map((r) => ({ id: `sleigh-${r.at}`, name: 'Flew with Santa', what: `over ${r.place}`, at: r.at }));
