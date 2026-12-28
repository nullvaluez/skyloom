'use client';
/* eslint-disable react-hooks/immutability -- runtime and the shared uniforms are the scene's imperative bus. */
import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Vector3 } from 'three';
import { cinemaEnvironment } from '@/lib/fly/cinema-frame';
import { GroundCanvas, LAND_UNIFORMS } from '@/lib/fly/finish/land/canvas';
import { StreetKits } from '@/lib/fly/finish/land/kits';
import { WAVE_ON, setLampWave } from '@/lib/fly/finish/land/lamp-wave';
import { lampsLit, nightPalette } from '@/lib/fly/finish/land/night-palette';
import { regionAt } from '@/lib/fly/finish/land/region';
import { TerrainOrder } from '@/lib/fly/finish/land/terrain-order';
import { Underfoot } from '@/lib/fly/finish/land/underfoot';
import { trueHorizontalK } from '@/lib/fly/true-scale';
import { later } from '@/lib/fly/finish/pace/later';
import { useFlyStore } from '@/stores/fly-store';

/** Pages painted a frame: in flight, where a second one only follows a quick first, and while the loading curtain is down. */
const PAGES = 2, PAGES_HELD = 12, PAGE_MS = 0.8;
/** The irradiance over pi that lights a pavement of this albedo to the palette's radiance. */
const PAVEMENT = 0.302;
/** Below this wheels ask what the ground is made of (runtime.landKindAt). */
const UNDERFOOT_BELOW_M = 70;

/** Moves and paints the ground canvas (lib/fly/finish/land/canvas.js) and keeps the terrain in drawing order. */
export function GroundCanvasLayer({ runtime, flight }) {
  const gl = useThree((s) => s.gl), land = useMemo(() => ({ canvas: new GroundCanvas(), kits: null, order: new TerrainOrder(), look: new Vector3(), epoch: null, place: '' }), []);
  useEffect(() => {
    land.kits = new StreetKits();
    land.canvas.prepare(gl);
    const restored = () => land.canvas.reset();
    gl.domElement.addEventListener('webglcontextrestored', restored);
    const arrived = runtime.arrivals?.expect('streets', () => runtime.land?.near === true);
    const underfoot = new Underfoot(land.canvas, land.kits); runtime.landKindAt = (x, z) => { const f = runtime.flight; return f && f.pos.y - (f.groundElev ?? 0) < UNDERFOOT_BELOW_M ? underfoot.at(x, z) : null; };
    runtime.land = { ready: false, near: false, canvas: land.canvas, kits: land.kits, stats: { canvas: land.canvas.stats, kits: land.kits.stats } };
    return () => { gl.domElement.removeEventListener('webglcontextrestored', restored); arrived?.(); land.kits.dispose(); land.kits = null; land.canvas.dispose(); delete runtime.land; delete runtime.landKindAt; };
  }, [gl, land, runtime]);

  // After every camera rig, before the shadow maps.
  useFrame(({ camera, clock }, dt) => {
    const anchor = runtime.origin?.anchor;
    if (!land.kits || !anchor) return;
    land.order.update(runtime.engine?.map, camera, clock.elapsedTime);
    later('street pages', (dt) => { if (!land.kits) return;
    const now = clock.elapsedTime, { canvas, kits, look } = land, epoch = useFlyStore.getState().warpEpoch;
    if (epoch !== land.epoch) { land.epoch = epoch; canvas.reset(); }
    const lat = flight.latDeg ?? 0, lon = (flight.pos.x / (Math.PI * 6378137)) * 180, place = `${lat.toFixed(1)},${lon.toFixed(1)}`;
    if (place !== land.place) { land.place = place; land.palette = nightPalette(lat, lon); canvas.place(regionAt(lat, lon)); }
    camera.updateMatrixWorld();
    camera.getWorldDirection(look);
    const wanted = canvas.update({ x: camera.position.x + anchor.x, z: camera.position.z + anchor.z, k: trueHorizontalK(), look, agl: camera.position.y - (flight.groundElev ?? 0), anchor, now, dt });
    const held = runtime.worldLoading !== false;
    let left = runtime.worldLoading ? PAGES_HELD : PAGES, owed = 0, near = 0; // near: what the curtain waits for
    for (const page of wanted) {
      const first = held && canvas.needed(page), kit = kits.need(page, now, first); // null: on its way. false: it failed and is asked for again soon. undefined: the map has nothing here
      if (kit && left > 0 && canvas.ready && canvas.feed(gl, kit, runtime.worldLoading)) { const t0 = performance.now(); canvas.paint(gl, page, kit, now); left = runtime.worldLoading || performance.now() - t0 < PAGE_MS ? left - 1 : 0; } else if (kit !== undefined) { if (kit && kit.unsent.length) left = 0; owed++; if (first && kit !== false && page.born < 0) near++; } // a page that HOMES has painted again stands already
    }
    kits.update(now);
    canvas.filter(gl);
    const lit = (WAVE_ON ? +(setLampWave(cinemaEnvironment, anchor) > 0) : lampsLit(cinemaEnvironment)) * (land.palette.pavement / PAVEMENT);
    LAND_UNIFORMS.uLandLamp.value.fromArray(land.palette.lamp).multiplyScalar(lit);
    LAND_UNIFORMS.uLandMix.value.x = 1;
    runtime.land.ready = owed === 0; runtime.land.near = near === 0;
    if (window.__flyStats) window.__flyStats.land = runtime.land.stats;
    }, dt);
  }, -0.84);
  return null;
}
