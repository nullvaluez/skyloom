'use client';
/* eslint-disable react-hooks/immutability -- the flight runtime is one shared object that the frame loop reads and writes, not React state. */
import { useEffect, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { addStage } from '@/lib/fly/finish/image/api';
import { Launch } from '@/lib/fly/finish/rocket/show';
import { launchOf } from '@/lib/fly/finish/rocket/sites';
import { graphicsReviewOn } from '@/lib/fly/satellite-visuals';

/** One launch pad and what goes up from it. After the aircraft and the camera stand (-25), before anything is drawn. */
export default function RocketWorld({ runtime, site }) {
  const gl = useThree((s) => s.gl), [launch] = useState(() => new Launch(runtime, site, gl, graphicsReviewOn() ? launchOf(window.location.search) : null));
  useEffect(() => {
    const undo = [addStage({ name: 'rocket light', order: 420, run: (ctx) => launch.light(ctx) }), addStage({ name: 'rocket', order: 740, run: (ctx) => launch.draw(ctx) })];
    runtime.rocket = launch; if (graphicsReviewOn()) window.__flyRocket = launch;
    return () => { undo.forEach((off) => off()); launch.dispose(); if (runtime.rocket === launch) runtime.rocket = null; };
  }, [launch, runtime]);
  useFrame(({ camera }) => launch.update(camera), -20);
  return <primitive object={launch.body} dispose={null} />;
}
