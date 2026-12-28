'use client';
/* eslint-disable react-hooks/immutability -- runtime.foot is the scene's imperative bus. */
// The ground at one's feet (lib/fly/finish/foot/ground/). Loaded by mounts.jsx when the door opens.
import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { createGround } from '@/lib/fly/finish/foot/ground/ground';

export function Ground({ runtime, linked }) {
  const gl = useThree((s) => s.gl), scene = useThree((s) => s.scene), ground = useRef(null), told = useRef(false);
  useEffect(() => {
    const g = (ground.current = createGround({ gl, runtime, scene })), { foot } = runtime; scene.add(g.group); if (foot) foot.ground = g.share;
    return () => { ground.current = null; if (foot?.ground === g.share) delete foot.ground; g.dispose(); };
  }, [gl, runtime, scene]);
  // After every camera rig and the street pages (-0.84), before the shadow maps and the picture.
  useFrame(({ camera, clock }, dt) => { const g = ground.current; if (!g) return; g.update(camera, Math.min(dt, 0.1), clock.elapsedTime); if (!told.current && g.ahead(camera)) { told.current = true; linked?.(); } }, -0.83);
  return null;
}
