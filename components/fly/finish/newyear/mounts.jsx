'use client';
// Everything FINISH_NEWYEAR mounts (../slots.jsx). World: inside worldRoot, absolute scene coordinates.
// Only in the days round the night of the year, or with ?eve=, is any of it loaded.
import { lazy } from 'react';
import { eveOf, nightOfTheYear } from '@/lib/fly/finish/newyear/night-of-the-year';

const tonight = typeof window !== 'undefined' && (nightOfTheYear(Date.now()) || eveOf(window.location.search) !== null);

/** A lost request is asked again three times. If it never comes, the night is without fireworks, and not without the game. */
const load = (again = 3) => import('./NewYearWorld').catch(() => (again ? new Promise((ok) => { setTimeout(ok, 4000); }).then(() => load(again - 1)) : { default: () => null }));

export const World = tonight ? lazy(load) : null;
export const Root = null;
export const Shell = null;
