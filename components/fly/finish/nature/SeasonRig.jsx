'use client';
/* eslint-disable react-hooks/immutability -- runtime and the shared uniforms are the scene's imperative bus. */
import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { adventureSunTime } from '@/lib/fly/adventure-environment.mjs';
import { FINISH_NATURE_CFG } from '@/lib/fly/finish-line';
import { EARTH } from '@/lib/fly/finish/atlas/earth';
import { factsOf, placeOf } from '@/lib/fly/finish/atlas';
import { GROUND_MATERIAL_UNIFORMS } from '@/lib/fly/finish/nature/ground-materials';
import { rockAt, rowsAt } from '@/lib/fly/finish/nature/rock-regions';
import { FROST_UNIFORMS, frostAt, iceAt, seasonAt, seasonOf, snowLine, writeSeason } from '@/lib/fly/finish/nature/season';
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
    const ms = adventureSunTime(runtime.adventureEnvironment, Date.now(), window.__flySunOverride), of = seasonOf(lat, lon, ms), here = seasonAt(of, ground), wx = runtime.weather?.wx;
    const frost = (FROST_UNIFORMS.uNatFrost.value = !FINISH_NATURE_CFG.frost ? 0 : frostAt(here.tempC, (((ms / 3600000 + lon / 15) % 24) + 24) % 24, { overcast: wx?.overcastT, windMps: Math.hypot(wx?.windX ?? 3, wx?.windZ ?? 0), wet: wx?.precipT }));
    writeSeason(of);
    const rock = rockAt(lat, lon), u = GROUND_MATERIAL_UNIFORMS.uNatRock.value; u[0] = rock.beds; u[1] = rock.hue; u[4] = rock.pale; u[2] = rowsAt(lat, lon); u[3] = factsOf(EARTH, placeOf(lat, lon)).grass;
    runtime.season = { ...here, frost, snowLineM: snowLine(of), ice: iceAt(of, ground), of };
  }, -46);
  return null;
}
