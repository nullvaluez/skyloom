'use client';
import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { Quays } from '@/lib/fly/finish/land/quays';
import { shareBendUniforms } from '@/lib/fly/toy-world/world-bend';
import { trueHorizontalK } from '@/lib/fly/true-scale';

/** Quay walls, piers and docks (lib/fly/finish/land/quays.js), at the scene's own origin. */
export function QuaysLayer({ runtime, flight }) {
  const edge = useMemo(() => ({ quays: new Quays(), bend: shareBendUniforms({}) }), []);
  useEffect(() => () => edge.quays.dispose(), [edge]);
  useFrame(({ gl, camera, clock }, delta) => {
    const kits = runtime.land?.kits, anchor = runtime.origin?.anchor;
    if (kits && anchor) edge.quays.update({ renderer: gl, kits, maps: runtime.groundMaps?.uniforms, bend: edge.bend, anchor, eye: camera.position, x: flight.pos.x, z: flight.pos.z, k: trueHorizontalK(), dt: Math.min(delta, 0.1), now: clock.elapsedTime });
  }, -0.82);
  return <primitive object={edge.quays.group} />;
}
