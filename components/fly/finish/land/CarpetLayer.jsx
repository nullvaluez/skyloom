'use client';
/* eslint-disable react-hooks/immutability -- runtime and the shared uniforms are the scene's imperative bus. */
import { useEffect, useMemo, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { MathUtils, Vector3 } from 'three';
import { cinemaEnvironment } from '@/lib/fly/cinema-frame';
import { graphicsReviewOn } from '@/lib/fly/satellite-visuals';
import { toNative } from '@/lib/fly/finish/image/api';
import { LAND_UNIFORMS } from '@/lib/fly/finish/land/canvas';
import { Carpet } from '@/lib/fly/finish/land/carpet';
import { BUSY } from '@/lib/fly/finish/land/crowd';
import { nightPalette } from '@/lib/fly/finish/land/night-palette';
import { curveAt, solarHour } from '@/lib/fly/night-rhythm';
import { shareBendUniforms } from '@/lib/fly/toy-world/world-bend';
import { trueHorizontalK } from '@/lib/fly/true-scale';
import { useFlyStore } from '@/stores/fly-store';

/** The sine of the sun's height below which the lights are fetched, so that they are there when the first one comes on. */
const DUSK = 0.09;
/** Metres above the ground between which the map's own lamps hand over to the satellite's picture of a whole country. */
const HIGH = [9000, 14000];

/** The lights of the towns to the horizon (lib/fly/finish/land/carpet.js), from dusk to dawn. */
export function CarpetLayer({ runtime, flight }) {
  const [dusk, setDusk] = useState(false);
  useFrame(() => { if (!dusk && (runtime.sun?.sinEl ?? 1) < DUSK) setDusk(true); }, -0.8);
  return dusk ? <Lights runtime={runtime} flight={flight} /> : null;
}

function Lights({ runtime, flight }) {
  const canvas = useThree((s) => s.gl.domElement);
  const own = useMemo(() => ({ carpet: new Carpet(), bend: shareBendUniforms({}), look: new Vector3(), place: '', next: 0, busy: 0.8 }), []);
  useEffect(() => {
    const { carpet } = own, off = toNative(carpet.points), arrived = runtime.arrivals?.expect('lights', () => !(cinemaEnvironment.night > 0.02) || carpet.near);
    const restored = () => carpet.reset(); canvas.addEventListener('webglcontextrestored', restored);
    if (graphicsReviewOn()) window.__flyCarpet = carpet;
    return () => { off(); canvas.removeEventListener('webglcontextrestored', restored); arrived?.(); carpet.dispose(); LAND_UNIFORMS.uLandMix.value.w = 0; if (runtime.land) delete runtime.land.lights; };
  }, [canvas, own, runtime]);
  // After the camera rigs, with the street life: it takes over where that ends.
  useFrame(({ gl, camera, clock }, delta) => {
    const { carpet } = own, anchor = runtime.origin?.anchor, maps = runtime.groundMaps?.uniforms, agl = camera.position.y - (flight.groundElev ?? 0), now = clock.elapsedTime, high = 1 - MathUtils.smoothstep(agl, HIGH[0], HIGH[1]);
    const night = MathUtils.smoothstep(cinemaEnvironment.night, 0, 0.5) * high; const here = carpet.points.visible ? high : 0;
    if (runtime.land) runtime.land.lights = here; LAND_UNIFORMS.uLandMix.value.w = 0.8 * here; // the pattern of the satellite's lights (living-ground.js) and the far pools on the ground give way
    if (!anchor || !maps || (runtime.sun?.sinEl ?? 1) > DUSK * 1.5 || high <= 0) { carpet.points.visible = false; return; }
    const t0 = performance.now(), lat = flight.latDeg ?? 0;
    if (now > own.next) {
      own.next = now + 2; own.busy = curveAt(BUSY, solarHour(runtime.sun, lat));
      const lon = (flight.pos.x / (Math.PI * 6378137)) * 180, place = `${lat.toFixed(1)},${lon.toFixed(1)}`;
      if (place !== own.place) { own.place = place; const { led } = nightPalette(lat, lon); carpet.place([[1, 0.47, 0.13], [1, 0.7, 0.4], [1, 0.86, 0.66], [0.86, 0.94, 1], [1, 0.62, 0.3], [1, 0.07, 0.04], [0.14, 1, 0.5], [0.16, 0.36, 1]], led); }
    }
    camera.getWorldDirection(own.look);
    carpet.update({ renderer: gl, maps, bend: own.bend, anchor, eye: camera.position, x: camera.position.x + anchor.x, z: camera.position.z + anchor.z, look: own.look, k: trueHorizontalK(), ground: flight.groundElev ?? 0, now, night, busy: own.busy,
      dt: useFlyStore.getState().cameraMode === 'photo' ? 0 : Math.min(delta, 0.1), held: runtime.worldLoading !== false });
    carpet.stats.ms += (performance.now() - t0 - carpet.stats.ms) * 0.05; if (window.__flyStats) window.__flyStats.carpet = carpet.stats;
  }, -0.815);
  return <primitive object={own.carpet.points} />;
}
