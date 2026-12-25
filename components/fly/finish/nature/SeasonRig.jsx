'use client';
/* eslint-disable react-hooks/immutability -- runtime and the shared uniforms are the scene's imperative bus. */
import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { adventureSunTime } from '@/lib/fly/adventure-environment.mjs';
import { GROUND_MATERIAL_UNIFORMS } from '@/lib/fly/finish/nature/ground-materials';
import { rockAt, rowsAt } from '@/lib/fly/finish/nature/rock-regions';
import { iceAt, seasonAt, seasonOf, snowLine, writeSeason } from '@/lib/fly/finish/nature/season';
import { useFlyStore } from '@/stores/fly-store';

/** Keeps the season of the place and the game's date, and the kind of rock it has: for the shaders, and as runtime.season for everybody else. */
export function SeasonRig({ runtime, flight }) {
  const last = useRef({ at: -1, epoch: null });
  useEffect(() => () => { delete runtime.season; }, [runtime]);
  // Before anything draws or plants by it.
  useFrame(({ clock }) => {
    const now = clock.elapsedTime, epoch = useFlyStore.getState().warpEpoch;
    if (now - last.current.at < 1 && epoch === last.current.epoch) return;
    last.current = { at: now, epoch };
    const lat = flight.latDeg ?? 0, lon = (flight.pos.x / (Math.PI * 6378137)) * 180, ground = flight.groundElev ?? 0;
    const of = seasonOf(lat, lon, adventureSunTime(runtime.adventureEnvironment, Date.now(), window.__flySunOverride)), here = seasonAt(of, ground);
    writeSeason(of);
    const rock = rockAt(lat, lon), u = GROUND_MATERIAL_UNIFORMS.uNatRock.value; u[0] = rock.beds; u[1] = rock.hue; u[2] = rowsAt(lat, lon);
    runtime.season = { ...here, snowLineM: snowLine(of), ice: iceAt(of, ground), of };
  }, -46);
  return null;
}
