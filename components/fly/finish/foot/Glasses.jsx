'use client';
// The dark round what is seen through binoculars (lib/fly/finish/foot/glasses.js): two eyepieces that come up before the eyes. Mounted by mounts.jsx with the rest of the pilot.
import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { createGlassesStage } from '@/lib/fly/finish/foot/glasses-stage';

export function Glasses({ runtime }) {
  const gl = useThree((s) => s.gl);
  useEffect(() => { const stage = createGlassesStage({ gl, runtime }); return () => stage.dispose(); }, [gl, runtime]);
  return null;
}
