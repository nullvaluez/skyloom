import { explorerPreferences, setExplorerPreferences, subscribeExplorerPreferences } from '../../explorer-preferences.mjs';

/**
 * The player's flying preferences. SCREENS draws one row per entry of the schema; FLIGHT owns the file
 * and what each value does. Kept in the browser under KEY. Three of them existed before the pass and stay
 * where they are (PREFS), so that the old pause menu and the new one move the same value.
 */
export const KEY = 'fly-flight-settings-v1';
export const FLIGHT_SETTINGS = Object.freeze([
  { id: 'handling', label: 'Handling', kind: 'choice', options: [['arcade', 'Arcade'], ['pilot', 'Pilot']], default: 'arcade' },
  { id: 'camera', label: 'Chase camera', kind: 'choice', options: [['beside', 'Beside the path'], ['centred', 'Centred']], default: 'beside' },
  { id: 'mouse', label: 'Mouse', kind: 'choice', options: [['steer', 'Steers'], ['off', 'Keyboard only']], default: 'steer' },
  { id: 'sensitivity', label: 'Steering strength', kind: 'range', min: 0.5, max: 1.5, step: 0.05, default: 1 },
  { id: 'invertPitch', label: 'Invert pitch', kind: 'toggle', default: false },
  { id: 'turbulence', label: 'Turbulence', kind: 'range', min: 0, max: 1, step: 0.05, default: 0.6 },
  { id: 'strain', label: 'Load on the pilot', kind: 'range', min: 0, max: 1, step: 0.05, default: 1, note: 'In a hard turn you hear him breathe, and his sight narrows.' },
  { id: 'rumble', label: 'Rumble', kind: 'range', min: 0, max: 1, step: 0.05, default: 1 },
  { id: 'filmIdle', label: 'Film idle flights', kind: 'toggle', default: false },
  { id: 'music', label: 'Music', kind: 'choice', options: [['always', 'Always'], ['runs', 'Runs only'], ['off', 'Off']], default: 'runs' },
]);

const PREFS = {
  mouse: { read: (p) => (p.steeringInput === 'keyboard' ? 'off' : 'steer'), write: (v) => ({ steeringInput: v === 'off' ? 'keyboard' : 'mouse' }) },
  sensitivity: { read: (p) => p.sensitivity, write: (v) => ({ sensitivity: v }) },
  invertPitch: { read: (p) => p.invertPitch, write: (v) => ({ invertPitch: v }) },
};
const listeners = new Set();
let values;

export function flightSettings() {
  if (values) return values;
  const defaults = Object.fromEntries(FLIGHT_SETTINGS.map((s) => [s.id, s.default]));
  let saved = {};
  try { saved = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '{}') ?? {}; } catch { /* blocked or damaged: defaults */ }
  const known = Object.entries(saved).filter(([k, v]) => k in defaults && typeof v === typeof defaults[k]);
  const prefs = explorerPreferences();
  values = { ...defaults, ...Object.fromEntries(known), ...Object.fromEntries(Object.entries(PREFS).map(([id, p]) => [id, p.read(prefs)])) };
  return values;
}
export function setFlightSetting(id, value) {
  if (PREFS[id]) return void setExplorerPreferences(PREFS[id].write(value)); // comes back through the subscription below
  values = { ...flightSettings(), [id]: value };
  try { globalThis.localStorage?.setItem(KEY, JSON.stringify(values)); } catch { /* this session only */ }
  for (const fn of listeners) fn(values);
}
export function subscribeFlightSettings(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
subscribeExplorerPreferences((prefs) => {
  const next = Object.fromEntries(Object.entries(PREFS).map(([id, p]) => [id, p.read(prefs)]));
  if (Object.entries(next).every(([id, v]) => flightSettings()[id] === v)) return;
  values = { ...flightSettings(), ...next };
  for (const fn of listeners) fn(values);
});
