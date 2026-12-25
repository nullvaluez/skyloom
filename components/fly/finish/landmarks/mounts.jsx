'use client';
// Everything FINISH_LANDMARKS mounts (../slots.jsx). World: inside worldRoot, absolute scene
// coordinates. Root: at the scene root, coordinates relative to origin.anchor. Shell: DOM.
import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CINEMA_UNIFORMS } from '@/lib/fly/cinema-frame';
import { createLandmarks } from '@/lib/fly/finish/landmarks/engine';
import { landmarkClock, nightOf } from '@/lib/fly/finish/landmarks/night';

export function World({ runtime, flight, engine }) {
  const gl = useThree((s) => s.gl), parent = useRef(null), landmarks = useRef(null);
  useEffect(() => {
    const l = landmarks.current = createLandmarks({ gl, runtime, parent: parent.current, terrain: engine });
    return () => { landmarks.current = null; l.dispose(); };
  }, [gl, runtime, engine]);
  // After the sun and the terrain have moved, with the building layers.
  useFrame((_, dt) => landmarks.current?.update(Math.min(dt, 0.1), { eye: flight.pos, night: nightOf(CINEMA_UNIFORMS.uCinemaSun.value.y), clock: landmarkClock(runtime) }), -47);
  return <group ref={parent} name="landmarks" />;
}
export const Root = null;
export const Shell = null;
