/** Our best against him, by game: 'race/<place>' the seconds we needed, 'chase' the seconds we stayed behind him. */
export const KEY = 'fly-wing-v1';
export function validateWing(data) {
  const out = {};
  for (const [key, v] of Object.entries(data && typeof data === 'object' ? data : {})) if ((key === 'chase' || /^race\/[^/]{1,60}$/.test(key)) && Number.isFinite(v) && v > 0 && v < 3600) out[key] = v;
  return out;
}
const read = () => { try { return validateWing(JSON.parse(localStorage.getItem(KEY))); } catch { return {}; } };
export const best = {
  get: (key) => read()[key] ?? null,
  set(key, value) { try { localStorage.setItem(KEY, JSON.stringify({ ...read(), [key]: value })); } catch { /* nowhere to keep it */ } },
};
