'use client';
/* eslint-disable react-hooks/immutability -- the flight runtime is one shared object that the frame loop reads and writes, not React state. */
import { useEffect, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { addStage, toNative } from '@/lib/fly/finish/image/api';
import { eveOf } from '@/lib/fly/finish/newyear/night-of-the-year';
import { NewYear } from '@/lib/fly/finish/newyear/show';
import { graphicsReviewOn } from '@/lib/fly/satellite-visuals';

/** Fireworks over the land: after the aircraft and the camera stand (-25), before anything is drawn. */
export default function NewYearWorld({ runtime }) {
  const [night] = useState(() => new NewYear(runtime, eveOf(window.location.search)));
  useEffect(() => {
    const undo = night.meshes.map((m) => toNative(m));
    undo.push(addStage({ name: 'newyear scene', order: 320, run: (ctx) => night.keep(ctx) }), addStage({ name: 'newyear light', order: 410, run: (ctx) => night.light(ctx) }), addStage({ name: 'newyear clouds', order: 705, run: (ctx) => night.sky(ctx) }));
    runtime.newyear = night; if (graphicsReviewOn()) window.__flyNewYear = night; // runtime.newyear.on: shells fly, and other shows wait (encounters/service.js)
    return () => { undo.forEach((off) => off()); night.dispose(); if (runtime.newyear === night) runtime.newyear = null; };
  }, [night, runtime]);
  useFrame(({ camera, gl }) => night.update(camera, gl.domElement.height), -20);
  return night.meshes.map((m) => <primitive key={m.uuid} object={m} dispose={null} />);
}
