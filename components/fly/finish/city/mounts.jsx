'use client';
// Everything FINISH_CITY mounts (../slots.jsx). World: inside worldRoot, absolute scene
// coordinates. Root: at the scene root, coordinates relative to origin.anchor. Shell: DOM.
import { useEffect, useMemo, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import { useAfterFrame } from '@/components/fly/finish/pace/use-after';
import { createAirfieldGaps } from '@/lib/fly/finish/city/airfield-gaps';
import { createCityKit } from '@/lib/fly/finish/city/kit-layer';
import { createCityLibrary } from '@/lib/fly/finish/city/library';
import { Skyline } from '@/lib/fly/finish/city/skyline';

/** The buildings themselves are drawn by SatBuildingLayer, SatSkylineLayer and HorizonFillLayer; this feeds their material and draws what stands on their roofs and the towers beyond them. */
export function World({ runtime }) {
  const gl = useThree((s) => s.gl), group = useRef(null), kit = useRef(null), skyline = useRef(null);
  const update = useMemo(() => createCityLibrary(gl, runtime), [gl, runtime]), makeRoom = useMemo(() => createAirfieldGaps(runtime), [runtime]);
  useEffect(() => {
    const pieces = createCityKit(group.current, runtime);
    kit.current = pieces;
    const towers = skyline.current = new Skyline(runtime), root = group.current;
    root.add(towers.object);
    const off = runtime.arrivals?.expect('skyline', (view) => towers.ready(view), { waitMs: 12000 });
    return () => { off?.(); pieces.dispose(); root.remove(towers.object); towers.dispose(); kit.current = skyline.current = null; };
  }, [runtime]);
  useAfterFrame(({ clock }, dt) => {
    update(dt);
    const f = runtime.flight;
    if (!kit.current || !f?.pos || !Number.isFinite(f.latDeg)) return;
    const k = 1 / Math.cos((f.latDeg * Math.PI) / 180);
    kit.current.update(runtime.satBuildings, f.pos.x, f.pos.z, k);
    skyline.current.update(clock.elapsedTime, f.pos.x, f.pos.z, k);
    makeRoom(clock.elapsedTime);
  }, -48, 'city'); // before the building layers at -47
  return <group ref={group} />;
}
export const Root = null;
export const Shell = null;
