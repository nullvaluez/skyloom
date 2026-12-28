'use client';
/* eslint-disable react-hooks/immutability -- three.js objects and the flight runtime are written by the frame loop. */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { MathUtils } from 'three';
import { mercatorScale } from '@/lib/fly/coords';
import { FINISH_NUMBERS_CFG } from '@/lib/fly/finish-line';
import { createAnswers } from '@/lib/fly/finish/numbers/answers';
import { createLines } from '@/lib/fly/finish/numbers/lines';
import { createShow } from '@/lib/fly/finish/numbers/show';

/** Numbers on the roofs, names on the streets, figures at the doors (lib/fly/finish/numbers/): on the rows, the heights and the tiles of HomesLayer, after it in every picture. */
export function Signs({ runtime, flight }) {
  const gl = useThree((s) => s.gl), group = useRef(null), own = useMemo(() => ({ lines: null, ground: null, show: createShow() }), []);
  useEffect(() => {
    const none = new Map(), heightAt = (x, z) => runtime.engine?.getElevationAt(MathUtils.RAD2DEG * (x / 6378137), MathUtils.RAD2DEG * Math.atan(Math.sinh(-z / 6378137))) ?? null, parent = group.current;
    runtime.numbers = createAnswers({ tiles: () => runtime.homes?.tiles ?? none, at: () => [flight.pos.x, flight.pos.z], k: () => mercatorScale(flight.latDeg ?? 0), land: heightAt });
    return () => { delete runtime.numbers; if (own.lines) { parent?.remove(...own.lines.meshes); own.lines.dispose(); } own.lines = own.ground = null; };
  }, [flight, own, runtime]);

  useFrame(({ camera }, dt) => {
    const { homes, groundMaps: ground, foot } = runtime, anchor = runtime.origin?.anchor; if (!homes?.engine || !ground || !anchor || !group.current) return;
    if (own.ground !== ground || own.homes !== homes) { // as the homes: made when the heights change hands
      if (own.lines) { group.current.remove(...own.lines.meshes); own.lines.dispose(); }
      Object.assign(own, { ground, homes, lines: createLines(homes.uniforms) }); group.current.add(...own.lines.meshes);
    }
    if (!ground.ready) return;
    const k = mercatorScale(flight.latDeg ?? 0), on = !!foot?.on, high = camera.position.y - (flight.groundElev ?? 0), look = -camera.matrixWorld.elements[9];
    const show = own.show.step(dt, { mode: on ? foot.mode : 'seat', agl: on || runtime.address?.view ? high : flight.agl ?? high, speed: runtime.address?.view ? 0 : flight.speed, down: -look, roof: on && foot.surface === 'roof', film: foot?.canopy?.film }, flight.pos.x, flight.pos.z);
    group.current.position.set(anchor.x, 0, anchor.z);
    own.lines.update({ dt, camera, engine: homes.engine, anchor, k, show, cfg: FINISH_NUMBERS_CFG, out: on, mark: on ? foot.target : null, lamp: foot?.lamp ?? null, night: homes.uniforms.uHomeNight.value.x, snow: runtime.season?.snow ?? 0, tall: gl.domElement.height });
  }, -0.81);
  return <group ref={group} />;
}
