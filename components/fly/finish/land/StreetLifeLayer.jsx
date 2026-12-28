'use client';
/* eslint-disable react-hooks/immutability -- runtime and the shared uniforms are the scene's imperative bus. */
import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { MathUtils, Vector3 } from 'three';
import { cinemaEnvironment } from '@/lib/fly/cinema-frame';
import { BUSY } from '@/lib/fly/finish/land/crowd';
import { lampsLit, nightPalette } from '@/lib/fly/finish/land/night-palette';
import { regionAt } from '@/lib/fly/finish/land/region';
import { Traffic } from '@/lib/fly/finish/land/traffic';
import { curveAt, solarHour } from '@/lib/fly/night-rhythm';
import { shareBendUniforms } from '@/lib/fly/toy-world/world-bend';
import { trueHorizontalK } from '@/lib/fly/true-scale';
import { useFlyStore } from '@/stores/fly-store';

/** What moves and hangs along the streets of the ground canvas (lib/fly/finish/land/traffic.js). */
export function StreetLifeLayer({ runtime, flight }) {
  const life = useMemo(() => ({ traffic: new Traffic(), bend: shareBendUniforms({}), sun: new Vector3(), place: '', look: 0, busy: 0.8, crowd: [0.8, 0] }), []);
  useEffect(() => { runtime.landPark = (corner, unit, cars) => life.traffic.park(corner, unit, cars); runtime.streetLights = life.traffic.lights; runtime.landTraffic = life.traffic; return () => { delete runtime.landTraffic; delete runtime.landPark; delete runtime.streetLights; life.traffic.dispose(); }; }, [life, runtime]);
  // After the camera rigs and the canvas, before the shadow maps.
  useFrame(({ gl, scene, camera, clock }, delta) => {
    const kits = runtime.land?.kits, anchor = runtime.origin?.anchor, maps = runtime.groundMaps?.uniforms, { traffic } = life, now = clock.elapsedTime;
    if (!kits || !anchor) return;
    traffic.group.visible = flight.pos.y - (flight.groundElev ?? 0) < 4500;
    if (!traffic.group.visible) return;
    const t0 = performance.now(), { night, sunDir, moonDir } = cinemaEnvironment;
    if (now > life.look) {
      life.look = now + 2;
      const lat = flight.latDeg ?? 0, lon = (flight.pos.x / (Math.PI * 6378137)) * 180, place = `${lat.toFixed(1)},${lon.toFixed(1)}`;
      if (place !== life.place) { life.place = place; traffic.place(regionAt(lat, lon), nightPalette(lat, lon).lamp); }
      life.busy = curveAt(BUSY, solarHour(runtime.sun, lat));
      // On foot: fewer in the rain and at night. At the beach only while the sun is up and the season warm.
      const off = Math.abs(lat - ((runtime.sun?.decl ?? 0) * 180) / Math.PI), warm = MathUtils.smoothstep(29 - off * off * 0.0045, 17, 26), dry = 1 - Math.min(1, 1.6 * (runtime.sky?.air?.rain ?? 0));
      life.crowd = [life.busy * dry * (1 - 0.35 * night), warm * dry * MathUtils.smoothstep(sunDir[1], 0.03, 0.3)];
    }
    traffic.update({
      renderer: gl, scene, camera, kits, maps, bend: life.bend, anchor, x: flight.pos.x, z: flight.pos.z, k: trueHorizontalK(), dt: useFlyStore.getState().cameraMode === 'photo' ? 0 : Math.min(delta, 0.1), now,
      busy: life.busy, crowd: life.crowd, night: lampsLit(cinemaEnvironment), sun: life.sun.fromArray(sunDir[1] > 0.02 ? sunDir : moonDir), sky: runtime.sky?.field,
    });
    traffic.stats.ms += (performance.now() - t0 - traffic.stats.ms) * 0.05; traffic.stats.busy = life.busy;
    if (window.__flyStats) window.__flyStats.traffic = traffic.stats;
  }, -0.82);
  return <primitive object={life.traffic.group} />;
}
