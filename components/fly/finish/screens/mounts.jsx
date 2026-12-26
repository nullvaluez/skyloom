'use client';
// Everything FINISH_SCREENS mounts (../slots.jsx). World: inside worldRoot, absolute scene
// coordinates. Root: at the scene root, coordinates relative to origin.anchor. Shell: DOM.
// Props: World and Root get { runtime, flight, origin, engine, scene, aircraft, aircraftId }, Shell gets { runtime, onExit }.
import { useEffect, useState } from 'react';
import { useThree } from '@react-three/fiber';
import { CinemaTitle } from '@/components/fly/hud/CinemaTitle';
import { RunSummary } from '@/components/fly/hud/RunSummary';
import { useAdventureStore } from '@/stores/adventure-store';
import { useEncounterStore } from '@/stores/encounter-store';
import { inFlight, useFlyStore } from '@/stores/fly-store';
import { Boot } from './Boot';
import { Chase } from './Chase';
import { Credits } from './Credits';
import { Dossier } from './Dossier';
import { EarthMap } from './EarthMap';
import { FINISH_SCREENS_CFG } from '@/lib/fly/finish-line';
import { FlightCredit, Guide, HudMirror, JourneyMarks, useFlightInput } from './FlightWords';
import { Hall } from './Hall';
import { HallWords } from './HallWords';
import { HudRig } from './HudRig';
import { Journal } from './Journal';
import { Nearby } from './Nearby';
import { keep } from '@/lib/fly/finish/replaced';
import { fetchHall } from '@/lib/fly/finish/screens/hall-load';
import { Pause } from './Pause';
import { Photo } from './Photo';
import { Result } from './Result';
import './ui.css';
import './flight.css';

export const World = null;
const inHall = (s) => FINISH_SCREENS_CFG.hall && !s.airportWatch && !!s.spawn && (s.screen === 'hangar' || s.hangarOpen);
const away = (s) => (s.screen === 'flight' && !s.hangarOpen) || !!s.airportWatch;
/** Once the world has all it needs for two seconds, or has stood for `patience` seconds. Returns how to call it off. */
function whenCalm(runtime, gl, then, patience = Infinity) {
  let calm = 0, stood = 0;
  const timer = setInterval(() => {
    stood = runtime.worldLoading === false ? stood + 0.5 : 0;
    calm = stood && !gl.__flyMainDraw?.preflight.pending && !runtime.arrivals?.missing(null).length ? calm + 1 : 0;
    if (calm >= 4 || stood >= patience) { clearInterval(timer); then(); }
  }, 500);
  return () => clearInterval(timer);
}
/** Behind the title the hall gets ready in the first calm moment, and it stays until one flies: nobody waits at its doors. */
function useHallSoon(runtime) {
  const gone = useFlyStore(away);
  const gl = useThree((s) => s.gl);
  const [soon, setSoon] = useState(false);
  useEffect(() => {
    if (gone) return undefined;
    const off = whenCalm(runtime, gl, () => setSoon(true));
    return () => { off(); setSoon(false); };
  }, [gone, gl, runtime]);
  // The Earth and the medals too, on the title or, for somebody in a hurry, in flight: made when first wanted they stopped the game for seconds.
  useEffect(() => whenCalm(runtime, gl, () => runtime.warmPassage?.(), 20), [gl, runtime]);
  return soon;
}

export function Root({ runtime, origin }) {
  const hall = useFlyStore(inHall);
  const soon = useHallSoon(runtime) && FINISH_SCREENS_CFG.hall;
  const id = useFlyStore((s) => s.hallAircraft ?? s.aircraftId);
  return (
    <>
      <HudRig runtime={runtime} />
      {(hall || soon) && <Hall runtime={runtime} origin={origin} id={id} />}
    </>
  );
}
export function Shell({ runtime, onExit }) {
  const flight = useFlyStore((s) => inFlight(s) && !s.airportWatch && s.cameraMode !== 'photo');
  const watching = useFlyStore((s) => !!s.airportWatch);
  const paused = useFlyStore((s) => s.phase === 'paused' && s.screen === 'flight' && !s.airportWatch);
  const hall = useFlyStore(inHall);
  const credits = useFlyStore((s) => s.creditsOpen && s.screen !== 'title');
  const adventure = useAdventureStore((s) => s.libraryOpen || !!s.summary);
  const title = useFlyStore((s) => s.screen === 'title');
  const photo = useFlyStore((s) => inFlight(s) && !s.airportWatch && s.cameraMode === 'photo');
  const map = useFlyStore((s) => s.atlasOpen && !s.airportWatch && s.screen === 'flight');
  const journal = useFlyStore((s) => s.logbookOpen && !s.airportWatch);
  const dossier = useFlyStore((s) => !!s.inspectHex);
  const nearby = useEncounterStore((s) => s.nearbyOpen) && flight && !dossier && !paused;
  useFlightInput(runtime);
  useEffect(() => {
    if (!title || !FINISH_SCREENS_CFG.hall) return undefined;
    // Its five megabytes come after the world in the picture, not in front of it.
    const since = performance.now(), timer = setInterval(() => {
      if (performance.now() - since < 45000 && (runtime.worldLoading !== false || runtime.arrivals?.missing(null).length)) return;
      clearInterval(timer); fetchHall();
    }, 1000);
    return () => clearInterval(timer);
  }, [title, runtime]);
  // The way to a lounge ends in the room, not with the eye waiting high above it until its floor is found.
  useEffect(() => runtime.arrivals?.expect('lounge', () => !runtime.airportWatch?.active || (runtime.airportWatch.validated === true && runtime.loungeRoom?.shown !== false), { waitMs: 45000 }), [runtime]);
  return (
    <>
      <span hidden data-sk-shell="" />
      {flight && <>
        <HudMirror runtime={runtime} />
        <JourneyMarks runtime={runtime} />
        <Chase runtime={runtime} />
        {FINISH_SCREENS_CFG.run && <Result runtime={runtime} />}
      </>}
      {!watching && <Guide runtime={runtime} />}
      <RunSummary />
      <FlightCredit />
      {paused && !adventure && <Pause runtime={runtime} onExit={onExit} />}
      {hall && <HallWords runtime={runtime} />}
      {/* A name taken out of replaces.js brings its old view back, and only that. */}
      {map && !keep('Atlas') && <EarthMap runtime={runtime} />}
      {photo && !keep('PhotoModeBar') && <Photo runtime={runtime} />}
      {journal && !keep('Logbook') && <Journal runtime={runtime} />}
      {nearby && !keep('EncounterExperience') && <Nearby runtime={runtime} />}
      {dossier && !keep('InspectModal') && <Dossier runtime={runtime} />}
      {credits && <Credits onClose={() => useFlyStore.getState().closeCredits()} />}
      <Boot runtime={runtime}><CinemaTitle runtime={runtime} /></Boot>
    </>
  );
}
