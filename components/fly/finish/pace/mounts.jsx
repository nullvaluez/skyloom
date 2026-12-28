'use client';
import { useEffect, useLayoutEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { after, installPaceScene, landing, paceRoom } from '@/lib/fly/finish/pace/install';
import { turns, whereIs } from '@/lib/fly/finish/pace/turns';
import { beat } from '@/lib/fly/finish/pace/beat';
import { cadenceState } from '@/lib/fly/frame-api';
import { FINISH_PACE_CFG } from '@/lib/fly/finish-line';
import { lookFrom } from '@/lib/fly/finish/pace/lines';
import { packBudget } from '@/lib/fly/finish/texture-pack';
import { setFlyPatch } from '@/lib/fly/vendor/three-tile';
import { behindCurtain } from '@/lib/fly/one-reveal-state';
import { graphicsReviewOn } from '@/lib/fly/satellite-visuals';
import { useFlyStore } from '@/stores/fly-store';

const linked = (state) => !state?.required || state.twin === 'ready' || ['ready', 'failed', 'unsupported', 'disposed'].includes(state.status);

/** PACE draws nothing. It gives the renderer its index of the scene, and the curtain the parts of the picture that nobody else answers for. */
function PaceRig({ runtime }) {
  const gl = useThree((s) => s.gl), scene = useThree((s) => s.scene);
  useLayoutEffect(() => installPaceScene(gl, scene), [gl, scene]);
  useLayoutEffect(() => { setFlyPatch({ landing: landing.turn }); return () => { setFlyPatch({ landing: null }); landing.dispose(); }; }, []);
  useEffect(() => {
    const { arrivals } = runtime, main = () => gl.__flyMainDraw;
    const offs = [
      arrivals.expect('ground', () => linked(runtime.criticalTerrain) && runtime.engine?.groundWhole !== false, { must: true }),
      arrivals.expect('sky', () => linked(runtime.cloudWarm) && linked(runtime.physSky?.programWarm), { must: true }),
      arrivals.expect('aircraft', () => { const rig = runtime.flight?.playerRig; return !!runtime.airportWatch?.active || (!!rig && !main()?.holds(rig)); }, { must: true }),
      // Everything in the scene whose program still links is kept out of the picture (composer-preflight.js).
      arrivals.expect('programs', () => { const s = main()?.preflight; return !s?.required || s.status === 'failed' || (s.heldSeen === 0 && !s.initialPending && !s.postPending && !gl.__flyPace?.left); }, { waitMs: 25000 }),
    ];
    return () => offs.forEach((off) => off());
  }, [gl, runtime]);
  // Whoever has to wait for the graphics process waits least before the frame's first call.
  useFrame(() => {
    const covered = behindCurtain(), settled = beat.holds, ms = settled ? beat.ms : 1000 / (cadenceState().targetFps || 60);
    turns.begin(covered, useFlyStore.getState().warpEpoch, whereIs(runtime.foot)); paceRoom?.begin(ms, covered); after?.begin(settled ? beat.from : document.timeline?.currentTime ?? performance.now(), ms, covered, runtime.origin?.anchor, settled); gl.__flyLinks?.startFrame(covered);
    if (covered || !after || after.inside) landing.frame(covered);
  }, -1000);
  useFrame(() => { gl.__flyLinks?.endFrame(); paceRoom?.end(); after?.end(); }, 1001);
  // First after a picture a family of tiles lands; last, the programs of what has come into the scene are asked for, so that the next picture finds them asked.
  useEffect(() => {
    if (!after) return undefined;
    after.first = () => { if (!after.inside) landing.frame(false); };
    after.last = () => { if (!after.inside) gl.__flyMainDraw?.ahead?.(); };
    return () => { after.first = after.last = null; };
  }, [gl]);
  // On a page under review: what is still kept out of the picture ten seconds after the curtain? A program that never links leaves no trace but a thing that is not there. scripts/finish/slot.cjs puts the line into every log.
  useEffect(() => {
    if (!graphicsReviewOn()) return undefined;
    let up = 0;
    const timer = setInterval(() => {
      if (behindCurtain()) { up = 0; return; }
      if (up < 0 || ++up < 10) return;
      up = -1; const missing = [...(gl.__flyPace?.stillOut() ?? []), ...(gl.__flyMainDraw?.waits() ?? [])];
      console.info(missing.length ? `held: STILL OUT ten seconds after the curtain: ${missing.join(', ')}` : 'held: nothing is out ten seconds after the curtain');
    }, 1000);
    return () => clearInterval(timer);
  }, [gl]);
  // Nobody sees a long frame behind the curtain, so what has been decoded goes to the card at once.
  useFrame(() => { const f = runtime.flight; if (f) lookFrom(f.latDeg, f.lonDeg, f.heading, f.agl); packBudget.ms = behindCurtain() ? 12 : 2; if (FINISH_PACE_CFG.jump !== false) runtime.arrivals?.after(useFlyStore.getState().warpEpoch); });
  return null;
}

export const World = null;
export const Root = PaceRig;
export const Shell = null;
