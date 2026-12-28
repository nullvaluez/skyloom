'use client';
/* eslint-disable react-hooks/immutability -- runtime.foot is the scene's imperative bus. */
// The way out of each aircraft as one sees it (lib/fly/finish/foot/exit/stage.js). Mounted by mounts.jsx once the way out is loaded; what a type needs comes when one could leave it.
import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { createStage } from '@/lib/fly/finish/foot/exit/stage';
import { rowOf } from '@/lib/fly/finish/foot/exit/table';

export function Exit({ runtime }) {
  const gl = useThree((s) => s.gl), stage = useRef(null), asks = useRef(0);
  useEffect(() => { const s = (stage.current = createStage({ gl, runtime })), { foot } = runtime; if (foot) foot.stage = s; return () => { stage.current = null; if (foot?.stage === s) delete foot.stage; s.dispose(); }; }, [gl, runtime]);
  // After the eye (-50), the seat (-49.7) and one's own body (-49.5), which has taken the door of the cockpit by then; before anything is drawn.
  useFrame(({ camera }, dt) => {
    const s = stage.current, { foot, flight } = runtime; if (!s || !foot) return;
    if (!foot.on && (asks.current -= dt) <= 0) { asks.current = 1; if (foot.may?.().ok || rowOf(flight.cfg.aircraftId).seat) { s.prepare(flight.cfg.aircraftId); foot.dress?.(); } }
    s.update(camera, Math.min(dt, 0.1)); s.enter();
  }, -49.4);
  return null;
}
