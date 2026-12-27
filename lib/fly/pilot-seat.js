import { COCKPIT_REBUILD, F35_COCKPIT, FLEET_COCKPITS } from './fly-constants.js';
import { pinned } from './fly-pins.js';
import { launchPassOn } from './launch-pass.js';
import { explorerPreferences } from './explorer-preferences.mjs';
import { newPilot } from './first-flight.js';
import { FINISH_FLIGHT_ON } from './finish-line.js';
import { playerSettings } from './finish/screens/player-settings.js';
import { airlinerRows } from './finish/aircraft/airliners.js';

export const cockpitRebuild = () => pinned(COCKPIT_REBUILD, '__flyCockpitRebuildOverride').enabled;
export const DECK_TILT_DEG = 11.5;

export const F35_VIEW_KEY = 'fly-f35-view';

// Cockpit centres in the drawn aircraft's metre frame, +Y up, nose -Z.
// Side-by-side aircraft are flown from the left seat. Stations follow the
// glazing in the corresponding exterior builders, including the cargo hump.
export const PILOT_EYES = {
  bane: [-.53, 1.86, -7.51], shrike: [0, .97, -4.55],
  ...airlinerRows((r, f) => f.eye),
  fighter: [0, 1.04, -3.7], military: [0, .91, -3.74],
  'warbird-jet': [0, .63, -2.64], 'warbird-prop': [0, .62, -1],
  prop: [-.22, .52, -1.55], glider: [0, .28, -1.76],
  'flying-wing': [-.52, 1.08, -4.74], bizjet: [-.42, .58, -8.36],
  airliner: [-.65, 1.68, -23.9], cargo: [-.7, 3.4, -29.2],
  f35: [0, 1.08, -4.08], c17: [-.73, 2.56, -22.1], concorde: [-.50, .99, -21.5],
};

export const pilotSeatOverride = id => id === 'f35'
  ? globalThis.window?.__flyF35CockpitOverride?.enabled
  : globalThis.window?.__flyFleetCockpitsOverride?.enabled;
const config = id => id === 'f35'
  ? pinned(F35_COCKPIT, '__flyF35CockpitOverride')
  : pinned(FLEET_COCKPITS, '__flyFleetCockpitsOverride');

export function initialPilotSeat(id = 'f35') {
  const forced = pilotSeatOverride(id);
  if (typeof forced === 'boolean') return config(id).enabled;
  if (FINISH_FLIGHT_ON) return playerSettings().startInCockpit;
  try {
    const view = globalThis.window?.localStorage?.getItem(F35_VIEW_KEY);
    if (view === 'cockpit' || view === 'outside') return view === 'cockpit';
  } catch { /* Private browsing can disable storage. */ }
  if (launchPassOn('FIRST_FLIGHT','outsideView') && newPilot(explorerPreferences())) return false;
  return config(id).enabled;
}

export function hasPilotSeat(state) {
  const id = state.aircraftId;
  return Object.hasOwn(PILOT_EYES, id) && (pilotSeatOverride(id) ?? (id === 'f35' || FLEET_COCKPITS.enabled));
}

export function pilotSeatSelected(state) {
  return hasPilotSeat(state) && state.f35PilotSeat && state.cameraMode === 'chase';
}

// Match the preference setAircraftId will use on commitment, including the
// separate F-35/fleet review pins. Browsing never writes the aircraft or view.
export function cockpitWantedFor(state, id) {
  if (state.airportWatch || !hasPilotSeat({aircraftId:id})) return false;
  return pilotSeatOverride(id) !== pilotSeatOverride(state.aircraftId)
    ? initialPilotSeat(id) : state.f35PilotSeat;
}

export function stageHangarCockpit(store, id, delay=280) {
  const timer=setTimeout(() => {
    const state=store.getState();
    if (state.screen==='hangar' && state.aircraftId!==id && cockpitWantedFor(state,id)) {
      store.setState({hangarCockpitId:id});
    }
  }, delay);
  return () => {
    clearTimeout(timer);
    if (store.getState().hangarCockpitId===id) store.setState({hangarCockpitId:null});
  };
}
