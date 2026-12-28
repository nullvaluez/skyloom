'use client';
// What one sees of oneself out of the aircraft: the wing, later hands and boots (lib/fly/finish/foot/kit/). Loaded by mounts.jsx when the door opens.
import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { createKit } from '@/lib/fly/finish/foot/kit/kit';

export function Kit({ runtime, linked }) {
  const gl = useThree((s) => s.gl);
  const kit = useRef(null), told = useRef(false);
  useEffect(() => { const k = (kit.current = createKit({ gl, runtime })); return () => { kit.current = null; k.dispose(); }; }, [gl, runtime]);
  // After the eye (-50), the sky (-49.8) and the seat, which empties the door of the cockpit when nobody sits there (-49.7); before anything is drawn.
  useFrame(({ camera }, dt) => { const k = kit.current; if (!k) return; k.update(camera, Math.min(dt, 0.1)); if (!told.current && k.ahead()) { told.current = true; linked?.(); } }, -49.5);
  return null;
}
