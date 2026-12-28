'use client';
/* eslint-disable react-hooks/immutability -- the flight runtime is written by the frame loop. */
// Everything FINISH_ADDRESS mounts (../slots.jsx). The field, its rows and the view from above are asked for by the map and the hangar (screens/EarthMap.jsx, HallWords.jsx).
import { useEffect, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { createAddress } from '@/lib/fly/finish/address/service';

/** runtime.address: the pin in the air, the key Home, and the leap to a house and round it. */
export function World({ runtime }) {
  const [own] = useState(() => ({ address: null }));
  useEffect(() => {
    const address = (own.address = runtime.address = createAddress({ runtime }));
    return () => { address.dispose(); own.address = null; if (runtime.address === address) delete runtime.address; };
  }, [own, runtime]);
  useFrame((_, dt) => own.address?.frame(Math.min(dt, 0.1)), -51); // before the flight's own step
  return null;
}
export const Root = null;
export const Shell = null;
