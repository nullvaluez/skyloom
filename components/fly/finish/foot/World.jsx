'use client';
// The world round whoever stands on the ground (lib/fly/finish/foot/world/). Loaded by mounts.jsx when the door opens.
import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { createWorld } from '@/lib/fly/finish/foot/world/world';

export function Place({ runtime, linked }) {
  const gl = useThree((s) => s.gl), scene = useThree((s) => s.scene), world = useRef(null), told = useRef(false);
  useEffect(() => { const w = (world.current = createWorld({ gl, scene, runtime })); return () => { if (world.current === w) w.dispose(); world.current = null; }; }, [gl, runtime, scene]);
  // After the ground at his feet (-0.83), before the shadow maps and the picture. If anything in it fails, he stands in the world of the flight: nobody falls out of the game for a bird.
  useFrame(({ camera, clock }, dt) => {
    try { const w = world.current; if (!w) return; w.update(camera, Math.min(dt, 0.1), clock.elapsedTime); if (!told.current && !runtime.foot?.on && (w.ahead?.(camera) ?? true)) { told.current = true; linked?.(); } } catch (error) { console.error('[foot] the world of the ground is gone', error); world.current?.dispose(); world.current = null; }
  }, -0.82);
  return null;
}
