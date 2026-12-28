/** What a pilot's outings leave behind, in the browser only: how often each word of advice was given (twice is enough for a life), how many jumps there were, and how close he ever came to a mark, m. */
export const KEY = 'fly-foot-v1';
export const TWICE = 2;
let book;

/** What of a saved book is one, from here or from a backup. */
export function validateFoot(v) {
  const out = { version: 1, jumps: 0, best: null, told: {} };
  if (v?.version !== 1) return out;
  out.jumps = Number.isInteger(v.jumps) && v.jumps > 0 ? v.jumps : 0;
  out.best = Number.isFinite(v.best) && v.best >= 0 && v.best < 1e4 ? v.best : null;
  for (const [k, n] of Object.entries(v.told ?? {}).slice(0, 40)) if (k.length < 20 && Number.isInteger(n) && n > 0) out.told[k] = Math.min(n, TWICE);
  return out;
}
function open() {
  if (book) return book;
  try { book = validateFoot(JSON.parse(globalThis.localStorage?.getItem(KEY) ?? 'null')); } catch { book = validateFoot(null); /* blocked or damaged: begin again */ }
  return book;
}
const keep = () => { try { globalThis.localStorage?.setItem(KEY, JSON.stringify(book)); } catch { /* this session only */ } };

export const jumps = () => open().jumps;
export const known = (id) => (open().told[id] ?? 0) >= TWICE;
export function told(id) { open().told[id] = Math.min(TWICE, (book.told[id] ?? 0) + 1); keep(); }
/** One jump more, `from` m from its mark (null without one). True if he never came closer; the first beats nobody. */
export function keepJump(from) {
  const { best } = open();
  book.jumps++;
  const closer = from != null && (best == null || from < best);
  if (closer) book.best = Math.round(from * 10) / 10;
  keep();
  return closer && best != null;
}
