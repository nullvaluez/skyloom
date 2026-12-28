'use client';
/* eslint-disable react-hooks/immutability -- the flight runtime is written by the frame loop. */
// Everything FINISH_FOOT mounts (../slots.jsx). World: inside worldRoot, absolute scene coordinates.
// Only the door is loaded with the game (lib/fly/finish/foot/door.js); whoever goes through it loads the rest.
import { useEffect, useRef, useState } from 'react';
import { createDoor } from '@/lib/fly/finish/foot/door';
import { FINISH_FOOT_CFG, FOOT_GROUND_ON, FOOT_WORLD_ON } from '@/lib/fly/finish-line';

/** What he needs out there, in the order in which he needs it: his own hands and wing, the place he comes down into, the ground at his feet, the glasses. */
const PARTS = [() => import('./Kit').then((m) => m.Kit), FOOT_WORLD_ON && (() => import('./World').then((m) => m.Place)), FOOT_GROUND_ON && (() => import('./Ground').then((m) => m.Ground)), FINISH_FOOT_CFG.glasses === true && (() => import('./Glasses').then((m) => m.Glasses))].filter(Boolean);

export function World({ runtime }) {
  const [Exit, setExit] = useState(null), [parts, setParts] = useState([]), linked = useRef(null);
  useEffect(() => {
    let next = 0; const bring = () => { const i = next++; PARTS[i]?.().then((Part) => setParts((old) => Object.assign([...old], { [i]: Part }))); };
    const door = createDoor({ runtime, opened: () => { while (next < PARTS.length) bring(); } }); // at the press whatever is missing comes at once
    linked.current = (i) => { if (i === next - 1) bring(); }; // while he sits one after another, each when the programs of the one before have linked: all at once hold four cores for half a minute
    if (FINISH_FOOT_CFG.exits === true) runtime.foot.dress = () => { delete runtime.foot.dress; if (!next) bring(); }; // as soon as he could leave: at the first door his hands and boots are there
    if (FINISH_FOOT_CFG.exits === true) runtime.foot.show = () => { import('./Exit').then((m) => setExit(() => m.Exit)); }; // the way out of this very aircraft (foot/exit/), once the rest of it is there
    return () => door.dispose();
  }, [runtime]);
  return <>{Exit && <Exit runtime={runtime} />}{parts.map((Part, i) => Part && <Part key={i} runtime={runtime} linked={() => linked.current?.(i)} />)}</>;
}
export const Root = null;
export const Shell = null;
