'use client';
import { WildForestLayer } from '../../WildForestLayer';
import { FINISH_NATURE_ON } from '@/lib/fly/finish-line';
import { wildForestActive } from '@/lib/fly/wild/forest-config';
import { useFlyStore } from '@/stores/fly-store';
import { BoatsLayer } from './BoatsLayer';
import { CarpetLayer } from './CarpetLayer';
import { GroundCanvasLayer } from './GroundCanvasLayer';
import { QuaysLayer } from './QuaysLayer';
import { SeaLayer } from './SeaLayer';
import { SteamLayer } from './SteamLayer';
import { StreetLifeLayer } from './StreetLifeLayer';
import { SprayLayer } from '../sea/SprayLayer';

// Everything FINISH_LAND mounts (../slots.jsx). World: inside worldRoot, absolute scene
// coordinates. Root: at the scene root, coordinates relative to origin.anchor. Shell: DOM.
// Props: World and Root get { runtime, flight, origin, engine, scene, aircraft, aircraftId }, Shell gets { runtime, onExit }.
export function World({ runtime, flight }) {
  const satellite = useFlyStore((s) => s.mapStyle === 'satellite');
  if (!satellite) return null;
  return (
    <>
      <GroundCanvasLayer runtime={runtime} flight={flight} />
      <SeaLayer runtime={runtime} flight={flight} />
      <BoatsLayer runtime={runtime} flight={flight} />
      <SteamLayer runtime={runtime} flight={flight} />
      {wildForestActive() && !FINISH_NATURE_ON && <WildForestLayer runtime={runtime} flight={flight} />}
    </>
  );
}
/** At the scene's own origin: these vertex shaders work in scene coordinates. */
export function Root({ runtime, flight }) {
  const satellite = useFlyStore((s) => s.mapStyle === 'satellite');
  return satellite ? <><StreetLifeLayer runtime={runtime} flight={flight} /><CarpetLayer runtime={runtime} flight={flight} /><QuaysLayer runtime={runtime} flight={flight} /><SprayLayer flight={flight} /></> : null;
}
export const Shell = null;
