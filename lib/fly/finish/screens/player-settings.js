/** The player's picture and comfort choices, kept in the browser. SCREENS owns the file and draws the rows. */
export const KEY = 'fly-player-settings-v1';
const DEFAULTS = Object.freeze({
  fovDeg: 55, // vertical, at 16:9; FLIGHT and COCKPIT derive their own
  shake: 1, // 0..1
  hudScale: 1, hudWidth: '16:9', hudInk: 'auto', // .8..1.4; '16:9' '21:9' 'full'; 'auto' 'light' 'strong'
  startInCockpit: false,
  motionBlur: 0.5, renderScale: 'auto', // 0..1; 'auto' 'full': IMAGE's share and resolution
  sky: 'live', // 'live' 'fair' 'broken' 'storm': SKY's weather choice
});
const listeners = new Set();
let values;
export function playerSettings() {
  if (values) return values;
  let saved = {};
  try { saved = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '{}') ?? {}; } catch { /* blocked or damaged: defaults */ }
  values = { ...DEFAULTS, ...Object.fromEntries(Object.entries(saved).filter(([k, v]) => k in DEFAULTS && typeof v === typeof DEFAULTS[k])) };
  return values;
}
export function setPlayerSetting(id, value) {
  values = { ...playerSettings(), [id]: value };
  try { globalThis.localStorage?.setItem(KEY, JSON.stringify(values)); } catch { /* this session only */ }
  for (const fn of listeners) fn(values);
}
export function subscribePlayerSettings(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
