'use client';
/* eslint-disable react-hooks/immutability -- runtime and the shared uniforms are the scene's imperative bus. */
import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { adventureSunTime } from '@/lib/fly/adventure-environment.mjs';
import { FINISH_NATURE_CFG } from '@/lib/fly/finish-line';
import { GROUND_MATERIAL_UNIFORMS } from '@/lib/fly/finish/nature/ground-materials';
import { rockAt, rowsAt } from '@/lib/fly/finish/nature/rock-regions';
import { FROST_UNIFORMS, frostAt, iceAt, reported, seasonAt, seasonOf, snowLine, writeSeason } from '@/lib/fly/finish/nature/season';
import { writeYear } from '@/lib/fly/finish/nature/year';
import { useFlyStore } from '@/stores/fly-store';

const AWAY_M = 6000; // from this high up nobody sees a row in a field

/**
 * Keeps the season of the place and the game's date, and the kind of rock it has: for the shaders, and as runtime.season for everybody else.
 * All land in view reads these numbers, so in flight none of them jumps: what belongs to a place goes over with the way one flies, what belongs to
 * the ground under the aircraft, or to a report, within some seconds. Only behind the curtain everything is there at once.
 */
export function SeasonRig({ runtime, flight }) {
  const last = useRef({ at: -1, epoch: null, by: 0, dry: 0, ground: 0 });
  useEffect(() => () => { delete runtime.season; }, [runtime]);
  // Before anything draws or plants by it.
  useFrame(({ clock }) => {
    const was = last.current, now = clock.elapsedTime, epoch = useFlyStore.getState().warpEpoch, fresh = epoch !== was.epoch || Boolean(runtime.worldLoading);
    if (now - was.at < 1 && epoch === was.epoch) return;
    const ease = (from, to, sec) => (fresh ? to : from + (to - from) * (1 - Math.exp(-(now - was.at) / sec)));
    const lat = flight.latDeg ?? 0, lon = (flight.pos.x / (Math.PI * 6378137)) * 180, ms = adventureSunTime(runtime.adventureEnvironment, Date.now(), window.__flySunOverride);
    // A ridge passes under the aircraft in seconds, and nothing in the valley changes for it.
    const ground = (was.ground = ease(was.ground, flight.groundElev ?? 0, 12));
    // The snow of today's report, if it is of this place and of this day.
    const usual = seasonOf(lat, lon, ms), wx = runtime.weather?.wx, said = wx?.report, near = said?.snowAt && Math.hypot(said.snowAt[0] - lat, (said.snowAt[1] - lon) * Math.cos((lat * Math.PI) / 180)) < 0.6;
    const today = near && Math.abs(ms - Date.now()) < 2.6e8 ? reported(usual, said.snowM, said.groundM) : usual;
    const of = { ...today, by: (was.by = ease(was.by, today.by, 5)), dry: (was.dry = ease(was.dry, today.dry, 5)) }, here = seasonAt(of, ground);
    const frost = (FROST_UNIFORMS.uNatFrost.value = !FINISH_NATURE_CFG.frost ? 0 : frostAt(here.tempC, (((ms / 3600000 + lon / 15) % 24) + 24) % 24, { overcast: wx?.overcastT, windMps: Math.hypot(wx?.windX ?? 3, wx?.windZ ?? 0), wet: wx?.precipT }));
    writeSeason(of);
    const rock = rockAt(lat, lon), u = GROUND_MATERIAL_UNIFORMS.uNatRock.value; u[0] = rock.beds; u[1] = rock.hue; u[4] = rock.pale; writeYear(u, lat, lon, ms);
    if (fresh || (flight.pos.y ?? 0) - ground > AWAY_M) u[2] = rowsAt(lat, lon); // a field does not turn its furrows while one looks
    was.at = now; was.epoch = epoch;
    runtime.season = { ...here, frost, snowLineM: snowLine(of), ice: iceAt(of, ground), of, rock: u };
    // Under ice no boat sails, no wash rises and no wave stands: nobody finds water on a frozen lake.
    const wet = runtime.waterAt; if (wet && !wet.iced) { runtime.waterAt = (x, z) => (runtime.season?.ice > 0.5 && (flight.groundElev ?? 0) > 3 ? false : wet(x, z)); runtime.waterAt.iced = true; }
  }, -46);
  return null;
}
