'use client';
// Everything FINISH_LIGHT mounts (../slots.jsx). World: inside worldRoot, absolute scene
// coordinates. Root: at the scene root, coordinates relative to origin.anchor. Shell: DOM.
// Props: World and Root get { runtime, flight, origin, engine, scene, aircraft, aircraftId }, Shell gets { runtime, onExit }.
import { useLayoutEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { SUN_MAPS_ON } from '@/lib/fly/finish/light/gate';
import { createSunRig } from '@/lib/fly/finish/light/sun-rig';

/** Draws nothing itself: it orders the sun maps before the world is drawn (stage 100). */
function SunRig({ runtime }) {
  const gl = useThree((s) => s.gl), rig = useRef(null);
  useLayoutEffect(() => {
    const r = (rig.current = createSunRig({ gl, runtime }));
    return () => { r.dispose(); rig.current = null; };
  }, [gl, runtime]);
  useFrame((s) => rig.current?.light(s.camera), -0.9);
  return null;
}

export const World = null;
export const Root = SUN_MAPS_ON ? SunRig : null;
export const Shell = null;
