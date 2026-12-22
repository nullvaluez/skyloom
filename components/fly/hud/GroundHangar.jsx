'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Star, X, ArrowUpRight, PlaneTakeoff, PlaneLanding, Navigation, MapPin, Check, Camera, Maximize2, Minimize2, Paintbrush, LoaderCircle, ChevronLeft, ChevronRight, Search, Globe2, History, Mountain, MountainSnow, Building2, Waves, Sun, TreePine, Plane } from 'lucide-react';
import { CARD_THEME } from './inspect/inspect-tokens';
import { useGLTF } from '@react-three/drei';
import { useFlyStore } from '@/stores/fly-store';
import { useDeviceLayout } from '@/hooks/use-device-layout';
import { PLAYER_AIRCRAFT,resolveAircraft,saveAircraft } from '@/lib/fly/player-aircraft';
import { aircraftPresentation } from '@/lib/fly/cinematic-earth';
import { isPhoneClass } from '@/lib/fly/device-class';
import { FLEET_PRESENTATION } from '@/lib/fly/fleet-aircraft.mjs';
import { adventureById, checkpointStart } from '@/lib/fly/adventures.mjs';
import { adventureMinutes, aircraftAdvice } from '@/lib/fly/adventure-activities.mjs';
import { RouteTrace, DestinationImage } from './AdventureExperience';
import { SCENIC_FLIGHTS_ON } from '@/lib/fly/scenic-flags';
import { scenicBest, scenicPlan, scenicRoute, scenicTime } from '@/lib/fly/scenic-flights.mjs';
import './scenic-flights.css';
import { useFlyAtlasStore } from '@/stores/fly-atlas-store';
import { departureCatalog } from '@/lib/fly/scenic-places';
import { useAdventureStore } from '@/stores/adventure-store';
import { contentAccess } from '@/lib/fly/content-access.mjs';
import { stageHangarCockpit } from '@/lib/fly/pilot-seat';
import { runwayFlightOn } from '@/lib/fly/runway-flight';
import { airportEligible,airportById,airportFrame } from '@/lib/fly/operations-airports';
// The departure list: one row per airport, the selected catalog runway shown once.
import { airportChoices } from '@/lib/fly/ops-labels.mjs';
import { operationsProfile } from '@/lib/fly/operations-profiles';
import { HangarScene } from './HangarScene';
import { AVIATION_MOTION_ON } from '@/lib/fly/launch-pass';
import { readReducedMotion } from '@/lib/fly/immersive';
import { isMobileGraphicsClass } from '@/lib/fly/device-class';
import { stillFor } from '@/lib/fly/stills-manifest.mjs';
import { AircraftCustomization } from './AircraftCustomization';
import { FLIGHT_PLAN, FRONT_DOOR } from '@/lib/fly/fly-constants';
import { FEATURED_DESTINATIONS, defaultDestination, flightPlanOn, saveLastSetup, searchDestinations } from '@/lib/fly/flight-plan';
import './operations.css';
import './mobile-flight.css';
import { AirportPicker } from './AirportPicker';
import { AircraftArt } from '@/components/title/Boarding';
import './apron.css';
const SERVICE_RETRY_MS=250;
export function GroundHangar({runtime}){
  // The store starts in hangar until FlyMode resolves the opening screen.
  // Wait for that pre-mount decision before creating a separate preview canvas.
  const open=useFlyStore(s=>s.hangarOpen&&!!s.spawn);
  const draft=useAdventureStore(s=>s.preflight);
  const title = useFlyStore(s => s.screen === 'title' && !!s.spawn);
  const [warm, setWarm] = useState(false);
  useEffect(() => {
    if (!AVIATION_MOTION_ON || !title || isMobileGraphicsClass()) return;
    const timer = setInterval(() => {
      if (!document.hidden && window.__flyBoot?.pct === 100) {
        clearInterval(timer);
        setWarm(true);
      }
    }, 800);
    return () => clearInterval(timer);
  }, [title]);
  const idle = !open && title && warm && !draft;
  return open || idle ? <HangarBody key={draft?.id||'standard'} runtime={runtime} idle={idle}/> : null;
}
function HangarBody({runtime,idle}){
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
  const [id,setId]=useState(()=>{if(draft)return draft.aircraftId;const fallback=idle||(flightPlanOn()&&useFlyStore.getState().flightMode==='free')?'fighter':'prop';try{const saved=localStorage.getItem('fly-aircraft');return PLAYER_AIRCRAFT.some(a=>a.id===saved)?saved:fallback;}catch{return fallback;}});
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
  useEffect(()=>{if(idle||!free||!dest||confirmReturn)return undefined;let t;const go=()=>{if(typeof runtime.stageDestination!=='function'){t=setTimeout(go,SERVICE_RETRY_MS);return;}if(runtime.stageDestination(dest)===false)setStage({state:'unstaged',pct:0});};t=setTimeout(go,FLIGHT_PLAN.stage.debounceMs);return()=>clearTimeout(t);},[idle,free,dest,runtime,confirmReturn]);
  useEffect(()=>{if(idle||!free||!dest)return undefined;const put=next=>setStage(p=>p.state===next.state&&p.pct===next.pct?p:next);const read=()=>{const s=runtime.staging;if(!s||s.key!==dest.id)return setStage(p=>p.state==='unstaged'||p.state==='pending'?p:{state:'pending',pct:0});put(s.ready?{state:'ready',pct:100}:{state:'staging',pct:Math.round((s.progress||0)*100)});};read();const t=setInterval(read,250);return()=>clearInterval(t);},[idle,free,dest,runtime]);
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
    const fleet = PLAYER_AIRCRAFT.filter(a => contentAccess(`aircraft:${a.id}`).allowed);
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
    if(free){if(!dest||!runtime.launchSetup?.({flightMode:'free',aircraftId:chosen,dest}))return;remember();try{localStorage.setItem('fly-departure',airport);}catch{}return;}
    if(chosen==='glider')runtime.launchGlider();else if(!runtime.beginDeparture(chosen,airport,startMode))return;
    saveAircraft(chosen);try{localStorage.setItem('fly-departure',airport);}catch{}
    if(plan)saveLastSetup(chosen==='glider'?{flightMode:'ops',aircraftId:chosen,start:'practice'}:{flightMode:'ops',aircraftId:chosen,airportId:airport,start:startMode});
    useFlyStore.getState().setHangarOpen(false);
  };
  const toTitle=()=>{const s=useFlyStore.getState();if(!FRONT_DOOR.enabled||s.hangarDismissible)return false;s.setScreen('title');if(adventure){useAdventureStore.setState({selectedRouteId:adventure.id,libraryOpen:true});}return true;};
  if(confirmReturn)return <div ref={root} tabIndex={-1} onKeyDown={keyboard} onPointerDown={e=>e.stopPropagation()} data-overlay="hangar" className="ops-hangar ops-confirm" role="dialog" aria-modal="true" aria-label="Return to hangar">
    <div><h1>Return to the hangar?</h1><p>This ends your current flight. Choose another aircraft or departure airport in the hangar.</p>
      <button onClick={()=>{runtime.adventures?.leaveScenic();runtime.operations.returnToHangar();setConfirmReturn(false);}}>End flight and open hangar</button>
      <button onClick={()=>useFlyStore.getState().setHangarOpen(false)}>Continue flight</button></div>
  </div>;
  const categories={fighter:'Interceptor',military:'Tactical jet','warbird-jet':'Classic jet','warbird-prop':'Warbird',prop:'Light aircraft',glider:'Glider',bizjet:'Business jet',airliner:'Airliner',cargo:'Heavy transport','flying-wing':'Stealth wing',f35:'Stealth fighter',c17:'Strategic airlift',concorde:'Supersonic airliner'};
  const modes=[['apron','Apron',Navigation],['runway','Runway',PlaneTakeoff],['approach','Approach',PlaneLanding]].filter(([mode])=>mode!=='apron'||airportById(airport)?.authored!==false);
  const modeHelp={apron:'The full flight. Taxi out from your parking stand.',runway:'Lined up and ready. You handle the takeoff.',approach:'Find your landing. Begin on a stable final approach.'};
  const theme={'--ops-ice':CARD_THEME.ice,'--ops-muted':CARD_THEME.iceDim,'--ops-edge':CARD_THEME.edgeSoft};
  if (AVIATION_MOTION_ON) {
    const place = runtime.staging?.dest?.id ?? useFlyStore.getState().spawn?.destId;
    const cover = stillFor(place, Math.asin(runtime.sun?.sinEl ?? 0) * 180 / Math.PI);
    if (cover) theme['--bay-photo'] = 'url(' + cover.src[1280] + ')';
  }
  return <section ref={root} tabIndex={-1} onKeyDown={keyboard} onPointerDown={e=>e.stopPropagation()} aria-hidden={idle || undefined} inert={idle} data-overlay={idle ? undefined : 'hangar'} data-inspect={inspect} className={'ops-hangar apron'+(adventure?' journey-hangar':'')} style={theme} role="dialog" aria-modal="true" aria-labelledby="hangar-title" data-testid={idle ? undefined : 'hangar'} data-bay={AVIATION_MOTION_ON ? idle ? 'idle' : drawn === id ? 'presented' : 'preparing' : undefined} data-still={still || undefined} data-exterior-ready={exteriorReady} data-customizing={customizing}>
    <div className="ops-bay" key={retry}><HangarScene inspect={inspect} idle={idle} onDrawn={setDrawn} aircraft={aircraft} airport={airportById(airport)||airportById('KOSU')} view={view} onReady={loaded} onError={failure} onExteriorReady={exteriorLoaded}/></div>
    {!idle && <>
    <div className="ops-hangar-shade"/>
    <header className="ops-heading">
      {plan && FRONT_DOOR.enabled && <button type="button" className="ops-hangar-back" data-testid="hangar-back" onClick={toTitle}>
        <ChevronLeft size={19} aria-hidden="true"/>{adventure?'Journeys':'Main menu'}
      </button>}
      <div className="apron-heading">
        <h1 id="hangar-title">Hangar</h1>
        {plan && <span data-testid="hangar-mode" data-mode={free?'free':'ops'}>{adventure?'Journey':free?'Free Flight':'Takeoff & Landing'}</span>}
      </div>
      <div className="apron-tools">
        <button ref={customizeButton} type="button" aria-label="Customize aircraft" data-testid="hangar-customize"
          aria-expanded={customizing} onClick={()=>setCustomizing(v=>!v)}>
          <Paintbrush size={17} aria-hidden="true"/><span>Customize</span>
        </button>
        <button ref={inspectButton} type="button" data-testid="hangar-inspect" aria-pressed={inspect}
          aria-label={inspect?'Exit inspection':'Inspect aircraft'} title="Inspect aircraft (I)" disabled={customizing} onClick={toggleInspect}>
          {inspect?<Minimize2 size={18}/>:<Maximize2 size={18}/>}<span>{inspect?'Exit inspection':'Inspect'}</span>
        </button>
      </div>
    </header>
    <div className="ops-aircraft-title" aria-live="polite">
      <h2>{aircraft.entry.name}</h2>
      <span className="ops-aircraft-class">{categories[id]}</span>
      <p>{aircraft.entry.blurb}</p>
    </div>
    <div className="apron-instruments">
      {profile && <dl className="apron-stats">
        <div><dt>Length</dt><dd>{aircraft.entry.targetLenM}<span>m</span></dd></div>
        <div><dt>Rotation</dt><dd>{Math.round(profile.rotate*1.94384)}<span>kt</span></dd></div>
        <div><dt>Approach</dt><dd>{Math.round(profile.approach*1.94384)}<span>kt</span></dd></div>
      </dl>}
      <div className="ops-views" role="group" aria-label="Camera view">
        <Camera size={18} aria-hidden="true"/>
        {[['quarter','Overview'],['front','Front'],['side','Side'],['rear','Rear'],['canopy','Detail'],['field','Airfield']].map(([key,label])=>
          <button key={key} type="button" data-testid={'hangar-view-'+key} aria-pressed={view===key} onClick={()=>setView(key)}>{label}</button>)}
      </div>
    </div>
    {customizing&&<AircraftCustomization key={id} id={id} name={aircraft.entry.name} onClose={closeCustomization}/>}
    {!failed && (!ready || (AVIATION_MOTION_ON && drawn!==id)) &&
      <div className="apron-loading" role="status">
        <AircraftArt id={id}/>
        <span><LoaderCircle size={17} aria-hidden="true"/>Preparing {aircraft.entry.name}</span>
      </div>}
    {adventure?<div className="ops-dispatch journey-dispatch"><div className="ops-dispatch-scroll"><p className="journey-meta">Adventure · {adventure.place}</p><h2>{adventure.name}</h2><RouteTrace route={adventure}/><p>{aircraftAdvice(id,adventure.aircraftId)}</p><p className="journey-duration">About {adventureMinutes(adventure,id)} minutes <span>+ optional activities</span></p><p className="journey-meta" data-testid="journey-live-conditions">Real time and live weather at your destination.</p><p className="journey-meta">Three optional activities. All aircraft are free to fly.</p></div><div className="ops-dispatch-action">{restart&&<p role="alert">Changing aircraft restarts this journey. Earned rewards stay yours.</p>}<button data-testid="hangar-fly" className="ops-primary" disabled={!ready||!live} onClick={start}>{!ready?'Loading aircraft…':!live?'Preparing flight…':restart?'Restart with '+aircraft.entry.name:active?.id===adventure.id?'Continue adventure':'Fly '+adventure.place}<ArrowUpRight size={18}/></button>{restart&&<button onClick={()=>{pick(active.aircraftId);setRestart(false);}}>Keep current setup</button>}<p className="ops-help">{stage.state==='ready'?'World ready':stage.state==='staging'?'Preparing scenery · '+stage.pct+'%':'Airborne start. Your journey awaits.'}</p>{launchError&&<p role="alert">{launchError}</p>}{failed&&<p role="alert">Aircraft preview could not load. <button onClick={()=>{useGLTF.clear(aircraft.entry.url);setFailed(false);setRetry(v=>v+1);}}>Retry</button></p>}</div></div>:free&&route?<TripDispatch key={route.id} {...{route,trips,choice,selectTrip,short,continued,active,restart,launchError,aircraft,dest,stage,ready,live,start,browse,failed}} retryPreview={()=>{useGLTF.clear(aircraft.entry.url);setFailed(false);setRetry(v=>v+1);}}/>:free?<FreeDispatch aircraftId={id} dest={dest} query={query} setQuery={v=>{setQuery(v);setCursor(0);}} results={results} cursor={cursor} onSearchKey={searchKey} choose={chooseDest} stage={stage} ready={ready} live={live} failed={failed} retryPreview={()=>{useGLTF.clear(aircraft.entry.url);setFailed(false);setRetry(v=>v+1);}} start={start}/>:<div className={'ops-dispatch'+(runwayPreview?' runway-dispatch':'')}>
      <div className="ops-dispatch-scroll">
        <div className="ops-dispatch-heading"><PlaneTakeoff size={20}/><h3>{runwayPreview?'Choose your runway':'Make it your flight'}</h3></div>
        <AirportPicker value={airport} aircraftId={id} runtime={runtime} onChange={value=>{setAirport(value);setStartMode(runwayPreview?startMode==='approach'?'approach':'runway':airportById(value)?.authored===false?'runway':'apron');setExteriorReady(false);}} />
        <label htmlFor="departure-airport">{runwayPreview?'Airport':'Departure runway'}</label>
        <div className="ops-airport-select"><MapPin size={16}/><select id="departure-airport" value={airport} onChange={e=>{setAirport(e.target.value);setExteriorReady(false);}} disabled={!profile}>
          {airportById(airport)?.authored===false&&<option value={airport}>{airportById(airport).name}</option>}
          {airportChoices(aircraft.id,{ineligible:true,exclude:airportById(airport)?.authored===false?airport:null}).map(a=><option key={a.id} value={a.id} disabled={!airportEligible(a,aircraft.id)}>{a.id} · {a.name}{!airportEligible(a,aircraft.id)?' — unavailable':''}</option>)}
        </select></div>
        {runwayPreview&&profile&&airportById(airport)&&<RunwayBrief airport={airportById(airport)} start={startMode} profile={profile}/>}
        {profile?<><fieldset className="ops-start-options"><legend>Choose your starting point</legend>{modes.filter(([key])=>key!=='apron'||airportById(airport)?.authored!==false).map(([key,label,Icon])=><label key={key} className={startMode===key?'selected':''}><input type="radio" name="departure-mode" value={key} checked={startMode===key} onChange={()=>setStartMode(key)}/><Icon size={20}/><strong>{label}</strong>{startMode===key&&<Check className="ops-mode-check" size={12}/>}</label>)}</fieldset><p className="ops-mode-description">{modeHelp[startMode]}</p></>:<p className="ops-mode-description">A quiet start above Ohio State University. Find a thermal and explore.</p>}
      </div>
      <div className="ops-dispatch-action">
        <button data-testid="hangar-fly" className="ops-primary" disabled={!ready||!live||(!compatible&&!!profile)} onClick={start}><span>{!ready?'Loading aircraft…':!live?'Preparing flight…':!profile?'Start glider practice':({apron:'Start on apron',runway:'Start on runway',approach:'Practice landing'})[startMode]}</span><ArrowUpRight size={20}/></button>
        <p className="ops-help">{profile?(startMode==='apron'?'Parking brake set. The next move is yours.':'Assisted starting position. Manual flight.'): 'Airborne glider practice'}</p>
        {failed&&<p role="alert">Aircraft preview could not load. <button onClick={()=>{useGLTF.clear(aircraft.entry.url);setFailed(false);setRetry(v=>v+1);}}>Retry</button></p>}
      </div>
    </div>}
    <div className="apron-fleet">
      <button className="apron-step" type="button" aria-label="Previous aircraft" onClick={()=>changeAircraft(-1)}><ChevronLeft/></button>
      <nav className="ops-fleet" aria-label="Choose aircraft">
        {PLAYER_AIRCRAFT.map(a=><button type="button" key={a.id} disabled={!contentAccess(`aircraft:${a.id}`).allowed}
          onClick={()=>pick(a.id)} aria-pressed={id===a.id} data-testid={`hangar-pick-${a.id}`} title={a.name+' · '+categories[a.id]}>
          <AircraftArt id={a.id}/><span>{a.name}</span>
        </button>)}
      </nav>
      <button className="apron-step" type="button" aria-label="Next aircraft" onClick={()=>changeAircraft(1)}><ChevronRight/></button>
    </div>
    <p className="ops-orbit-hint">Drag to orbit <span/> Scroll or pinch to zoom</p>
    <a className="ops-hangar-credit" href="https://www.esri.com/" target="_blank" rel="noreferrer">Airport imagery © Esri, Maxar, Earthstar Geographics</a>
    </>}
  </section>;
}
const DEST_GLYPH={canyon:Mountain,peak:MountainSnow,valley:TreePine,fjord:Waves,coast:Waves,city:Building2,desert:Sun,field:Plane};
const KIND_LABEL={city:'City',airport:'Airport',landmark:'Landmark',military:'Military field',hotspot:'Spotting hotspot',featured:'Featured'};
const STAGE_TEXT={idle:'Choose a destination',pending:'Preparing the world…',staging:'Streaming the world',ready:'World ready — cleared for departure',unstaged:'The world streams in on arrival'};
/** R25 B: the Free Flight dispatch panel (destination search + featured grid). */
function RunwayBrief({airport:a,start,profile}) {
  const {length}=airportFrame(a);
  const speed=Math.round((start==='approach'?profile.approach:profile.rotate)*1.94384);
  return <div className="rwy-brief" aria-label="Runway details">
    <div><strong>{a.runway}</strong>
      <svg viewBox="0 0 190 18" aria-hidden="true">
        <rect x="0" y="2" width="190" height="14" rx="2" fill="currentColor" opacity=".16"/>
        <path d="M2 2H188 M2 16H188 M14 9H176" fill="none" opacity=".85" stroke="currentColor" strokeDasharray="6 4"/>
        {[0,1].map(end=><g key={end} transform={end?'translate(190 0) scale(-1 1)':undefined}>
          <g transform={'translate('+Math.round(190*((end?a.thresholdB:a.thresholdA)||0)/length)+' 0)'}>
            <path stroke="currentColor" strokeWidth="7" strokeDasharray="1 1" d="M7 4V14"/>
            <path stroke="currentColor" strokeWidth="2" d="M21 5H28 M21 13H28"/>
          </g>
        </g>)}
      </svg><strong>{a.reciprocal}</strong></div>
    <div><span>{Math.round(length).toLocaleString('en-US')} × {Math.round(a.width)} m</span><span>{start==='approach'?'Final':'Rotate'} · {speed} kt</span></div>
  </div>;
}

function SavePlace({dest}){
  const entry=departureCatalog().entry(dest);
  const saved=useFlyAtlasStore(s=>!!entry&&s.favorites.includes(entry.key));
  if(!entry)return null;
  const label=(saved?'Remove from favorites':'Add to favorites')+' · '+dest.name;
  return <button className="scenic-star" type="button" aria-label={label} title={label} aria-pressed={saved}
    onClick={()=>useFlyAtlasStore.getState().toggleFavorite(entry.key)}>
    <Star size={19} fill={saved?'currentColor':'none'} aria-hidden="true"/>
  </button>;
}

function ScenicPlaces({aircraftId,dest,query,setQuery,results,cursor,onSearchKey,choose,stage,ready,live,failed,retryPreview,start}){
  const [tab,setTab]=useState('Explore');
  const places=departureCatalog();
  const quickest=useMemo(()=>{
    const times=new Map();
    for(const dest of FEATURED_DESTINATIONS){
      const route=scenicRoute(dest);
      if(!route)continue;
      const durations=route.activities.filter(a=>a.kind!=='photo')
        .map(a=>scenicPlan(route.id,a.id,aircraftId)?.seconds).filter(Number.isFinite);
      if(durations.length)times.set(dest.id,scenicTime(Math.min(...durations)));
    }
    return times;
  },[aircraftId]);
  const favorites=useFlyAtlasStore(s=>s.favorites);
  const recents=useFlyAtlasStore(s=>s.recents);
  const visible=useMemo(()=>{
    if(tab==='Explore')return FEATURED_DESTINATIONS.toSorted((a,b)=>Number(!!scenicRoute(b))-Number(!!scenicRoute(a)));
    const keys=tab==='Favorites'?favorites:recents.map(r=>r.key);
    return keys.map(places.destination).filter(Boolean);
  },[tab,places,favorites,recents]);
  const searching=!!query.trim();
  const search=useRef(null);
  const scroller=useRef(null);
  useEffect(()=>{
    const strip=scroller.current;
    if(!strip)return;
    const selected=strip.querySelector(searching?'[aria-selected="true"]':'[aria-pressed="true"]');
    if (!selected) {
      strip.scrollTo({top:0,left:0});
      return;
    }
    // Move only this list. scrollIntoView can also pan the full-screen
    // hangar while the entrance light sweep extends past its boundary.
    const reveal=()=>{
      const bounds=strip.getBoundingClientRect(), r=selected.getBoundingClientRect();
      if(strip.scrollWidth>strip.clientWidth){
        strip.scrollLeft+=r.left-bounds.left+(r.width-bounds.width)/2;
      }
      if(r.top<bounds.top)strip.scrollTop+=r.top-bounds.top;
      else if(r.bottom>bounds.bottom)strip.scrollTop+=r.bottom-bounds.bottom;
    };
    reveal();
    const resize=new ResizeObserver(reveal);
    resize.observe(strip);
    return ()=>resize.disconnect();
  },[tab,searching,cursor,dest?.id]);
  const status=stage.state==='staging'?'Loading '+stage.pct+'%':stage.state==='ready'?'Ready':STAGE_TEXT[stage.state];
  const cover = stillFor(dest?.id, 12);
  return <div className="ops-dispatch ops-free scenic-browser" data-searching={searching}>
    {dest && <div className="scenic-selection" data-testid="hangar-dest-selected" data-dest={dest.id}
      style={cover ? {'--arrival-view':'url('+cover.src[640]+')'} : undefined}>
      <div><strong>{dest.name}</strong><span><MapPin size={13} aria-hidden="true"/>{dest.region || KIND_LABEL[dest.kind]}</span></div>
      <SavePlace dest={dest}/>
    </div>}
    <div className="apron-search">
    <div className="ops-free-search">
      <Search size={16} aria-hidden="true"/>
      <input ref={search} type="search" name="destination" role="combobox" aria-autocomplete="list"
        aria-label="Search cities, airports and landmarks" data-testid="hangar-dest-search" autoComplete="off"
        placeholder="Find a place" value={query} onChange={e=>setQuery(e.target.value)}
        onKeyDown={onSearchKey} aria-expanded={searching} aria-controls={searching?'free-flight-results':undefined}
        aria-activedescendant={searching&&results[cursor]?'flight-result-'+cursor:undefined}/>
      {searching&&<button type="button" aria-label="Clear search" onClick={()=>{setQuery('');search.current?.focus();}}><X size={16}/></button>}
    </div>
    {!searching&&<div className="scenic-filters" role="group" aria-label="Places">
      {[['Explore',Globe2],['Favorites',Star],['Recent',History]].map(([name,Icon])=><button key={name} type="button"
        aria-label={name} title={name} aria-pressed={tab===name} onClick={()=>setTab(name)}>
        <Icon size={17} aria-hidden="true"/><span>{name}</span>
      </button>)}
    </div>}
    </div>
    <div className="ops-dispatch-scroll" ref={scroller}>
      {searching?<><ul id="free-flight-results" className="ops-free-results" role="listbox" aria-label="Search results">
        {results.map((d,n)=><li key={d.id} role="presentation"><button id={'flight-result-'+n} type="button" role="option"
          aria-selected={n===cursor} data-testid={'hangar-dest-result-'+n} onClick={()=>choose(d)}>
          <strong>{d.name}</strong><span>{d.region||KIND_LABEL[d.kind]}</span>
        </button></li>)}
      </ul>{!results.length&&<p role="status" className="scenic-empty">No match. Try a city or airport code.</p>}</>
      :<div className="ops-free-grid scenic-places" role="group" aria-label={tab+' destinations'}>
        {visible.map(d=>{
          const route=scenicRoute(d);
          const Icon=DEST_GLYPH[d.glyph]??Globe2;
          return <button type="button" key={d.id} data-testid={'hangar-dest-'+d.id}
            className={route?'scenic-stop':'scenic-point'} aria-pressed={dest?.id===d.id} onClick={()=>choose(d)}>
            {route?<DestinationImage route={route} className="scenic-thumbnail"/>:<Icon size={16} aria-hidden="true"/>}
            <span>{d.name}</span><small>{quickest.has(d.id)?'From '+quickest.get(d.id):d.region||KIND_LABEL[d.kind]}</small>
          </button>;
        })}
        {tab==='Explore'&&<button type="button" className="scenic-point" onClick={()=>{
          const options=visible.filter(d=>d.id!==dest?.id&&quickest.has(d.id));
          const fresh=options.filter(d=>!recents.some(r=>r.key===places.entry(d)?.key));
          const pool=fresh.length?fresh:options;
          if(pool.length)choose(pool[Math.floor(Math.random()*pool.length)]);
        }}>
          <Globe2 size={16} aria-hidden="true"/><span>Surprise me</span><small>Short flights</small>
        </button>}
        {!visible.length&&<p className="scenic-empty">{tab==='Recent'?'Places you fly to appear here.':'Tap the star beside a destination to save it here.'}</p>}
      </div>}
    </div>
    <div className="ops-dispatch-action">
      <div className="scenic-launch">
        <button type="button" className="ops-primary" data-testid="hangar-fly" disabled={!ready||!live||!dest} onClick={start}>
          <span>{!ready?'Loading aircraft…':!live?'Preparing flight…':'Fly to '+dest?.name}</span>
          <small data-testid="hangar-stage-status" data-state={stage.state}>{status}</small>
        </button>
      </div>
      {failed&&<p role="alert">Aircraft preview unavailable. <button type="button" onClick={retryPreview}>Retry</button></p>}
    </div>
  </div>;
}

export function FreeDispatch({aircraftId,dest,query,setQuery,results,cursor,onSearchKey,choose,stage,ready,live,failed,retryPreview,start}){
  const { isPhone } = useDeviceLayout();
  const [browsing, setBrowsing] = useState(false);
  const search = useRef(null);
  const expanded = isPhone && browsing;
  const done = () => {
    setBrowsing(false);
    search.current?.blur();
  };
  const select = d => { choose(d); if (isPhone) done(); };
  if(SCENIC_FLIGHTS_ON)return <ScenicPlaces {...{aircraftId,dest,query,setQuery,results,cursor,onSearchKey,choose,stage,ready,live,failed,retryPreview,start}}/>;
  const ft=dest?Math.round(dest.altM*3.28084/100)*100:0;
  return <div className="ops-dispatch ops-free" data-browsing={expanded ? 'true' : undefined}
    onKeyDown={e => {
      if (expanded && e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); done(); }
    }}>
    <div className="ops-dispatch-scroll">
      <div className="ops-dispatch-heading"><Globe2 size={20}/><h3>Where to?</h3></div>
      <label htmlFor="free-flight-search">Search any city, airport or landmark</label>
      <div className="ops-free-search"><Search size={15} aria-hidden="true"/><input ref={search} id="free-flight-search" data-testid="hangar-dest-search" name="destination" type="search" autoComplete="off" spellCheck={false} placeholder={isPhone ? 'Find a city or airport…' : 'Paris, Denver, JFK…'} value={query}
        onFocus={() => { if(isPhone)setBrowsing(true); }}
        onChange={e=>setQuery(e.target.value)}
        onKeyDown={e => { onSearchKey(e); if(expanded && e.key==='Enter' && results.length)done(); }}
        aria-controls="free-flight-results"/>
        {expanded && <button type="button" onClick={done}>Done</button>}
      </div>
      {results.length>0&&<ul id="free-flight-results" className="ops-free-results" role="listbox" aria-label="Search results">{results.map((d,n)=><li key={d.id}><button type="button" role="option" aria-selected={n===cursor} data-testid={`hangar-dest-result-${n}`} onClick={()=>select(d)}><strong>{d.name}</strong><small>{d.kind==='featured'?d.region:[KIND_LABEL[d.kind]??d.kind,d.region].filter(Boolean).join(' · ')}</small></button></li>)}</ul>}
      {query.trim()&&results.length===0&&<p className="ops-free-empty">No places match “{query.trim()}”.</p>}
      <div className="ops-free-grid" role="group" aria-label="Featured destinations">
        {FEATURED_DESTINATIONS.map(d=>{
          const Icon=DEST_GLYPH[d.glyph]??Globe2;
          return <button type="button" key={d.id} data-testid={`hangar-dest-${d.id}`}
            aria-pressed={dest?.id===d.id} onClick={()=>select(d)} title={d.blurb}>
            <Icon size={15} aria-hidden="true"/>
            <span>{d.name}</span><small>{d.region}</small>
          </button>;
        })}
      </div>
    </div>
    <div className="ops-dispatch-action">
      {dest&&<div className="ops-free-selected" data-testid="hangar-dest-selected" data-dest={dest.id}><strong>{dest.name}</strong><span>{dest.region??KIND_LABEL[dest.kind]}</span><small>Airborne start · {ft.toLocaleString('en-US')} ft · heading {String(Math.round(dest.headingDeg)%360).padStart(3,'0')}°</small></div>}
      <p className="ops-free-stage" data-testid="hangar-stage-status" data-state={stage.state} role="status">{stage.state==='staging'?`${STAGE_TEXT.staging} · ${stage.pct}%`:STAGE_TEXT[stage.state]}</p>
      <button data-testid="hangar-fly" className="ops-primary" disabled={!ready||!live||!dest} onClick={start}><span>{!ready?'Loading aircraft…':!live?'Preparing flight…':`Fly to ${dest?.name??'…'}`}</span><ArrowUpRight size={20}/></button>
      {failed&&<p role="alert">Aircraft preview could not load. <button onClick={retryPreview}>Retry</button></p>}
    </div>
  </div>;
}
// Keep the route and the in-flight gate sequence in the same order.
// Rotate the entry leg left to right so a bank reads like a turn on a chart.
function CourseTrace({course}) {
  const origin=course.points[0];
  const heading=course.headings[0]*Math.PI/180;
  const points=course.points.map(p=>{
    const east=(p.lon-origin.lon)*Math.cos(origin.lat*Math.PI/180);
    const north=p.lat-origin.lat;
    return [east*Math.sin(heading)+north*Math.cos(heading),east*Math.cos(heading)-north*Math.sin(heading)];
  });
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
  const left=Math.min(...xs),top=Math.min(...ys);
  const w=Math.max(...xs)-left,h=Math.max(...ys)-top;
  const scale=Math.min(48/Math.max(w,.00001),24/Math.max(h,.00001));
  const path=points.map(([x,y])=>[32+(x-left-w/2)*scale,16+(y-top-h/2)*scale]);
  return <svg className="scenic-trace" viewBox="0 0 64 32" aria-hidden="true">
    <polyline points={path.map(p=>p.join(',')).join(' ')} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"/>
    {path.map(([x,y],i)=><circle key={i} cx={x} cy={y} r={i===0?3.2:2.1} fill={i===0?'currentColor':'#12283b'} stroke="currentColor" strokeWidth="1.5"/>)}
  </svg>;
}

function TripDispatch({route,trips,choice,selectTrip,short,continued,active,restart,launchError,aircraft,dest,stage,ready,live,start,browse,failed,retryPreview}){
  const back=useRef(null);
  useEffect(()=>{back.current?.focus({preventScroll:true});},[]);
  const allow=contentAccess(route.id).allowed;
  const recommend=resolveAircraft(route.recommendedAircraftId).entry.name;
  const options=[
    {id:'free',name:'Free flight',duration:'Open sky'},
    ...trips.map(p=>({id:p.course.id,name:p.course.name,duration:scenicTime(p.seconds),course:p.course})),
    {id:'journey',name:continued?'Continue journey':route.place+' journey',duration:adventureMinutes(route,aircraft.id)+' min'},
  ];
  const heading=String((Math.round(dest.headingDeg)+360)%360).padStart(3,'0');
  const best=useMemo(()=>short?scenicBest(short):null,[short]);
  const firstMove=short?.course.kind==='orbit' ? (short.course.shape>0?'Bank right':'Bank left') : 'Hold course';
  const action=short?'Start flight':choice==='free'?'Fly to '+route.place:continued?'Continue journey':restart?'Replace saved journey':'Start journey';
  return <div className="ops-dispatch ops-free scenic-dispatch" data-testid="scenic-picker">
    <div className="ops-dispatch-scroll">
      <button className="scenic-back" type="button" ref={back} onClick={browse}><ChevronLeft size={16} aria-hidden="true"/>All destinations</button>
      <DestinationImage route={route} className="scenic-preview"/>
      <div className="scenic-place" data-testid="hangar-dest-selected" data-dest={route.destinationId}>
        <SavePlace dest={FEATURED_DESTINATIONS.find(d=>d.id===route.destinationId)}/>
        <h3>{route.place}</h3><p>{route.recommendedAircraftId===aircraft.id?'Recommended · '+recommend:'Best explored in the '+recommend}</p>
      </div>
      <select className="scenic-compact" name="route" aria-label="Flight options" value={choice} onChange={e=>selectTrip(e.target.value)}>
        {options.map(o=><option key={o.id} value={o.id} disabled={!allow&&o.id!=='free'}>{o.name} · {o.duration}</option>)}
      </select>
      <div role="group" aria-label="Flight options" className="scenic-choices">
        {options.map(o=><button type="button" key={o.id} data-testid={'scenic-'+o.id.split(':').at(-1)} disabled={!allow&&o.id!=='free'}
          aria-pressed={choice===o.id} onClick={()=>selectTrip(o.id)}>
          <span>{o.name}</span>{o.course&&<CourseTrace course={o.course}/>}<small>{o.duration}</small>
        </button>)}
      </div>
      <p className="scenic-description" aria-live="polite">
        {short&&<span className="scenic-course">{short.course.points.length} gold gates · {firstMove} {short.course.kind==='orbit'?'after':'for'} {short.entrySeconds} s</span>}
        {short?short.course.instruction:choice==='free'?route.introduction:route.caption}
        {best!=null&&<strong> Personal best {best}/100</strong>}</p>
    </div>
    <div className="ops-dispatch-action">
      {restart&&<p role="alert">This replaces your saved {adventureById(active?.id)?.place} journey. Choose a short flight to keep it.</p>}
      <div className="scenic-stage" data-testid="hangar-stage-status" data-state={stage.state}>
        {short&&<span className="scenic-brief"><CourseTrace course={short.course}/>{firstMove} at gate 1 · {short.entrySeconds} s</span>}
        <span className="scenic-departure">{Math.round(dest.altM*3.28084).toLocaleString('en-US')} ft · {heading}°</span>
        <span>{stage.state==='staging'?'Loading… '+stage.pct+'%':stage.state==='ready'?'Ready':'Airborne start'}</span>
      </div>
      <button data-testid="hangar-fly" className="ops-primary" disabled={!ready||!live||(!allow&&choice!=='free')} onClick={start}>
        <span>{!ready?'Loading aircraft…':!live?'Preparing flight…':action}</span><ArrowUpRight size={18} aria-hidden="true"/>
      </button>
      {launchError&&<p role="alert">{launchError}</p>}
      {failed&&<p role="alert">Aircraft preview unavailable. <button onClick={retryPreview}>Retry</button></p>}
    </div>
  </div>;
}

/** The fleet rail's aircraft thumbnail (also the lounge's aircraft rail). */
export function AircraftGlyph({id}){
  const url=FLEET_PRESENTATION[id]?.thumbnail||(id==='fighter'?'/models/player-vector-v4.svg':null);
  if(url)return <img src={url} alt="" className="ops-fleet-thumbnail"/>;
  const heavy=['airliner','cargo','bizjet'].includes(id),prop=['prop','warbird-prop','glider'].includes(id);
  return <svg viewBox="0 0 80 42" aria-hidden="true"><path d={heavy?'M39 2Q42 2 43 7L44 17 73 30V34L44 27 44 34 54 39V41L40 38 26 41V39L36 34 36 27 7 34V30L36 17 37 7Q38 2 39 2Z':prop?'M38 3H42L43 18 75 20V25L43 23 43 34 53 38V40L40 37 27 40V38L37 34 37 23 5 25V20L37 18Z':'M40 2 46 17 70 34 70 37 48 30 49 38 58 41 42 38 40 40 38 38 22 41 31 38 32 30 10 37 10 34 34 17Z'}/></svg>;
}
