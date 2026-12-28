'use client';
// Everything FINISH_NUMBERS mounts (../slots.jsx). World: inside worldRoot, absolute scene coordinates.
import { Suspense, lazy } from 'react';
import { useFlyStore } from '@/stores/fly-store';
import { FINISH_NUMBERS_CFG } from '@/lib/fly/finish-line';

const Signs = lazy(() => import('./Signs').then((m) => ({ default: m.Signs }))); // whoever has the switch off loads nothing of it

const Roofs = lazy(() => import('./Roofs').then((m) => ({ default: m.Roofs }))); // the laser comes when somebody flies there, never with the first load

export function World({ runtime, flight }) {
  return useFlyStore((s) => s.mapStyle === 'satellite') && FINISH_NUMBERS_CFG.homes ? <><Signs runtime={runtime} flight={flight} />{FINISH_NUMBERS_CFG.roofs && <Suspense fallback={null}><Roofs runtime={runtime} flight={flight} /></Suspense>}</> : null;
}
export const Root = null;
export const Shell = null;
