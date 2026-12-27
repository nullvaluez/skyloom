'use client';
/* eslint-disable react-hooks/immutability -- meshes and uniforms are written by the frame loop. */
import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { picture, toNative } from '@/lib/fly/finish/image/api';
import { createLandingMarks } from '@/lib/fly/finish/landing/marks';
import { graphicsReviewOn } from '@/lib/fly/satellite-visuals';
import { useFlyStore } from '@/stores/fly-store';

/** The lamps in the runway one lands on. Everything is in lib/fly/finish/landing/marks.js. */
export function Marks({ runtime }) {
  const marks = useMemo(() => createLandingMarks({ runtime }), [runtime]);
  useEffect(() => {
    const off = marks.native.map((mesh) => toNative(mesh)); // drawn once, at the size of the screen, after the picture is rebuilt
    if (graphicsReviewOn()) window.__flyLandingMarks = marks;
    return () => { off.forEach((undo) => undo()); marks.dispose(); };
  }, [marks]);
  useFrame(({ camera, gl }, dt) => {
    marks.update(Math.min(dt, 0.1), camera, gl.domElement.width, gl.domElement.height, picture);
    if (useFlyStore.getState().cameraMode === 'photo') marks.group.visible = false; // a photograph shows the world
  }, -0.8);
  return <primitive object={marks.group} dispose={null} />;
}
