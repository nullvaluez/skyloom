'use client';
import { useEffect, useLayoutEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { installPaceScene, paceRoom } from '@/lib/fly/finish/pace/install';
import { cadenceState } from '@/lib/fly/frame-api';
import { FINISH_PACE_CFG } from '@/lib/fly/finish-line';
import { lookFrom } from '@/lib/fly/finish/pace/lines';
import { packBudget } from '@/lib/fly/finish/texture-pack';
import { behindCurtain } from '@/lib/fly/one-reveal-state';
import { useFlyStore } from '@/stores/fly-store';

const linked = (state) => !state?.required || state.twin === 'ready' || ['ready', 'failed', 'unsupported', 'disposed'].includes(state.status);

/** PACE draws nothing. It gives the renderer its index of the scene, and the curtain the parts of the picture that nobody else answers for. */
function PaceRig({ runtime }) {
  const gl = useThree((s) => s.gl), scene = useThree((s) => s.scene);
  useLayoutEffect(() => installPaceScene(gl, scene), [gl, scene]);
  useEffect(() => {
    const { arrivals } = runtime, main = () => gl.__flyMainDraw;
    const offs = [
      arrivals.expect('ground', () => linked(runtime.criticalTerrain) && runtime.engine?.groundWhole !== false, { must: true }),
      arrivals.expect('sky', () => linked(runtime.cloudWarm) && linked(runtime.physSky?.programWarm), { must: true }),
      arrivals.expect('aircraft', () => { const rig = runtime.flight?.playerRig; return !!runtime.airportWatch?.active || (!!rig && !main()?.holds(rig)); }, { must: true }),
      // Everything in the scene whose program still links is kept out of the picture (composer-preflight.js).
      arrivals.expect('programs', () => { const s = main()?.preflight; return !s?.required || s.status === 'failed' || (s.heldSeen === 0 && !s.initialPending && !s.postPending); }, { waitMs: 25000 }),
    ];
    return () => offs.forEach((off) => off());
  }, [gl, runtime]);
  // Whoever has to wait for the graphics process waits least before the frame's first call.
  useFrame(() => { const covered = behindCurtain(); paceRoom?.begin(1000 / (cadenceState().targetFps || 60), covered); gl.__flyLinks?.startFrame(covered); }, -1000);
  useFrame(() => { gl.__flyLinks?.endFrame(); paceRoom?.end(); }, 1001);
  // Nobody sees a long frame behind the curtain, so what has been decoded goes to the card at once.
  useFrame(() => { const f = runtime.flight; if (f) lookFrom(f.latDeg, f.lonDeg, f.heading, f.agl); packBudget.ms = behindCurtain() ? 12 : 2; if (FINISH_PACE_CFG.jump !== false) runtime.arrivals?.after(useFlyStore.getState().warpEpoch); });
  return null;
}

export const World = null;
export const Root = PaceRig;
export const Shell = null;
