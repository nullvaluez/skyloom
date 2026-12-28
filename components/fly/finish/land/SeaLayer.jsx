'use client';
/* eslint-disable react-hooks/immutability -- runtime and the shared uniforms are the scene's imperative bus. */
import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { MathUtils, Vector3 } from 'three';
import { COASTAL_WATER_UNIFORMS } from '@/lib/fly/coastal-water';
import { cinemaEnvironment } from '@/lib/fly/cinema-frame';
import { EARTH_UNIFORMS } from '@/lib/fly/earth-surface-material';
import { SEA_UNIFORMS, SeaField } from '@/lib/fly/finish/land/sea-field';
import { nightPalette } from '@/lib/fly/finish/land/night-palette';
import { LAMP_WAVE, WAVE_ON } from '@/lib/fly/finish/land/lamp-wave';
import { QuayLamps } from '@/lib/fly/finish/land/quay-lamps';
import { clarityAt, murkAt, siltAt } from '@/lib/fly/finish/land/region';
import { BedMap } from '@/lib/fly/finish/sea/bed-map';
import { Among } from '@/lib/fly/finish/land/by-name';
import { SeaDrawing } from '@/lib/fly/finish/land/sea-drawing';
import { Skyline } from '@/lib/fly/finish/land/skyline';
import { surfaceAt } from '@/lib/fly/finish/land/waves';
import { r25Uniforms } from '@/lib/fly/toy-world/world-bend';
import { trueHorizontalK } from '@/lib/fly/true-scale';
import { turns } from '@/lib/fly/finish/pace/turns';
import { useFlyStore } from '@/stores/fly-store';

/** Above this the reflections are smaller than the waves that break them. */
const SKYLINE_BELOW_M = 2600;
const STANDS = /^(wp-bridge-|landmark-|landmarks-[a-z]+$|monument-|land-boats|land-boat-lamps)/, stands = (o) => o.name !== '' && STANDS.test(o.name);

/** Moves the sea: its waves, what each body of water is, and the lit shore it mirrors (lib/fly/finish/land/sea-field.js, skyline.js). */
export function SeaLayer({ runtime, flight }) {
  const gl = useThree((s) => s.gl), sea = useMemo(() => { const field = new SeaField(); return { field, over: new SeaDrawing(), skyline: new Skyline(field), look: new Vector3(), lamp: new Vector3(), windX: NaN, windZ: 0, shoreAt: -9, shore: -9, stands: new Among(stands), bodiesAt: -9, drift: 0, lane: 0, turn: null, epoch: null }; }, []);
  useEffect(() => {
    sea.field.prepare(gl); sea.quay = new QuayLamps();
    sea.bed = new BedMap(() => runtime.engine?.imagerySource?.getUrl?.(0, 0, 1)?.replace(/\/tile\/\d+\/\d+\/\d+/, '/tile/{z}/{y}/{x}') ?? ''); sea.bed.start(gl);
    const lost = () => { sea.field.reset(); sea.skyline.reset(); sea.bed.restore(gl); };
    gl.domElement.addEventListener('webglcontextrestored', lost);
    // The curtain waits for the lagoon: without its bed a reef is dark blue water.
    const arrived = runtime.arrivals?.expect('sea', () => sea.bed?.settled !== false, { waitMs: 9000 });
    return () => { arrived?.(); gl.domElement.removeEventListener('webglcontextrestored', lost); sea.over.dispose(); sea.skyline.dispose(); sea.field.dispose(); sea.quay.dispose(); sea.bed.dispose(); sea.bed = null; };
  }, [gl, sea, runtime]);

  // The drawn waves under a hull or a float: height (m), slope, how fast it rises. The more water round it, the more of them.
  useEffect(() => {
    runtime.waterSurfaceAt = (x, z, out) => {
      const { amp, phase } = sea.field, anchor = runtime.origin?.anchor, room = runtime.land?.kits?.room(x, z); if (!amp || !phase || !anchor || !(room > 0)) return null;
      const k = trueHorizontalK(), at = EARTH_UNIFORMS.uEarthMaterialPhase.value, open = MathUtils.smoothstep(room, 60, 1700);
      return surfaceAt((x - anchor.x) / k + at.x, (z - anchor.z) / k + at.y, amp, phase, [open * open, 0.2 + 0.8 * open], out);
    };
    if (/[?&]surf=1/.test(window.location.search)) runtime.breakersNear = (reach, each) => sea.bed?.breakersNear(flight.pos.x, flight.pos.z, reach, sea.field.time, each); // for the ear (../sea/surf-voice.js); off until somebody has listened to it
    return () => { delete runtime.waterSurfaceAt; delete runtime.breakersNear; };
  }, [runtime, sea, flight]);

  // After every camera rig and the ground canvas, before the shadow maps.
  useFrame(({ camera, scene, clock }, delta) => {
    const anchor = runtime.origin?.anchor, { field, skyline, look } = sea;
    sea.over.update(runtime, turns.of('sea tiles').turn() ? 6 : 0);
    if (!anchor || !field.ready) return;
    const now = clock.elapsedTime, dt = Math.min(delta, 0.1), wx = runtime.weather?.wx, k = trueHorizontalK(), U = SEA_UNIFORMS, epoch = useFlyStore.getState().warpEpoch;
    const windX = Number.isFinite(wx?.windX) ? wx.windX : 5, windZ = Number.isFinite(wx?.windZ) ? wx.windZ : 0;
    if (epoch !== sea.epoch) { sea.epoch = epoch; sea.windX = NaN; sea.bodiesAt = -9; skyline.reset(); sea.bed?.reset(); }
    const ease = Number.isFinite(sea.windX) ? 1 - Math.exp(-dt / 8) : 1;
    sea.windX = ease === 1 ? windX : sea.windX + (windX - sea.windX) * ease; sea.windZ += (windZ - sea.windZ) * ease;
    field.advance(dt, sea.windX, sea.windZ);

    // Lanes lie along the wind in whole turns of the 4,096 m phase; for another heading they fade out, turn and come back.
    const wind = Math.hypot(sea.windX, sea.windZ), ax = Math.round((sea.windX / (wind || 1)) * 3), az = Math.round((sea.windZ / (wind || 1)) * 3), turn = `${ax},${az}`;
    if (sea.turn !== turn && sea.lane <= 0) { sea.turn = turn; U.uSeaLane.value.x = ax || (az ? 0 : 3); U.uSeaLane.value.y = az; }
    sea.lane = Math.min(1, Math.max(0, sea.lane + (sea.turn === turn ? dt : -dt) / 3));
    sea.drift = (sea.drift + (dt * wind * 0.35 * Math.hypot(U.uSeaLane.value.x, U.uSeaLane.value.y)) / 4096) % 1;
    U.uSeaLane.value.z = -sea.drift; U.uSeaLane.value.w = sea.lane * (0.35 + 0.65 * Math.min(1, wind / 6));

    const map = COASTAL_WATER_UNIFORMS.uSeaRegionMap.value, ref = r25Uniforms.uR25Ref.value, wrap = (v) => v - Math.floor(v);
    U.uSeaMap.value.set(wrap(map.x / map.w), wrap(map.y / map.w), map.z / map.w, sea.bodies ?? 0);
    const bodies = ref && now - sea.bodiesAt > 0.25, low = camera.position.y < SKYLINE_BELOW_M && (runtime.earthSurface?.nearWaterCells ?? 0) > 0;
    if (low && now - sea.shoreAt > 2) { sea.shoreAt = now; sea.stands.of(scene); }
    camera.updateMatrixWorld(); camera.getWorldDirection(look);
    const lat = flight.latDeg ?? 0, lon = (flight.pos.x / (Math.PI * 6378137)) * 180;
    // The swell goes by the wind of the report, once that is this place's: the drawn one is still on its way from the last.
    const told = wx?.report, near = (a, b) => Math.abs(a - b) < 0.6, known = !!told?.cell && near(told.cell.lat, lat) && near(told.cell.lon, lon), blows = known && Number.isFinite(told.windMps) && Number.isFinite(told.windDirDeg);
    sea.bed?.update({ known, renderer: gl, now, time: field.time, dt, eye: { x: camera.position.x + anchor.x, z: camera.position.z + anchor.z }, look, high: (camera.position.y - (flight.groundElev ?? 0)) / k, k, lat, lon, day: (Date.now() / 86400000) % 365.25, wind: blows ? told.windMps : wind, windFrom: blows ? told.windDirDeg : (Math.atan2(-sea.windX, sea.windZ) * 180) / Math.PI, clear: clarityAt(lat, lon), anchor, held: !!runtime.worldLoading, wet: (runtime.earthSurface?.nearWaterCells ?? 0) > 0 });
    sea.odd = !sea.odd; // the larger waves every other frame
    // A sector of the shore is drawn anew after half a second (skyline.js, _due). The eight in view then need sixteen turns a second, however many pictures that is.
    const shore = runtime.worldLoading || (sea.odd && now - sea.shore > 0.045); if (shore) sea.shore = now;
    field.frame(gl, () => {
      if (bodies) {
        const { u } = field.bodies, material = field.bodies.children[0].material, first = sea.bodiesAt < 0 || runtime.worldLoading;
        u.uRef.value = ref; u.uWind.value.set(U.uSeaWind.value.x, U.uSeaWind.value.y, U.uSeaWind.value.z, murkAt(lat, lon)); u.uSilt.value.fromArray(siltAt(lat, lon)); u.uMetre.value = (k * map.z) / map.w;
        material.blendAlpha = first ? 1 : 0.12; field.draw(gl, field.bodies, 4); sea.bodiesAt = now; sea.bodies = 1;
      }
      U.uSeaEye.value.set(field.time % 1024, clarityAt(lat, lon), 0, low ? 1 + 1.3 * cinemaEnvironment.night : 0); // by night the lamps of a shore stand in the water as columns, never brighter than what they mirror
      if (!low) return;
      const level = (flight.groundElev ?? 0) > 12 ? flight.groundElev : 0, lamp = sea.lamp.fromArray(nightPalette(lat, lon).lamp).multiplyScalar(WAVE_ON ? +(LAMP_WAVE.value.x > 0) : cinemaEnvironment.night);
      const steep = Math.abs(look.y) > 0.7, half = steep ? Math.PI : Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect) + 0.25;
      if (shore) skyline.update({ renderer: gl, scene, eye: camera.position, anchor, water: level, extra: runtime.land?.kits && sea.quay.update(runtime.land.kits, anchor, level, lamp, now), maps: runtime.groundMaps?.uniforms, ref, yaw: Math.atan2(look.z, look.x), halfView: half, now, roots: [runtime.satBuildings?.object, runtime.satSkyline?.object, runtime.horizonFill?.object, ...sea.stands.list] });
      skyline.place(anchor);
    }, sea.odd);
    if (window.__flyStats) window.__flyStats.sea = { ...field.stats, skyline: skyline.stats, over: sea.over.stats, bed: sea.bed?.stats };
  }, -0.83);
  return null;
}
