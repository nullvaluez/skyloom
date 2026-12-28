'use client';
// Everything FINISH_SKY mounts (../slots.jsx). World: inside worldRoot, absolute scene
// coordinates. Root: at the scene root, coordinates relative to origin.anchor. Shell: DOM.
// Props: World and Root get { runtime, flight, origin, engine, scene, aircraft, aircraftId }, Shell gets { runtime, onExit }.
import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { adventureSunTime } from '@/lib/fly/adventure-environment.mjs';
import { toNative } from '@/lib/fly/finish/image/api';
import { loadCloudMap } from '@/lib/fly/finish/sky/field';
import { Meteors } from '@/lib/fly/finish/sky/meteors';
import { Precip } from '@/lib/fly/finish/sky/precip';
import { Shreds } from '@/lib/fly/finish/sky/shreds';
import { createSkyState, updateSky } from '@/lib/fly/finish/sky/state';
import { SkyTable } from '@/lib/fly/finish/sky/sky-table';
import { Bolt } from '@/lib/fly/finish/sky/storm';
import { Stars } from '@/lib/fly/finish/sky/stars';
import { readReducedMotion } from '@/lib/fly/immersive';
import { turns } from '@/lib/fly/finish/pace/turns';
import { useFlyStore } from '@/stores/fly-store';

const DEG = Math.PI / 180;

export const World = null;
export function Root({ runtime }) {
  const table = useRef(null), marks = useRef(null), clock = useRef(0), [drawn, setDrawn] = useState([]);
  useEffect(() => {
    const sky = (runtime.sky ??= createSkyState());
    loadCloudMap().then(({ texels, cpu }) => {
      sky.field.map = cpu;
      sky.field.texels = texels;
    });
    const own = (table.current = new SkyTable()), { stars, meteors, precip, bolt } = (marks.current = { stars: new Stars(), meteors: new Meteors(), precip: new Precip(), bolt: new Bolt() });
    const leave = [stars, meteors, precip, bolt].map((m) => toNative(m.mesh));
    leave.push(runtime.arrivals?.expect('clouds', () => sky.field.settled, { waitMs: 9000 }) ?? (() => {}));
    leave.push(sky.onLightning(({ ground }) => { if (ground) bolt.strike(sky.field.base + 250 - (runtime.flight?.groundElev ?? 0)); }));
    setDrawn([stars.mesh, meteors.mesh, precip.mesh, bolt.mesh]);
    return () => {
      const { shreds, off } = marks.current;
      table.current = marks.current = null;
      [...leave, off].forEach((q) => q?.());
      for (const o of [own, stars, meteors, precip, bolt, shreds]) o?.dispose();
    };
  }, [runtime]);
  // After the scene has placed the aircraft, the camera and the sun (-50), before anybody reads runtime.sky.
  useFrame((_, dt) => { if (runtime.sky) updateSky(runtime.sky, runtime, Math.min(dt, 0.1)); }, -49.8);
  // After the atmosphere's tables (-20), before whatever shows or reflects the sky.
  useFrame(({ gl, camera }, delta) => {
    if (turns.of('sky table').turn()) table.current?.update(gl, runtime, camera.position.y);
    const { sky, flight, cinemaEnvironment: e } = runtime, m = marks.current;
    if (!m || !sky?.field.placed || !e || !flight) return;
    const { phase, cameraMode } = useFlyStore.getState(), dt = phase === 'paused' || cameraMode === 'photo' ? 0 : Math.min(delta, 0.1), still = readReducedMotion();
    clock.current += dt;
    // The shreds share the uniforms of the pass that draws the clouds: they come with it, and again when it is made anew.
    if (sky.field.pass && m.shreds?.pass !== sky.field.pass) {
      m.off?.();
      m.shreds?.dispose();
      m.shreds = new Shreds(sky.field.pass);
      m.off = toNative(m.shreds.mesh);
      setDrawn([m.stars.mesh, m.meteors.mesh, m.precip.mesh, m.bolt.mesh, m.shreds.mesh]);
    }
    const { field } = sky, { bolt } = field.storms, eye = field.airOf(camera.position.x + runtime.origin.anchor.x, camera.position.z + runtime.origin.anchor.z);
    m.bolt.update([bolt.at[0] - eye[0], (flight.groundElev ?? 0) - camera.position.y, bolt.at[2] - eye[1]], bolt.ground ? bolt.power : 0, camera, field.k, gl.domElement.height);
    m.shreds?.update(sky.field, camera, runtime.origin.anchor, sky.field.close, dt);
    m.precip.update(sky, camera, runtime.origin.anchor, sky.field.k, gl.domElement.height, !!runtime.flightState?.view.inside, dt);
    const place = { el: Math.asin(Math.min(1, Math.max(-1, e.sunDir[1]))) / DEG, timeMs: adventureSunTime(runtime.adventureEnvironment, Date.now(), window.__flySunOverride), latDeg: flight.latDeg ?? 0, lonDeg: runtime.geo?.x ?? 0, k: sky.field.k, still };
    m.meteors.update({ ...place, lines: gl.domElement.height, dt }, camera, sky.field.pass);
    m.stars.update({
      ...place, elapsed: clock.current, dip: Math.sqrt((2 * Math.max(0, camera.position.y)) / 6371000), moon: sky.field.moon,
    }, sky.field.pass);
  }, -19);
  return drawn.map((o) => <primitive key={o.uuid} object={o} dispose={null} />);
}
export const Shell = null;
