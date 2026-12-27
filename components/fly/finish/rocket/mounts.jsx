'use client';
// Everything FINISH_ROCKET mounts (../slots.jsx). World: inside worldRoot, absolute scene coordinates.
// Nothing of it is loaded before somebody comes within reach of a launch pad.
import { lazy, useEffect, useState } from 'react';
import { siteNear } from '@/lib/fly/finish/rocket/sites';

/** A lost request is asked again three times. If it never comes, nothing is launched, and the game goes on. */
const load = (again = 3) => import('./RocketWorld').catch(() => (again ? new Promise((ok) => { setTimeout(ok, 4000); }).then(() => load(again - 1)) : { default: () => null }));
const RocketWorld = lazy(load);

export function World({ runtime }) {
  const [site, setSite] = useState(null);
  useEffect(() => {
    const look = () => { const g = runtime.geo, s = g ? siteNear(g.y, g.x) : null; setSite((was) => (was?.id === s?.id ? was : s)); }, clock = setInterval(look, 1000);
    look(); return () => clearInterval(clock);
  }, [runtime]);
  return site ? <RocketWorld key={site.id} runtime={runtime} site={site} /> : null;
}
export const Root = null;
export const Shell = null;
