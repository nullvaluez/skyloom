'use client';
/* eslint-disable react-hooks/immutability -- the flight runtime is one shared object that the frame loop reads and writes, not React state. */
// Everything FINISH_EFFECTS mounts (../slots.jsx). World: inside worldRoot, absolute scene
// coordinates. Root: at the scene root, coordinates relative to origin.anchor. Shell: DOM.
// Props: World and Root get { runtime, flight, origin, engine, scene, aircraft, aircraftId }, Shell gets { runtime, onExit }.
import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Vector3 } from 'three';
import { useFlyStore } from '@/stores/fly-store';
import { setWingVaporOwner } from '@/lib/fly/aircraft-effects';
import { EARTH_UNIFORMS } from '@/lib/fly/earth-surface-material';
import { graphicsReviewOn } from '@/lib/fly/satellite-visuals';
import { setAirFarLift } from '@/lib/fly/toy-world/world-bend';
import { addStage, toNative } from '@/lib/fly/finish/image/api';
import { aeroOf } from '@/lib/fly/finish/effects/airframe';
import { BEAMS, flashes, playerLamps } from '@/lib/fly/finish/effects/lamps';
import { SceneFx } from '@/lib/fly/finish/effects/scene-fx';

const eye = new Vector3();

/** Flames, vapour, threads, smoke and ice trails. After AIRCRAFT's pose (-30), before anything is drawn. */
export function World({ runtime, flight, origin, aircraftId }) {
  const [fx] = useState(() => new SceneFx(EARTH_UNIFORMS));
  const [own, setOwn] = useState([]); // what is drawn for the player's aircraft
  const made = useRef({ parts: null, epoch: null });
  useEffect(() => setWingVaporOwner(() => true), []); // the old ribbons off the tips stand down
  // The toy world drew far traffic at two and a half times its height. A trail runs from there to right overhead: it is straight only if both ends are where they are.
  useEffect(() => {
    const before = setAirFarLift(0.2);
    return () => setAirFarLift(before);
  }, []);
  useEffect(() => {
    const undo = fx.airborne.map((o) => toNative(o));
    undo.push(addStage({ name: 'effects-volumes', order: 750, run: ({ gl, camera, target }) => { if (fx.player) { gl.setRenderTarget(target); fx.player.before(gl, camera); } } }));
    undo.push(runtime.arrivals?.expect('effects', () => fx.rehearsed, { waitMs: 15000 }) ?? (() => {}));
    if (graphicsReviewOn()) window.__flyEffects = fx;
    // The smoke of a show: on until somebody turns it off, or leaves the flight.
    const smoke = (runtime.smoke = {
      on: false,
      toggle() {
        smoke.on = !smoke.on;
        runtime.prompts?.push({ id: 'smoke', text: smoke.on ? 'Smoke on' : 'Smoke off', priority: 5, ttlMs: 1500 });
      },
    });
    return () => { undo.forEach((off) => off()); fx.dispose(); runtime.aircraftFx = runtime.smoke = null; };
  }, [fx, runtime]);
  // The traffic draws every lamp in one go (TrafficLayer). Ours join them there.
  useEffect(() => {
    const feed = (lights) => {
      const parts = flight.aircraftVisual;
      if (flight.playerRig?.visible && parts?.id === aircraftId && parts.tips) playerLamps(lights, runtime.flightState, parts, aeroOf(aircraftId), flight.presentation?.lights, origin.anchor);
      runtime.wing?.lamps(lights, origin.anchor); // WING
    };
    runtime.playerFeed = feed;
    return () => { if (runtime.playerFeed === feed) delete runtime.playerFeed; };
  }, [runtime, flight, origin, aircraftId]);
  useEffect(() => {
    const undo = own.map((o) => toNative(o));
    return () => undo.forEach((off) => off());
  }, [own]);

  useFrame(({ camera, gl }) => {
    const s = runtime.flightState;
    const rig = flight.playerRig;
    const parts = flight.aircraftVisual;
    if (!s) return;
    const { warpEpoch, screen } = useFlyStore.getState();
    if (screen !== 'flight' && runtime.smoke) runtime.smoke.on = false;
    if (made.current.epoch !== warpEpoch) { made.current.epoch = warpEpoch; fx.clear(); }
    if (rig && parts?.id === aircraftId && made.current.parts !== parts) { made.current.parts = parts; setOwn(fx.board(aircraftId, parts.engines ?? [])); }
    const e = runtime.cinemaEnvironment;
    fx.update({
      s, runtime, matrix: rig?.visible && parts?.id === aircraftId ? rig.matrix : null,
      eye: eye.copy(camera.position).add(origin.anchor), wall: performance.now() / 1000 + (runtime.traffic?.shiftSec || 0),
      gain: e?.exposure ?? 1, night: e?.night ?? 0, px: 0.5 * gl.domElement.height * camera.projectionMatrix.elements[5],
    });
    const { player } = fx;
    if (!player) return;
    const L = player.levels;
    const out = (runtime.aircraftFx ??= { fire: 0, vapor: 0, cone: 0, boomAt: -1, flashes: [] });
    out.fire = player.lit;
    out.vapor = Math.min(1, L.wing / 3.6);
    out.cone = L.belt;
    out.rime = player.rime.level;
    if (L.torn === 0) out.boomAt = s.t;
    if (parts?.tips) flashes(out.flashes, parts, player.aero, flight.presentation?.lights, performance.now() / 1000);
  }, -25);

  return [...fx.grounded, ...fx.airborne, ...own].map((o) => <primitive key={o.uuid} object={o} dispose={null} />);
}
/** The beams of landing lamps: like the lamps they stand relative to the floating origin. */
export function Root() {
  useEffect(() => {
    const undo = [toNative(BEAMS.mesh), addStage(BEAMS.stage)];
    return () => undo.forEach((off) => off());
  }, []);
  return <primitive object={BEAMS.mesh} dispose={null} />;
}
export const Shell = null;
