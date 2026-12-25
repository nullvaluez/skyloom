'use client';
/* eslint-disable react-hooks/immutability -- the flight runtime is the imperative simulation handle, not React state. */
import { useEffect, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { FINISH_AIRCRAFT_CFG } from '@/lib/fly/finish-line';
import { sleighDay } from '@/lib/fly/finish/aircraft/sleigh-flight';
import { addStage, toNative } from '@/lib/fly/finish/image/api';
import { useFlyStore } from '@/stores/fly-store';

/** From 24 to 26 December (window.__flySleigh: on any day), and with its switch on. */
const today = () => FINISH_AIRCRAFT_CFG.sleigh === true && (sleighDay() || !!globalThis.window?.__flySleigh);

/** Its code and its one file are asked for on those days only, and only once somebody flies. */
export function SleighMount({ runtime }) {
  const [day] = useState(today);
  const [show, setShow] = useState(null);
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    if (!day) return undefined;
    let gone = false, made = null;
    const wait = setInterval(() => {
      const { screen, phase } = useFlyStore.getState();
      if (screen !== 'flight' || phase !== 'flying' || runtime.worldLoading) return;
      clearInterval(wait);
      import('@/lib/fly/finish/aircraft/sleigh-show').then(({ SleighShow }) => SleighShow.load(runtime)).then((s) => { made = s; if (gone) s.dispose(); else setShow(s); }, () => {}); // without it the sky is as on any other day
    }, 700);
    return () => { gone = true; clearInterval(wait); made?.dispose(); };
  }, [day, runtime]);
  useEffect(() => {
    if (!show) return undefined;
    runtime.sleigh = show;
    const undo = [toNative(show.sleigh.air), addStage(show.rush.stage)], { scene, camera } = show.rush.quad;
    gl.compileAsync?.(scene, camera).catch(() => {}); // linked long before somebody jumps
    const key = (e) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.key.toLowerCase() !== 'j' || e.target?.closest?.('input, textarea, [contenteditable]')) return;
      if (show.jump()) e.preventDefault();
    };
    const click = (e) => { if (e.button === 0 && show.hit(e.clientX, e.clientY) && show.jump()) { e.preventDefault(); e.stopPropagation(); } };
    window.addEventListener('keydown', key);
    window.addEventListener('click', click, true);
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('click', click, true); undo.forEach((off) => off()); delete runtime.sleigh; };
  }, [show, runtime, gl]);
  useFrame(({ camera }, delta) => show?.frame(delta, camera, gl.domElement.width, gl.domElement.height), -28);
  return show ? <><primitive object={show.sleigh.group} dispose={null} /><primitive object={show.sleigh.air} dispose={null} /></> : null;
}
