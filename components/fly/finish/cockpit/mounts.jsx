'use client';
// Everything FINISH_COCKPIT mounts (../slots.jsx). World: inside worldRoot, absolute scene
// coordinates. Root: at the scene root, coordinates relative to origin.anchor. Shell: DOM.
// Props: World and Root get { runtime, flight, origin, engine, scene, aircraft, aircraftId }, Shell gets { runtime, onExit }.
import { useFrame, useThree } from '@react-three/fiber';
import { hasPilotSeat } from '@/lib/fly/pilot-seat';
import { fillSeat, MODELLED } from '@/lib/fly/finish/cockpit/seats';
import { cockpitFrame, DEPTH_MIN } from '@/lib/fly/finish/cockpit/scene-pass';
import { useFlyStore } from '@/stores/fly-store';
import { CockpitView, EarlierView } from './CockpitView';

export const World = null;
export function Root({ runtime, aircraftId }) {
  const camera = useThree((s) => s.camera);
  const draft = useFlyStore((s) => (s.screen === 'hangar' ? s.hangarCockpitId : null));
  // After the camera (-50), the flight state (-49.9) and the sky (-49.8), before anything draws.
  useFrame(() => {
    fillSeat(runtime, camera);
    const c = (runtime.cockpit ??= { active: false, ready: false, depthMin: DEPTH_MIN, glassRect: null, shows: null });
    c.active = runtime.seat.active;
    c.ready = !!runtime.pilot?.ready;
    c.glass = cockpitFrame.current?.canopy?.state ?? null; // water, ice and mist on the canopy, for sound and review
    if (!c.active) { cockpitFrame.current = null; c.glassRect = c.shows = null; c.open = false; }
  }, -49.7);
  const wanted = [hasPilotSeat({ aircraftId }) && aircraftId, draft !== aircraftId && draft].filter(Boolean);
  return wanted.map((id) => {
    const View = MODELLED[id] ? CockpitView : EarlierView;
    return <View key={id} aircraftId={id} runtime={runtime} pilot={id === aircraftId ? runtime.pilot : null} />;
  });
}
export const Shell = null;
