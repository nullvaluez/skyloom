'use client';

import { use, useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { TitlePresenter, TitleView, TITLE_MODES, titleAircraft } from '@/components/title/TitleShell';
import { useTitleShellStore } from '@/stores/title-shell-store';
import { FAST_START_ACTIVE, FAST_START_ON, FIRST_FLIGHT_ON, launchPassOn } from '@/lib/fly/launch-pass';
import { CONTRACT_TEMPLATES, DAILY_TEMPLATE_IDS } from '@/lib/fly/contracts';
import { pickDaily, utcDayNumber, dailyNowMs } from '@/lib/fly/daily';
import { LoadingPhoto } from '@/components/LaunchScreen';
import { BootReady, BootStatus, TitleLoadingStatus } from './LoadingStatus';
import { useFlyStore } from '@/stores/fly-store';
import { useAdventureStore } from '@/stores/adventure-store';
import { FRONT_DOOR } from '@/lib/fly/fly-constants';
import { attributionsFor } from '@/lib/fly/tile-sources';
import { km, placeAt } from '@/lib/fly/finish/screens/place';
import { airportById } from '@/lib/fly/operations-airports';
import { airportLabel } from '@/lib/fly/ops-labels.mjs';
import { gateToGate } from '@/lib/fly/ops-flags';
import { defaultDestination, readLastSetup } from '@/lib/fly/flight-plan';
import { enterHangarFromTitle, freeFlightAvailable } from '@/lib/fly/front-door';
import { aircraftName, isAircraftId, playableId } from '@/lib/fly/player-aircraft';
import { adventureById } from '@/lib/fly/adventures.mjs';
import { livingAirportsOn } from '@/lib/fly/airport-feature-policy';
import { computeSun } from '@/lib/fly/sun-model';
import { loadCoastlines } from '@/lib/fly/atlas/coastlines';
import {
  ROUTE_MAP,
  TOUR_POSTERS,
  coastPath,
  greatCircle,
  projectRoute,
  routePath,
  formatLatLon,
  lightPhrase,
  orbitHeadingDeg,
  shadeWanted,
  tourIndexAt,
  tourMayAdvance,
  tourStep,
  tourStops,
  TITLE_TOUR,
} from '@/lib/fly/title-tour';
import { warmPlace } from '@/lib/fly/wild/cover';
import { useDeviceLayout } from '@/hooks/use-device-layout';
import { CreditsPanel } from './CreditsPanel';
import { GLASS_ON, stillMotion } from './LivingGlass';
import { GlassSettingsSheet, GlassTitleCredits, SettingsSheet } from './TitleScreen';
import { FINISH_SCREENS_ON } from '@/lib/fly/finish-line';
import { Settings } from '@/components/fly/finish/screens/Settings';
import { Credits } from '@/components/fly/finish/screens/Credits';
import { patience } from '@/lib/fly/finish/screens/own-still';
import { takeControls } from '@/lib/fly/finish/screens/take-controls';
import { hoursAhead } from '@/lib/fly/finish/newyear/when';
import { SEEN, rankPlaces, skyOverPlaces } from '@/lib/fly/finish/screens/good-view';
import './title.css';
import './cinema-title.css';

/*
 * The cinema title — the window-seat title (owner-requested, 2026-10-21).
 *
 * The live world orbiting behind the title IS the view; this layer frames it
 * as a window with a dataview over it:
 *   - a heading tape driven by the title camera's orbit (one transform write
 *     per frame, never React), the coordinates, local time, light, altitude
 *     and the live traffic count (a 1 Hz DOM poll, as the old spot chip);
 *   - the place set large, with its region and the destination's own line;
 *   - a WORLD TOUR over the featured destinations: a window shade closes, the
 *     frozen title flight is staged to the next stop (runtime.stageDestination,
 *     the hangar's own pre-stream), and the shade lifts once that world reads
 *     ready — streaming happens behind the shade, never on screen. The same
 *     shade covers the boot and a hangar pick still streaming;
 *   - a boarding pass for the featured flight, a separate saved flight,
 *     arrow-key navigation and H to watch the panorama.
 *
 * Every harness address of the old title is kept: title-screen (data-ready),
 * title-spot, title-continue, title-explore, title-adventures, watch-airport,
 * title-takeoff-landing, title-logbook, title-settings, title-credits,
 * title-attribution, settings-sheet. The attribution stays visible in every
 * state (Esri's terms), and the Settings / Credits sheets stop above it.
 */

const CFG = TITLE_TOUR;
const TOUR_CFG = CFG.tour ?? {};
const SHADE_CFG = CFG.shade ?? {};
const num = (v, d) => (Number.isFinite(v) ? v : d);
const DWELL_MS = num(TOUR_CFG.dwellSec, 48) * 1000;
const IDLE_MS = num(TOUR_CFG.idleSec, 5) * 1000;
const DOWN_MS = num(SHADE_CFG.downMs, 650);
const MIN_DOWN_MS = num(SHADE_CFG.minDownMs, 1100);
const CAP_MS = num(SHADE_CFG.capSec, 30) * 1000;
const SOUND = CFG.sound !== false;

const OVERHEAD_M = 50000; // what one can call the sky over a place
const pad2 = (n) => String(n).padStart(2, '0');

// Page-lifetime memory: the entrance plays once per page load (exit to title
// returns to a settled title), and the tour keeps its auto setting.
let entrancePlayed = false;

/**
 * Automation (navigator.webdriver: the harness fleet) keeps the tour manual,
 * so no title gate's spot moves under it mid-measurement — the DEVICE_TIERS /
 * PLAYER_SURFACE automation rule. `window.__flyTitleTourAuto = true` opts a
 * harness back in.
 */
function tourAutoAllowed() {
  if (typeof navigator === 'undefined' || navigator.webdriver !== true) return true;
  return typeof window !== 'undefined' && window.__flyTitleTourAuto === true;
}

function clockAt(tz, lon) {
  const offH = Number.isFinite(tz) ? tz : Math.round(lon / 15);
  const d = new Date(Date.now() + offH * 3600 * 1000);
  return `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`;
}

function skyWord(coverPct) {
  if (!Number.isFinite(coverPct)) return null;
  if (coverPct < 12) return 'Clear';
  if (coverPct < 40) return 'Few clouds';
  if (coverPct < 75) return 'Broken';
  return 'Overcast';
}

/** 1 Hz DOM poll of what the window is showing — never per frame. */
function useLiveView(runtime) {
  const [view, setView] = useState(null);
  const cache = useRef({ lat: null, lon: null, place: null });
  useEffect(() => {
    const tick = () => {
      const g = runtime?.geo;
      const spawn = useFlyStore.getState().spawn;
      const lat = Number.isFinite(g?.y) ? g.y : spawn?.lat;
      const lon = Number.isFinite(g?.x) ? g.x : spawn?.lon;
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
      const c = cache.current;
      if (c.place == null || km(lat, lon, c.lat, c.lon) > 1) {
        c.place = placeAt(lat, lon);
        c.lat = lat;
        c.lon = lon;
      }
      // runtime.sun is satellite-only (toy has no live sun): ask the same model,
      // honouring the dev sun pin like the scene does.
      const pin = typeof window !== 'undefined' ? window.__flySunOverride : undefined;
      const sun = runtime?.sun ?? computeSun(lon, lat, Number.isFinite(pin) ? pin : undefined);
      const cam = runtime?.titleCam?.stats;
      const eyeY = cam?.eyeY;
      const wx = runtime?.weather?.wx;
      const tracks = runtime?.traffic?.tracks?.size;
      const next = {
        lat,
        lon,
        place: c.place,
        coords: formatLatLon(lat, lon),
        time: clockAt(hoursAhead(lat, lon), lon),
        light: lightPhrase(sun?.sinEl),
        altFt: Number.isFinite(eyeY) && eyeY > 0 ? Math.round((eyeY * 3.28084) / 100) * 100 : null,
        traffic: Number.isFinite(tracks) && tracks > 0 ? tracks : 0,
        overhead: (runtime?.traffic?.items ?? []).reduce((n, t) => n + (t.distM < OVERHEAD_M), 0),
        tempC: wx?.found && Number.isFinite(wx.tempC) ? Math.round(wx.tempC) : null,
        sky: wx?.found ? skyWord(wx.coverPct) : null,
      };
      const sig = JSON.stringify([next.place.key, next.coords, next.time, next.light?.label, next.altFt, next.traffic, next.overhead, next.tempC, next.sky]);
      setView((prev) => (prev && prev.sig === sig ? prev : { ...next, sig }));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [runtime]);
  return view;
}


const TAPE_PX = 4; // pixels per degree
const TAPE_MARKS = (() => {
  const out = [];
  const card = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  for (let v = -180; v <= 540; v += 5) {
    const h = ((v % 360) + 360) % 360;
    out.push({ x: (v + 180) * TAPE_PX, major: h % 15 === 0, label: card[h] ?? null });
  }
  return out;
})();

/** The heading tape: the title camera's compass heading, one transform write per frame. */
function HeadingTape({ runtime }) {
  const strip = useRef(null);
  const readout = useRef(null);
  useEffect(() => {
    let raf = 0;
    let last = null;
    let lastText = '';
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const h = orbitHeadingDeg(runtime?.titleCam?.stats?.angleDeg);
      if (h == null) return;
      const r = Math.round(h * 20) / 20;
      if (r === last) return;
      last = r;
      if (strip.current) strip.current.style.transform = `translate3d(${(-(h + 180) * TAPE_PX).toFixed(1)}px,0,0)`;
      // The readout repaints only when its whole degree changes.
      const text = `${String(Math.round(h) % 360).padStart(3, '0')}°`;
      if (text !== lastText && readout.current) readout.current.textContent = lastText = text;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [runtime]);
  const width = 720 * TAPE_PX;
  return (
    <div className="tcn-tape" aria-hidden="true">
      <div className="tcn-tape-window">
        <svg ref={strip} className="tcn-tape-strip" width={width} height="26" viewBox={`0 0 ${width} 26`}>
          {TAPE_MARKS.map((m) => (
            <g key={m.x}>
              <line x1={m.x} x2={m.x} y1={m.label ? 12 : m.major ? 15 : 18} y2="22" />
              {m.label && (
                <text x={m.x} y="8" textAnchor="middle" className={m.label.length === 1 ? 'tcn-tape-card' : undefined}>
                  {m.label}
                </text>
              )}
            </g>
          ))}
        </svg>
      </div>
      <span className="tcn-tape-caret" />
      <span className="tcn-tape-read">
        HDG <b ref={readout}>---°</b>
      </span>
    </div>
  );
}


/** The pass's fields for a saved setup or an active journey. */
export function continueFields(last, adventure) {
  if (adventure) {
    const a = adventureById(adventure.id);
    return {
      label: 'Continue',
      sub: a?.name ?? 'Your journey',
      fields: [
        ['Mode', 'Journey'],
        ['Aircraft', isAircraftId(adventure.aircraftId) ? aircraftName(adventure.aircraftId) : 'Hangar'],
        ['To', a?.place ?? '—'],
      ],
      seed: `adv:${adventure.id}`,
      aircraftId: adventure.aircraftId,
    };
  }
  if (!last) return null;
  const who = aircraftName(last.aircraftId);
  if (last.flightMode === 'free') {
    return {
      label: 'Continue',
      sub: `Free flight over ${last.dest.name}`,
      fields: [
        ['Mode', 'Free flight'],
        ['Aircraft', who],
        ['To', last.dest.name],
      ],
      seed: `free:${last.dest.id}`,
      aircraftId: last.aircraftId,
    };
  }
  if (last.start === 'practice') {
    return { label: 'Continue', sub: 'Glider practice over Columbus', fields: [['Mode', 'Practice'], ['Aircraft', who], ['From', 'KOSU']], seed: 'ops:practice', aircraftId: last.aircraftId };
  }
  const l = airportLabel(airportById(last.airportId));
  const start = { apron: 'From the apron', runway: 'On the runway', approach: 'On approach', gate: gateToGate().enabled === true ? 'From the gate' : null }[last.start] ?? 'Takeoff & landing';
  return {
    label: 'Continue',
    sub: `${start} · ${l?.name ?? last.airportId}`,
    fields: [
      ['Mode', last.start === 'approach' ? 'Landing' : 'Takeoff'],
      ['Aircraft', who],
      [last.start === 'approach' ? 'To' : 'From', l?.code ?? last.airportId],
    ],
    seed: `ops:${last.airportId}:${last.start}`,
    aircraftId: last.aircraftId,
  };
}

/** A still covers the world while its camera and scenery are changing. */
function Shade({ state, subject }) {
  const poster = TOUR_POSTERS[subject?.destId];
  return (
    <div className="tcn-shade" data-state={state} aria-hidden="true">
      <div className="tcn-shade-panel">
        <LoadingPhoto src={poster} />
      </div>
    </div>
  );
}

// The coastline path, built once per page from the Atlas's own data.
let coastCache = null;
function useCoastPath() {
  const [d, setD] = useState(coastCache);
  useEffect(() => {
    if (coastCache != null) return undefined;
    let live = true;
    loadCoastlines().then((lines) => {
      coastCache = coastPath(lines);
      if (live) setD(coastCache);
    });
    return () => {
      live = false;
    };
  }, []);
  return d;
}

const GRATICULE = (() => {
  const { w, h, latTop, latBottom } = ROUTE_MAP;
  let d = '';
  for (let lon = -150; lon < 180; lon += 30) d += `M${(((lon + 180) / 360) * w).toFixed(1)} 0V${h}`;
  for (let lat = 60; lat > latBottom; lat -= 30) d += `M0 ${(((latTop - lat) / (latTop - latBottom)) * h).toFixed(1)}H${w}`;
  return d;
})();

const PLANE = 'M6 0L-3 -3.6L-1.4 0L-3 3.6Z';

/**
 * The flight plan: the world (the Atlas coastlines), every stop, and the great
 * circle to the next one. During a hop the arc lights and a plane flies it
 * once (finite; still under reduced motion). A stop is a click away.
 */
function RouteMap({ stops, current, from, to, flying, still, onPick }) {
  const coast = useCoastPath();
  const fLat = from?.lat;
  const fLon = from?.lon;
  const tLat = to?.lat;
  const tLon = to?.lon;
  const arc = useMemo(
    () => (Number.isFinite(fLat) && Number.isFinite(tLat) && (fLat !== tLat || fLon !== tLon) ? routePath(greatCircle({ lat: fLat, lon: fLon }, { lat: tLat, lon: tLon }, 64)) : ''),
    [fLat, fLon, tLat, tLon]
  );
  const { w, h } = ROUTE_MAP;
  const label = (d, cls) => {
    if (!d) return null;
    const p = projectRoute(d.lat, d.lon);
    const right = p.x > w - 96;
    return (
      <text className={cls} x={right ? p.x - 7 : p.x + 7} y={Math.min(h - 4, Math.max(9, p.y + 3))} textAnchor={right ? 'end' : 'start'}>
        {d.name}
      </text>
    );
  };
  const fromStop = current >= 0 ? stops[current] : null;
  const pos = !fromStop && from ? projectRoute(from.lat, from.lon) : null;
  const close = fromStop && to && Math.hypot(projectRoute(fromStop.lat, fromStop.lon).x - projectRoute(to.lat, to.lon).x, projectRoute(fromStop.lat, fromStop.lon).y - projectRoute(to.lat, to.lon).y) < 60;
  return (
    <svg className="tcn-route" width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="group" aria-label="Tour map" data-flying={flying ? '' : undefined}>
      <path className="tcn-route-grat" d={GRATICULE} />
      {coast && <path className="tcn-route-coast" d={coast} />}
      {arc && <path key={`${fLat},${fLon}>${tLat},${tLon}`} className="tcn-route-arc" d={arc} />}
      {stops.map((d, i) => {
        const p = projectRoute(d.lat, d.lon);
        return (
          <g
            key={d.id}
            className="tcn-route-stop"
            data-state={i === current ? 'here' : d === to ? 'next' : undefined}
            transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`}
            onClick={(e) => onPick(i, e)}
          >
            <title>{d.name}</title>
            <circle className="tcn-route-hit" r="8" />
            <circle className="tcn-route-dot" r="2.3" />
          </g>
        );
      })}
      {pos && <circle className="tcn-route-pos" cx={pos.x} cy={pos.y} r="3" />}
      {label(fromStop, 'tcn-route-label')}
      {!close && label(to, 'tcn-route-label tcn-route-label-next')}
      {flying && arc && !still && (
        <g key={`plane-${tLat},${tLon}`} className="tcn-route-plane">
          <path d={PLANE} />
          <animateMotion dur="2.6s" fill="freeze" rotate="auto" path={arc} calcMode="spline" keyTimes="0;1" keySplines="0.45 0 0.2 1" />
        </g>
      )}
    </svg>
  );
}

/**
 * The title (FlyMode mounts it; the classic TitleScreen is no longer mounted).
 * Renders nothing unless the front door is on and the screen is the title.
 */
export function CinemaTitle({ runtime }) {
  const screen = useFlyStore((s) => s.screen);
  if (!FRONT_DOOR.enabled || screen !== 'title') return null;
  return <CinemaBody runtime={runtime} />;
}

function CinemaBody({ runtime }) {
  const adventure = useAdventureStore((s) => s.progress.active);
  const libraryOpen = useAdventureStore((s) => s.libraryOpen);
  const settingsOpen = useFlyStore((s) => s.settingsOpen);
  const creditsOpen = useFlyStore((s) => s.creditsOpen);
  const logbookOpen = useFlyStore((s) => s.logbookOpen);
  const browserOpen = useFlyStore((s) => s.airportBrowserOpen);
  const mapStyle = useFlyStore((s) => s.mapStyle);
  const trafficSource = useFlyStore((s) => s.trafficSource);
  const device = useDeviceLayout();
  const { isPhone } = device;
  const bootStatus = use(BootStatus);
  const pending = useTitleShellStore(s => s.intent);
  const watchRequested = useTitleShellStore(s => s.watchRequested);
  const bootReady = use(BootReady);
  const view = useLiveView(runtime);
  const [last] = useState(() => readLastSetup()); // read on mount = every showing
  const free = freeFlightAvailable();
  const watch = livingAirportsOn();
  const attributions = attributionsFor(mapStyle, trafficSource);

  const [motion] = useState(() => {
    if (stillMotion()) return 'still';
    if (entrancePlayed) return 'done';
    entrancePlayed = true;
    return 'enter';
  });

  // --- audio: the first click unlocks; focus ticks and the confirm chime ----
  const unlock = () => runtime?.audio?.resume?.();
  const lastTick = useRef(0);
  const tick = useCallback(() => {
    if (!SOUND) return;
    const now = performance.now();
    if (now - lastTick.current < 70) return;
    lastTick.current = now;
    runtime?.audio?.uiFocus?.();
  }, [runtime]);
  const confirm = () => {
    unlock();
    if (SOUND) runtime?.audio?.uiConfirm?.();
  };

  // --- the menu: the pass, then the modes ----------------------------------
  const saved = continueFields(last, adventure);
  const [hereAircraft] = useState(() => playableId(titleAircraft(last)) ?? 'fighter');
  const [goal] = useState(() => {
    if (!FIRST_FLIGHT_ON || !last) return null;
    const [id] = pickDaily(utcDayNumber(dailyNowMs()), DAILY_TEMPLATE_IDS);
    return CONTRACT_TEMPLATES.find(t => t.id === id)?.label;
  });
  const contPass = goal && saved && !adventure ? { ...saved, sub: 'Today · ' + goal } : saved;
  const flyHere = destination => {
    confirm();
    if (launchPassOn('FIRST_FLIGHT','skipHangar')) {
      const dest = destination ?? defaultDestination(runtime, useFlyStore.getState().spawn);
      if (FINISH_SCREENS_ON && takeControls(runtime, { aircraftId: hereAircraft, dest })) return;
      if (runtime.launchSetup?.({ flightMode: 'free', aircraftId: hereAircraft, dest })) return;
    }
    enterHangarFromTitle('free', runtime);
  };
  const onContinue = () => {
    confirm();
    if (adventure) {
      if (!runtime.adventures?.resume()) useAdventureStore.getState().setLibraryOpen(true);
      return;
    }
    if (typeof runtime?.launchSetup === 'function') runtime.launchSetup(last);
    else enterHangarFromTitle(last?.flightMode ?? 'ops', runtime);
  };
  const modes = TITLE_MODES.filter(m => (free || m.key !== 'journeys') && (watch || m.key !== 'watch'));
  const run = (kind, id) => {
    if (kind === 'fly') return flyHere(id);
    if (kind === 'continue') return contPass ? onContinue() : flyHere();
    const store = useFlyStore.getState();
    if (id === 'logbook') return store.setLogbookOpen(true);
    if (id === 'settings') return store.setSettingsOpen(true);
    if (id === 'credits') return store.openCredits();
    confirm();
    if (id === 'journeys' && free) return useAdventureStore.getState().setLibraryOpen(true);
    if (id === 'watch' && watch) return useFlyStore.setState({ airportBrowserOpen: true });
    return enterHangarFromTitle(id === 'ops' ? 'ops' : 'free', runtime);
  };
  const [hop, setHop] = useState(null); // the stop the shade is opening onto
  // Mounted over a ready world with nothing streaming: open from the first frame.
  const [shade, setShade] = useState(() => (bootReady && !shadeWanted({ bootReady, staging: runtime?.staging, now: -Infinity, capMs: CAP_MS }) ? 'up' : 'down'));
  const hopping = !!hop || shade === 'down';
  const select = FAST_START_ON || FIRST_FLIGHT_ON ? useTitleShellStore.getState().commit : run;
  const execute = useEffectEvent(run);
  useEffect(() => {
    const browsing = pending?.kind === 'mode' && pending.id === 'free' && !!runtime?.stageDestination;
    if (!(FAST_START_ON || FIRST_FLIGHT_ON) || (!bootReady && !browsing)) return;
    // "Fly now" while a new place is loading waits for it, so the flight begins without a warp.
    if (FINISH_SCREENS_ON && pending?.kind === 'fly' && hopping) return;
    useTitleShellStore.setState({ engine: 'ready', liveVisible: bootReady && (!isPhone || FAST_START_ACTIVE.phoneLive || watchRequested) });
    if (!pending) return;
    const intent = useTitleShellStore.getState().takeIntent();
    if (!intent) return;
    execute(intent.kind, intent.id);
    if (useFlyStore.getState().screen === 'title') useTitleShellStore.getState().resetPass();
  }, [bootReady, pending, isPhone, runtime, watchRequested, hopping]);
  useEffect(() => () => {
    if ((FAST_START_ON || FIRST_FLIGHT_ON) && useFlyStore.getState().screen !== 'title') useTitleShellStore.getState().resetPass();
  }, []);

  // --- the tour + the shade ---------------------------------------------------
  const reduced = motion === 'still';
  const stops = useMemo(() => {
    const pin = typeof window !== 'undefined' ? window.__flySunOverride : undefined;
    // The dev sun pin, like the scene; unpinned, tourStops reads the clock itself.
    return tourStops({ style: mapStyle, now: Number.isFinite(pin) ? pin : undefined, minSunDeg: num(TOUR_CFG.minNightSunDeg, -4) });
  }, [mapStyle]);
  // The tour goes by itself only to where something can be seen now. A player who asks for a place gets it.
  const [seen, setSeen] = useState(null);
  useEffect(() => {
    if (!FINISH_SCREENS_ON) return;
    skyOverPlaces(20000).then((report) => setSeen(new Set(rankPlaces(window.__flySunOverride ?? Date.now(), report ?? {}).filter((r) => r.score >= SEEN).map((r) => r.d.id))));
  }, []);
  const auto = !reduced && tourAutoAllowed() && (isPhone ? TOUR_CFG.autoPhone === true : TOUR_CFG.autoDesktop !== false);
  const here = view ? tourIndexAt(stops, view.lat, view.lon) : -1;
  const [hopFrom, setHopFrom] = useState(null); // where that hop left from (the route map's arc)
  const [stagePct, setStagePct] = useState(0);
  const [shownKey, setShownKey] = useState(0);
  const covered = settingsOpen || creditsOpen || logbookOpen || browserOpen || libraryOpen;
  // WILD_COVER: the next stop's land cover, fetched while this one is on show.
  useEffect(() => {
    const next = shade === 'up' && auto ? stops[tourStep(stops.length, here, 1)] : null;
    if (next) warmPlace(next.lat, next.lon);
  }, [shade, auto, stops, here]);
  const live = useRef({});
  useEffect(() => {
    live.current = { auto, covered, here, stops, bootReady, seen, pos: view ? { lat: view.lat, lon: view.lon } : null };
  });
  const hopRef = useRef(null);
  const shadeRef = useRef(shade);
  const shownMs = useRef(0); // time at this stop with the shade up and nothing over the title
  const lastInput = useRef(0);
  const markInput = (e) => {
    lastInput.current = e.timeStamp;
  };

  const hopTo = useCallback(
    (dest) => {
      if (!dest || typeof runtime?.stageDestination !== 'function') return false;
      useTitleShellStore.getState().resetPass();
      hopRef.current = { dest, closedAt: performance.now(), staged: false };
      const L = live.current;
      setHopFrom(L.here >= 0 ? L.stops[L.here] : L.pos);
      setHop(dest);
      setStagePct(0);
      shadeRef.current = 'down';
      setShade('down');
      return true;
    },
    [runtime]
  );
  const pickStop = (i, e) => {
    markInput(e);
    const L = live.current;
    if (i !== L.here && hopTo(L.stops[i])) tick();
  };
  const step = (dir, e) => {
    markInput(e);
    const L = live.current;
    const from = hopRef.current ? L.stops.indexOf(hopRef.current.dest) : L.here;
    const to = tourStep(L.stops.length, from, dir);
    if (to >= 0 && hopTo(L.stops[to])) tick();
  };

  useEffect(() => {
    let lastPoll = window.performance.now();
    lastInput.current = lastPoll;
    const id = setInterval(() => {
      const now = performance.now();
      const dt = Math.min(1000, now - lastPoll);
      lastPoll = now;
      const L = live.current;
      const h = hopRef.current;
      const capMs = patience(CAP_MS, !!useTitleShellStore.getState().intent); // FINISH LINE (SCREENS): while a photograph of the place stands there it goes on until the world is whole
      if (h) {
        if (!h.staged && now - h.closedAt >= DOWN_MS) {
          h.staged = true;
          if (!runtime?.stageDestination?.(h.dest)) {
            hopRef.current = null;
            setHop(null);
          }
        }
        const s = runtime?.staging;
        if (h.staged && hopRef.current) {
          const mine = s && s.key === h.dest.id;
          setStagePct(mine ? Math.round((s.progress || 0) * 100) : 100);
          const done = !mine || s.ready || now - s.since >= capMs;
          if (done && now - h.closedAt >= MIN_DOWN_MS) {
            hopRef.current = null;
            setHop(null);
          }
        }
      }
      const want = !!hopRef.current || shadeWanted({ bootReady: L.bootReady, staging: runtime?.staging, now, capMs });
      const next = want ? 'down' : 'up';
      if (next !== shadeRef.current) {
        shadeRef.current = next;
        setShade(next);
        if (next === 'up') {
          shownMs.current = 0;
          setShownKey((k) => k + 1);
        }
      }
      const tabHidden = typeof document !== 'undefined' && document.hidden;
      // FINISH LINE (PACE): a place whose world still comes in has hardly been seen; the tour does not travel on from it.
      if (!want && !L.covered && !tabHidden) shownMs.current += runtime?.arrivals?.missing(null).some((n) => n !== 'programs' && n !== 'shadows') ? dt / 4 : dt;
      if (!hopRef.current && !want && !useTitleShellStore.getState().intent) {
        const ok = tourMayAdvance({
          auto: L.auto,
          covered: L.covered,
          hidden: tabHidden,
          bootReady: L.bootReady,
          busy: false,
          dwellMs: DWELL_MS,
          shownMs: shownMs.current,
          idleMs: now - lastInput.current,
          idleNeedMs: IDLE_MS,
        });
        if (ok && L.stops.length > 1) {
          let to = L.here;
          for (let i = 0; i < L.stops.length; i++) {
            to = tourStep(L.stops.length, to, 1);
            if (!L.seen?.size || L.seen.has(L.stops[to].id)) break;
          }
          if (to !== L.here) hopTo(L.stops[to]);
        }
      }
    }, 250);
    return () => clearInterval(id);
  }, [runtime, hopTo]);

  const place = view?.place;
  const shadeSubject = hop ? { name: hop.name, region: hop.region, destId: hop.id } : place;
  const nextStop = stops[tourStep(stops.length, here, 1)];
  const progress = FAST_START_ON && !bootReady ? bootStatus :
    (!bootReady || !!hop) && <TitleLoadingStatus destination={hop?.name} progress={stagePct} />;
  const finish = FINISH_SCREENS_ON && {
    runtime, onStop: pickStop,
    boot: !bootReady ? bootStatus : hop ? { pct: stagePct, caption: `Loading ${hop.name}` } : null,
    // The settings are part of this title, not a sheet over it.
    covered: creditsOpen || logbookOpen || browserOpen || libraryOpen,
    settings: settingsOpen ? <Settings runtime={runtime} title onClose={() => useFlyStore.getState().setSettingsOpen(false)} /> : null,
  };
  return (
    <TitlePresenter>
      <TitleView
        {...{ device, view, contPass, select, modes, stops, here, step, tick, unlock, markInput,
          progress, covered, bootReady, auto, hop, shade, shownKey, attributions, ...finish }}
        logbookOpen={logbookOpen || (FAST_START_ON && (browserOpen || libraryOpen))}
        fast={FAST_START_ON}
        motion={FAST_START_ON && !reduced ? 'done' : motion}
        aircraftId={hereAircraft}
        titleZ={FRONT_DOOR.titleZ}
        dwellMs={DWELL_MS}
        aircraft={aircraftName(hereAircraft)}
        headingTape={<HeadingTape runtime={runtime} />}
        shadePanel={<Shade state={shade} subject={shadeSubject} />}
        routeMap={(
          <RouteMap
            stops={stops}
            current={hop ? stops.indexOf(hopFrom) : here}
            from={hop ? hopFrom : here >= 0 ? stops[here] : view ? { lat: view.lat, lon: view.lon } : null}
            to={hop ?? nextStop}
            flying={!!hop}
            still={reduced}
            onPick={pickStop}
          />
        )}
      >
        {FINISH_SCREENS_ON && creditsOpen && <Credits onClose={() => useFlyStore.getState().closeCredits()} />}
        {!GLASS_ON && settingsOpen && <SettingsSheet phone={isPhone} />}
        {!GLASS_ON && creditsOpen && !settingsOpen && (
          <div className="fly-title-modal" onClick={(e) => e.target === e.currentTarget && useFlyStore.getState().closeCredits()}>
            <CreditsPanel onClose={() => useFlyStore.getState().closeCredits()} />
          </div>
        )}
        {GLASS_ON && !FINISH_SCREENS_ON && <GlassSettingsSheet open={settingsOpen} phone={isPhone} />}
        {GLASS_ON && !FINISH_SCREENS_ON && <GlassTitleCredits open={creditsOpen && !settingsOpen} />}
      </TitleView>
    </TitlePresenter>
  );
}
