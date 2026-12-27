'use client';
/* eslint-disable react-hooks/immutability -- scene objects and the flight runtime are written by the frame loop. */
// Everything FINISH_WING mounts (../slots.jsx): the wingman (lib/fly/finish/wing/). World: inside worldRoot, absolute scene coordinates.
import { useEffect, useMemo, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { useFlyStore } from '@/stores/fly-store';
import { graphicsReviewOn } from '@/lib/fly/satellite-visuals';
import { registerSkyOverlay } from '@/lib/fly/sky-overlay-pass';
import { heroSlug } from '@/lib/fly/finish/aircraft/manifest';
import { createSurroundings } from '@/lib/fly/finish/flight/surroundings';
import { addStage, toNative } from '@/lib/fly/finish/image/api';
import { mateOf } from '@/lib/fly/finish/wing/mates';
import { WingShow } from '@/lib/fly/finish/wing/show';
import { clicks } from '@/lib/fly/finish/wing/voice';
import { useHero } from '../aircraft/HeroAircraft';

/** His aircraft is asked for once somebody flies, not while the title stands. */
export function World(props) {
  const [up, setUp] = useState(false);
  const { runtime, aircraftId } = props;
  useEffect(() => {
    if (up) return undefined;
    const wait = setInterval(() => {
      const { screen, phase } = useFlyStore.getState();
      if (screen === 'flight' && phase === 'flying' && !runtime.worldLoading) setUp(true);
    }, 400);
    return () => clearInterval(wait);
  }, [up, runtime]);
  return up && heroSlug(mateOf(aircraftId)) ? <Mate key={aircraftId} {...props} /> : null;
}

function Mate(props) {
  const hero = useHero(heroSlug(mateOf(props.aircraftId)));
  return hero && <Flying {...props} hero={hero} />;
}

function Flying({ runtime, flight, origin, engine, aircraftId, hero }) {
  const show = useMemo(() => {
    const around = createSurroundings({ runtime, engine, flight });
    return new WingShow({ runtime, engine, id: aircraftId, hero, world: { ground: around.groundAt, roof: around.roofAlong } });
  }, [runtime, engine, flight, aircraftId, hero]);
  useEffect(() => {
    const made = show;
    const undo = [registerSkyOverlay(hero.mesh.glass), ...made.ropes.objects.map((o) => toNative(o)),
      addStage({ name: 'wing-volumes', order: 749, run: ({ gl, camera, target }) => { gl.setRenderTarget(target); made.volumes(gl, camera); } })]; // before the player's own (effects/mounts.jsx)
    runtime.wing = made;
    if (graphicsReviewOn()) window.__flyWing = made;
    let told = false;
    made.say = () => {
      clicks(runtime.audio);
      if (told) return;
      told = true;
      runtime.prompts?.push({ id: 'wing', text: 'Your wingman. Rock your wings, he answers', priority: 2, ttlMs: 5000 });
    };
    // Y says yes to what he dares us to.
    const key = (e) => { if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'y' && !e.target?.closest?.('input, textarea, [contenteditable]')) made.pressed = true; };
    window.addEventListener('keydown', key);
    undo.push(() => window.removeEventListener('keydown', key));
    return () => { undo.forEach((off) => off()); if (runtime.wing === made) delete runtime.wing; made.dispose(); };
  }, [show, runtime, hero]);
  useFrame(({ camera, gl, scene }, delta) => {
    const store = useFlyStore.getState();
    show.frame(Math.min(delta, 0.1), store);
    show.draw({ camera, origin, height: gl.domElement.height, scene, dt: Math.min(delta, 0.1) });
  }, -29);
  return <><primitive object={show.group} dispose={null} />{[...show.ropes.objects, ...show.fx.objects].map((o) => <primitive key={o.uuid} object={o} dispose={null} />)}</>;
}
export const Root = null;
export const Shell = null;
