'use client';
import { useEffect, useRef } from 'react';
import { coursePath, face } from '@/lib/fly/finish/screens/medal';

/**
 * Keeps a place on the screen for a medal, which lib/fly/finish/screens/medal.js turns there in the metal of the canvas
 * below. run: { courseId, name, gates, time } it was won with, line: a way that is in no catalogue (face() in medal.js); fly: it is struck now, `after` seconds from the mount.
 */
export function Medal({ runtime, medal, run, fly = false, after = 0, phase = 0, size, className, onBlow }) {
  const at = useRef(null);
  useEffect(() => {
    let item = null;
    let gone = false;
    const from = performance.now() + after * 1000;
    const place = () => {
      const b = at.current?.getBoundingClientRect();
      const out = at.current?.closest('[data-out]')?.dataset.out; // its words are leaving
      return b?.width ? { x: b.left + b.width / 2, y: b.top + b.height / 2, r: b.width / 2, lean: at.current.lean, alpha: out ? Math.max(0, 1 - (performance.now() - out) / 250) : 1 } : null;
    };
    Promise.resolve(run.line ? face(...run.line) : coursePath(run.courseId)).then((path) => {
      if (!gone) item = runtime.medals?.add({ place, die: { path, gates: run.gates, time: run.time, name: run.name, size }, medal, fly, phase, from, onBlow });
    });
    return () => { gone = true; if (item) runtime.medals?.remove(item); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one medal a mount
  }, [runtime]);
  return <i ref={at} className={className} aria-hidden="true" />;
}
