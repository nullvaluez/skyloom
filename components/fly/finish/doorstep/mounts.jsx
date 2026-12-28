'use client';
// Everything FINISH_DOORSTEP mounts (../slots.jsx). World: inside worldRoot, absolute scene coordinates.
import { useState } from 'react';
import { useFrame } from '@react-three/fiber';

/** Nobody sees a house from two metres who sits in an aircraft: the rest is loaded when somebody gets out. */
export function World({ runtime }) {
  const [Near, setNear] = useState(null), [asked, setAsked] = useState(false);
  useFrame(() => { if (!asked && runtime.foot?.on) { setAsked(true); import('./Near').then((m) => setNear(() => m.Near), () => setAsked(false)); } });
  return Near ? <Near runtime={runtime} /> : null;
}
export const Root = null;
export const Shell = null;
