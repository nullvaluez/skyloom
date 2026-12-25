import { RULES } from './run.js';

/**
 * What a player has flown: one row per course and aircraft, the best run with its splits, its speeds and its ghost.
 * Kept in the browser under KEY and carried by the guest backup (../../save-backup.mjs calls validateRuns). Loads
 * nothing but the rules, so that the backup stays light; what the title and the globe ask is in records.js.
 */
export const KEY = 'fly-flight-runs-v1';
const EMPTY = Object.freeze({ version: 1, lines: {}, landings: {}, first: false });
const MEDALS = RULES.medals.map(([m]) => m);
const ID = /^[a-z0-9-]{1,40}$/;
const count = (v, most) => Number.isInteger(v) && v >= 0 && v <= most;
const row = (r) => r && typeof r === 'object' && Number.isFinite(r.ms) && r.ms > 1000 && r.ms < 3600e3 &&
  (r.medal === null || MEDALS.includes(r.medal)) && Array.isArray(r.splits) && r.splits.length > 1 && r.splits.length <= 80 &&
  r.splits.every((n) => Number.isFinite(n) && n >= 0) && count(r.misses, 80) && count(r.clean, 80) && Number.isFinite(r.at) &&
  (r.trace == null || (Array.isArray(r.trace) && r.trace.length <= 240 && r.trace.every((n) => Number.isFinite(n) && n >= 0 && n < 5000))) &&
  (r.ghost == null || (Number.isFinite(r.ghost.hz) && r.ghost.hz > 0 && r.ghost.hz <= 60 && typeof r.ghost.data === 'string' && r.ghost.data.length < 40000 && /^[A-Za-z0-9+/=]*$/.test(r.ghost.data)));

const TOUCH = ['sink', 'crossM', 'alongM', 'windKt'];
const touch = (r) => r && typeof r === 'object' && Number.isInteger(r.score) && r.score >= 0 && r.score <= 400 && (r.medal === null || MEDALS.includes(r.medal)) &&
  Number.isFinite(r.at) && TOUCH.every((k) => Number.isFinite(r[k]) && Math.abs(r[k]) < 1e5);

/** The longest low run of a place (low-run.js), by the key of the place. */
const PLACE = /^[\p{L}\p{N} :.,'’()/-]{1,60}$/u;
const LOWS = 80; // places kept, the newest
const low = (r) => r && typeof r === 'object' && typeof r.place === 'string' && r.place.length <= 60 && typeof r.aircraft === 'string' && ID.test(r.aircraft) &&
  ['lat', 'lon', 'm', 'ft', 'kt', 'at'].every((k) => Number.isFinite(r[k])) && Math.abs(r.lat) <= 90 && Math.abs(r.lon) <= 180 && r.m > 0 && r.m < 4e7 && r.ft >= 0 && r.ft < 1000 && r.kt > 0 && r.kt < 3000;
const lowRow = ({ place, lat, lon, m, ft, kt, aircraft, at }) => ({ place, lat, lon, m: Math.round(m), ft: +ft.toFixed(1), kt: Math.round(kt), aircraft, at });

/** Keeps every row it can trust and drops the rest, so that one damaged run never costs the others. */
export function validateRuns(v) {
  const out = { version: 1, lines: {}, landings: {}, first: v?.first === true };
  if (!v || typeof v !== 'object' || v.version !== 1) return out;
  const read = (kind, ok, keep) => {
    if (!v[kind] || typeof v[kind] !== 'object') return;
    for (const [course, rows] of Object.entries(v[kind]).slice(0, 64)) {
      if (!ID.test(course) || !rows || typeof rows !== 'object') continue;
      const kept = Object.entries(rows).slice(0, 32).filter(([id, r]) => ID.test(id) && ok(r));
      if (kept.length) out[kind][course] = Object.fromEntries(kept.map(([id, r]) => [id, keep(r)]));
    }
  };
  read('lines', row, (r) => ({ ms: r.ms, medal: r.medal, splits: r.splits, misses: r.misses, clean: r.clean, at: r.at, trace: r.trace ?? null, ghost: r.ghost ? { hz: r.ghost.hz, data: r.ghost.data } : null }));
  read('landings', touch, (r) => ({ score: r.score, medal: r.medal, at: r.at, ...Object.fromEntries(TOUCH.map((k) => [k, r[k]])) }));
  const rows = v.low && typeof v.low === 'object' ? Object.entries(v.low).filter(([key, r]) => PLACE.test(key) && low(r)).slice(0, LOWS) : [];
  if (rows.length) out.low = Object.fromEntries(rows.map(([key, r]) => [key, lowRow(r)]));
  return out;
}

let saved;
const listeners = new Set();
export function subscribeRuns(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export const tellRuns = () => { for (const fn of listeners) fn(); };
export function runs() {
  if (saved) return saved;
  try { saved = validateRuns(JSON.parse(globalThis.localStorage?.getItem(KEY) ?? 'null')); } catch { saved = validateRuns(null); }
  return saved;
}
function write() {
  try { globalThis.localStorage?.setItem(KEY, JSON.stringify(saved)); } catch {
    // Full: the ghosts of other courses are the only large thing in here.
    for (const rows of Object.values(saved.lines)) for (const r of Object.values(rows)) if (r !== write.keep) r.ghost = null;
    try { globalThis.localStorage?.setItem(KEY, JSON.stringify(saved)); } catch { /* this session only */ }
  }
  tellRuns();
}
export const bestOf = (course, aircraft) => runs().lines[course]?.[aircraft] ?? null;

/** Keeps a finished run if it is the best of that aircraft on that course. A medal once won stays won. */
export function keepRun(course, aircraft, result, ghost, at) {
  const before = bestOf(course, aircraft);
  if (before && before.ms <= result.timeMs) return false;
  const lines = runs().lines;
  const held = before?.medal && (!result.medal || MEDALS.indexOf(before.medal) < MEDALS.indexOf(result.medal)) ? before.medal : result.medal;
  write.keep = (lines[course] ??= {})[aircraft] = { ms: Math.round(result.timeMs), medal: held, splits: result.splits, misses: result.misses, clean: result.clean, at, trace: result.trace ?? null, ghost };
  write();
  return true;
}
export const bestLanding = (id, aircraft) => runs().landings[id]?.[aircraft] ?? null;
/** Keeps a landing if it is the best of that aircraft there: { score, medal, sink, crossM, alongM, windKt }. */
export function keepLanding(id, aircraft, r, at) {
  if ((bestLanding(id, aircraft)?.score ?? -1) >= r.score) return false;
  (saved.landings[id] ??= {})[aircraft] = { score: r.score, medal: r.medal, at, ...Object.fromEntries(TOUCH.map((k) => [k, +r[k].toFixed(2)])) };
  write();
  return true;
}
export const bestLow = (key) => runs().low?.[key] ?? null;
/** Keeps a low run if it is the longest of its place. */
export function keepLow(key, r) {
  const row = lowRow(r);
  if (!PLACE.test(key) || !low(row) || (bestLow(key)?.m ?? 0) >= row.m) return false;
  const rows = Object.entries({ ...saved.low, [key]: row }).sort(([, a], [, b]) => b.at - a.at).slice(0, LOWS);
  saved.low = Object.fromEntries(rows);
  write();
  return true;
}
/** For the journal: the best low run of every place, the longest first. */
export const lowRuns = () => Object.entries(runs().low ?? {}).map(([key, r]) => ({ key, ...r })).sort((a, b) => b.m - a.m);
/** The best row of a course in any aircraft: its medal first, then its time or its points. Null when nobody has flown it. */
export function bestRow(course) {
  const rank = (r) => (r.medal ? MEDALS.indexOf(r.medal) : MEDALS.length);
  return Object.values(runs().lines[course] ?? runs().landings[course] ?? {}).sort((a, b) => rank(a) - rank(b) || a.ms - b.ms || b.score - a.score)[0] ?? null;
}
/** The better of two medals, either may be null. */
export const betterMedal = (a, b) => (!a ? b : !b || MEDALS.indexOf(a) <= MEDALS.indexOf(b) ? a : b);
export function markFirst() {
  if (runs().first) return;
  saved.first = true;
  write();
}
/** How many courses are held in this medal or a better one, in any aircraft. */
export const held = (medal, kinds = ['lines', 'landings']) => kinds.flatMap((k) => Object.keys(runs()[k])).filter((id) => { const best = bestRow(id)?.medal; return best && MEDALS.indexOf(best) <= MEDALS.indexOf(medal); }).length;
export const flownBefore = () => runs().first || Object.keys(runs().lines).length + Object.keys(runs().landings).length > 0;
/** Tests and the review only. */
export function forgetRuns() { saved = structuredClone(EMPTY); write(); }
