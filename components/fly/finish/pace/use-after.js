'use client';
import { useEffect, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { after } from '@/lib/fly/finish/pace/install';

/** useFrame for a layer that brings land: nothing it does belongs into this very picture, so it has its turn when the picture is done (lib/fly/finish/pace/after.js). `dt` is the time since its last turn. */
export function useAfterFrame(callback, priority, name) {
  const [entry] = useState(() => ({ e: null }));
  useEffect(() => () => { if (entry.e) after.drop(entry.e); entry.e = null; }, [entry]);
  useFrame((state, dt, frame) => { if (after) after.turn(entry.e ??= after.entry(name), callback, state, dt); else callback(state, dt, frame); }, priority);
}
