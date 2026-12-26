'use client';
import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { toNative } from '@/lib/fly/finish/image/api';
import { Spindrift } from '@/lib/fly/finish/sea/spindrift';

/** The mist that blows off breaking waves (lib/fly/finish/sea/spindrift.js). */
export function SprayLayer({ flight }) {
  const spray = useMemo(() => new Spindrift(), []);
  useEffect(() => { const off = toNative(spray.mesh); return () => { off(); spray.dispose(); }; }, [spray]);
  useFrame(() => spray.update({ high: flight.pos.y - (flight.groundElev ?? 0) }), -0.8);
  return <primitive object={spray.mesh} />;
}
