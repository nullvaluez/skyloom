import { useFlyStore } from '@/stores/fly-store';
import { normalizeSetup, resolveDestination, saveLastSetup } from '../../flight-plan.js';
import { resolveAircraft, saveAircraft } from '../../player-aircraft.js';
import { playerSettings } from './player-settings.js';

/**
 * "Fly now": the aircraft on the title is already flying over the place, so hand it over where it is. No
 * warp and no veil. Returns false when it is not that aircraft over that place; the caller then launches.
 */
export function takeControls(runtime, { aircraftId, dest: input }) {
  const dest = resolveDestination(input);
  const { operations, flight, titleCam } = runtime;
  const store = useFlyStore.getState();
  const here = runtime.staging?.dest ?? store.spawn?.dest;
  if (!operations || !flight || !titleCam?.base || runtime.worldLoading) return false;
  if (!dest || here?.id !== dest.id || store.aircraftId !== aircraftId) return false;
  const setup = normalizeSetup({ flightMode: 'free', aircraftId, dest });
  if (!setup) return false;
  runtime.input?.neutralize();
  runtime.autopilot?.disengage?.();
  titleCam.handOver();
  if (!runtime.takeControls?.()) { // FLIGHT's, false without its switch
    const { cfg } = resolveAircraft(aircraftId);
    runtime.adventures?.suspend();
    Object.assign(operations, { freeAircraftId: aircraftId, freeRoam: false, profile: null, phase: 'airborne', assisted: true, lowSpeed: false, summary: null });
    operations.warp(flight); // clears brakes, contacts and touchdown; the aircraft stays where it is
    flight.setConfig(cfg);
    flight.speed = cfg.speeds.cruise;
    flight.armWarpTrim(flight.pos.y);
  }
  runtime.flightPlanDest = dest;
  if (runtime.staging) runtime.staging.launched = true;
  runtime.crashSys?.disarm?.();
  saveAircraft(aircraftId);
  saveLastSetup(setup);
  store.selectF35View(playerSettings().startInCockpit);
  store.setPhase('flying');
  store.setFlightMode('free');
  store.setSettingsOpen(false);
  store.setHangarDismissible(false);
  store.setHangarOpen(false);
  return true;
}
