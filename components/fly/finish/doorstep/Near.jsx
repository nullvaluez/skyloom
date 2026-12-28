'use client';
// The houses that stand whole (lib/fly/finish/doorstep/mount.js). Loaded by mounts.jsx when somebody leaves the aircraft.
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Vector2 } from 'three';
import { createMount } from '@/lib/fly/finish/doorstep/mount';

export function Near({ runtime }) {
  const gl = useThree((s) => s.gl), size = useMemo(() => new Vector2(), []), scene = useThree((s) => s.scene), group = useRef(null), mount = useRef(null);
  useEffect(() => {
    const parent = group.current, m = (mount.current = createMount({ gl, runtime, scene })); parent.add(m.group);
    return () => { mount.current = null; parent.remove(m.group); m.dispose(); };
  }, [gl, runtime, scene]);
  useFrame(({ camera, clock }) => { mount.current?.update(camera, clock.elapsedTime, gl.getDrawingBufferSize(size).y); }, -0.82); // after the land has risen under whoever is out (-0.83)
  return <group ref={group} />;
}
