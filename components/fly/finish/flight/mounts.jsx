'use client';
// Everything FINISH_FLIGHT mounts (../slots.jsx). World: inside worldRoot, absolute scene
// coordinates. Root: at the scene root, coordinates relative to origin.anchor. Shell: DOM.
// Props: World and Root get { runtime, flight, origin, engine, scene, aircraft, aircraftId }, Shell gets { runtime, onExit }.
import { useEffect, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { PHOTO } from '@/lib/fly/fly-constants';
import { useFlyStore } from '@/stores/fly-store';
import { FilmBar } from './FilmBar';
import { beat } from '@/lib/fly/finish/pace/beat';

// Directly after the scene's own frame (-50), which flies the aircraft and places the camera:
// everything drawn this frame can read where the aircraft stands in the picture, and whether the picture broke.
export function World({ runtime, origin }) {
  const camera = useThree((s) => s.camera);
  useFrame(() => runtime.finishFlight?.view(camera, origin.anchor, useFlyStore.getState()), -49.9);
  // The canvas can only be read in the frame that has drawn it (PhotoCapture.jsx).
  useFrame(({ gl }) => { if (runtime.replay) beat.canvas(() => runtime.replay?.clip.drawn(gl.domElement, runtime.flightState.dt)); }, PHOTO.capturePriority + 1);
  return null;
}
export const Root = null;

/** The replay's bar. The service comes and goes with the scene, so look for it instead of waiting for it. */
export function Shell({ runtime }) {
  const [replay, setReplay] = useState(null);
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      setReplay(runtime.replay ?? null);
      document.documentElement.toggleAttribute('data-film', runtime.finishFlight?.film.clean === true);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      document.documentElement.removeAttribute('data-film');
    };
  }, [runtime]);
  return replay && <FilmBar replay={replay} />;
}
