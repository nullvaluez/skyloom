'use client';
/* eslint-disable react-hooks/immutability -- meshes and uniforms are written by the frame loop. */
import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { allocMover, freeMover, picture, setMover, tagMover, toNative } from '@/lib/fly/finish/image/api';
import { createLineMarks } from '@/lib/fly/finish/game/line-marks';
import { useFlyStore } from '@/stores/fly-store';

/** The line, its rings and the ghost, in the world. Everything is in lib/fly/finish/game/line-marks.js. */
export function LineMarks({ runtime }) {
  const marks = useMemo(() => createLineMarks(), []);
  useEffect(() => {
    // Paint in the air: drawn once, at the size of the screen, after the picture is rebuilt.
    const off = marks.native.map((mesh) => toNative(mesh));
    const id = (marks.mover = allocMover());
    if (id) tagMover(marks.ghost, id);
    return () => { off.forEach((undo) => undo()); freeMover(id); marks.dispose(); };
  }, [marks]);
  useFrame(({ camera, gl }) => {
    marks.group.visible = useFlyStore.getState().cameraMode !== 'photo'; // SCREENS: a photograph shows the world
    marks.update(runtime, camera, gl.domElement.height, picture);
    if (marks.mover && marks.ghost.visible) setMover(marks.mover, marks.ghost.matrixWorld);
  }, -29);
  return <primitive object={marks.group} dispose={null} />;
}
