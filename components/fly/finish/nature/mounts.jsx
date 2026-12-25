'use client';
import { FINISH_LAND_ON } from '@/lib/fly/finish-line';
import { wildForestActive } from '@/lib/fly/wild/forest-config';
import { useFlyStore } from '@/stores/fly-store';
import { FallsLayer } from './FallsLayer';
import { ForestLayer } from './ForestLayer';
import { GroundPhotoLayer } from './GroundPhotoLayer';
import { SeasonRig } from './SeasonRig';

// Everything FINISH_NATURE mounts (../slots.jsx). World: inside worldRoot, absolute scene
// coordinates. Root: at the scene root, coordinates relative to origin.anchor. Shell: DOM.
// Props: World and Root get { runtime, flight, origin, engine, scene, aircraft, aircraftId }, Shell gets { runtime, onExit }.
export function World({ runtime, flight }) {
  const satellite = useFlyStore((s) => s.mapStyle === 'satellite');
  if (!satellite) return null;
  return (
    <>
      <SeasonRig runtime={runtime} flight={flight} />
      <FallsLayer runtime={runtime} flight={flight} />
      {FINISH_LAND_ON && <GroundPhotoLayer runtime={runtime} flight={flight} />}
      {wildForestActive() && <ForestLayer runtime={runtime} flight={flight} />}
    </>
  );
}
export const Root = null;
export const Shell = null;
