'use client';
/* eslint-disable react-hooks/immutability -- the flight runtime is written by the frame loop. */
import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { cinemaEnvironment } from '@/lib/fly/cinema-frame';
import { mercatorScale } from '@/lib/fly/coords';
import { askRoofs } from '@/lib/fly/finish/numbers/laser/ask';
import { inPicture } from '@/lib/fly/finish/numbers/laser/sight';
import { createAsker, wish } from '@/lib/fly/finish/numbers/laser/when';

/** The true roofs (lib/fly/finish/numbers/laser/): asks the laser for the houses somebody comes near, and has a house changed only while it is not in the picture. After HomesLayer in every picture. */
export function Roofs({ runtime, flight }) {
  const gl = useThree((s) => s.gl), own = useMemo(() => ({ asker: null, clock: 0, last: null }), []);
  useEffect(() => { own.asker = createAsker({ ask: askRoofs, told: (key) => runtime.homes?.engine?.told(key), land: (key) => runtime.homes?.engine?.tiles.get(key)?.told?.land }); runtime.roofs = own.asker.stats; return () => { own.asker = null; delete runtime.roofs; }; }, [own, runtime]);
  useFrame(({ camera }, dt) => {
    const engine = runtime.homes?.engine, anchor = runtime.origin?.anchor; if (!engine || !anchor || !own.asker) return;
    const k = mercatorScale(flight.latDeg ?? 0), { x, z } = flight.pos;
    if ((own.clock += dt) > 0.25) { // where to four times a second
      const t = own.clock, last = own.last, v = last && Math.hypot(x - last[0], z - last[1]) < 400 * k * t ? [(x - last[0]) / t, (z - last[1]) / t] : [0, 0]; own.clock = 0; own.last = [x, z];
      if (!runtime.worldLoading) own.asker.step(wish({ foot: runtime.foot, x, z, vx: v[0], vz: v[1], agl: flight.agl ?? flight.pos.y - (flight.groundElev ?? 0), speed: flight.speed, down: camera.matrixWorld.elements[9] }), k);
    }
    if (engine.waits) engine.swap(gl, inPicture(camera, anchor, flight.groundElev ?? 0, k, cinemaEnvironment.keyDir));
  }, -0.8);
  return null;
}
