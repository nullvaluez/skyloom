import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import { F35_VIEW_KEY, hasPilotSeat, initialPilotSeat, pilotSeatOverride, pilotSeatSelected } from '../lib/fly/pilot-seat.js';

const initialState = {
  // Lifecycle: 'boot' | 'loading-terrain' | 'flying' | 'paused'
  phase: 'boot',
  airportBrowserOpen: false,
  airportWatch: null,
  airportReturn: null,
  airportContentEpoch: 0,

  // Spawn point { lat, lon } resolved by FlyMode on mount
  spawn: null,

  // 'slow' | 'cruise' | 'boost'
  speedPreset: 'cruise',
  fighterControls: false,

  // 'high' | 'medium' | 'low' — drives DPR / bloom / cloud degradation
  qualityTier: 'high',
  // Requested presentation ceiling; governor changes only qualityTier.
  qualityPreset: 'high',

  // Targeting
  lockedHex: null,
  // 'none' | 'soft' | 'intercepting' | 'formation'
  lockState: 'none',
  infoCardHex: null,
  // Aircraft being inspected in the click-modal (input is neutralized while set)
  inspectHex: null,

  // Round 8.5 (§B): true while FlyScene's action handles (warpTo/warpToGeo/
  // interceptHex) are registered on the runtime bus — overlays gate their
  // buttons on this instead of probing possibly-orphaned runtime captures.
  runtimeReady: false,

  // Procedural audio on/off (WebAudio, no assets)
  soundOn: true,

  // Terrain imagery style: 'toy' ("Neon" — OpenFreeMap vector world over a
  // solid ink tile) | 'satellite' ("Day", Esri). Round 7 retired 'night' (flat
  // CARTO raster) — setMapStyle migrates stale callers. This LITERAL is the
  // pre-hydration mount value only; the effective DEFAULT for a player with no
  // saved choice is 'satellite', resolved by lib/fly/map-style.js in FlyMode
  // BEFORE the canvas mounts (round 11 — no boot hot-swap). Kept 'toy' so
  // harnesses (which seed 'toy') mount without a style hot-swap.
  mapStyle: 'toy',

  // Bumped on every warp — drives the DOM flash + lets overlays reset
  warpEpoch: 0,
  // 'local' (target warp / short hop) or 'far' (cross-region atlas warp) —
  // far warps get the held streak→hold→reveal arrival treatment (round 6)
  warpKind: 'local',
  // 'chase' | 'cinema' | 'photo' — cinema is the wing view while intercept/
  // formation is flying (C toggles; FlyScene auto-reverts on lock loss).
  // Round 17: 'photo' is the free compose orbit (P toggles; the plane keeps
  // flying with a neutralized stick — it is NOT phase:'paused'). The cinema
  // auto-revert is scoped to 'cinema' on purpose and cannot eat 'photo'.
  cameraMode: 'chase',
  chaseFraming: 'world',
  f35PilotSeat: false,
  hangarCockpitId: null,
  encountersEnabled: true,

  // Overlays
  creditsOpen: false,
  controlsHelpSeen: false,
  // The Atlas fast-travel screen (input is neutralized while open)
  atlasOpen: false,
  // Round 16: the pilot Logbook — the passport's spots/badges/stats finally
  // have a surface. Full-screen overlay, same neutralize/hide treatment as the
  // Atlas. NOT persisted: which screen is open is session state, and reset()
  // must close it when Fly Mode unmounts.
  logbookOpen: false,
  // Round 17: the player's aircraft (lib/fly/player-aircraft.js id). This
  // LITERAL is the no-pick default and must stay 'fighter' — bootFly never
  // seeds `fly-aircraft`, so every pre-R17 harness flies the round-16 plane
  // with round-16 numbers. A saved pick is resolved into here by
  // resolveInitialAircraft() in FlyMode, BEFORE the canvas mounts.
  aircraftId: 'fighter',
  // The hangar overlay (input is neutralized while open, same as atlas/logbook).
  // Session state, never persisted — reset() must close it on unmount.
  hangarOpen: true,
  hangarDismissible: false,
  // Last atlas-warp arrival { name, kind, at } — drives the arrival banner
  arrival: null,

  // Round 7: last airport-buzz event { airport, kind: 'buzz'|'touch-go',
  // pts, at } — drives the SpotToast arcade flavor (discrete, 1Hz source)
  buzz: null,

  // Telemetry (discrete, low-frequency — never per-frame)
  trafficCount: 0,
  spotting: false,
  lastPollAt: null,
  trafficSource: null,
  tileStats: { requested: 0, evicted: 0 },

  // Floating-origin rebase counter — bumped every ~10km for components with
  // rebased-frame history to reset via a React key. Currently unconsumed
  // (the contrail keeps absolute-frame points now) but kept: it's the
  // designed hook for any future world-frame-history component.
  rebaseEpoch: 0,

  // --- ROUND 18 (Fable scaffolding — fields pre-seeded so W1 agents merge
  // cleanly; A4 SHOWTIME owns the session/combo group, A5 GRAVITY owns the
  // crash group). Discrete TRANSITIONS only — per-frame combo timing and
  // trauma live in lib/fly/juice.js, never here.
  sessionScore: 0, // mount-to-unmount total (reset() wipes it — by design)
  runScore: 0, // since last crash; crash banks it into runStats
  combo: 0, // current chain count (transition writes only)
  runStats: null, // { nearMisses, buzzes, bestCombo, contracts, durationSec } at run end
  runSummaryOpen: false, // post-crash summary overlay
  crashEpoch: 0, // bumped once per crash — drives CrashFlash + RunSummary
  lastCrash: null, // { at, kind: 'terrain'|'building' }

  // --- ROUND 25 (W0 scaffolding — fields pre-seeded so five branches merge
  // cleanly; plan FLY_ROUND25_PLAN.md). Discrete transitions only.
  // screen: 'title' | 'hangar' | 'flight'. W0 keeps today's mandatory-hangar
  // literal; A FRONT DOOR's resolveInitialScreen() moves the product to
  // 'title' on the pre-mount beat. `hangarOpen` above is a maintained MIRROR
  // (screen === 'hangar') so every testid/harness/store caller keeps working.
  screen: 'hangar',
  flightMode: 'ops', // 'free' | 'ops' (B FLIGHT PLAN)
  adventureEnvironmentEpoch: 0,
  settingsOpen: false, // title/pause Settings sheet (A)
  // Visuals profile 'classic' | 'enhanced' (lib/fly/visuals-profile.js is the
  // only writer). The literal is 'classic' = the flag-off tree; the resolver
  // decides the real value pre-mount. visualsEpoch bumps on a real change so
  // engine code can subscribe without React.
  visuals: 'classic',
  visualsEpoch: 0,

  // --- TRUE EARTH (CONDITIONS): the player's pick, session only. null = Live.
  // conditionsHour is a local SOLAR hour (0..24); conditionsWeather is a
  // lib/fly/player-conditions.js WEATHER_PRESETS id.
  conditionsHour: null,
  conditionsWeather: null,

  // --- PLAY PASS (CALM_HUD): 'explorer' | 'instruments' | 'clean'. The
  // literal is the default; components/fly/hud/calm-hud.js restores the saved
  // pick when the HUD mounts. Unread with the flag off.
  hudMode: 'explorer',

  // --- SHIP PASS (FLY_SHIP_PASS.md section 7): fields only, never renamed or removed.
  // SHIP PASS FRAME fields begin
  // FR-9: '60' | 'display' | '30' — mirrors lib/fly/frame-api.js frameCadence()
  // (the persisted truth, FRAME_RATE_KEY); synced on Fly mount and on a pick.
  frameRateMode: '60',
  // SHIP PASS FRAME fields end
  // SHIP PASS RELEASE fields begin
  // RL-6 (ANALYTICS_V2): the first-run consent prompt is up (non-blocking).
  consentPrompt: false,
  // SHIP PASS RELEASE fields end
};

/**
 * Discrete Fly-mode state only. Per-frame data (positions, velocities,
 * camera) lives in the flyRuntime object shared via React context —
 * never in this store. Uses subscribeWithSelector so engine code can
 * make transient (non-render) subscriptions into refs.
 */
export const useFlyStore = create(
  subscribeWithSelector((set) => ({
    ...initialState,

    setPhase: (phase) => set({ phase }),

    setSpawn: (spawn) => set({ spawn }),

    setSpeedPreset: (speedPreset) => set({ speedPreset }),

    setQualityTier: (qualityTier) => set({ qualityTier }),
    setQualityPreset: (qualityPreset) => {
      if (!['low', 'medium', 'high', 'ultra'].includes(qualityPreset)) return;
      set({ qualityPreset, qualityTier: qualityPreset === 'ultra' ? 'high' : qualityPreset });
    },

    setLock: (lockedHex, lockState) => set({ lockedHex, lockState }),

    clearLock: () => set({ lockedHex: null, lockState: 'none' }),

    setInfoCardHex: (infoCardHex) => set({ infoCardHex }),

    setInspectHex: (inspectHex) => set({ inspectHex }),

    setRuntimeReady: (runtimeReady) => set({ runtimeReady }),

    toggleSound: () => set((state) => ({ soundOn: !state.soundOn })),

    // Round 16: explicit setter so lib/fly/fly-settings.js can restore the
    // persisted value at boot without having to guess a toggle parity.
    setSoundOn: (soundOn) => set({ soundOn }),

    // Round 7: 'night' retired — stale callers (old harnesses, saved links)
    // deterministically land on Neon instead of exercising ?? fallbacks.
    setMapStyle: (mapStyle) => set({ mapStyle: mapStyle === 'night' ? 'toy' : mapStyle }),

    bumpWarpEpoch: (warpKind = 'local') =>
      set((state) => ({ warpEpoch: state.warpEpoch + 1, warpKind })),

    openCredits: () => set({ creditsOpen: true }),

    closeCredits: () => set({ creditsOpen: false }),

    setAtlasOpen: (atlasOpen) => set({ atlasOpen }),

    setLogbookOpen: (logbookOpen) => set({ logbookOpen }),

    // Round 17 hangar. setAircraftId does NOT persist — lib/fly/player-aircraft
    // saveAircraft() is the only writer, called from the "Fly this" click site
    // (same split as quality/sound: a choice is persisted, a state change is not).
    setAircraftId: (aircraftId) => set(state => {
      if (aircraftId === state.aircraftId) return state;
      // Entry links and hangar picks can change aircraft after preferences
      // hydrate. Apply each family's review pin only when crossing between them.
      if (pilotSeatOverride(aircraftId) !== pilotSeatOverride(state.aircraftId)) {
        return { aircraftId, f35PilotSeat: initialPilotSeat(aircraftId) };
      }
      return { aircraftId };
    }),
    selectF35View: (cockpit) => set(state => {
      if (!hasPilotSeat(state)) return state;
      const selected = cockpit ?? !pilotSeatSelected(state);
      try {
        globalThis.window?.localStorage?.setItem(F35_VIEW_KEY, selected ? 'cockpit' : 'outside');
      } catch { /* The view still switches for this session. */ }
      return { f35PilotSeat: selected, cameraMode: 'chase' };
    }),

    // R25: hangarOpen mirrors screen. Opening the hangar is screen 'hangar';
    // closing it (Fly, Continue flight, harness bypass) is screen 'flight'.
    setHangarOpen: (hangarOpen) => set({ hangarOpen, screen: hangarOpen ? 'hangar' : 'flight' }),
    setHangarDismissible: (hangarDismissible) => set({ hangarDismissible }),

    setArrival: (arrival) => set({ arrival }),

    setBuzz: (buzz) => set({ buzz }),

    setCameraMode: (cameraMode) => set({ cameraMode }),

    markControlsHelpSeen: () => set({ controlsHelpSeen: true }),

    setTrafficStats: (trafficCount, lastPollAt) =>
      set({ trafficCount, lastPollAt }),
    // TRUE EARTH: the feed that served the last traffic batch (credit line).
    setTrafficSource: (trafficSource) =>
      set((state) => (state.trafficSource === trafficSource ? state : { trafficSource })),
    setSpotting: (spotting) => set({spotting:!!spotting}),

    bumpRebaseEpoch: () =>
      set((state) => ({ rebaseEpoch: state.rebaseEpoch + 1 })),

    // --- ROUND 18 action stubs (Fable scaffolding). A4 SHOWTIME fills the
    // session group's call sites; A5 GRAVITY fills the crash sites.
    setSessionScore: (sessionScore) => set({ sessionScore }),
    setRunScore: (runScore) => set({ runScore }),
    setCombo: (combo) => set({ combo }),
    setRunStats: (runStats) => set({ runStats }),
    setRunSummaryOpen: (runSummaryOpen) => set({ runSummaryOpen }),
    bumpCrashEpoch: (lastCrash = null) =>
      set((state) => ({ crashEpoch: state.crashEpoch + 1, lastCrash })),

    // --- ROUND 25 action stubs (W0). A owns screen/settings/visuals call
    // sites; B owns flightMode call sites.
    setScreen: (screen) => set({ screen, hangarOpen: screen === 'hangar' }),
    setFlightMode: (flightMode) => set({ flightMode }),
    setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
    setVisuals: (visuals) =>
      set((state) => (state.visuals === visuals ? {} : { visuals, visualsEpoch: state.visualsEpoch + 1 })),

    // TRUE EARTH (CONDITIONS): null returns to Live.
    setConditionsHour: (conditionsHour) =>
      set({ conditionsHour: Number.isFinite(conditionsHour) ? ((conditionsHour % 24) + 24) % 24 : null }),
    setConditionsWeather: (conditionsWeather) => set({ conditionsWeather: conditionsWeather || null }),

    // PLAY PASS (CALM_HUD): a state change only; calm-hud.js saveHudMode() persists a pick.
    setHudMode: (hudMode) => set((state) => (state.hudMode === hudMode ? state : { hudMode })),

    // SHIP PASS FRAME setters begin
    setFrameRateMode: (frameRateMode) => set((state) => (state.frameRateMode === frameRateMode ? state : { frameRateMode })),
    // SHIP PASS FRAME setters end
    // SHIP PASS RELEASE setters begin
    setConsentPrompt: (consentPrompt) => set({ consentPrompt: !!consentPrompt }),
    // SHIP PASS RELEASE setters end

    addTileStats: (requested = 0, evicted = 0) =>
      set((state) => ({
        tileStats: {
          requested: state.tileStats.requested + requested,
          evicted: state.tileStats.evicted + evicted,
        },
      })),

    reset: () => set({ ...initialState }),
  }))
);

/**
 * R25: a menu (title or hangar) is open — the soft-pause predicate every
 * former `hangarOpen` gate reads. With FRONT_DOOR off `screen` can never be
 * 'title', so this is exactly `hangarOpen` (flag-off identity).
 */
export const menuOpen = (s) => !!s.hangarOpen || s.screen === 'title';

/** R25: the player is actually flying (not on the title or in the hangar). */
export const inFlight = (s) => s.screen === 'flight';
