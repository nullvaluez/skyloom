'use client';
/* eslint-disable react-hooks/immutability -- runtime is the imperative simulation handle, not React state. */
// Everything FINISH_SPOTTERS mounts (../slots.jsx). World: inside worldRoot, absolute scene coordinates. Shell: DOM.
import { useEffect, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { createSpotters } from '@/lib/fly/finish/spotters/service';
import { Print } from './Print';

export function World({ runtime }) {
  const camera = useThree((s) => s.camera), group = useRef(null);
  useEffect(() => {
    const spotters = createSpotters(runtime), { root } = spotters.people, home = group.current;
    runtime.spotters = spotters;
    home?.add(root);
    return () => { home?.remove(root); spotters.dispose(); if (runtime.spotters === spotters) delete runtime.spotters; };
  }, [runtime]);
  useEffect(() => { runtime.spotters?.darkroom.camera(camera); }, [runtime, camera]);
  useFrame(() => runtime.spotters?.keys(), -51);
  // After the scene's own frame (-50) and before the game's (-49.95): the aircraft has flown, its camera stands, nothing has been drawn.
  useFrame(({ gl }, delta) => { const dt = Math.min(delta, 0.05), s = runtime.spotters; if (!s) return; s.frame(dt); s.people.frame(dt, camera, gl.domElement.height); }, -49.96);
  return <group ref={group} />;
}
export const Root = null;
export function Shell({ runtime }) {
  const [room, setRoom] = useState(null);
  useEffect(() => {
    const id = setInterval(() => { if (runtime.spotters) { setRoom(runtime.spotters.darkroom); clearInterval(id); } }, 200);
    return () => clearInterval(id);
  }, [runtime]);
  return room && <Print room={room} />;
}
