'use client';
/* eslint-disable react-hooks/immutability -- a clone of a loaded model is an imperative scene object. */
import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { LandingGear } from '@/components/fly/LandingGear';
import { aircraftPresentation } from '@/lib/fly/cinematic-earth';
import { applyFleetLivery, disposeFleetGeometry, fleetAnimator } from '@/lib/fly/fleet-animation';
import { computeModelCorrection } from '@/lib/fly/model-loader';
import { operationsProfile } from '@/lib/fly/operations-profiles';
import { resolveAircraft } from '@/lib/fly/player-aircraft';

const PARKED = { speed: 0 };

/** An aircraft that still waits for its new model, as the old hangar showed it: the flight's own model, its paint and its wheels. */
export function OldExhibit({ id, livery, onReady }) {
  const entry = useMemo(() => aircraftPresentation(resolveAircraft(id), false), [id]);
  const { scene } = useGLTF(entry.url);
  const model = useMemo(() => {
    const object = scene.clone(true);
    const copy = (o, m) => Object.assign(m.clone(), { vertexColors: !!o.geometry.attributes.color });
    object.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true;
      o.material = Array.isArray(o.material) ? o.material.map((m) => copy(o, m)) : copy(o, o.material);
    });
    return object;
  }, [scene]);
  const animate = useMemo(() => fleetAnimator(model, entry.parts), [model, entry]);
  const fit = useMemo(() => computeModelCorrection(model, entry.targetLenM, entry.yawFixRad), [model, entry]);
  useEffect(() => { applyFleetLivery(model, id, livery); }, [model, id, livery]);
  useEffect(() => { onReady(id); }, [model, id, onReady]);
  useEffect(() => () => {
    disposeFleetGeometry(model);
    model.traverse((o) => { if (o.isMesh) [o.material].flat().forEach((m) => m.dispose()); });
  }, [model]);
  useFrame((_, dt) => animate(null, dt, true));
  return (
    <>
      <group position-y={operationsProfile(id)?.modelOffsetY ?? 0}><group rotation-y={fit.rotY} scale={fit.scale}><primitive object={model} dispose={null} /></group></group>
      <LandingGear flight={PARKED} aircraftId={id} preview />
    </>
  );
}
