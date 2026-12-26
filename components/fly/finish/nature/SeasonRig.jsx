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
import { FROST_UNIFORMS, frostAt, iceAt, rainsAt, reported, seasonAt, seasonOf, snowLine, writeSeason } from '@/lib/fly/finish/nature/season';
import { useFlyStore } from '@/stores/fly-store';

/** Keeps the season of the place and the game's date, and the kind of rock it has: for the shaders, and as runtime.season for everybody else. */
export function SeasonRig({ runtime, flight }) {
  const last = useRef({ at: -1, epoch: null, by: 0 });
  useEffect(() => () => { delete runtime.season; }, [runtime]);
  // Before anything draws or plants by it.
  useFrame(({ clock }) => {
    const now = clock.elapsedTime, epoch = useFlyStore.getState().warpEpoch;
    if (now - last.current.at < 1 && epoch === last.current.epoch) return;
    const eased = epoch === last.current.epoch && !runtime.worldLoading ? 1 - Math.exp(-(now - last.current.at) / 5) : 1; last.current.at = now; last.current.epoch = epoch;
    const lat = flight.latDeg ?? 0, lon = (flight.pos.x / (Math.PI * 6378137)) * 180, ground = flight.groundElev ?? 0;
    const ms = adventureSunTime(runtime.adventureEnvironment, Date.now(), window.__flySunOverride), usual = seasonOf(lat, lon, ms), wx = runtime.weather?.wx, said = wx?.report, near = said?.snowAt && Math.hypot(said.snowAt[0] - lat, (said.snowAt[1] - lon) * Math.cos((lat * Math.PI) / 180)) < 0.6;
    // The snow of today's report, if it is of this place and of this day; a change in flight comes over the land within seconds, not at once.
    const of = near && Math.abs(ms - Date.now()) < 2.6e8 ? reported(usual, said.snowM, said.groundM) : usual; of.by = last.current.by += (of.by - last.current.by) * eased; const here = seasonAt(of, ground);
    const frost = (FROST_UNIFORMS.uNatFrost.value = !FINISH_NATURE_CFG.frost ? 0 : frostAt(here.tempC, (((ms / 3600000 + lon / 15) % 24) + 24) % 24, { overcast: wx?.overcastT, windMps: Math.hypot(wx?.windX ?? 3, wx?.windZ ?? 0), wet: wx?.precipT }));
    writeSeason(of);
    const rock = rockAt(lat, lon), u = GROUND_MATERIAL_UNIFORMS.uNatRock.value; u[0] = rock.beds; u[1] = rock.hue; u[4] = rock.pale; u[2] = rowsAt(lat, lon); const earth = factsOf(EARTH, placeOf(lat, lon)); const rained = rainsAt(earth.rains, ms); u[3] = earth.grass * (1 - 0.92 * rained); u[6] = rained * here.green; /* straw while it is dry, green after the rains */ u[5] = earth.rice && here.snow < 0.2 ? Number(earth.rice[new Date(ms).getUTCMonth()]) / 10 : 0;
    runtime.season = { ...here, frost, snowLineM: snowLine(of), ice: iceAt(of, ground), of, rock: u };
    // Under ice no boat sails, no wash rises and no wave stands: nobody finds water on a frozen lake.
    const wet = runtime.waterAt; if (wet && !wet.iced) { runtime.waterAt = (x, z) => (runtime.season?.ice > 0.5 && (flight.groundElev ?? 0) > 3 ? false : wet(x, z)); runtime.waterAt.iced = true; }
  }, -46);
  return null;
}
