import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFlyStore } from '@/stores/fly-store';
import { PLAYER_AIRCRAFT, playableId, resolveAircraft, saveAircraft } from '@/lib/fly/player-aircraft';
import { aircraftPresentation } from '@/lib/fly/cinematic-earth';
import { isPhoneClass } from '@/lib/fly/device-class';
import { adventureById, checkpointStart } from '@/lib/fly/adventures.mjs';
import { SCENIC_FLIGHTS_ON } from '@/lib/fly/scenic-flags';
import { scenicPlan, scenicRoute } from '@/lib/fly/scenic-flights.mjs';
import { useFlyAtlasStore } from '@/stores/fly-atlas-store';
import { departureCatalog } from '@/lib/fly/scenic-places';
import { useAdventureStore } from '@/stores/adventure-store';
import { contentAccess } from '@/lib/fly/content-access.mjs';
import { stageHangarCockpit } from '@/lib/fly/pilot-seat';
import { runwayFlightOn } from '@/lib/fly/runway-flight';
import { airportEligible, airportById } from '@/lib/fly/operations-airports';
import { operationsProfile } from '@/lib/fly/operations-profiles';
import { AVIATION_MOTION_ON } from '@/lib/fly/launch-pass';
import { readReducedMotion } from '@/lib/fly/immersive';
import { FLIGHT_PLAN, FRONT_DOOR } from '@/lib/fly/fly-constants';
import { defaultDestination, flightPlanOn, saveLastSetup, searchDestinations } from '@/lib/fly/flight-plan';
import { inOrder } from './fleet-order';

const SERVICE_RETRY_MS=250;
/**
 * Everything the hangar knows and does, without a view: the aircraft, the place, staging the world, trips and
 * journeys, what fits which runway, and the launch. Both views stand on it: components/fly/hud/GroundHangar.jsx
 * (phones, Medium, Low) and the hall (components/fly/finish/screens/HallWords.jsx).
 */
export function useHangar({runtime,idle=false}){
  const [drawn, setDrawn] = useState(null);
  const [inspection, setInspect] = useState(false);
  const inspect = inspection && !idle;
  const inspectButton = useRef(null);
  const toggleInspect = () => {
    setInspect(value => !value);
    inspectButton.current?.focus({preventScroll:true});
  };
  const still = AVIATION_MOTION_ON && readReducedMotion();
  const root=useRef(),customizeButton=useRef();
  const [customizing,setCustomizing]=useState(false);
  const closeCustomization=()=>{setCustomizing(false);requestAnimationFrame(()=>customizeButton.current?.focus());};
  const draft=useAdventureStore(s=>s.preflight),adventure=adventureById(draft?.id),active=useAdventureStore(s=>s.progress.active);
  const conditions='live';
  const [restart,setRestart]=useState(false),[launchError,setLaunchError]=useState('');
  const [id,setId]=useState(()=>{if(draft)return draft.aircraftId;const fallback=idle||(flightPlanOn()&&useFlyStore.getState().flightMode==='free')?'fighter':'prop';try{return playableId(localStorage.getItem('fly-aircraft'))??fallback;}catch{return fallback;}});
  const [airport,setAirport]=useState(()=>{try{const saved=localStorage.getItem('fly-departure'),aircraft=localStorage.getItem('fly-aircraft')||'prop';return airportEligible(airportById(saved),aircraft)?saved:aircraft==='prop'||aircraft==='warbird-prop'?'KOSU':'KCMH';}catch{return 'KOSU';}});
  const [ready,setReady]=useState(false),[failed,setFailed]=useState(false),[live,setLive]=useState(false),[retry,setRetry]=useState(0);
  const [exteriorReady,setExteriorReady]=useState(false);
  const exteriorLoaded=useCallback(()=>setExteriorReady(true),[]);
  const runwayPreview = runwayFlightOn();
  const [requestedMode,setStartMode]=useState(()=>runwayPreview||airportById(airport)?.authored===false?'runway':'apron'),[view,setView]=useState('quarter');
  const startMode=airportById(airport)?.authored===false&&requestedMode==='apron'?'runway':requestedMode;
  const [confirmReturn,setConfirmReturn]=useState(()=>!draft&&!!runtime.operations && !['hangar','completed'].includes(runtime.operations.phase));
  useEffect(() => {
    if (!idle && !confirmReturn) return stageHangarCockpit(useFlyStore,id);
  },[id,confirmReturn,idle]);
  useEffect(()=>{if(!idle)useFlyStore.getState().setHangarDismissible(confirmReturn);},[confirmReturn,idle]);
  // R25 B FLIGHT PLAN: the panel adapts to the title's choice. Flag-off (and
  // ops mode) renders today's dispatch panel; free mode is the destination
  // picker. `plan` false ⇒ nothing below changes a byte of today's hangar.
  const flightMode=useFlyStore(s=>s.flightMode);
  const plan=flightPlanOn(),free=plan&&flightMode==='free';
  // Default = where the flight already is (the title spot), so a first flight needs no staging.
  const fallbackDest=useMemo(()=>free&&!idle?defaultDestination(runtime,useFlyStore.getState().spawn):null,[free,runtime,idle]);
  const adventureDest=useMemo(()=>adventure?checkpointStart(adventure,active?.id===adventure.id&&active.aircraftId===id?active.index:0,id):null,[adventure,active,id]);
  const [picked,setDest]=useState(null),place=free?picked??fallbackDest:null;
  const [showTrips,setShowTrips]=useState(false);
  const [choice,setChoice]=useState('free');
  const route=SCENIC_FLIGHTS_ON&&!adventure&&showTrips?scenicRoute(place):null;
  const trips=useMemo(()=>route?route.activities.filter(a=>a.kind!=='photo').map(a=>scenicPlan(route.id,a.id,id)):[],[route,id]);
  const short=trips.find(p=>p.course.id===choice);
  const full=route&&choice==='journey';
  const continued=full&&active?.id===route.id&&active.aircraftId===id;
  const journeyStart=useMemo(()=>full?checkpointStart(route,continued?active.index:0,id):null,[full,continued,active,route,id]);
  const dest=adventureDest||short?.dest||journeyStart||place;
  const browse=()=>{
    selectTrip('free');
    setShowTrips(false);
    requestAnimationFrame(()=>root.current?.querySelector('.ops-free-grid button[aria-pressed="true"]')?.focus({preventScroll:true}));
  };
  const selectTrip=value=>{setChoice(value);setRestart(false);setLaunchError('');};
  useEffect(()=>{if(adventure)runtime.adventures?.previewEnvironment(adventure.id);},[adventure,runtime]);
  const [query,setQuery]=useState(''),[cursor,setCursor]=useState(0),[stage,setStage]=useState({state:'idle',pct:0});
  const results=useMemo(()=>free?searchDestinations(query,6):[],[free,query]);
  // Debounced staging: pre-stream the pick behind the opaque hangar.
  // The hangar can open before FlyScene installs the runtime services (the
  // title is interactive at once; a phone mounts the world seconds later), so
  // staging waits for stageDestination instead of calling it once and giving up.
  useEffect(()=>{if(idle||!free||!dest||confirmReturn)return undefined;let t;const go=()=>{if(typeof runtime.stageDestination!=='function'||runtime.titleCam?.waits){t=setTimeout(go,SERVICE_RETRY_MS);return;}const stage=()=>{if(runtime.stageDestination(dest)===false)setStage({state:'unstaged',pct:0});};
    // In the hall the doors roll shut first, and the world changes behind them.
    const hall=runtime.stage?.mode==='hall'?runtime.titleCam.hall:null,there=runtime.staging?.dest??useFlyStore.getState().spawn?.dest;
    if(!hall||there?.id===dest.id){if(hall)hall.shut=false;stage();return;}
    if(!hall.close()){t=setTimeout(go,50);return;}
    hall.blink(()=>{hall.shut=false;stage();},'place');
  };t=setTimeout(go,FLIGHT_PLAN.stage.debounceMs);return()=>clearTimeout(t);},[idle,free,dest,runtime,confirmReturn]);
  useEffect(()=>{if(idle||!free||!dest)return undefined;const put=next=>setStage(p=>p.state===next.state&&p.pct===next.pct?p:next);const read=()=>{const s=runtime.staging;if(!s||s.key!==dest.id)return setStage(p=>p.state==='unstaged'||p.state==='pending'?p:{state:'pending',pct:0});put(s.ready||(runtime.stage?.mode==='hall'&&runtime.titleCam?.hall?.there)/* the doors stand open: nobody opens anything any more */?{state:'ready',pct:100}:{state:'staging',pct:Math.round((s.progress||0)*100)});};read();const t=setInterval(read,250);return()=>clearInterval(t);},[idle,free,dest,runtime]);
  const visuals=useFlyStore(s=>s.visuals),mapStyle=useFlyStore(s=>s.mapStyle);
  const aircraft=useMemo(()=>{
    const resolved=resolveAircraft(id);
    return {...resolved,entry:aircraftPresentation(resolved,isPhoneClass(),{visuals,mapStyle})};
  },[id,visuals,mapStyle]);
  const profile=operationsProfile(aircraft.id);
  // Ops mode stages the departure airport too — a no-op unless the flight is
  // genuinely far from it (a title spot on another continent; see
  // OPS_STAGE_MIN_KM), so the Columbus-cluster flows never stage-warp.
  const opsStageId=aircraft.id==='glider'?'KOSU':airport;
  useEffect(()=>{if(idle||!plan||free||confirmReturn)return undefined;let t;const go=()=>{if(typeof runtime.stageDestination!=='function'){t=setTimeout(go,SERVICE_RETRY_MS);return;}runtime.stageDestination(opsStageId);};t=setTimeout(go,FLIGHT_PLAN.stage.debounceMs);return()=>clearTimeout(t);},[idle,plan,free,opsStageId,runtime,confirmReturn]);
  const compatible=airportEligible(airportById(airport),aircraft.id);
  const loaded=useCallback(selected=>{if(selected===id){setReady(true);const s=useAdventureStore.getState();if(s.assetWarning)useAdventureStore.setState({assetWarning:false,assetRevision:(s.assetRevision||0)+1});}},[id]),failure=useCallback(()=>setFailed(true),[]);
  useEffect(()=>{const t=setInterval(()=>setLive(!!runtime.beginDeparture),250);return()=>clearInterval(t);},[runtime]);
  const chooseDest=d=>{if(!d)return;selectTrip('free');setShowTrips(SCENIC_FLIGHTS_ON&&!!scenicRoute(d));setDest(d);setQuery('');setCursor(0);setStage({state:'pending',pct:0});};
  const searchKey=e=>{if(e.key==='ArrowDown'){e.preventDefault();setCursor(c=>Math.max(0,Math.min(c+1,results.length-1)));}else if(e.key==='ArrowUp'){e.preventDefault();setCursor(c=>Math.max(c-1,0));}else if(e.key==='Enter'&&results.length>0){e.preventDefault();chooseDest(results[Math.min(cursor,results.length-1)]);}else if(e.key==='Escape'&&query){e.preventDefault();setQuery('');}};
  useEffect(()=>{if(idle)return;const previous=document.activeElement;root.current?.focus();return()=>previous?.focus?.();},[idle]);
  useEffect(()=>{const rail=root.current?.querySelector('.ops-fleet'),selected=rail?.querySelector('[aria-pressed="true"]');if(selected)rail.scrollTo({left:selected.offsetLeft-(rail.clientWidth-selected.offsetWidth)/2,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});},[id,confirmReturn,idle]);
  // Every key stops here (today's hangar), and React stops the NATIVE event at
  // the root, so the window Esc chain never sees an Esc pressed inside the
  // hangar: the pre-flight Esc → title (FRONT_DOOR) is handled here, unless the
  // search box already used it to clear its query.
  const keyboard = e => {
    e.stopPropagation();
    if (e.defaultPrevented) return;
    if (e.key === 'Escape') {
      if (customizing) closeCustomization();
      else if (inspect) toggleInspect();
      else if (route) browse();
      else if (confirmReturn || !toTitle()) return;
      e.preventDefault();
    } else if (!customizing && !confirmReturn && !e.altKey && !e.ctrlKey && !e.metaKey &&
      !e.target.closest('input, select, textarea, .ops-dispatch')) {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        changeAircraft(e.key === 'ArrowLeft' ? -1 : 1);
      } else if (e.key.toLowerCase() === 'i' && !e.repeat) {
        e.preventDefault();
        toggleInspect();
      }
    }
    if (e.key !== 'Tab') return;
    const items = [...e.currentTarget.querySelectorAll('button:not(:disabled),select:not(:disabled),input:not(:disabled),a[href],[tabindex="0"]')]
      .filter(el => el.getClientRects().length && !el.closest('[inert]'));
    const first=items[0], last=items.at(-1);
    if(e.shiftKey && (document.activeElement===first || document.activeElement===root.current)){
      e.preventDefault();
      last?.focus();
    } else if(!e.shiftKey && document.activeElement===last){
      e.preventDefault();
      first?.focus();
    }
  };
  const pick=next=>{if(next===id)return;setReady(false);setFailed(false);setRestart(false);setId(next);if(!airportEligible(airportById(airport),next)&&next!=='glider')setAirport(next==='prop'||next==='warbird-prop'?'KOSU':'KCMH');};
  const changeAircraft = direction => {
    const fleet = inOrder(PLAYER_AIRCRAFT).filter(a => contentAccess(`aircraft:${a.id}`).allowed);
    const index = fleet.findIndex(a => a.id === id);
    const next = fleet[(index + direction + fleet.length) % fleet.length];
    if (!next) return;
    pick(next.id);
    if (document.activeElement?.closest('.ops-fleet')) {
      root.current?.querySelector(`[data-testid="hangar-pick-${next.id}"]`)?.focus({preventScroll:true});
    }
  };
  const remember=()=>{
    if(!SCENIC_FLIGHTS_ON)return;
    const entry=departureCatalog().entry(place);
    if(entry)useFlyAtlasStore.getState().logVisit(entry.key,entry.name,entry.kind);
  };
  const start=()=>{
    const chosen=aircraft.id;if(!ready||!live)return;
    if(adventure){
      const resuming=active?.id===adventure.id&&active.aircraftId===chosen;
      if(active?.id===adventure.id&&!resuming&&!restart){setRestart(true);return;}
      const ok=resuming?runtime.adventures?.resume():runtime.adventures?.start(adventure.id,{aircraftId:chosen,conditions});
      if(!ok)setLaunchError('Flight could not start. Please try again.');return;
    }
    if(short||full){
      if(full&&active&&!continued&&!restart){setRestart(true);return;}
      runtime.audio?.resume?.();
      const ok=short?runtime.adventures?.flyScenic(route.id,short.course.id,chosen)
        :continued?runtime.adventures?.resume():runtime.adventures?.start(route.id,{aircraftId:chosen,conditions});
      if(ok)remember();
      else setLaunchError('Unable to start this flight. Try again or choose free flight.');
      return;
    }
    if(free){if(!dest||!runtime.launchSetup?.({flightMode:'free',aircraftId:chosen,dest,catapult:runtime.stage?.mode==='hall'?runtime.titleCam.hall.leaveSpeed:0}))return;remember();try{localStorage.setItem('fly-departure',airport);}catch{}return;}
    if(chosen==='glider')runtime.launchGlider();else if(!runtime.beginDeparture(chosen,airport,startMode))return;
    saveAircraft(chosen);try{localStorage.setItem('fly-departure',airport);}catch{}
    if(plan)saveLastSetup(chosen==='glider'?{flightMode:'ops',aircraftId:chosen,start:'practice'}:{flightMode:'ops',aircraftId:chosen,airportId:airport,start:startMode});
    useFlyStore.getState().setHangarOpen(false);
  };
  const toTitle=()=>{const s=useFlyStore.getState();if(!FRONT_DOOR.enabled||s.hangarDismissible)return false;s.setScreen('title');if(adventure){useAdventureStore.setState({selectedRouteId:adventure.id,libraryOpen:true});}return true;};
  return {active,adventure,aircraft,airport,browse,changeAircraft,choice,chooseDest,closeCustomization,compatible,confirmReturn,continued,cursor,customizeButton,customizing,dest,drawn,exteriorLoaded,exteriorReady,failed,failure,free,full,id,inspect,inspectButton,inspection,keyboard,launchError,live,loaded,pick,place,plan,profile,query,ready,remember,restart,results,retry,root,route,runwayPreview,searchKey,selectTrip,setAirport,setConfirmReturn,setCursor,setCustomizing,setDrawn,setExteriorReady,setFailed,setQuery,setRestart,setRetry,setShowTrips,setStartMode,setView,short,stage,start,startMode,still,toTitle,toggleInspect,trips,view};
}
