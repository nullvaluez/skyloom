'use client';
// Everything FINISH_AIRPORTS mounts (../slots.jsx). World: inside worldRoot, absolute scene
// coordinates. Root: at the scene root, coordinates relative to origin.anchor. Shell: DOM.
import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { createAirports } from '@/lib/fly/finish/airports/engine';
import { createGuidance } from '@/lib/fly/finish/airports/guidance';
import { loadNearbyRunways } from '@/lib/fly/runway-catalog';
import { useFlyStore } from '@/stores/fly-store';
import { turns } from '@/lib/fly/finish/pace/turns';

/** Runways near the aircraft become known to the flight: PHYSICS lands on what is registered. */
function useRunwayDiscovery(runtime) {
  useEffect(() => {
    let last = '', busy = false, again = 0;
    const timer = setInterval(() => {
      const g = runtime.geo;
      if (!g || busy || Date.now() < again || useFlyStore.getState().screen === 'title') return;
      const cell = `${Math.round(g.y * 5)},${Math.round(g.x * 5)}`;
      if (cell === last) return;
      busy = true;
      loadNearbyRunways(g.y, g.x).then(() => { last = cell; }).catch(() => { again = Date.now() + 15000; }).finally(() => { busy = false; });
    }, 2000);
    return () => clearInterval(timer);
  }, [runtime]);
}

export function World({ runtime, engine }) {
  const gl = useThree((s) => s.gl), parent = useRef(null), airports = useRef(null), guidance = useRef(null), satellite = useFlyStore((s) => s.mapStyle === 'satellite');
  useRunwayDiscovery(runtime);
  useEffect(() => {
    if (!satellite) return undefined;
    const a = (airports.current = createAirports({ gl, runtime, engine, parent: parent.current })), g = (guidance.current = createGuidance({ runtime, parent: parent.current }));
    return () => { airports.current = guidance.current = null; a.dispose(); g.dispose(); };
  }, [gl, runtime, engine, satellite]);
  useFrame(({ camera }, dt) => { const turn = turns.of('airports'); if (turn.turn(dt)) airports.current?.update(Math.min(turn.dt, 0.1), camera); guidance.current?.update(camera, gl.domElement.height); }, -0.9);
  return <group ref={parent} name="airports" />;
}
export const Root = null;
export const Shell = null;
