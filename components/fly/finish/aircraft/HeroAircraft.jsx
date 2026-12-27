'use client';
/* eslint-disable react-hooks/immutability -- a Hero is an imperative scene object. */
import { useEffect, useImperativeHandle, useMemo, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { resolveAircraft } from '@/lib/fly/player-aircraft';
import { computeModelCorrection } from '@/lib/fly/model-loader';
import { LIVERIES } from '@/lib/fly/adventures.mjs';
import { presetLivery } from '@/lib/fly/aircraft-liveries.mjs';
import { heroSlug } from '@/lib/fly/finish/aircraft/manifest';
import { paintById } from '@/lib/fly/finish/aircraft/paints';
import { Hero, dropSpare, loadHero } from '@/lib/fly/finish/aircraft/hero';
import { isAirliner } from '@/lib/fly/finish/aircraft/airliners';

/** The paint a saved livery key stands for, or null for the house colours. */
export const paintOf = (id, key) => (key === true || key === 'earned' ? LIVERIES[id] : paintById(id, key) ?? presetLivery(id, key)) ?? null;

let asked = -1e9; // when the last aircraft was asked for
/** A new airframe once it stands with its textures, else null. */
export function useHero(slug) {
  const gl = useThree((s) => s.gl);
  const [hero, setHero] = useState(null);
  useEffect(() => {
    let live = true;
    let made = null;
    const load = () => loadHero(slug, gl).then((asset) => { if (live) setHero(made = new Hero(asset)); else dropSpare(); }, (e) => console.error(e));
    // Two workers paint an airliner for seconds: whoever runs along the row with a key held down has only the one painted where they stop.
    const now = performance.now(), wait = isAirliner(slug) && now - asked < 700 ? setTimeout(load, 300) : 0;
    asked = now;
    if (!wait) load();
    return () => { live = false; clearTimeout(wait); setHero(null); made?.dispose(); };
  }, [slug, gl]);
  return hero;
}

/**
 * The player's aircraft as an exhibit. Origin = flight.pos, metres, nose -z, y up.
 *
 *   gear, canopy  0..1 out / open       lights  0..1
 *   livery        key of the paint      env     { texture, intensity } light of a room instead of the sky
 *   onReady(id)   the model stands with its final colours
 *   ref           { hero, setWipe(0..1) } setWipe shows the paint before (0) and the new one (1); a new livery runs over the hull by itself
 */
export function HeroAircraft(props) {
  return heroSlug(props.id) ? <NewModel {...props} slug={heroSlug(props.id)} /> : <OldModel {...props} />;
}

function NewModel({ id, slug, livery, gear = 1, canopy = 0, lights = 0, env, onReady, ref }) {
  const hero = useHero(slug);
  useImperativeHandle(ref, () => ({ hero, setWipe: (t) => hero?.setWipe(t) }), [hero]);
  useEffect(() => { hero?.wear(paintOf(id, livery)); }, [hero, id, livery]);
  useEffect(() => { // here one tries them on: their program is made while one still looks round
    const t = hero && setTimeout(() => hero.drawPaints(), 3000);
    return () => clearTimeout(t);
  }, [hero]);
  useEffect(() => {
    for (const m of hero?.materials ?? []) { m.envMap = env?.texture ?? null; m.envMapIntensity = env?.intensity ?? 1; }
  }, [hero, env?.texture, env?.intensity]);
  useEffect(() => { if (hero) onReady?.(id); }, [hero, id, onReady]);
  useFrame((_, dt) => {
    if (!hero) return;
    hero.pose({ flex: -gear, gear: 1 - gear, folded: gear > 0.004 ? 0 : 1, door: gear > 0.02 ? 1 : 0, canopy, droop: gear, nozzle: 0.55 }, dt);
    hero.u.uLamp.value.set(3 * lights, 5 * lights, 1.2 * lights, 0.06); hero.u.uBeacon.value.setScalar(3 * lights);
    hero.u.uCabin.value = 0.05 + 0.7 * lights;
    hero.u.uPaintGlow.value = 0.5 * lights;
  });
  return hero && <primitive object={hero.object} dispose={null} />;
}

function OldModel({ id, onReady }) {
  const { entry } = resolveAircraft(id);
  const { scene } = useGLTF(entry.url);
  const model = useMemo(() => {
    const object = scene.clone(true);
    object.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true;
      o.material = o.material.clone();
      o.material.vertexColors = !!o.geometry.attributes.color;
    });
    return object;
  }, [scene]);
  const fit = useMemo(() => computeModelCorrection(model, entry.targetLenM, entry.yawFixRad), [model, entry]);
  useEffect(() => { onReady?.(id); }, [id, model, onReady]);
  useEffect(() => () => model.traverse((o) => { if (o.isMesh) o.material.dispose(); }), [model]);
  return <group rotation-y={fit.rotY} scale={fit.scale}><primitive object={model} dispose={null} /></group>;
}
