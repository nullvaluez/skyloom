'use client';
// What brakes is seen, in the world: the parachute (state: lib/fly/finish/landing/chute.js) and discs that glow. Absolute scene coordinates, inside worldRoot.
import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { createBrakes } from '@/lib/fly/finish/landing/brakes';
import { createCloth } from '@/lib/fly/finish/landing/chute-cloth';

export function Chute({ runtime }) {
  const gl = useThree((s) => s.gl), parent = useRef(null), parts = useRef([]);
  useEffect(() => {
    const made = (parts.current = [createCloth({ gl, parent: parent.current, runtime }), createBrakes({ parent: parent.current, runtime })]);
    return () => { made.forEach((p) => p.dispose()); parts.current = []; };
  }, [gl, runtime]);
  // After the flight and its film have moved the aircraft and the camera.
  useFrame(({ scene, camera }) => { for (const p of parts.current) p.update(scene, camera, gl.domElement.height); }, -45);
  return <group ref={parent} name="brake-chute" />;
}
