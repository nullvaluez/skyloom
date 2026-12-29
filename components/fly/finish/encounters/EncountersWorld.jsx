'use client';
/* eslint-disable react-hooks/immutability -- the flight runtime is one shared object that the frame loop reads and writes, not React state. */
import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Encounters } from '@/lib/fly/finish/encounters/service';
import { meetOf } from '@/lib/fly/finish/encounters/sites';
import { graphicsReviewOn } from '@/lib/fly/satellite-visuals';

/** One water and what goes on there. After the aircraft and the camera stand (-25), before the boats that stand back (-0.83). */
export default function EncountersWorld({ runtime, site }) {
  const gl = useThree((s) => s.gl), parent = useRef(null), here = useRef(null);
  useEffect(() => {
    const review = graphicsReviewOn(), s = (here.current = new Encounters({ gl, runtime, site, parent: parent.current, meet: review ? meetOf(window.location.search) : null })); runtime.shows = s; if (review) window.__flyEncounters = s; // not runtime.encounters: that name belongs to the aircraft one meets (encounter-runtime.js)
    return () => { s.dispose(); here.current = null; if (runtime.shows === s) runtime.shows = null; };
  }, [gl, runtime, site]);
  useFrame(({ camera }, dt) => { if (runtime.origin?.anchor && runtime.engine) here.current?.update(Math.min(dt, 0.1), camera, gl.domElement.height); }, -20);
  return <group ref={parent} name="encounters" />;
}
