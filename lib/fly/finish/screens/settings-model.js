import { useCallback, useEffect, useReducer } from 'react';
import { useFlyStore } from '@/stores/fly-store';
import { formatHour, getShownConditions, conditionsOn, subscribeConditions } from '../../player-conditions.js';
import { CRASH } from '../../fly-constants.js';
import { challengeLayerOn, challengeOn, saveChallenge } from '../../challenge.js';
import { crashStakesOn, saveCrashMode, saveQualityTier, saveSoundOn } from '../../fly-settings.js';
import { deviceFeature } from '../../device-policy.js';
import { explorerPreferences, setExplorerPreferences, subscribeExplorerPreferences } from '../../explorer-preferences.mjs';
import { frameCadence, setFrameCadence, subscribeFrameCadence } from '../../frame-api.js';
import { readReducedMotion, saveReducedMotion } from '../../immersive.js';
import { MAP_STYLE_KEY, MAP_STYLES } from '../../map-style.js';
import { reviewSurfaceOn } from '../../player-surface.js';
import { shipPassOn } from '../../ship-pass.js';
import { saveVisuals, setVisualsLive, visualsAvailable } from '../../visuals-profile.js';
import { worldPassPresetNeedsReload } from '../../world-pass.js';
import { saveHudMode } from '@/components/fly/hud/calm-hud';
import { FLIGHT_SETTINGS, flightSettings, setFlightSetting, subscribeFlightSettings } from '../flight/settings.js';
import { playerSettings, setPlayerSetting, subscribePlayerSettings } from './player-settings.js';

/**
 * Every setting as a row: { id, label, kind: 'choice' | 'range' | 'toggle', options | min max step, get, set, text, note, testid }.
 * No markup here. FLIGHT's rows come from its schema; an id this file does not know lands under Flying.
 */
const percent = (v) => `${Math.round(v * 100)}%`;
const degrees = (v) => `${Math.round(v)}°`;
const state = () => useFlyStore.getState();

const mine = (id, label, more) => ({ id, label, get: () => playerSettings()[id], set: (v) => setPlayerSetting(id, v), ...more });

const flight = (id) => {
  const s = FLIGHT_SETTINGS.find((x) => x.id === id);
  if (!s) return null;
  return { ...s, get: () => flightSettings()[id], set: (v) => setFlightSetting(id, v), text: s.kind === 'range' ? percent : undefined };
};
const volume = (id, label) => ({ id, label, kind: 'range', min: 0, max: 1, step: 0.05, get: () => explorerPreferences()[id], set: (v) => setExplorerPreferences({ [id]: v }), text: percent });

const SKY = { live: null, fair: 'clear', broken: 'scattered', storm: 'rain' };
let stakes;
let challenge;

function qualityNote() {
  const { qualityPreset, qualityTier } = state();
  if (worldPassPresetNeedsReload(qualityPreset)) return 'How far the detailed world reaches changes the next time you load Skyloom.';
  if (qualityPreset !== 'ultra' && qualityTier !== qualityPreset) return `Running at ${qualityTier} for now, to stay smooth.`;
  return qualityPreset === 'ultra' ? 'The full picture, for a fast graphics card.' : null;
}

function picture() {
  return [
    { id: 'quality', label: 'Quality', kind: 'choice', options: [['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']], get: () => state().qualityPreset, set: (v) => { state().setQualityPreset(v); saveQualityTier(v); }, note: qualityNote, testid: 'settings-quality' },
    mine('renderScale', 'Resolution', { kind: 'choice', options: [['auto', 'Automatic'], ['full', 'Full']], note: 'Automatic draws fewer pixels when the picture gets heavy and rebuilds the rest.' }),
    deviceFeature('MATCH_DISPLAY').allowed && shipPassOn('PACE_ADAPT') && { id: 'frame-rate', label: 'Frame rate', kind: 'choice', options: [['60', '60'], ['display', 'Your display']], get: frameCadence, set: (v) => state().setFrameRateMode?.(setFrameCadence(v)), note: 'Your display follows the monitor, at half its rate on Ultra above 100 Hz.', testid: 'settings-frame-rate' },
    mine('fovDeg', 'Field of view', { kind: 'range', min: 50, max: 80, step: 1, text: degrees, note: 'Measured top to bottom on a 16:9 screen.' }),
    mine('motionBlur', 'Motion blur', { kind: 'range', min: 0, max: 1, step: 0.05, text: percent }),
    conditionsOn() && { id: 'hour', label: 'Time of day', kind: 'range', min: -0.25, max: 23.75, step: 0.25, get: () => state().conditionsHour ?? -0.25, set: (v) => state().setConditionsHour(v < 0 ? null : v), text: (v) => (v < 0 ? `Live, ${formatHour(getShownConditions().hour)}` : formatHour(v)), scale: (v) => (v < 0 ? (getShownConditions().hour ?? 12) / 24 : v / 24), start: () => getShownConditions().hour, note: 'Sun time at the place. Turn it all the way back for live.', testid: 'conditions-time' },
    mine('sky', 'Weather', { kind: 'choice', options: [['live', 'Live'], ['fair', 'Fair'], ['broken', 'Broken deck'], ['storm', 'Storm']], set: (v) => { setPlayerSetting('sky', v); if (conditionsOn()) state().setConditionsWeather(SKY[v]); }, testid: 'conditions-weather' }),
    ...(reviewSurfaceOn() ? [
      visualsAvailable() && { id: 'visuals', label: 'Visuals', kind: 'choice', options: [['enhanced', 'Enhanced'], ['classic', 'Classic']], get: () => state().visuals, set: (v) => { setVisualsLive(v); saveVisuals(v); }, testid: 'settings-visuals' },
      { id: 'style', label: 'Map style', kind: 'choice', options: MAP_STYLES, get: () => state().mapStyle, set: (v) => { try { localStorage.setItem(MAP_STYLE_KEY, v); } catch { /* this session only */ } state().setMapStyle(v); }, testid: 'settings-style' },
    ] : []),
  ];
}

const PLACED = { turbulence: 'Comfort', strain: 'Comfort', rumble: 'Comfort', filmIdle: 'Comfort', music: 'Sound' };
export function settingsSections() {
  stakes ??= crashStakesOn();
  challenge ??= challengeOn();
  const schema = (section) => FLIGHT_SETTINGS.filter((s) => (PLACED[s.id] ?? 'Flying') === section).map((s) => flight(s.id));
  const sections = {
    Picture: picture(),
    Instruments: [
      { id: 'hud', label: 'Amount', kind: 'choice', options: [['clean', 'Least'], ['explorer', 'Calm'], ['instruments', 'Everything']], get: () => state().hudMode, set: (v) => state().setHudMode(saveHudMode(v)), note: { clean: 'The flight path and warnings only.', explorer: 'Speed, height and heading. The units leave after a while.', instruments: 'Units and thrust stay on.' }, testid: 'settings-hud' },
      mine('hudScale', 'Size', { kind: 'range', min: 0.8, max: 1.4, step: 0.05, text: percent }),
      mine('hudWidth', 'Position', { kind: 'choice', options: [['16:9', 'Near the centre'], ['21:9', 'Wider'], ['full', 'Edge to edge']] }),
      mine('hudInk', 'Ink', { kind: 'choice', options: [['auto', 'Follows the light'], ['light', 'Always light'], ['strong', 'Strong outline']] }),
      { id: 'nearby', label: 'Nearby invitations', kind: 'toggle', get: () => state().encountersEnabled, set: (v) => { useFlyStore.setState({ encountersEnabled: v }); try { localStorage.setItem('fly-encounters', v ? '1' : '0'); } catch { /* this session only */ } } },
    ],
    Sound: [
      { id: 'sound', label: 'Sound', kind: 'toggle', get: () => state().soundOn, set: (v) => { state().setSoundOn(v); saveSoundOn(v); }, testid: 'settings-sound' },
      volume('master', 'Everything'), volume('effects', 'Aircraft'), volume('music', 'Music volume'),
      ...schema('Sound'),
    ],
    Flying: [
      ...schema('Flying'),
      CRASH.enabled && { id: 'collisions', label: 'Collisions', kind: 'toggle', get: () => stakes, set: (v) => { stakes = v; saveCrashMode(v); }, note: 'Off, the ground and buildings push you away.', testid: 'settings-collisions', alias: 'pause-collisions' },
      mine('startInCockpit', 'Start in the cockpit', { kind: 'toggle', set: (v) => { setPlayerSetting('startInCockpit', v); state().selectF35View(v); } }),
      challengeLayerOn() && { id: 'challenge', label: 'Challenge scoring', kind: 'toggle', get: () => challenge, set: (v) => { challenge = v; saveChallenge(v); }, note: 'Points for near misses, tower passes and chains of both.', testid: 'settings-stakes', alias: 'pause-stakes' },
    ],
    Comfort: [
      { id: 'still', label: 'Reduced motion', kind: 'toggle', get: readReducedMotion, set: saveReducedMotion, note: 'No drifting cameras and no shake.', testid: 'settings-reduced-motion' },
      mine('shake', 'Camera shake', { kind: 'range', min: 0, max: 1, step: 0.05, text: percent }),
      ...schema('Comfort'),
      { id: 'tips', label: 'First-flight tips', kind: 'toggle', get: () => explorerPreferences().tutorial === 'new', set: (v) => { setExplorerPreferences({ tutorial: v ? 'new' : 'done' }); if (v) window.dispatchEvent(new Event('skyloom:show-tips')); } },
    ],
  };
  return Object.entries(sections).map(([name, rows]) => ({ name, rows: rows.filter(Boolean) }));
}

/** What a row says now, and how far along its scale it stands (0..1). */
export function rowState(row) {
  const value = row.get();
  if (row.kind === 'toggle') return { value, text: value ? 'On' : 'Off', at: value ? 1 : 0 };
  if (row.kind === 'choice') {
    const i = Math.max(0, row.options.findIndex(([v]) => v === value));
    return { value, text: row.options[i][1], at: (i + 1) / row.options.length, index: i };
  }
  return { value, text: (row.text ?? String)(value), at: row.scale ? row.scale(value) : (value - row.min) / (row.max - row.min) };
}
export const rowNote = (row) => (typeof row.note === 'function' ? row.note() : typeof row.note === 'object' && row.note ? row.note[row.get()] : row.note) || '';

/** One step left or right; a choice stops at its ends. */
export function stepRow(row, dir) {
  const v = row.get();
  if (row.kind === 'toggle') row.set(dir > 0);
  else if (row.kind === 'choice') {
    const i = row.options.findIndex(([o]) => o === v) + dir;
    if (row.options[i]) row.set(row.options[i][0]);
  } else {
    // Leaving a live value starts from what is live, not from the end of the scale.
    const from = v < 0 && row.start ? Math.round((row.start() ?? 12) / row.step) * row.step : v;
    row.set(Math.min(row.max, Math.max(row.min, Math.round((from + dir * row.step) / row.step) * row.step)));
  }
}

/** Re-render when any of the stores behind the rows changes. */
export function useSettingsChanges() {
  const [, bump] = useReducer((n) => n + 1, 0);
  useEffect(() => {
    const offs = [subscribePlayerSettings, subscribeFlightSettings, subscribeExplorerPreferences, subscribeFrameCadence, subscribeConditions, useFlyStore.subscribe].map((sub) => sub(() => bump()));
    return () => offs.forEach((off) => off());
  }, []);
  return useCallback(() => bump(), []);
}
