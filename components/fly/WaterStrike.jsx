'use client';

import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useFlyStore } from '@/stores/fly-store';

// One short burst at the swept contact point. No transparent draw in flight.
export function WaterStrike({ runtime, origin }) {
  const mesh = useRef(null);
  const buffer = useMemo(() => new Float32Array(96 * 3), []);
  const last = useRef(null);
  const age = useRef(1);
  useFrame((_, dt) => {
    const hit = runtime.waterStrike, points = mesh.current;
    const store = useFlyStore.getState();
    if (!hit || hit.epoch !== store.warpEpoch || store.screen !== 'flight') {
      points.visible = false;
      return;
    }
    if (last.current !== hit) {
      last.current = hit;
      age.current = 0;
    }
    if (store.phase !== 'paused' && store.cameraMode !== 'photo') age.current += Math.min(.05, dt);
    const t = age.current;
    points.visible = t < .85;
    if (!points.visible) return;
    points.position.set(hit.x - origin.anchor.x, hit.y, hit.z - origin.anchor.z);
    const vertices = points.geometry.attributes.position.array;
    for (let i = 0; i < vertices.length; i += 3) {
      const a = i * 2.39996, r = hit.k * t * (5 + i % 17);
      vertices[i] = Math.cos(a) * r;
      vertices[i+1] = t * (6 + i % 19 - 4.905 * t);
      vertices[i+2] = Math.sin(a) * r;
    }
    points.geometry.attributes.position.needsUpdate = true;
    points.material.opacity = .72 * (1 - t / .85);
  }, -20);
  return <points ref={mesh} frustumCulled={false}>
    <bufferGeometry>
      <bufferAttribute attach="attributes-position" args={[buffer, 3]} />
    </bufferGeometry>
    <pointsMaterial color="#cfeaf2" size={1.15} transparent depthWrite={false} />
  </points>;
}
