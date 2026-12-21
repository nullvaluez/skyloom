'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { DataTexture, LinearFilter } from 'three';
import { useFlyStore } from '@/stores/fly-store';

function mistTexture() {
  const size = 32, pixels = new Uint8Array(size * size * 4);
  for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
    const r = Math.hypot(x-15.5,y-15.5)/16;
    const i = (y*size+x)*4;
    pixels[i] = pixels[i+1] = pixels[i+2] = 255;
    pixels[i+3] = 255 * Math.max(0, 1-r*r) ** 2;
  }
  const map = new DataTexture(pixels,size,size);
  map.magFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
}

// One short burst at the swept contact point. No transparent draw in flight.
export function WaterStrike({ runtime, origin }) {
  const mesh = useRef(null);
  const buffer = useMemo(() => new Float32Array(160 * 3), []);
  const map = useMemo(() => mistTexture(), []);
  useEffect(() => () => map.dispose(), [map]);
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
    const energy = Math.min(1.4, Math.max(.45, Math.sqrt(hit.speed/180)));
    const radius = Math.min(1.5, Math.sqrt(hit.length/20));
    const carry = Math.min(40, hit.speed*.22) * (1-Math.exp(-t*2))*.5;
    points.position.set(hit.x - origin.anchor.x + Math.sin(hit.heading)*carry*hit.k,
      hit.y + .35, hit.z - origin.anchor.z - Math.cos(hit.heading)*carry*hit.k);
    const vertices = points.geometry.attributes.position.array;
    for (let i = 0; i < vertices.length; i += 3) {
      // A fast low skirt surrounds the slower, higher column of mist.
      const skirt = i%2 === 0;
      const a = (i/3) * 2.39996;
      const r = hit.k * radius * (1.2 + t*energy*(skirt ? 18+i%16 : 3+i%12));
      vertices[i] = Math.cos(a) * r;
      vertices[i+1] = t * (energy*(skirt ? 4+i%7 : 12+i%21) - 4.905*t);
      vertices[i+2] = Math.sin(a) * r;
    }
    points.geometry.attributes.position.needsUpdate = true;
    points.material.size = (3.8 + 4*t) * radius * hit.k;
    points.material.opacity = .66 * (1 - t / .85);
  }, -20);
  return <points ref={mesh} name="water-strike" frustumCulled={false} userData-warmForLaunch>
    <bufferGeometry>
      <bufferAttribute attach="attributes-position" args={[buffer, 3]} />
    </bufferGeometry>
    <pointsMaterial map={map} color="#def4ff" transparent depthWrite={false} />
  </points>;
}
