'use client';
/**
 * ONE WORLD (FLY_ONE_WORLD.md, "Pipeline"): the one per-frame pump of the world
 * scheduler. Mounted once by FlyScene while any ONE WORLD stream is on. It
 * renders nothing.
 */
import { useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import { pumpWorld, disposeWorldScheduler } from '@/lib/fly/world/world-pump';

export default function WorldPump({ runtime }) {
  // Before the streaming engines' own frame work (they run at default priority),
  // so a finalize granted this frame is drawn this frame.
  useFrame(() => {
    pumpWorld({ curtain: !!runtime?.worldLoading });
  }, -45);
  useEffect(() => () => disposeWorldScheduler(), []);
  return null;
}
