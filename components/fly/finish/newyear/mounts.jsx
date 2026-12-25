'use client';
// Everything FINISH_NEWYEAR mounts (../slots.jsx). World: inside worldRoot, absolute scene coordinates.
// Only in the night of the year, or with ?eve=, is any of it loaded.
import { lazy } from 'react';
import { eveOf, nightOfTheYear } from '@/lib/fly/finish/newyear/night-of-the-year';

const tonight = typeof window !== 'undefined' && (nightOfTheYear(Date.now()) || eveOf(window.location.search) !== null);

export const World = tonight ? lazy(() => import('./NewYearWorld')) : null;
export const Root = null;
export const Shell = null;
