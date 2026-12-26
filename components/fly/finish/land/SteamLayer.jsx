'use client';
/* eslint-disable react-hooks/immutability -- the mesh and its uniforms are the scene's imperative bus. */
import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { cinemaEnvironment } from '@/lib/fly/cinema-frame';
import { toNative } from '@/lib/fly/finish/image/api';
import { nightPalette } from '@/lib/fly/finish/land/night-palette';
import { Steam, usualTemp } from '@/lib/fly/finish/land/steam';
import { trueHorizontalK } from '@/lib/fly/true-scale';
import { useFlyStore } from '@/stores/fly-store';

const LOW_M = 2600; // above this no plume is wider than a pixel or two

/** Steam from the roofs of a cold town (lib/fly/finish/land/steam.js). */
export function SteamLayer({ runtime, flight }) {
  const steam = useMemo(() => new Steam(), []), own = useMemo(() => ({ place: '', lamp: [1, 0.8, 0.55], glow: [0, 0, 0] }), []);
  useEffect(() => { const off = toNative(steam.mesh); return () => { off(); steam.dispose(); }; }, [steam]);
  useFrame(({ clock }) => {
    const agl = flight.pos.y - (flight.groundElev ?? 0); if (agl > LOW_M) { steam.mesh.visible = false; return; }
    const wx = runtime.weather?.wx, lat = flight.latDeg ?? 0, lon = (flight.pos.x / (Math.PI * 6378137)) * 180, place = `${lat.toFixed(1)},${lon.toFixed(1)}`;
    if (place !== own.place) { own.place = place; own.lamp = nightPalette(lat, lon).lamp; }
    for (let i = 0; i < 3; i++) own.glow[i] = own.lamp[i] * 0.10 * cinemaEnvironment.night; // the lit streets below
    steam.update({
      chunks: runtime.satBuildings?.chunks?.values(), homes: runtime.homes?.tiles?.values(), heightAt: (x, z) => runtime.engine?.getElevationAt((x / 6378137) * 57.29577951, Math.atan(Math.sinh(-z / 6378137)) * 57.29577951), x: flight.pos.x, z: flight.pos.z, k: trueHorizontalK(), now: clock.elapsedTime, epoch: useFlyStore.getState().warpEpoch, glow: own.glow,
      windX: Number.isFinite(wx?.windX) ? wx.windX : 4, windZ: Number.isFinite(wx?.windZ) ? wx.windZ : 1.5, tempC: Number.isFinite(wx?.tempC) ? wx.tempC : usualTemp(lat, runtime.sun?.decl ?? 0), humidity: wx?.report?.humidityPct ?? 72,
    });
    if (window.__flyStats) window.__flyStats.steam = steam.stats;
  }, -0.81);
  return <primitive object={steam.mesh} />;
}
