'use client';
/* eslint-disable react-hooks/immutability -- runtime is the imperative simulation handle, not React state. */
// Everything FINISH_GAME mounts (../slots.jsx). World: inside worldRoot, absolute scene
// coordinates. Root: at the scene root, coordinates relative to origin.anchor. Shell: DOM.
// Props: World and Root get { runtime, flight, origin, engine, scene, aircraft, aircraftId }, Shell gets { runtime, onExit }.
import { useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import { createGameService } from '@/lib/fly/finish/game/service';
import { LineMarks } from './LineMarks';

export function World({ runtime }) {
  useEffect(() => {
    const game = createGameService(runtime);
    runtime.finishGame = game;
    return () => { game.dispose(); if (runtime.finishGame === game) delete runtime.finishGame; };
  }, [runtime]);
  // Directly after the scene's own frame (-50): the aircraft has flown, nothing has been drawn.
  useFrame((_, delta) => runtime.finishGame?.frame(Math.min(delta, 0.05)), -49.95);
  return <LineMarks runtime={runtime} />;
}
export const Root = null;
export const Shell = null;
