'use client';
/* eslint-disable react-hooks/immutability -- runtime and the shared uniforms are the scene's imperative bus. */
import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { GROUND_MATERIAL_UNIFORMS } from '@/lib/fly/finish/nature/ground-materials';
import { PhotoPages } from '@/lib/fly/finish/nature/photo-pages';
import { openTexturePack } from '@/lib/fly/finish/texture-pack';
import { useFlyStore } from '@/stores/fly-store';

/** Fills the photo layers of LAND's ground canvas (lib/fly/finish/nature/photo-pages.js) and fetches the ground's own relief. */
export function GroundPhotoLayer({ runtime, flight }) {
  const gl = useThree((s) => s.gl), photo = useMemo(() => ({ pages: null, epoch: null }), []);
  useEffect(() => {
    // The terrain's own source ends at z16 now; the provider does not.
    photo.pages = new PhotoPages((x, y, z) => runtime.engine?.imagerySource?.getUrl?.(0, 0, 1)?.replace(/\/tile\/\d+\/\d+\/\d+/, `/tile/${z}/${y}/${x}`));
    let live = true;
    openTexturePack('/finish/nature/ground/pack.json', gl).then((pack) => pack.request().then(() => { if (live) GROUND_MATERIAL_UNIFORMS.uNatMat.value = pack.maps.relief; })).catch((e) => { photo.pages && (photo.pages.stats.reliefError = String(e?.message ?? e)); });
    const restored = () => photo.pages.reset();
    gl.domElement.addEventListener('webglcontextrestored', restored);
    return () => { live = false; gl.domElement.removeEventListener('webglcontextrestored', restored); photo.pages.dispose(); photo.pages = null; };
  }, [gl, photo, runtime]);
  // Straight after LAND has moved its windows (-0.84).
  useFrame(({ clock }, dt) => {
    const canvas = runtime.land?.canvas;
    if (!photo.pages || !canvas) return;
    photo.pages.update({ canvas, renderer: gl, now: clock.elapsedTime, dt, agl: flight.pos.y - (flight.groundElev ?? 0), held: runtime.worldLoading || photo.epoch !== useFlyStore.getState().warpEpoch });
    photo.epoch = useFlyStore.getState().warpEpoch;
    if (window.__flyStats) (window.__flyStats.nature ??= {}).photo = photo.pages.stats;
  }, -0.83);
  return null;
}
