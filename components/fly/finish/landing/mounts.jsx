'use client';
/* eslint-disable react-hooks/immutability -- the flight runtime is written by the frame loop. */
// Everything FINISH_LANDING mounts (../slots.jsx). World: inside worldRoot, absolute scene coordinates.
import { useEffect } from 'react';
import { Marks } from './Marks';
import { createLanding } from '@/lib/fly/finish/landing/service';
import { createWords } from '@/lib/fly/finish/landing/words';
import { graphicsReviewOn } from '@/lib/fly/satellite-visuals';
import { Chute } from './Chute';

export function World({ runtime }) {
  useEffect(() => {
    const landing = createLanding({ runtime });
    landing.words = createWords(landing, runtime);
    runtime.landing = landing;
    if (graphicsReviewOn()) window.__flyLanding = landing;
    return () => { landing.dispose(); if (runtime.landing === landing) delete runtime.landing; };
  }, [runtime]);
  return <><Marks runtime={runtime} /><Chute runtime={runtime} /></>;
}
export const Root = null;
export const Shell = null;
