'use client';
/* eslint-disable react-hooks/immutability -- runtime is the imperative simulation handle, not React state. */
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { MapSources } from '@/components/MapSources';
import { useExplorerLog, useFlightLesson } from '@/components/fly/hud/ExplorerGuide';
import { hudModeLabel, nextHudMode, readHudMode, saveHudMode } from '@/components/fly/hud/calm-hud';
import { anyOverlayOpen } from '@/hooks/use-overlay-back';
import { createAdventureWaypointPainter } from '@/lib/fly/adventure-guidance.mjs';
import { createEncounterPainter } from '@/lib/fly/encounter-guidance';
import { DEFAULT_PREFERENCES, explorerPreferences, subscribeExplorerPreferences } from '@/lib/fly/explorer-preferences.mjs';
import { keep } from '@/lib/fly/finish/replaced';
import { flightPad, screenOpen } from '@/lib/fly/finish/screens/focus-stack';
import { cardinal, fmtThousands } from '@/components/fly/hud/calm-hud';
import { hudModel } from '@/lib/fly/finish/screens/hud-model';
import { playerSettings } from '@/lib/fly/finish/screens/player-settings';
import { newPilot, savedLesson } from '@/lib/fly/first-flight';
import { editableTarget, reservedKeyEvent } from '@/lib/fly/keyboard-target';
import { attributionsFor } from '@/lib/fly/tile-sources';
import { airDrop } from '@/lib/fly/toy-world/world-bend';
import { useAdventureStore } from '@/stores/adventure-store';
import { useEncounterStore } from '@/stores/encounter-store';
import { inFlight, useFlyStore } from '@/stores/fly-store';

const flyingNow = (s) => inFlight(s) && s.phase === 'flying' && !anyOverlayOpen(s) && !s.airportWatch && !s.airportBrowserOpen;

/** The map credit, bottom left. Esri asks for it in every state; the title has its own in the same place. */
export function FlightCredit() {
  const mapStyle = useFlyStore((s) => s.mapStyle);
  const source = useFlyStore((s) => s.trafficSource);
  const title = useFlyStore((s) => s.screen === 'title' && !s.logbookOpen);
  if (title) return null;
  return <div data-sk="" className="sk-credit sk-low-credit" data-testid="flight-credit"><MapSources sources={attributionsFor(mapStyle, source)} /></div>;
}

/** The sky round one, from the free flight and not in the middle of a line. */
function nearby(runtime, s) {
  if (s.flightMode !== 'free' || keep('EncounterExperience') || ['armed', 'running', 'coming'].includes(runtime.run?.state) || runtime.stage?.mode) return;
  if (runtime.encounters) runtime.encounters.nearby(); // it looks for discoveries as well
  else useEncounterStore.getState().setNearbyOpen(true);
}

/** Keys, buttons and choices of a flight that have no screen of their own. */
export function useFlightInput(runtime) {
  useEffect(() => {
    useFlyStore.getState().setHudMode(readHudMode());
    const onKey = (e) => {
      const key = e.key.toLowerCase();
      if (e.repeat || reservedKeyEvent(e) || editableTarget(e.target) || (key !== 'h' && key !== 'n')) return;
      const s = useFlyStore.getState();
      if (!flyingNow(s)) return;
      if (key === 'n') { nearby(runtime, s); return; }
      const mode = saveHudMode(nextHudMode(s.hudMode));
      s.setHudMode(mode);
      runtime.prompts?.push({ id: 'hud-mode', text: { explorer: 'Calm instruments', instruments: 'All instruments', clean: 'Fewest instruments' }[mode] ?? hudModeLabel(mode), priority: 5, ttlMs: 1800 });
    };
    window.addEventListener('keydown', onKey);
    const off = useFlyStore.subscribe((s) => s.screen, (screen, before) => {
      // Everybody starts outside unless they asked for the cockpit.
      if (screen === 'flight' && before !== 'flight') useFlyStore.getState().selectF35View(playerSettings().startInCockpit);
    });
    let raf = 0;
    const poll = () => {
      raf = requestAnimationFrame(poll);
      const s = useFlyStore.getState();
      if (screenOpen() || !flyingNow(s)) return;
      flightPad({
        start: () => s.setPhase('paused'),
        up: () => s.setAtlasOpen(true),
        right: () => { if (s.lockedHex) s.setInspectHex(s.lockedHex); },
        left: () => runtime.input?.press('p'),
        down: () => nearby(runtime, s),
      });
    };
    raf = requestAnimationFrame(poll);
    return () => {
      window.removeEventListener('keydown', onKey);
      off();
      cancelAnimationFrame(raf);
    };
  }, [runtime]);
}

/** Notices and the first lesson, as sentences on the flight view. */
export function Guide({ runtime }) {
  const log = useExplorerLog(runtime);
  const prefs = useSyncExternalStore(subscribeExplorerPreferences, explorerPreferences, () => DEFAULT_PREFERENCES);
  const flying = useFlyStore(flyingNow);
  const epoch = useFlyStore((s) => s.warpEpoch);
  const guided = useAdventureStore((s) => s.libraryOpen || !!s.summary || !!s.scenic || s.progress.active?.status === 'flying');
  const ready = flying && log.readyEpoch === epoch;
  const learning = prefs.tutorial === 'new' && !guided && (newPilot(prefs) || !!savedLesson());
  // How much traffic is about and what is still loading belongs on the map, not over a flight.
  const found = log.lane?.kind === 'discovery' && log.lane.text.match(/^Discovered (.+) · /)?.[1];
  const said = log.outage ? 'Satellite imagery is not arriving. The land may look coarse for now.' : found && !learning && !guided ? `${found} is now in your journal` : null;
  useEffect(() => {
    if (ready && said) runtime.prompts?.push({ id: 'notice', text: said, priority: 2, ttlMs: 9000 });
    else runtime.prompts?.drop('notice');
  }, [runtime, ready, said]);
  // What an encounter has to say, once, as every other sentence.
  const told = useEncounterStore((s) => s.result);
  useEffect(() => {
    if (ready && typeof told === 'string') runtime.prompts?.push({ id: 'encounter', text: told.replace(/\.$/, ''), priority: 2, ttlMs: 4000 });
  }, [runtime, ready, told]);
  return learning ? <Lesson runtime={runtime} visible={ready && !runtime.operations?.profile} /> : null;
}

function Lesson({ runtime, visible }) {
  const { step, title, instruction } = useFlightLesson(runtime, false, visible);
  const text = `${title}. ${instruction}`.replace('the Atlas', 'the map');
  useEffect(() => {
    if (visible) runtime.prompts?.push({ id: 'lesson', text, priority: 3, ttlMs: 60000 });
    else runtime.prompts?.drop('lesson');
  }, [runtime, visible, text, step]);
  useEffect(() => () => runtime.prompts?.drop('lesson'), [runtime]);
  return null;
}

/** Journeys and encounters keep their own painters (restyled last); their canvas exists only while one is on. */
export function JourneyMarks({ runtime }) {
  const on = useFlyStore(flyingNow);
  const journey = useAdventureStore((s) => ['flying', 'finish'].includes(s.progress.active?.status) || !!s.scenic);
  const encounter = useEncounterStore((s) => !!s.active);
  return on && (journey || encounter) ? <Marks runtime={runtime} /> : null;
}
function Marks({ runtime }) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas.getContext('2d');
    const waypoint = createAdventureWaypointPainter();
    const encounter = createEncounterPainter();
    const draw = () => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) Object.assign(canvas, { width: Math.round(w * dpr), height: Math.round(h * dpr) });
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      waypoint(ctx, w, h, runtime, useFlyStore.getState(), airDrop);
      encounter(ctx, w, h, runtime, useFlyStore.getState(), airDrop);
    };
    runtime.hudDraw = draw; // HudSyncRig calls it when the frame is drawn
    return () => {
      if (runtime.hudDraw === draw) runtime.hudDraw = null;
      runtime.adventureWaypoint = null;
    };
  }, [runtime]);
  return <canvas ref={ref} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true" />;
}

/** The numbers again as text, four times a second: for scripts, and one labelled region for a screen reader. */
export function HudMirror({ runtime }) {
  const root = useRef(null);
  const tier = useFlyStore((s) => (s.qualityPreset === 'ultra' && s.qualityTier === 'high' ? 'ultra' : s.qualityTier));
  const mode = useFlyStore((s) => s.hudMode);
  useEffect(() => {
    const put = (id, text) => {
      const el = root.current?.querySelector(`[data-v="${id}"]`);
      if (el && el.textContent !== text) el.textContent = text;
    };
    const id = setInterval(() => {
      if (!runtime.flightState || document.hidden) return;
      const m = hudModel(runtime);
      put('kt', String(Math.round(m.kt)));
      put('ft', fmtThousands(Math.round(m.ft)));
      put('agl', fmtThousands(Math.round(m.aglFt)));
      put('hdg', String(Math.round(m.hdgDeg) % 360).padStart(3, '0'));
      put('card', cardinal(m.hdgDeg));
      put('poi', runtime.nearestPoi ?? '');
    }, 250);
    return () => clearInterval(id);
  }, [runtime]);
  return (
    <div ref={root} className="sr-only" role="region" aria-label="Flight data" data-testid="flight-stats-strip" data-calm={mode}>
      <div data-testid="hud-cluster">
        Speed <span className="font-mono" data-v="kt" /> knots, height <span className="font-mono" data-v="ft" /> feet, <span className="font-mono" data-v="agl" /> feet above ground,
        heading <span className="font-mono" data-v="hdg" /> <span data-v="card" />
      </div>
      <span data-testid="hud-poi" data-v="poi" />
      <span data-testid="hud-quality-tier">Q {tier}</span>
    </div>
  );
}
