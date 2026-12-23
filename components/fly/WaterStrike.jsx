'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { DataTexture, DynamicDrawUsage, LinearFilter } from 'three';
import { useFlyStore } from '@/stores/fly-store';
import { WATER_WAKE_ON, WATER_SPRAY_ON } from '@/lib/fly/scenic-flags';
import { WaterSpray, SPRAY_POINTS } from '@/lib/fly/water-spray';
import { lookTierAllowed } from '@/lib/fly/look-tier';
import { pilotSeatSelected } from '@/lib/fly/pilot-seat';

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

// A strike takes priority over airborne spray. Use the same warmed points
// for both effects. No transparent draw outside the active water window.
export function WaterStrike({ runtime, origin }) {
  const mesh = useRef(null);
  const buffer = useMemo(() => new Float32Array(SPRAY_POINTS * 3), []);
  const colors = useMemo(() => WATER_SPRAY_ON ? new Float32Array(SPRAY_POINTS*4).fill(1) : null, []);
  const spray = useMemo(() => WATER_SPRAY_ON ? new WaterSpray() : null, []);
  const reduced = useMemo(() => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches, []);
  const map = useMemo(() => mistTexture(), []);
  useEffect(() => () => map.dispose(), [map]);
  const last = useRef(null);
  const age = useRef(1);
  useFrame(({ camera }, dt) => {
    const hit = runtime.waterStrike, points = mesh.current;
    const store = useFlyStore.getState();
    if (!hit || hit.epoch !== store.warpEpoch || store.screen !== 'flight' ||
        (WATER_WAKE_ON && (runtime.crash?.state !== 'tumbling' || runtime.crash.kind !== 'water'))) {
      points.visible = false;
      const wake=runtime.waterWake, env=runtime.cinemaEnvironment;
      if (!spray || !wake || !env || store.screen!=='flight' || reduced ||
          runtime.crash?.state!=='idle' || pilotSeatSelected(store) || store.cameraMode==='cockpit') {
        if (spray && spray.time>=0) spray.reset();
        return;
      }
      if (!wake.count && spray.time<0) return;
      const count=spray.update(runtime,wake,buffer,colors,lookTierAllowed(runtime.cinemaProfile));
      if (!count || camera.position.y-wake.level<3) return;
      points.position.set(0,0,0);
      points.geometry.setDrawRange(0,count);
      points.geometry.attributes.position.needsUpdate = true;
      points.geometry.attributes.color.needsUpdate = true;
      const fill=env.cloudUpper, key=env.keyColor, beam=Math.max(0,env.keyDir[1])*env.sun*.18;
      points.material.color.setRGB(.55*fill[0]+beam*key[0],.55*fill[1]+beam*key[1],.55*fill[2]+beam*key[2]);
      points.material.opacity=.82;
      points.material.size=1.25*wake.scale;
      points.visible=true;
      return;
    }
    if (last.current !== hit) {
      last.current = hit;
      age.current = 0;
      if (spray) {
        spray.reset();
        colors.fill(1);
        points.geometry.attributes.color.needsUpdate=true;
        points.geometry.setDrawRange(0,SPRAY_POINTS);
      }
    }
    if (store.phase !== 'paused' && store.cameraMode !== 'photo') age.current += Math.min(.05, dt);
    const t = WATER_WAKE_ON ? runtime.crash.t : age.current;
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
    if (WATER_WAKE_ON) {
      const light = Math.max(0, Math.min(1, ((runtime.sun?.sinEl ?? 1) + .12) / .38));
      points.material.color.setRGB(.02 + .70*light, .035 + .86*light, .06 + .94*light);
      points.material.opacity *= .42 + .48*light;
    }
  }, -20);
  return <points ref={mesh} name="water-strike" frustumCulled={false} userData-warmForLaunch>
    <bufferGeometry>
      <bufferAttribute attach="attributes-position" args={[buffer, 3]} usage={DynamicDrawUsage} />
      {colors && <bufferAttribute attach="attributes-color" args={[colors,4]} usage={DynamicDrawUsage} />}
    </bufferGeometry>
    <pointsMaterial map={map} color="#def4ff" vertexColors={WATER_SPRAY_ON} transparent depthWrite={false} />
  </points>;
}
