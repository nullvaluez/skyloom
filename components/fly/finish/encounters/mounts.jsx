'use client';
// Everything FINISH_ENCOUNTERS mounts (../slots.jsx), but for the twilight over the Cape, which belongs to the launch. World: inside worldRoot, absolute scene coordinates.
// Nothing of it is loaded before somebody comes near one of its waters.
import { lazy, useEffect, useState } from 'react';
import { siteNear } from '@/lib/fly/finish/encounters/sites';
import { useFlyStore } from '@/stores/fly-store';

/** A lost request is asked again three times. If it never comes, nothing goes on there, and the game goes on. */
const load = (again = 3) => import('./EncountersWorld').catch(() => (again ? new Promise((ok) => { setTimeout(ok, 4000); }).then(() => load(again - 1)) : { default: () => null }));
const EncountersWorld = lazy(load);

export function World({ runtime }) {
  const [site, setSite] = useState(null), satellite = useFlyStore((s) => s.mapStyle === 'satellite');
  useEffect(() => {
    const look = () => { const g = runtime.geo, s = g ? siteNear(g.y, g.x) : null; setSite((was) => (was?.id === s?.id ? was : s)); }, clock = setInterval(look, 1000);
    look(); return () => clearInterval(clock);
  }, [runtime]);
  return site && satellite ? <EncountersWorld key={site.id} runtime={runtime} site={site} /> : null;
}
export const Root = null;
export const Shell = null;
