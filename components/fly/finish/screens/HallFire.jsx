'use client';
import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { screenRect } from '@/lib/fly/finish/effects/grab';
import { toNative } from '@/lib/fly/finish/image/api';
import { HallFlame } from '@/lib/fly/finish/screens/hall-flame';

/** Draws hall-flame.js behind the aircraft `id` that stands in the hall. */
export function HallFire({ runtime, id, group, hero }) {
  const flame = useMemo(() => {
    const f = HallFlame.of(id);
    f?.fire.prepare((renderer, camera) => screenRect(renderer, f.fire.lo, f.fire.hi, f.fire.flame.matrixWorld, camera, f.fire.rect));
    return f;
  }, [id]);
  useEffect(() => {
    if (!flame) return undefined;
    const off = [flame.fire.flame, flame.fire.haze].map((o) => toNative(o));
    return () => { off.forEach((undo) => undo()); flame.fire.dispose(); };
  }, [flame]);
  useFrame(({ camera }, dt) => {
    if (!flame || !group.current) return;
    if (runtime.stage?.frame) flame.update(runtime, group.current, camera, hero.current?.hero, dt);
    else flame.hide(); // the flight has begun: its own flame burns now
  }, 0.6);
  return flame && <><primitive object={flame.fire.haze} dispose={null} /><primitive object={flame.fire.flame} dispose={null} /></>;
}
