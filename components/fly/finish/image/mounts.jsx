'use client';
import { useLayoutEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { createImagePipeline } from '@/lib/fly/finish/image/pipeline';
import { markFrameStart } from '@/lib/fly/pace-adapt';

/** Draws the frame. Priority 1: after everything that moves, in the place of the composer. */
function ImageRig({ runtime }) {
  const gl = useThree((s) => s.gl), scene = useThree((s) => s.scene), camera = useThree((s) => s.camera);
  const pipeline = useRef(null);
  useLayoutEffect(() => {
    const p = (pipeline.current = createImagePipeline({ gl, scene, camera, runtime }));
    return () => { p.dispose(); pipeline.current = null; };
  }, [gl, scene, camera, runtime]);
  useFrame(() => markFrameStart(), -100);
  useFrame((state, dt) => pipeline.current?.frame(state.camera, dt), 1);
  return null;
}

export const World = null;
export const Root = ImageRig;
export const Shell = null;
