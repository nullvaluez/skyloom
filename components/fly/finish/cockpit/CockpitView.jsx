'use client';
import { lazy, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CockpitPassOwner, publishCockpitPreparation } from '@/lib/fly/cockpit-warm';
import { cockpitWantedFor } from '@/lib/fly/pilot-seat';
import { Matrix4 } from 'three';
import { loadFont } from '@/lib/fly/finish/cockpit/assets';
import { Hud } from '@/lib/fly/finish/cockpit/hud';
import { cabinView, Interior } from '@/lib/fly/finish/cockpit/interior';
import { openShade } from '@/lib/fly/finish/cockpit/light';
import { createReadings, readAircraft } from '@/lib/fly/finish/cockpit/readings';
import { cockpitFrame } from '@/lib/fly/finish/cockpit/scene-pass';
import { MODELLED } from '@/lib/fly/finish/cockpit/seats';
import { FINISH_IMAGE_ON } from '@/lib/fly/finish-line';
import { addStage } from '@/lib/fly/finish/image/api';
import { editableTarget, reservedKeyEvent } from '@/lib/fly/keyboard-target';
import { anyOverlayOpen } from '@/hooks/use-overlay-back';
import { useFlyStore } from '@/stores/fly-store';

const PilotInterior = lazy(() => import('../../PilotInterior').then((m) => ({ default: m.PilotInterior })));

/** Symbols go on the finished canvas, in the frame that drew it: a stage of IMAGE's, or a callback behind the composer from before the pass. */
function useSymbols(draw) {
  const gl = useThree((s) => s.gl);
  const latest = useRef(draw);
  useEffect(() => { latest.current = draw; });
  useEffect(() => (FINISH_IMAGE_ON ? addStage({ name: 'cockpit symbols', order: 1000, run: ({ depth }) => latest.current(depth) }) : undefined), []);
  useFrame(() => { if (!FINISH_IMAGE_ON) latest.current(gl.__flyMainDraw?.owner?.depthTexture ?? null); }, 48);
}

/** Loads an interior once the seat is wanted, keeps it warm, and draws it while its pilot looks out. */
export function CockpitView({ aircraftId, runtime, pilot }) {
  const gl = useThree((s) => s.gl);
  const wanted = useFlyStore((s) => cockpitWantedFor(s, aircraftId));
  const [visited, setVisited] = useState(wanted);
  if (wanted && !visited) setVisited(true);
  const mine = !!pilot;
  // The own cockpit follows its aircraft while the world still streams, so that the seat is there when the world is.
  useEffect(() => {
    if (!mine || visited) return undefined;
    let waits = 0;
    const timer = setInterval(() => { if (!document.hidden && (runtime.flight?.playerRig || ++waits > 16)) setVisited(true); }, 500);
    return () => clearInterval(timer);
  }, [mine, visited, runtime]);
  const [interior, setInterior] = useState(null);
  const owner = useMemo(() => new CockpitPassOwner(), []);
  useEffect(() => owner.attach(pilot), [owner, pilot]);
  useEffect(() => {
    if (!visited) return undefined;
    const abort = new AbortController();
    const prep = { aircraftId, status: 'compiling', started: performance.now(), laps: {} };
    const unpublish = publishCockpitPreparation(runtime, prep);
    let live = null;
    const load = () => Interior.load(gl, MODELLED[aircraftId], abort.signal, prep.laps).then((it) => {
      if (!it) return;
      live = it;
      prep.status = 'ready';
      prep.readyAt = performance.now();
      setInterior(it);
      owner.setReady(true);
    }).catch((error) => {
      if (abort.signal.aborted) return;
      prep.status = 'failed';
      console.error('cockpit', error);
    });
    // three rebuilds buffers and programs by itself after a lost context; the seat waits until the picture is back.
    const lost = () => owner.setReady(false);
    const restored = () => { live?.canopy?.comb(gl); owner.setReady(!!live); };
    gl.domElement.addEventListener('webglcontextlost', lost);
    gl.domElement.addEventListener('webglcontextrestored', restored);
    load();
    return () => {
      abort.abort();
      gl.domElement.removeEventListener('webglcontextlost', lost);
      gl.domElement.removeEventListener('webglcontextrestored', restored);
      unpublish();
      owner.setReady(false);
      if (cockpitFrame.current === live) cockpitFrame.current = null;
      setInterior(null);
      live?.dispose();
    };
  }, [visited, aircraftId, gl, owner, runtime]);

  // FOOT: whoever stands up in it and climbs out sees it too (foot/exit/stage.js).
  useEffect(() => {
    if (!mine || !interior) return undefined;
    const c = (runtime.cockpit ??= {}); c.interior = interior;
    return () => { if (c.interior === interior) c.interior = null; };
  }, [mine, interior, runtime]);

  // 5: the helmets of the newest aircraft look through them.
  const through = mine ? interior?.through : null;
  useEffect(() => {
    if (!through) return undefined;
    const onKey = (e) => {
      const s = useFlyStore.getState();
      if (e.key === '5' && !e.repeat && !reservedKeyEvent(e) && !editableTarget(e.target) && runtime.cockpit?.active && s.phase === 'flying' && !anyOverlayOpen(s)) through.toggle(runtime.audio);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [through, runtime]);

  const size = useThree((s) => s.size);
  useFrame((_, dt) => {
    if (!interior || !pilot || !runtime.seat?.active || !runtime.sky) { interior?.rise(); return; }
    interior.update(gl, runtime, runtime.seat, size.width / size.height, performance.now(), Math.min(dt, 0.1));
    cockpitFrame.current = interior;
  }, -49.6);
  useSymbols((depth) => {
    if (!interior || cockpitFrame.current !== interior || !runtime.cockpit?.active) return;
    interior.overlay(gl, runtime, depth);
  });
  // The canopy goes over the rebuilt picture, before bloom and tone, so its glints bloom and its drops stay sharp.
  useEffect(() => (interior && FINISH_IMAGE_ON ? addStage({ name: 'cockpit canopy', order: 850, run: (ctx) => { if (cockpitFrame.current === interior) interior.glass(ctx.gl, ctx.target); } }) : undefined), [interior]);
  return null;
}

/** Where symbols may stand in an aircraft without a modelled interior: the C-17's glass. Cabin directions. */
const OPEN_HUD = {
  c17: [[-0.21, -0.15, -1], [0.21, -0.15, -1], [0.21, 0.13, -1], [-0.21, 0.13, -1]],
};
/** The interior from before the pass inside the new picture, with the new HUD where the aircraft has one. */
export function EarlierView(props) {
  const { aircraftId, runtime, pilot } = props;
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const [hud, setHud] = useState(null);
  useEffect(() => {
    if (!OPEN_HUD[aircraftId]) return undefined;
    let live = null;
    let gone = false;
    loadFont().then((field) => {
      if (gone) { field.dispose(); return; }
      live = { field, glass: new Hud(field, OPEN_HUD[aircraftId]), readings: createReadings(), view: new Matrix4() };
      setHud(live);
    }).catch((error) => console.error('cockpit font', error));
    return () => { gone = true; setHud(null); live?.glass.dispose(); live?.field.dispose(); };
  }, [aircraftId]);
  useSymbols((depth) => {
    if (!hud || !pilot || !runtime.cockpit?.active || !runtime.sky) return;
    const { seat } = runtime;
    readAircraft(hud.readings, runtime, seat.body, performance.now());
    cabinView(hud.view, seat, size.width / size.height, gl.capabilities.reversedDepthBuffer);
    hud.glass.show(gl, runtime, hud.readings, hud.view, depth, openShade(runtime.sky, 1).night);
  });
  return <PilotInterior {...props} inPicture />;
}
