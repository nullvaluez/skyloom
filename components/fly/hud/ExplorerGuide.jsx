'use client';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useFlyStore, inFlight } from '@/stores/fly-store';
import { keptAt } from '@/lib/fly/exploration.mjs';
import { useExplorationStore } from '@/stores/exploration-store';
import { explorerPreferences, subscribeExplorerPreferences, setExplorerPreferences, DEFAULT_PREFERENCES } from '@/lib/fly/explorer-preferences.mjs';
import { airportById } from '@/lib/fly/operations-airports';
import { ADVENTURES, distanceM } from '@/lib/fly/adventures.mjs';
import { useAdventureStore } from '@/stores/adventure-store';
import { anyOverlayOpen } from '@/hooks/use-overlay-back';
import { useIsTouch } from '@/hooks/use-is-touch';
import { FIRST_FLIGHT_ON } from '@/lib/fly/launch-pass';
import { TARGETING } from '@/lib/fly/fly-constants';
import { savedLesson, createFirstFlight, newPilot, startLesson } from '@/lib/fly/first-flight';
import { track } from '@/lib/fly/analytics';
import { useTouchSurface } from '@/hooks/use-touch-actions';
import { imageryUnavailable, worldReadiness, retryWorldContent } from '@/lib/fly/world-readiness';
// PLAY PASS (CALM_HUD): one notice lane (calm-hud.js createNoticeLane) in place
// of the three overlapping lines; flag off renders exactly the lines below.
import { CALM, CALM_CFG, createNoticeLane, publishNotice, sceneryTrouble, wakeHud } from './calm-hud';

const STEPS=[
  ['Welcome to Skyloom','Steer gently with the mouse, arrow keys, or the touch stick. On a laptop, choose Keyboard / trackpad in Settings to keep the cursor free.'],
  ['Take your time','Choose Slow for sightseeing or Cruise to cover ground. Near a runway, use the power slider or + / − instead.'],
  ['Choose a horizon','Open the Atlas with M or the compass. Pick a city, a scenic place, or a nearby airport.'],
  ['Keep a memory','Open Photo with P or the touch actions. Compose your view, then use the shutter to download it.'],
  ['Your travels live here','Open your Travel journal with L or from the pause menu. Guided journeys add discoveries and region stamps.'],
];
const TOUCH_STEPS = [
  ['Steer with your left thumb', 'Drag the stick to turn or climb. Use Recover to level a fighter.'],
  ['Set your speed', 'Tap Slow for sightseeing or Cruise to cover ground. Hold boost for a burst.'],
  ['Explore from the air', 'Open the menu at the top right for the Atlas, photos and nearby aircraft.'],
];
/** Records what the flight visits (places, landings, discoveries) and says what is worth a notice. Every view needs it. */
export function useExplorerLog(runtime){
  const [status,setStatus]=useState(null),[degraded,setDegraded]=useState(false);
  const [readyEpoch,setReadyEpoch]=useState(-1),[notice,setNotice]=useState(null);
  const [outage,setOutage]=useState(false);
  const [lane,setLane]=useState(null);
  useEffect(()=>{
    useExplorationStore.getState().hydrate();
    let lastEvent=runtime.operations?.sequence||0,cell=null,dwell=0,lastAt=performance.now(),lastEpoch=-1,readyTicks=0;
    // CALM: the lane's clock, its warp epoch and the discovery it is saying.
    const notices=CALM?createNoticeLane():null;let laneEpoch=-1,discovery=null;
    const id=setInterval(()=>{
      const now=performance.now(),delta=Math.min(1.5,(now-lastAt)/1000);lastAt=now;
      const s=useFlyStore.getState(),journey=useAdventureStore.getState();
      const ready=runtime.worldLoading!==true&&(!window.__flyBoot||window.__flyBoot.pct>=100);
      readyTicks=ready&&lastEpoch===s.warpEpoch?readyTicks+1:0;lastEpoch=s.warpEpoch;
      setReadyEpoch(readyTicks>=2?s.warpEpoch:-1);
      setNotice(n=>n&&n.until<now?null:n);
      if(s.airportWatch||s.airportBrowserOpen||runtime.escort?.source==='airport'){dwell=0;cell=null;lastEvent=runtime.operations?.sequence||0;return;}
      const live=inFlight(s)&&!anyOverlayOpen(s)&&!journey.libraryOpen&&!journey.summary&&!document.hidden&&ready&&readyTicks>=2;
      const geo=runtime.geo;
      if(!live){dwell=0;return;}
      if(Number.isFinite(geo?.x)&&Number.isFinite(geo?.y)){
        const position={lat:geo.y,lon:geo.x};
        for(const region of ADVENTURES)for(const [index,point] of region.checkpoints.entries()){
          if(distanceM(position,point)<1000){
            const added=useExplorationStore.getState().record('place',{id:`discovery:${region.id}:${index}`,name:point.name,lat:point.lat,lon:point.lon,at:Date.now()});
            if(added&&journey.progress.active?.status!=='flying'){
              setNotice({text:`Discovered ${point.name} · saved in your journal`,until:now+5000});
              if(CALM)discovery={text:`Discovered ${point.name} · saved in your journal`,until:now/1000+(CALM_CFG.notices?.discoverySec??5)};
              if(s.soundOn)runtime.audio?.adventureCue?.('adventure_checkpoint');
            }
          }
        }
        const key=`cell:${Math.round(geo.y*10)},${Math.round(geo.x*10)}`;
        if(cell!==key){cell=key;dwell=0;}dwell+=delta;
        if(dwell>=8){
          const dest=runtime.flightPlanDest;
          const near=dest&&Math.abs(dest.lat-geo.y)<.2&&Math.abs(dest.lon-geo.x)<.2;
          useExplorationStore.getState().record('place',{id:key,name:near?dest.name:`${geo.y.toFixed(2)}°, ${geo.x.toFixed(2)}°`,...keptAt(runtime),at:Date.now()});
        }
      }
      const ops=runtime.operations;
      for(const e of ops?.events||[]){
        if(e.id<=lastEvent)continue;
        lastEvent=e.id;
        if(e.type==='touchdown'){
          const a=airportById(e.airport);
          if(a){
            useExplorationStore.getState().record('landing',{id:`${a.id}:${Date.now()}:${e.id}`,name:a.name,lat:a.a.lat,lon:a.a.lon,at:Date.now(),quality:e.quality});
            useExplorationStore.getState().record('place',{id:`airport:${a.id}`,name:a.name,lat:a.a.lat,lon:a.a.lon,at:Date.now()});
          }
        }
      }
      const lost = s.mapStyle === 'satellite' && imageryUnavailable(runtime.engine);
      if (runtime.terraStats) runtime.terraStats.imageryLost = lost;
      setOutage(lost);
      const data=runtime.dataStatus;
      if(runtime.worldDegraded&&worldReadiness(runtime,Infinity).detailReady)runtime.worldDegraded=false;
      setDegraded(!!runtime.worldDegraded);
      const quiet = data?.traffic?.quiet && !runtime.traffic?.items?.length;
      const traffic = quiet ? 'quiet' : data?.traffic?.state;
      setStatus(quiet ? 'No aircraft reported nearby. Open the Atlas to try another place.'
        : traffic === 'unavailable' ? 'Live traffic is unavailable. You can keep exploring.'
        : traffic === 'delayed' ? 'Traffic positions are delayed.' : null);
      if(notices){
        // Streaming scenery never speaks: only trouble on screen (coarse ground,
        // missing surface layers), held unbroken long enough to matter.
        if(laneEpoch!==s.warpEpoch){laneEpoch=s.warpEpoch;notices.reset();}
        const r=notices.step(now/1000,{trouble:sceneryTrouble(runtime),traffic,discovery});
        if(r.retry)retryWorldContent(runtime);
        setLane(prev=>{const n=r.notice;if(prev?.kind===n?.kind&&prev?.text===n?.text)return prev;if(n)wakeHud();return n;});
      }
    },1000);
    return()=>clearInterval(id);
  },[runtime]);
  return {status,degraded,readyEpoch,notice,outage,lane};
}

export function ExplorerGuide({runtime}){
  const touch = useIsTouch();
  const surface = useTouchSurface();
  const steps = touch ? TOUCH_STEPS : STEPS;
  const [step,setStep]=useState(0);
  const [firstRun, setFirstRun] = useState(() => FIRST_FLIGHT_ON && (!!savedLesson() || newPilot(explorerPreferences())));
  useEffect(() => {
    if (!FIRST_FLIGHT_ON) return;
    const replay = () => setFirstRun(true);
    window.addEventListener('skyloom:show-tips', replay);
    return () => window.removeEventListener('skyloom:show-tips', replay);
  }, []);
  const prefs=useSyncExternalStore(subscribeExplorerPreferences,explorerPreferences,()=>DEFAULT_PREFERENCES);
  const flying=useFlyStore(s=>inFlight(s)&&!anyOverlayOpen(s));
  const photo=useFlyStore(s=>s.cameraMode==='photo');
  const observing=useFlyStore(s=>!!s.airportWatch||s.airportBrowserOpen);
  const guidedJourney=useAdventureStore(s=>s.libraryOpen||!!s.summary||!!s.scenic||s.progress.active?.status==='flying');
  const {status,degraded,readyEpoch,notice,outage,lane}=useExplorerLog(runtime);
  const epoch=useFlyStore(s=>s.warpEpoch);
  // CALM: the lane's notice is drawn by the HUD dock (CalmHud), under exactly
  // the conditions this guide would have drawn it.
  const showTips = prefs.tutorial === 'new' && (!FIRST_FLIGHT_ON || firstRun) && !guidedJourney;
  useEffect(() => {
    if (!showTips) return;
    // Keep the Nearby list available without spending an invitation or
    // playing its chime under the lesson.
    return startLesson(runtime);
  }, [runtime, showTips]);
  const showOutage = outage && !observing && flying && !photo && readyEpoch === epoch;
  const laneShown=CALM&&!observing&&flying&&!photo&&readyEpoch===epoch
    ? showOutage ? imageryNotice : !showTips&&!guidedJourney ? lane : null
    : null;
  useEffect(()=>{if(CALM)publishNotice(laneShown);},[laneShown]);
  useEffect(()=>()=>{if(CALM)publishNotice(null);},[]);
  const visible = !observing && flying && !photo && !surface && readyEpoch === epoch;
  if (showOutage && !CALM) return <p className="explorer-data-status" role="status">
    {imageryNotice.text} <button className="pointer-events-auto min-h-11 underline" onClick={()=>retryWorldContent(runtime)}>Retry imagery</button>
  </p>;
  if (FIRST_FLIGHT_ON && showTips) {
    return <FlightLesson runtime={runtime} touch={touch} visible={visible && !showOutage && !runtime.operations?.profile} />;
  }
  if(!visible)return null;
  if(runtime.operations?.profile && (touch || runtime.operations.runway))return null;
  const current = Math.min(step, steps.length - 1);
  const last = current === steps.length - 1;
  return <>
    {showTips&&<aside className="explorer-guide" aria-label="First-flight tips" data-testid="explorer-guide" data-calm={CALM?'1':undefined}>
      <p className="text-xs text-cyan-100/70">First flight · {current+1} of {steps.length}</p><strong>{steps[current][0]}</strong><p>{steps[current][1]}</p>
      <div><button onClick={()=>{setStep(0);setExplorerPreferences({tutorial:'skipped'});}}>Skip tips</button><button onClick={()=>{if(last){setStep(0);setExplorerPreferences({tutorial:'done'});}else setStep(current+1);}}>{last?'Enjoy the flight':'Next'}</button></div>
    </aside>}
    {!showTips&&!guidedJourney&&!CALM&&(degraded?<p className="explorer-data-status" role="status">Some scenery is still loading. <button className="pointer-events-auto min-h-11 underline" onClick={()=>retryWorldContent(runtime)}>Retry scenery</button></p>:notice?<p className="explorer-data-status" role="status">{notice.text}</p>:status&&<p className="explorer-data-status" role="status">{status}</p>)}
  </>;
}

const imageryNotice = { kind: 'scenery', text: 'Satellite imagery unavailable.' };

const prompts = {
  bank: ['Bank past 20°', 'Hold ← or → to tilt the wings.', 'Move the stick left or right.'],
  climb: ['Climb 150 m', 'Hold ↓ to raise the nose.', 'Move the stick up to raise the nose.'],
  lock: ['Find a nearby aircraft', 'Point the nose at the nearest aircraft to log a sighting.', 'Steer towards the nearest aircraft to log a sighting.'],
  atlas: ['Explore another place', 'Press M, pick a place and fly there.', 'Open the Atlas, pick a place and fly there.'],
};

/** The first-flight lesson: { step, title, instruction, skip }. */
export function useFlightLesson(runtime, touch, visible) {
  const [lesson] = useState(createFirstFlight);
  const [started] = useState(() => performance.now());
  const [step, setStep] = useState(lesson.step);
  const [upsideDown, setUpsideDown] = useState(false);
  const [progress, setProgress] = useState(0);
  const [target, setTarget] = useState('');
  useEffect(() => {
    const id = setInterval(() => {
      const s = useFlyStore.getState(), f = runtime.flight;
      if (!f) return;
      const active = visible && !document.hidden && !runtime.worldLoading && !runtime.arrival.veil &&
        !s.atlasOpen && !f.operations?.grounded && f.operations?.phase !== 'crashed';
      let nearest = null, eligibleLock = false;
      if (lesson.step === 'lock' && active && runtime.trafficStatus?.state === 'live') {
        for (const t of runtime.traffic?.items ?? []) {
          if (t.stale || !t.meta || !(t.distM <= TARGETING.acquireRangeM)) continue;
          if (t.hex === runtime.targeting?.lockedHex) eligibleLock = true;
          if (!nearest || t.distM < nearest.distM) nearest = t;
        }
        setTarget(nearest?.meta?.flight?.trim() || nearest?.hex?.toUpperCase() || '');
      }
      const now = performance.now();
      const done = lesson.sample({
        active, now, bank: f.bank, altitude: f.pos.y, epoch: s.warpEpoch, crash: s.crashEpoch,
        eligibleLock, nearest: nearest?.hex, lock: runtime.targeting?.lockedHex, atlasOpen: s.atlasOpen,
      });
      setUpsideDown(Math.cos(f.bank) < -.3 && !!f.dynamics);
      setProgress(Math.floor(lesson.progress * (lesson.step === 'climb' ? 3.28084 : 1)));
      if (done) track('first_flight_step', { step: done, ms: now - started });
      if (lesson.step === 'done') setExplorerPreferences({tutorial:'done'});
      else setStep(lesson.step);
    }, 120);
    return () => clearInterval(id);
  }, [lesson, runtime, started, visible]);

  const prompt = prompts[step];
  const inverted = step === 'climb' && explorerPreferences().invertPitch;
  const title = step === 'bank' ? 'Bank ' + progress + '° / 20°'
    : step === 'climb' ? 'Climb ' + progress + ' / 492 ft'
    : step === 'lock' && target ? 'Line up with ' + target : prompt[0];
  let instruction = prompt[touch ? 2 : 1];
  if (inverted) instruction = touch ? 'Move the stick down to raise the nose.' : 'Hold ↑ to raise the nose.';
  if (step === 'climb' && progress >= 390) instruction = 'Ease off and level the nose.';
  if (step === 'climb' && upsideDown) instruction = touch ? 'Tap Recover to level the wings.' : 'Press X to recover upright.';
  const skip = () => {
    if (lesson.skip()) track('first_flight_step', {step: 'skip'});
    setExplorerPreferences({ tutorial: 'skipped' });
  };
  return { step, title, instruction, skip };
}

function FlightLesson({ runtime, touch, visible }) {
  const { step, title, instruction, skip } = useFlightLesson(runtime, touch, visible);
  if (!visible) return null;
  return (
    <aside className="explorer-guide" aria-label="First-flight tips" data-testid="explorer-guide"
      data-step={step} data-calm={CALM ? '1' : undefined}>
      <section aria-live="polite">
        <strong>{title}</strong>
        <p>{instruction}</p>
      </section>
      <div><button onClick={skip}>Skip tips</button></div>
    </aside>
  );
}
