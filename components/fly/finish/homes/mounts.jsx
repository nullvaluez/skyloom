'use client';
// Everything FINISH_HOMES mounts (../slots.jsx). World: inside worldRoot, absolute scene
// coordinates. Root: at the scene root, coordinates relative to origin.anchor. Shell: DOM.
// Props: World and Root get { runtime, flight, origin, engine, scene, aircraft, aircraftId }, Shell gets { runtime, onExit }.
import { useFlyStore } from '@/stores/fly-store';
import { HomesLayer } from './HomesLayer';

export function World({ runtime, flight }) {
  return useFlyStore((s) => s.mapStyle === 'satellite') ? <HomesLayer runtime={runtime} flight={flight} /> : null;
}
export const Root = null;
export const Shell = null;
