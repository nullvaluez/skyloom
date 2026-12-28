'use client';
import { RecoveryNotice } from './hud/RecoveryNotice';
import { OperationsHUD } from './hud/OperationsHUD';
import { ExplorerGuide } from './hud/ExplorerGuide';
import './hud/explorer.css';
import './hud/flight-ui.css';
import './hud/touch-flight.css';
import { quickInspectOn } from '@/lib/fly/inspect-model';
import dynamic from 'next/dynamic';
import { FAST_START_ON, AVIATION_MOTION_ON, AVIATION_MOTION_ACTIVE } from '@/lib/fly/launch-pass';
import { readReducedMotion } from '@/lib/fly/immersive';
import './hud/aviation-motion.css';
import { useAdventureStore } from '@/stores/adventure-store';

import { useEffect, useMemo, useRef, useState } from 'react';
import { CloudSun, X } from 'lucide-react';
import { conditionsOn } from '@/lib/fly/player-conditions';
import { Button } from '@/components/ui/button';
import { FlyErrorBoundary } from './FlyErrorBoundary';
import { FlyCanvas } from './FlyCanvas';
import { keep } from '@/lib/fly/finish/replaced';
import { FinishShell } from './finish/slots';
import { FINISH_AIRCRAFT_ON } from '@/lib/fly/finish-line';
import { heroSlug, preloadHero } from '@/lib/fly/finish/aircraft/manifest';
import { LayoutRoot, Zone } from './LayoutRoot';
import { AttributionBar } from './hud/AttributionBar';
import { FlyHUD } from './hud/FlyHUD';
import { LabelCanvas } from './hud/LabelCanvas';
import { Minimap } from './hud/Minimap';
import { InfoCard } from './hud/InfoCard';
import { SpotToast } from './hud/SpotToast';
import { Contracts } from './hud/Contracts';
import { WarpFlash } from './hud/WarpFlash';
import { ArrivalBanner } from './hud/ArrivalBanner';
import { DesktopRecover, TouchControls } from './hud/TouchControls';
import { useTouchSurface } from '@/hooks/use-touch-actions';
import { CrashFlash } from './CrashFlash';
import { JuiceHud } from './hud/JuiceHud';
import { BootScreen } from './hud/BootScreen';
import { DiagnosticsPanel } from './hud/DiagnosticsPanel';
import { diagRequested } from '@/lib/fly/diag';
import { useFlyTraffic } from '@/hooks/use-fly-traffic';
import { useFlyWeather } from '@/hooks/use-fly-weather';
import { useFlyAudio } from '@/hooks/use-fly-audio';
import { deviceAttr, useDeviceLayout } from '@/hooks/use-device-layout';
import { editableTarget, reservedKeyEvent } from '@/lib/fly/keyboard-target';
import { useGLTF } from '@react-three/drei';
import { BOOT } from '@/lib/fly/fly-constants';
import { createArrival } from '@/lib/fly/cloud-arrival';
import { Arrivals, viewOf } from '@/lib/fly/finish/pace/arrivals';
import { callRuntimeAction } from '@/lib/fly/runtime-bus';
import { recordBootStage } from '@/lib/fly/analytics';
import { graphicsReviewOn } from '@/lib/fly/satellite-visuals';
import { missingTerms, revealTerms } from '@/lib/fly/one-reveal-gate';
import { revealArea } from '@/lib/fly/one-reveal-state';
import { REVEAL_DEPS } from '@/lib/fly/one-reveal-deps';
import { cinemaAssetStats } from '@/lib/fly/cinema-material-assets';
import { resolveInitialMapStyle } from '@/lib/fly/map-style';
import { defaultQualityTier, resolveInitialSettings } from '@/lib/fly/fly-settings';
import { JET_DEMO } from '@/lib/fly/jet-demo';
import { resolveAircraft, resolveInitialAircraft } from '@/lib/fly/player-aircraft';
import { aircraftPresentation } from '@/lib/fly/cinematic-earth';
import { isPhoneClass } from '@/lib/fly/device-class';
import { useFlyStore, inFlight } from '@/stores/fly-store';
import { resolveInitialVisuals } from '@/lib/fly/visuals-profile';
import {
  exitGoesToTitle,
  exitToTitle,
  frontDoorOn,
  onTitle,
  resolveInitialScreen,
  stagePumpStats,
} from '@/lib/fly/front-door';
import { installTitleCamera } from '@/lib/fly/title-camera';
import { resolveInitialSpawn } from '@/lib/fly/flight-plan';
import { pendingDeepLink } from '@/lib/fly/deep-link.mjs';
import { contentAccess } from '@/lib/fly/content-access.mjs';
import { CinemaTitle } from './hud/CinemaTitle';
import { EncounterExperience } from './hud/EncounterExperience';
import { recordVisit } from '@/lib/fly/adventure-analytics';
// PLAY PASS imports: one block per workstream (FLY_PLAY_PASS.md).
// PLAY PASS HUD imports begin
// PLAY PASS HUD imports end

// PLAY PASS ENCOUNTERS imports begin
import { EncounterMoment } from './hud/EncounterMoment';
import { ENCOUNTER_FEEL_ACTIVE } from '@/lib/fly/play-pass';
// PLAY PASS ENCOUNTERS imports end

// PLAY PASS DIRECTOR imports begin
// PLAY PASS DIRECTOR imports end

// SHIP PASS imports: one block per stream (FLY_SHIP_PASS.md section 7).
// SHIP PASS RELEASE imports begin
// Aliased: FRAME's block may import shipPassOn too (one module, no duplicate binding).
import { shipPassOn as releaseFlagOn } from '@/lib/fly/ship-pass';
import { DeepLinkHost } from './hud/DeepLinkHost';
import { ReleaseAnalytics } from './hud/ReleaseAnalytics';
import { ConsentPrompt } from './hud/ConsentPrompt';
import { OfflineShell } from './hud/OfflineShell';
// SHIP PASS RELEASE imports end

// SHIP PASS FRAME imports begin
import { BatterySaverHint } from './hud/BatterySaverHint';
import { shipPassOn } from '@/lib/fly/ship-pass';
import { deviceFeature } from '@/lib/fly/device-policy';
import { CALM as CALM_FRAME } from './hud/calm-hud';
// FR-9: the Battery saver suggestion host (touch, PACE_ADAPT, calm HUD).
const BATTERY_HINT = shipPassOn('PACE_ADAPT') && CALM_FRAME;
// SHIP PASS FRAME imports end

// Last in-flight position, persisted ~10s + pagehide. R25 A: nothing reads it
// at boot any more (the spawn is lib/fly/flight-plan.js resolveInitialSpawn;
// the R9 geolocation → last-position → NYC resolver was dead code since the
// hangar landed and is gone), but the WRITER stays: verify-boot.js reads it.
const LAST_POS_KEY = 'fly-last-pos';

const AirportExperience = dynamic(() => import('./hud/AirportExperience').then(m => m.AirportExperience), { ssr: false });
const InspectModal = dynamic(() => import('./hud/InspectModal').then(m => m.InspectModal), { ssr: false });
const Atlas = dynamic(() => import('./hud/Atlas').then(m => m.Atlas), { ssr: false });
const Logbook = dynamic(() => import('./hud/Logbook').then(m => m.Logbook), { ssr: false });
const HangarPanel = dynamic(() => import('./hud/HangarPanel').then(m => m.HangarPanel), { ssr: false });
const PhotoModeBar = dynamic(() => import('./hud/PhotoModeBar').then(m => m.PhotoModeBar), { ssr: false });
const PauseMenu = dynamic(() => import('./PauseMenu').then(m => m.PauseMenu), { ssr: false });
const AdventureExperience = dynamic(() => import('./hud/AdventureExperience').then(m => m.AdventureExperience), { ssr: false });

// Once a panel is needed keep its subscriptions and exit animation alive.
function OnDemand({ when, children }) {
  const [loaded, setLoaded] = useState(!FAST_START_ON);
  if (when && !loaded) setLoaded(true);
  return loaded || when ? children : null;
}

/**
 * Round 17: a layout- and stacking-transparent wrapper (display:contents)
 * that flips to display:none in photo mode. Children stay MOUNTED — their
 * refs, queues and intervals survive the trip.
 */
function HudGroup({ hidden, children }) {
  return (
    <div className={hidden ? 'hidden' : 'contents'} data-photo-hidden={hidden ? '1' : '0'}>
      {children}
    </div>
  );
}

/**
 * Fullscreen Fly-mode container. Round 9 (fly-only pivot): mounted directly
 * by app/page.js — the game IS the app. The FlyCanvas mounts as soon as the
 * spawn resolves, under the BootScreen overlay, which reveals once the
 * world/fleet/shaders are actually ready (window.__flyBoot contract).
 */
export function FlyMode({ onClose }) {
  const watchingAirport = useFlyStore(s=>!!s.airportWatch);
  useEffect(() => { recordVisit(); }, []);
  const spawn = useFlyStore((s) => s.spawn);
  // Opt-in local review only: install the allocation observer BEFORE Canvas
  // creates a context. Ordinary flight never loads this diagnostic chunk.
  const [memoryProbeReady,setMemoryProbeReady]=useState(()=>typeof window==='undefined'||!(new URLSearchParams(window.location.search).get('graphicsReview')==='1'&&new URLSearchParams(window.location.search).get('graphicsMemory')==='1'));
  useEffect(()=>{
    if(memoryProbeReady)return;
    let active=true;
    import('../../scripts/ground-texture-audit.cjs').then(({installGroundTextureAudit})=>{
      if(!active)return;installGroundTextureAudit();setMemoryProbeReady(true);
    }).catch(error=>{if(active){window.__graphicsMemoryError=String(error);setMemoryProbeReady(true);}});
    return()=>{active=false;};
  },[memoryProbeReady]);
  // Round 17: ONE device description for the whole HUD. `isTouch` is the same
  // boolean useIsTouch() always returned (that hook is now a wrapper over this
  // one); the extra fields are what let the overlays stop disagreeing about
  // what a phone is. Stamped onto the root below as data-device/data-orient,
  // which is what the phone:/phone-land:/phone-port: CSS variants key off.
  const device = useDeviceLayout();
  const touchSurface = useTouchSurface();
  const isTouch = device.isTouch;
  // Round 17: photo mode hides the HUD (see the wrapper in the tree below).
  const photoActive = useFlyStore((s) => s.cameraMode === 'photo');

  // Shared per-frame runtime: engine/flight/input handles written by the
  // scene, read by DOM overlays at low frequency. Never React state.
  const runtime = useMemo(() => {
    const rt = {};
    rt.arrival = createArrival(rt);
    rt.arrivals = new Arrivals(() => viewOf(rt));
    if (graphicsReviewOn() && new URLSearchParams(location.search).has('captureTitle')) {
      rt.captureTitleStill = () => callRuntimeAction('capturePhoto', { scale: 'auto' });
      rt.titleCaptureReady = nowMs => cinemaAssetStats.size === 1024 &&
        !missingTerms(revealTerms(rt, revealArea(rt.flight), REVEAL_DEPS, { nowMs })).length;
    }
    return rt;
  }, []);

  // Live ADS-B traffic: poll every 2s around the player, project in the
  // worker, dead-reckon in runtime.traffic (rendered by TrafficLayer).
  useFlyTraffic(runtime, !JET_DEMO);

  // Real weather at the player's cell (satellite only; toy never fetches).
  // Owns runtime.weather; no data / override 'baseline' = today's exact look.
  useFlyWeather(runtime, true);

  // Procedural audio bed + one-shots (lock blip, warp sweep, UI clicks)
  useFlyAudio(runtime);

  // R25 A (FRONT DOOR): the title flyby rig — runtime.titleCam, driven by
  // FlyScene's camera chain and toggled by the store's `screen`. No-op (and
  // runtime.titleCam never exists) with FRONT_DOOR off.
  useEffect(() => installTitleCamera(runtime), [runtime]);
  useEffect(() => {
    if (process.env.NODE_ENV !== 'development' || !frontDoorOn()) return undefined;
    window.__flyStagePump = stagePumpStats; // dev-only gate handle (read-only)
    return () => {
      delete window.__flyStagePump;
    };
  }, []);

  // Pre-mount beat: style, aircraft, settings, visuals, then the opening
  // screen and the spawn (R25: title when the front door ships).
  useEffect(() => {
    let cancelled = false;
    // Round 11: resolve the map style BEFORE spawn resolves — FlyCanvas only
    // mounts once spawn is set, so the once-built TerrainEngine sees the
    // final style. Kills the round-10 boot hot-swap where an unsaved player
    // built the toy vector world and then swapped to satellite post-mount.
    if (!JET_DEMO) resolveInitialMapStyle();
    // Round 17: the saved AIRCRAFT resolves on that same pre-mount beat and for
    // the same round-11 reason — FlyScene builds its FlightModel from
    // aircraftId once, so the pick must be in the store before the canvas
    // exists. Then get the chosen GLB in flight immediately: without this, a
    // saved Leviathan would mount, Suspense-fall back to the primitive plane,
    // and pop in a second later (the fighter is preloaded at import time by
    // PlayerPlane, so only NON-default picks need this).
    if (!JET_DEMO) resolveInitialAircraft();
    // Restore the view for the initial airframe along with quality and sound.
    resolveInitialSettings();
    // R25 W0: the Visuals profile resolves on the same pre-mount beat (C/D
    // build their materials from it), then the opening screen and the spawn.
    // W0 stubs = today (mandatory hangar, KOSU, SPAWN_ALT_M).
    if (JET_DEMO) {
      const tier = defaultQualityTier();
      useFlyStore.setState({
        mapStyle: 'satellite', visuals: 'enhanced', qualityPreset: tier, qualityTier: tier,
        chaseFraming: 'world', f35PilotSeat: false,
      });
    } else resolveInitialVisuals();
    Promise.resolve(resolveInitialSpawn()).then((spawn) => {
      if (cancelled) return;
      // The accepted free-flight link already staged its terrain. Stage the
      // same airframe before the canvas mounts so its selected seat can warm.
      const link = pendingDeepLink();
      if (link?.ok && (link.kind === 'at' || link.kind === 'fly') &&
          link.aircraftId && contentAccess(`aircraft:${link.aircraftId}`).allowed) {
        useFlyStore.getState().setAircraftId(link.aircraftId);
      }
      const fly = useFlyStore.getState();
      if (FINISH_AIRCRAFT_ON && heroSlug(fly.aircraftId)) preloadHero(fly.aircraftId); // FINISH LINE
      else useGLTF.preload(aircraftPresentation(resolveAircraft(fly.aircraftId), isPhoneClass()).url);
      fly.setScreen(resolveInitialScreen());
      fly.setSpawn(spawn);
      fly.setPhase('flying');
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Persist the live position (runtime.geo, written by the frame loop) so
  // the NEXT boot spawns where this flight left off — cadence save plus
  // pagehide (the reliable tab-close/refresh signal) plus unmount.
  useEffect(() => {
    if (JET_DEMO) return;
    const save = () => {
      const g = runtime.geo; // Vector3(lon, lat, altM)
      if (!g || !Number.isFinite(g.x) || !Number.isFinite(g.y)) return;
      try {
        window.localStorage.setItem(
          LAST_POS_KEY,
          JSON.stringify({ lat: g.y, lon: g.x, at: Date.now() })
        );
      } catch {
        // storage full/blocked — spawn memory is a nicety, not a requirement
      }
    };
    const id = setInterval(save, BOOT.lastPosSaveMs);
    window.addEventListener('pagehide', save);
    return () => {
      clearInterval(id);
      window.removeEventListener('pagehide', save);
      save();
    };
  }, [runtime]);

  // Escape priority: inspect → photo → atlas → logbook → hangar → credits →
  // pause/resume. (Round 17: photo sits directly under inspect — the inspect
  // card can be opened from inside photo mode, so it must unwind first.)
  // R25 A (FRONT DOOR, flag-gated): the title's Settings sheet closes before
  // the hangar step; a PRE-FLIGHT hangar (not dismissible) returns to the
  // title; on the title root Esc is a no-op (never pauses a menu). The
  // mid-flight return confirmation is unchanged (Esc still does nothing there).
  //
  // Round 16: the L (Logbook) toggle lives in THIS listener, deliberately —
  // the Atlas's private 'm' handler is a standing lesson that a second window
  // keydown listener races the first on mount order (and has to re-derive the
  // same "am I typing / is something else open" guards). One listener, one
  // priority chain.
  useEffect(() => {
    const onKey = (e) => {
      if (e.repeat || reservedKeyEvent(e)) return;
      const store = useFlyStore.getState();
      if (e.key === 'Escape') {
        if(useFlyStore.getState().airportBrowserOpen){useFlyStore.setState({airportBrowserOpen:false});return;}
        if(useFlyStore.getState().airportWatch&&!useFlyStore.getState().inspectHex){const w=runtime.airportWatch;if(w?.exit)w.exit();else exitToTitle(runtime);return;} // the lounge leaves to where it was entered from (watch.exit)
        if (runtime.foot?.on && !store.inspectHex && store.cameraMode !== 'photo' && !store.atlasOpen && !store.logbookOpen && store.phase !== 'paused' && runtime.foot.back()) return; // FINISH_FOOT: out of the aircraft Escape leads back into it
        if (store.adventureOpen) store.closeAdventureOverlay?.();
        else if (store.inspectHex) store.setInspectHex(null);
        else if (store.cameraMode === 'photo') store.setCameraMode('chase');
        else if (store.atlasOpen) store.setAtlasOpen(false);
        else if (store.logbookOpen) store.setLogbookOpen(false);
        else if (frontDoorOn() && store.settingsOpen) store.setSettingsOpen(false);
        else if (store.hangarOpen) {
          // Selection is mandatory at startup — R25: ‹ back to the title.
          if (frontDoorOn() && store.hangarDismissible === false) store.setScreen('title');
          return;
        }
        else if (store.creditsOpen) store.closeCredits();
        else if (frontDoorOn() && store.screen === 'title') return; // the title root
        else if (store.phase === 'paused') store.setPhase('flying');
        else store.setPhase('paused');
        return;
      }
      if (e.key !== 'l' && e.key !== 'L') return;
      // Held keys must not strobe the overlay, and the Atlas search field is a
      // real text input — L belongs to whoever is typing.
      if (e.repeat) return;
      if (editableTarget(e.target)) return;
      if (store.logbookOpen) {
        store.setLogbookOpen(false);
      } else if (!store.inspectHex && !store.atlasOpen) {
        // From the pause menu L resumes first — the same shape as PauseMenu's
        // M-to-Atlas, but kept in THIS listener on purpose: PauseMenu's
        // keydown effect is a CHILD effect and therefore registers on window
        // BEFORE this one, so a duplicate handler there would open the logbook
        // and then have this toggle close it on the very same keypress.
        if (store.phase === 'paused') {
          store.closeCredits();
          store.setPhase('flying');
        }
        store.setLogbookOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [runtime]);

  // R25 A (FRONT DOOR): the title / hangar / flight split for the chrome
  // below. Both are constant (false / true) with the flag off.
  const titleUp = useFlyStore(onTitle);
  const inspecting = useFlyStore(s => !!s.inspectHex);
  const atlas = useFlyStore(s => s.atlasOpen);
  const logbook = useFlyStore(s => s.logbookOpen);
  const hangar = useFlyStore(s => s.hangarOpen && !!s.spawn);
  const flightScreen = useFlyStore(s => s.screen);
  useEffect(() => {
    if (FAST_START_ON && flightScreen === 'flight') recordBootStage('first_flight');
  }, [flightScreen]);
  const hudState = AVIATION_MOTION_ON && !readReducedMotion() ? flightScreen : undefined;
  const paused = useFlyStore(s => s.phase === 'paused');
  const airport = useFlyStore(s => !!(s.airportBrowserOpen || s.airportWatch || s.airportReturn));
  const journey = useAdventureStore(s => !!(s.libraryOpen || s.summary || s.scenic || s.progress.active || s.assetWarning));
  useEffect(() => {
    if (FAST_START_ON) useAdventureStore.getState().hydrate();
  }, []);
  // The Logbook opened FROM the title hides the title layer (and its credit);
  // the flight bar stands in, exactly as it does under the in-flight Logbook
  // (which stops 2rem short of the bottom for it). Constant false flag-off.
  const logbookUp = useFlyStore((s) => onTitle(s) && s.logbookOpen);
  const flyingNow = useFlyStore((s) => !frontDoorOn() || inFlight(s));
  // Exit: to the title over the live world (R25) — else today's reload.
  const exit = exitGoesToTitle() ? () => exitToTitle(runtime) : onClose;

  // Leave no stale lock/telemetry behind for the next session.
  useEffect(() => {
    return () => useFlyStore.getState().reset();
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 bg-black"
      // Round 17 mobile overhaul. These three attributes are the whole device
      // contract: `data-fly-root` scopes the globals.css game-surface rules
      // (no rubber-band scroll, no double-tap zoom, no grey tap flash) to this
      // subtree, and data-device/data-orient drive the phone:/phone-land:/
      // phone-port: custom variants. On desktop they resolve to
      // device="desktop" / orient="portrait|landscape" and NO variant matches,
      // so every desktop pixel is unchanged.
      data-fly-root=""
      data-flight-ui={quickInspectOn() ? '' : undefined}
      data-hud-state={hudState}
      style={hudState ? { '--power-up': AVIATION_MOTION_ACTIVE.powerUpMs + 'ms' } : undefined}
      data-device={deviceAttr(device)}
      data-orient={device.orientation}
      data-touch={isTouch ? '1' : undefined}
      data-touch-panel={isTouch ? touchSurface : undefined}
    >
      {hudState === 'flight' && !photoActive && <div aria-hidden="true" className="pass-stub-status">
        <span>1A</span>In flight
      </div>}
      <FlyErrorBoundary onExit={onClose}>
        {spawn && memoryProbeReady && <FlyCanvas runtime={runtime} />}
      </FlyErrorBoundary>

      {/* Named layout zones (MOBILE_UI.zones). Empty scaffolding until the
          overlays migrate in — an empty pointer-events-none absolute div has
          zero size and paints nothing, so this mount is inert on every
          device. Mounted here, early, because every zone member is z-10 and
          every overlay that must cover them is z-20+. */}
      <LayoutRoot />

      {/* Round 17 photo mode: the flying HUD is HIDDEN, never unmounted.
          `contents` makes the wrapper invisible to layout AND to stacking, so
          every child keeps positioning/painting against the fixed root exactly
          as before; `hidden` is display:none, which keeps Contracts' progress
          refs, the SpotToast queue and their intervals alive — an unmount
          would silently reset a session's contract progress every time someone
          framed a shot.
          FOUR wrappers, not one, and NOTHING is re-ordered: half of these
          overlays share a z-index (six sit at z-20, six at z-10), so among
          equals DOM order IS paint order. One wrapper would have meant moving
          InspectModal/Atlas/ArrivalBanner past each other and quietly
          re-stacking the non-photo HUD — the round's "default is
          bit-identical" rule covers pixels, not just numbers.
          AttributionBar, PauseMenu, WarpFlash, BootScreen and PhotoModeBar
          stay OUTSIDE: the Esri credit is required in EVERY UI state, and the
          shutter/exit must survive the state that hides everything else. */}
      {/* R25 A: the flying HUD is also hidden (never unmounted) under the
          title — the title layer is transparent over the live world. */}
      <HudGroup hidden={photoActive || titleUp || watchingAirport}>
        {/* POI names are in-world 3D letters (PoiLetters) in every style */}
        {keep('LabelCanvas') && <LabelCanvas runtime={runtime} />}
        {keep('FlyHUD') && <FlyHUD runtime={runtime} />}
        {keep('EncounterExperience') && <EncounterExperience runtime={runtime} />}
        {keep('Minimap') && <Minimap runtime={runtime} />}
        {keep('InfoCard') && <InfoCard runtime={runtime} />}
      </HudGroup>
      <OnDemand when={keep('InspectModal') && inspecting}><InspectModal runtime={runtime} /></OnDemand>
      <HudGroup hidden={photoActive || titleUp || watchingAirport}>
        {keep('SpotToast') && <SpotToast runtime={runtime} />}
        {keep('Contracts') && <Contracts runtime={runtime} />}
      </HudGroup>
      <OnDemand when={keep('Atlas') && atlas}><Atlas runtime={runtime} /></OnDemand>
      <OnDemand when={keep('Logbook') && logbook}><Logbook /></OnDemand>
      <OnDemand when={keep('HangarPanel') && (hangar || (AVIATION_MOTION_ON && titleUp))}><HangarPanel runtime={runtime} /></OnDemand>
      <HudGroup hidden={watchingAirport}>{keep('OperationsHUD') && <OperationsHUD runtime={runtime} />}</HudGroup>
      <HudGroup hidden={photoActive || titleUp || watchingAirport}>
        {keep('ArrivalBanner') && <ArrivalBanner />}
      </HudGroup>
      {keep('WarpFlash') && <WarpFlash runtime={runtime} />}
      {keep('CrashFlash') && <CrashFlash />}
      <HudGroup hidden={photoActive || titleUp || watchingAirport}>
        {isTouch ? <TouchControls runtime={runtime} /> : <DesktopRecover runtime={runtime} />}
      </HudGroup>
      <OnDemand when={keep('PhotoModeBar') && photoActive}><PhotoModeBar /></OnDemand>
      {/* Round 18 (A4): combo chip + boost meter + end-of-run summary, all in
          one component so the round costs FlyMode a single line. */}
      {keep('JuiceHud') && !titleUp && !watchingAirport && <JuiceHud />}
      <OnDemand when={keep('PauseMenu') && paused}><PauseMenu onExit={exit} /></OnDemand>
      {/* R25 A: the title layer carries its own attribution (it sits over this
          bar) — except while the Logbook, opened from the title, hides that
          layer: then this bar is the credit. With the flag off `titleUp` is
          constant false. */}
      {keep('AttributionBar') && (!titleUp || logbookUp) && <AttributionBar />}

      {keep('BootScreen') && <BootScreen runtime={runtime}>
        <CinemaTitle runtime={runtime} />
      </BootScreen>}
      <FinishShell runtime={runtime} onExit={exit} />
      {diagRequested() && <DiagnosticsPanel runtime={runtime} />}

      {keep('ExplorerGuide') && !JET_DEMO && <ExplorerGuide runtime={runtime} />}
      <RecoveryNotice runtime={runtime}/>
      <OnDemand when={keep('AdventureExperience') && journey}><AdventureExperience runtime={runtime} /></OnDemand>
      <OnDemand when={airport}><AirportExperience runtime={runtime} /></OnDemand>

      {/* PLAY PASS (FLY_PLAY_PASS.md): one block per workstream; a stream edits
          only its own block. */}
      {/* PLAY PASS HUD begin */}
      {/* PLAY PASS HUD end */}

      {/* PLAY PASS ENCOUNTERS begin */}
      {keep('EncounterMoment') && ENCOUNTER_FEEL_ACTIVE.enabled === true && !watchingAirport && <EncounterMoment runtime={runtime} />}
      {/* PLAY PASS ENCOUNTERS end */}

      {/* PLAY PASS DIRECTOR begin */}
      {/* PLAY PASS DIRECTOR end */}

      {/* SHIP PASS (FLY_SHIP_PASS.md section 7): one block per stream. */}
      {/* SHIP PASS RELEASE mounts begin */}
      {releaseFlagOn('DEEP_LINKS') && <DeepLinkHost runtime={runtime} />}
      <ReleaseAnalytics runtime={runtime} />
      {releaseFlagOn('ANALYTICS_V2') && <ConsentPrompt />}
      {/* RL-8: registers the worker with OFFLINE_SHELL on, unregisters it (kill switch) with it off. */}
      <OfflineShell />
      {/* SHIP PASS RELEASE mounts end */}
      {/* SHIP PASS FRAME mounts begin */}
      {BATTERY_HINT && deviceFeature('BATTERY_SAVER').allowed && <BatterySaverHint runtime={runtime} />}
      {/* SHIP PASS FRAME mounts end */}

      {/* Desktop keeps the quick-exit X (top-right); touch replaces it with the
          Pause button in TouchControls, whose menu carries Exit. R25 A: it
          exits to the title, and only exists while flying (the title and the
          hangar are the menus it would exit to). */}
      {keep('ExitZone') && !isTouch && flyingNow && !photoActive && !watchingAirport && (
        <Zone name="exit" className="flex items-center gap-2">
          {conditionsOn() && (
            <Button
              variant="ghost"
              onClick={() => useFlyStore.getState().setPhase('paused')}
              aria-label="Time and weather"
              data-testid="flight-conditions"
              className="pointer-events-auto bg-zinc-900/60 text-zinc-100 hover:bg-zinc-800"
            >
              <CloudSun className="h-4 w-4" aria-hidden="true" /> Weather
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            onClick={exit}
            aria-label={exitGoesToTitle() ? 'Exit to title' : 'Exit Fly Mode'}
            className="pointer-events-auto bg-zinc-900/60 text-zinc-100 hover:bg-zinc-800"
          >
            <X className="h-5 w-5" />
          </Button>
        </Zone>
      )}
    </div>
  );
}
