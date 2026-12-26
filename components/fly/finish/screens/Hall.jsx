'use client';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { HeroAircraft } from '@/components/fly/finish/aircraft/HeroAircraft';
import { aircraftFacts, heroSlug } from '@/lib/fly/finish/aircraft/manifest';
import { allocMover, freeMover, picture } from '@/lib/fly/finish/image/api';
import { hallSize } from '@/lib/fly/finish/screens/hall-frame';
import { BLANK } from '@/lib/fly/finish/screens/hall-probe';
import { HallSet } from '@/lib/fly/finish/screens/hall-set';
import { useAdventureStore } from '@/stores/adventure-store';
import { FINISH_EFFECTS_ON } from '@/lib/fly/finish-line';
import { HallFire } from './HallFire';
import { OldExhibit } from './OldExhibit';

/** Both halls of one visit: loaded when an aircraft first needs them, kept until the player leaves. */
function useHalls() {
  const gl = useThree((s) => s.gl);
  const halls = useRef({});
  const mover = useRef(0); // it slides past a camera that stands still
  const [, ready] = useState(0);
  useEffect(() => {
    const all = halls.current;
    return () => { for (const [name, h] of Object.entries(all)) { h.set?.dispose(); h.gone = true; delete all[name]; } freeMover(mover.current); mover.current = 0; };
  }, []);
  return useCallback((name) => {
    const all = halls.current;
    if (!all[name]) {
      const h = all[name] = { set: null };
      mover.current ||= allocMover();
      HallSet.load(gl, name, mover.current).then((set) => { if (h.gone) set.dispose(); else { h.set = set; ready((n) => n + 1); } }, (e) => console.error('hall', e));
    }
    return all[name].set;
  }, [gl]);
}

/**
 * The hall round the parked aircraft, at the launch point, in the world. Mounted by mounts.jsx while the hangar is up, and
 * on a title that has come to rest, where it gets ready unseen. `id` is the aircraft asked for; the one on the floor stays
 * until the next has its model, its paint and all its shaders, then the lights blink and the other one stands there.
 */
export function Hall({ runtime, origin, id }) {
  const hall = useHalls();
  const group = useRef(null);
  const room = useRef(null);
  const hero = useRef(null);
  const [shown, setShown] = useState(null);
  const stands = useRef({}); // aircraft whose model is there, and since when
  const roots = useRef({});
  const set = hall(hallSize(shown ?? id).name);
  const nextSet = hall(hallSize(id).name);
  const paints = useAdventureStore((s) => s.progress.liveries);
  const onReady = useCallback((which) => { stands.current[which] = performance.now(); }, []);
  useEffect(() => { for (const which of Object.keys(stands.current)) if (which !== id && which !== shown) delete stands.current[which]; }, [id, shown]);
  useEffect(() => () => { runtime.titleCam?.hall.show(null); }, [runtime]);

  useFrame(({ camera, gl }, dt) => {
    const { stage } = runtime;
    const stageHall = runtime.titleCam?.hall;
    if (!group.current || !stageHall) return;
    group.current.visible = !!stage?.frame; // gone in the very frame in which the flight begins, before React has taken it down
    // The next aircraft: model, hall and shaders, then the change behind a blink. The camera waits for it on the title (stage-camera.js).
    const since = (id !== shown || !stageHall.filled) && stands.current[id], next = roots.current[id];
    if (since && next && nextSet) {
      nextSet.prepare(next, set?.probe.out?.texture ?? BLANK); // before its shaders are made
      const whole = gl.__flyMainDraw?.whole;
      if (nextSet.bright && (whole ? whole(next) : performance.now() - since > 1600)) stageHall.blink(() => { setShown(id); stageHall.show(id); });
    }
    if (!stage?.frame) { set?.rest(); return; }
    if (!set || !room.current) return;
    room.current.position.z = stage.slide; // at the launch the hall runs back past an aircraft that stands still
    group.current.matrix.copy(stage.frame);
    group.current.matrix.elements[12] -= origin.anchor.x;
    group.current.matrix.elements[14] -= origin.anchor.z;
    group.current.updateMatrixWorld(true);
    const root = shown && roots.current[shown];
    if (root && (set.exhibit?.root !== root || set.exhibit.key !== shown)) set.show(root, shown, aircraftFacts(shown));
    set.update(group.current, room.current, camera, runtime, picture.exposure, Math.min(dt, 0.1));
  }, 0.5);

  return (
    <>
      <group ref={group} name="hall" matrixAutoUpdate={false} visible={false} userData-warmForLaunch>
        {set && <group ref={room} key={set.name}>{set.meshes.map((m) => <primitive key={m.name} object={m} dispose={null} />)}<primitive object={set.probe.sky} dispose={null} /></group>}
        {[...new Set([shown, id])].filter(Boolean).map((which) => (
          <group key={which} ref={(g) => { if (g) roots.current[which] = g; else delete roots.current[which]; }} visible={which === shown} userData-warmForLaunch={which !== shown} position-y={aircraftFacts(which).clearanceM}>
            {heroSlug(which)
              ? <HeroAircraft ref={which === shown ? hero : undefined} id={which} livery={paints[which]} gear={1} lights={0.3} onReady={onReady} />
              : <Suspense fallback={null}><OldExhibit id={which} livery={paints[which]} onReady={onReady} /></Suspense>}
          </group>
        ))}
      </group>
      {shown && FINISH_EFFECTS_ON && <HallFire key={shown} runtime={runtime} id={shown} group={group} hero={hero} />}
    </>
  );
}
