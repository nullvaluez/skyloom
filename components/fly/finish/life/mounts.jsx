'use client';
import { useFlyStore } from '@/stores/fly-store';
import { LifeLayer } from './LifeLayer';

// Everything FINISH_LIFE mounts (../slots.jsx). World: inside worldRoot, absolute scene coordinates.
export function World({ runtime, flight }) {
  const satellite = useFlyStore((s) => s.mapStyle === 'satellite');
  return satellite ? <LifeLayer runtime={runtime} flight={flight} /> : null;
}
export const Root = null;
export const Shell = null;
