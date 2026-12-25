'use client';

import { use, createContext, useLayoutEffect, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Binoculars,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Compass,
  EyeOff,
  Globe2,
  MapPin,
  Plane,
  RotateCcw,
  Moon,
  Play,
  PlaneTakeoff,
  Settings,
  Sun,
  Sunrise,
} from 'lucide-react';
import { deviceAttr, useDeviceLayout } from '@/hooks/use-device-layout';
import { useTitleShellStore } from '@/stores/title-shell-store';
import { recordBootStage } from '@/lib/fly/analytics';
import { FAST_START_ACTIVE, launchPassOn } from '@/lib/fly/launch-pass';
import { AircraftArt, LoadingPass, PassHeader, PreparingFlight } from './Boarding';
import { MapSources } from '@/components/MapSources';
import { titleSeed, sunElevationDeg } from '@/lib/fly/title-start';
import { openingPlace, skyOverPlaces } from '@/lib/fly/finish/screens/good-view';
import { formatLatLon, lightPhrase, tourStops, tourStep } from '@/lib/fly/title-tour';
import { sizesOf, srcSetOf, stillFor } from '@/lib/fly/stills-manifest.mjs';
import { FLEET_PRESENTATION } from '@/lib/fly/fleet-aircraft.mjs';
import { FINISH_SCREENS_ON } from '@/lib/fly/finish-line';
import { TitleWords } from '@/components/fly/finish/screens/TitleWords';
import '@/components/fly/hud/title.css';
import '@/components/fly/hud/cinema-title.css';
import '@/components/fly/hud/flight-ui.css';
import '@/components/fly/hud/touch-flight.css';

const pad2 = (n) => String(n).padStart(2, '0');
const noop = () => {};
const LiveTitle = createContext(null);
const SHEET_LABELS = { settings: 'Settings', credits: 'Credits', logbook: 'Travel journal' };

// FlyMode contributes the live title to the same React position as the preview.
// The pass, buttons, focus and keyboard state survive the engine mounting.
export function TitlePresenter({ children }) {
  const publish = use(LiveTitle);
  useLayoutEffect(() => {
    if (!publish) return;
    publish(children);
    return () => publish(null);
  }, [children, publish]);
  return publish ? null : children;
}

const THREAD = 'M-120 63C-40 61 60 58 180 52C250 48.5 292 24 322-6';
const HEAD = 'M8 0L5-1L1-1.2L-2-7.6L-4-7.6L-2.6-1.2L-6.4-1L-8-3.6L-9.3-3.6L-8.4 0L-9.3 3.6L-8 3.6L-6.4 1L-2.6 1.2L-4 7.6L-2 7.6L1 1.2L5 1Z';
const THREAD_BOX = '-130 -30 470 120';

export function Wordmark() {
  return (
    <h1 className="fly-title-wordmark lwt-wordmark">
      <span className="lwt-wm-sky">Sky</span>
      <span className="lwt-wm-loom">
        l
        <span className="lwt-wm-oo">
          oo
          <svg className="lwt-thread lwt-thread-under" viewBox={THREAD_BOX} aria-hidden="true" focusable="false">
            <defs>
              <linearGradient id="lwt-thread-g" gradientUnits="userSpaceOnUse" x1="-120" y1="0" x2="322" y2="0">
                <stop offset="0" stopColor="#7fe7ff" stopOpacity="0" />
                <stop offset="0.3" stopColor="#7fe7ff" stopOpacity="0.9" />
                <stop offset="1" stopColor="#f2feff" />
              </linearGradient>
              <linearGradient id="lwt-thread-h" gradientUnits="userSpaceOnUse" x1="-120" y1="0" x2="322" y2="0">
                <stop offset="0" stopColor="#050a16" stopOpacity="0" />
                <stop offset="0.3" stopColor="#050a16" stopOpacity="0.62" />
                <stop offset="1" stopColor="#050a16" stopOpacity="0.62" />
              </linearGradient>
              <radialGradient id="lwt-thread-glow">
                <stop offset="0" stopColor="#7fe7ff" stopOpacity="0.55" />
                <stop offset="1" stopColor="#7fe7ff" stopOpacity="0" />
              </radialGradient>
              <clipPath id="lwt-thread-over">
                <rect x="-6" y="-30" width="72" height="120" />
                <rect x="131.5" y="-30" width="210" height="120" />
              </clipPath>
            </defs>
            <path className="lwt-t" d={THREAD} pathLength="100" stroke="url(#lwt-thread-g)" strokeWidth="4.4" fill="none" strokeLinecap="round" />
          </svg>
          <svg className="lwt-thread lwt-thread-over" viewBox={THREAD_BOX} aria-hidden="true" focusable="false">
            <g clipPath="url(#lwt-thread-over)">
              <path className="lwt-t" d={THREAD} pathLength="100" stroke="url(#lwt-thread-h)" strokeWidth="8.5" fill="none" strokeLinecap="round" />
              <path className="lwt-t" d={THREAD} pathLength="100" stroke="url(#lwt-thread-g)" strokeWidth="4.4" fill="none" strokeLinecap="round" />
            </g>
            <g className="lwt-head" transform="translate(322 -6) rotate(-45) scale(1.25)">
              <circle r="14" fill="url(#lwt-thread-glow)" />
              <path d={HEAD} fill="#f2feff" />
            </g>
          </svg>
        </span>
        m
      </span>
    </h1>
  );
}

// The fast shell only knows the fleet presentation. The engine validates the
// saved setup and supplies the authoritative aircraft name once mounted.
function previewAircraft(id) {
  if (id === 'c17') return 'C-17';
  if (id === 'f35') return 'F-35A';
  const slug = FLEET_PRESENTATION[id]?.slug ?? 'vector';
  return slug[0].toUpperCase() + slug.slice(1);
}

// A short scenic flight can change the selected aircraft without replacing
// Continue. Older saves may have only the last full flight.
export function titleAircraft(last) {
  let id;
  try { id = localStorage.getItem('fly-aircraft'); } catch { /* Saved setups are optional. */ }
  const selected = id ?? last?.aircraftId;
  return Object.hasOwn(FLEET_PRESENTATION, selected) ? selected : 'fighter';
}

export const TITLE_MODES = [
  { key: 'free', testid: 'title-explore', label: 'Free Flight', desc: 'Choose your aircraft and destination.', Icon: Globe2 },
  { key: 'journeys', testid: 'title-adventures', label: 'Guided Journeys', desc: 'Curated flights, four discoveries each.', Icon: Compass },
  { key: 'watch', testid: 'watch-airport', label: 'Watch an Airport', desc: 'A window seat on real arrivals.', Icon: Binoculars, tag: 'Live' },
  { key: 'ops', testid: 'title-takeoff-landing', label: 'Takeoff & Landing', desc: 'Real runways, worldwide.', Icon: PlaneTakeoff },
];

function TitleStill({ subject, sunElDeg, visible }) {
  const still = stillFor(subject?.destId, sunElDeg);
  return (
    <div className="tcn-shade" data-state={visible ? 'down' : 'up'} aria-hidden="true"
      style={{ '--live-fade': FAST_START_ACTIVE.liveFadeMs + 'ms' }}>
      <div className="tcn-shade-panel" style={still ? { backgroundImage: 'url(' + still.blur + ')' } : undefined}>
        {still && <picture key={still.src[1280]}>
          {still.avif && <source type="image/avif" srcSet={srcSetOf(still.avif)} sizes={sizesOf(still)} />}
          <img alt="" width="1280" height="720" src={still.src[1280]} srcSet={srcSetOf(still.src)} sizes={sizesOf(still)} fetchPriority="high" />
        </picture>}
      </div>
    </div>
  );
}

function ClassicTitleView({ device, view, contPass, aircraft, aircraftId, select: confirmChoice, modes = TITLE_MODES,
  stops, here, step, motion, attributions, titleZ = 50, dwellMs = 48000,
  tick = noop, unlock = noop, markInput = noop, progress, shadePanel, routeMap, headingTape,
  covered, logbookOpen, bootReady, auto, hop, shade = 'down', shownKey, children, fast = false }) {
  const { isPhone, isTouch, orientation } = device;
  const passState = useTitleShellStore(s => s.passState);
  const liveVisible = useTitleShellStore(s => s.liveVisible);
  const [uiHidden, setUiHidden] = useState(false);
  const intent = useTitleShellStore(s => s.intent);
  const boarding = fast && passState === 'boarding' && !bootReady;
  const cancelRef = useRef(null);
  const returnFocus = useRef(null);
  const rootRef = useRef(null);
  const attrRef = useRef(null);
  const passRef = useRef(null);
  const [active, setActive] = useState(contPass ? 'continue' : 'pass');
  const activate = (key) => {
    if (active === key) return;
    setActive(key);
    tick();
  };

  useEffect(() => {
    if (!isTouch) passRef.current?.focus({ preventScroll: true });
  }, [isTouch]);
  useEffect(() => {
    if (boarding) cancelRef.current?.focus({ preventScroll: true });
    else if (returnFocus.current) {
      // Cancelling restores the launch button. A newly mounted hangar or
      // dialog has already taken focus and must keep it.
      if (document.activeElement === document.body || rootRef.current?.contains(document.activeElement)) {
        returnFocus.current.focus({ preventScroll: true });
      }
      returnFocus.current = null;
    }
  }, [boarding]);

  // --- the credit strip reserve (the sheets stop above it) ------------------
  useEffect(() => {
    const root = rootRef.current;
    const attr = attrRef.current;
    if (!root || !attr) return undefined;
    const apply = () => {
      const rr = root.getBoundingClientRect();
      const ar = attr.getBoundingClientRect();
      const reserve = ar.height > 0 ? Math.max(0, Math.ceil(rr.bottom - ar.top + 4)) : 0;
      root.style.setProperty('--fly-title-attr-reserve', `${reserve}px`);
    };
    apply();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(apply) : null;
    ro?.observe(root);
    ro?.observe(attr);
    return () => ro?.disconnect();
  }, []);

  // --- keyboard: ↑↓ menu focus, ← → places, H hides the interface ------------
  const hideUi = () => {
    if (fast && isPhone && !liveVisible) {
      useTitleShellStore.setState({ watchRequested: true, engine: bootReady ? 'ready' : 'loading' });
    }
    setUiHidden(true);
    rootRef.current?.focus({ preventScroll: true });
  };
  const showUi = () => {
    setUiHidden(false);
    requestAnimationFrame(() => passRef.current?.focus({ preventScroll: true }));
  };
  const onKeyDown = (e) => {
    if (fast && e.repeat && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      return;
    }
    markInput(e);
    if (covered || e.altKey || e.ctrlKey || e.metaKey) return;
    if (boarding) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        useTitleShellStore.getState().resetPass();
      }
      return;
    }
    if (uiHidden) {
      e.preventDefault();
      e.stopPropagation();
      showUi();
      return;
    }
    const k = e.key;
    if (k === 'ArrowDown' || k === 'ArrowUp') {
      const items = [...(rootRef.current?.querySelectorAll('[data-tcn-nav]') ?? [])];
      if (!items.length) return;
      // From the highlighted row (a hover moves the highlight too), else the focus.
      const lit = items.findIndex((el) => el.hasAttribute('data-active'));
      const at = lit >= 0 ? lit : items.indexOf(document.activeElement);
      const next = items[(at < 0 ? 0 : at + (k === 'ArrowDown' ? 1 : -1) + items.length) % items.length];
      next.focus();
      e.preventDefault();
      e.stopPropagation();
    } else if (k === 'ArrowLeft' || k === 'ArrowRight') {
      step(k === 'ArrowLeft' ? -1 : 1, e);
      e.preventDefault();
      e.stopPropagation();
    } else if ((k === 'h' || k === 'H') && !e.repeat) {
      hideUi();
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const place = hop ?? view?.place;
  const shadeSubject = hop ? { name: hop.name, region: hop.region, destId: hop.id } : place;
  const select = (kind, id) => {
    if (fast && !bootReady) returnFocus.current = document.activeElement;
    confirmChoice(kind, kind === 'fly' ? place?.destId ?? place?.id : id);
  };
  const index = hop ? stops.indexOf(hop) : here;
  const seed = 'here:' + (place?.key ?? place?.id ?? 'earth');
  const label = place?.name || 'Free flight';
  const LightIcon = view?.light?.kind === 'night' ? Moon : view?.light?.kind === 'golden' ? Sunrise : Sun;
  const resuming = intent?.kind === 'continue' ? contPass : null;
  const opening = intent?.kind === 'mode' && (SHEET_LABELS[intent.id] ?? modes.find(m => m.key === intent.id)?.label);
  const navProps = (key) => ({
    'data-tcn-nav': '',
    'data-active': active === key ? '' : undefined,
    onFocus: () => activate(key),
    onPointerEnter: () => activate(key),
  });

  return (
    <div
      ref={rootRef}
      className="tcn"
      data-testid="title-screen"
      data-overlay="title"
      data-fast-start={fast ? '1' : undefined}
      data-pass-state={fast ? passState : undefined}
      data-aviation={launchPassOn('AVIATION_MOTION') && motion !== 'still' ? '1' : undefined}
      data-ready={bootReady ? 'true' : 'false'}
      data-phone={isPhone ? '1' : undefined}
      data-orient={orientation}
      data-motion={motion}
      data-shade={shade}
      data-ui={uiHidden ? 'hidden' : 'shown'}
      hidden={logbookOpen}
      tabIndex={-1}
      style={{ zIndex: fast ? 51 : titleZ, '--tcn-dwell': `${dwellMs}ms` }}
      onPointerDownCapture={(e) => {
        unlock();
        markInput(e);
      }}
      onPointerDown={(e) => {
        if (uiHidden) {
          e.preventDefault();
          showUi();
        }
      }}
      onPointerMove={markInput}
      onKeyDown={onKeyDown}
    >
      {fast ? <TitleStill subject={shadeSubject} sunElDeg={view?.light?.el} visible={shade !== 'up' || !liveVisible} /> : shadePanel}
      <div className="tcn-scrim" aria-hidden="true" />
      <div className="launch-view tcn-ui" inert={uiHidden || boarding || covered} hidden={boarding}>
        <header className="tcn-top">
          <div className="tcn-brand lwt"><Wordmark /></div>
          <nav className="tcn-secondary" aria-label="More">
            <button type="button" data-testid="title-logbook" aria-label="Travel journal" onClick={() => select('mode', 'logbook')}>
              <BookOpen /><span>Travel journal</span>
            </button>
            <button type="button" data-testid="title-hide-ui" onClick={hideUi} aria-label="Hide the interface and watch">
              <EyeOff /><span>Watch</span>
            </button>
            <button type="button" data-testid="title-settings" aria-label="Settings" onClick={() => select('mode', 'settings')}>
              <Settings /><span>Settings</span>
            </button>
          </nav>
          {!boarding && (progress || headingTape)}
        </header>

        <AircraftArt id={aircraftId} />
        <div className="tcn-deck">
          <section className="boarding-ticket launch-place" aria-label="World tour" data-testid="title-spot">
            <PassHeader seed={seed} />
            <div className="tcn-stop">
              <div className="tcn-city"><h2 className="tcn-name" aria-live="polite"
                data-len={label.length > 16 ? 'extra' : label.length > 11 ? 'long' : label.length > 8 ? 'mid' : undefined}>
                {label}
              </h2></div>
              <div className="launch-tour">
                <button type="button" data-testid="title-tour-prev" aria-label="Previous place" onClick={e => step(-1, e)}><ChevronLeft /></button>
                <button type="button" data-testid="title-tour-next" aria-label="Next place" onClick={e => step(1, e)}><ChevronRight /></button>
              </div>
            </div>
            <div className="launch-local">
              {place?.region && <span><MapPin size={16} />{place.region}</span>}
              {view?.time && !hop && <span><LightIcon size={16} aria-label={view.light?.label || 'Local time'} />{view.time}</span>}
            </div>
            <div className="tcn-stub">
              <button type="button" className="tcn-aircraft" data-testid="title-change-aircraft" onClick={() => select('mode', 'free')}>
                <Plane aria-hidden="true" />
                <span><strong>{aircraft}</strong>Change aircraft</span>
                <ChevronRight aria-hidden="true" />
              </button>
              <button type="button" className="tcn-pass" ref={contPass ? null : passRef} {...navProps('pass')}
                data-testid="title-fly-here" onClick={() => select('fly')} aria-label={'Fly here · ' + label + ' · ' + aircraft}>
                <Play size={18} fill="currentColor" aria-hidden="true" />Fly here
              </button>
            </div>
          </section>
          <nav className="tcn-menu" aria-label="Ways to fly">
            {contPass && (
              <button type="button" className="tcn-row tcn-resume" ref={passRef} {...navProps('continue')}
                data-testid="title-continue" onClick={() => select('continue')}>
                <RotateCcw aria-hidden="true" />
                <span className="tcn-row-text">
                  <strong>Continue</strong>
                  <span>{contPass.fields[2][1]} · {contPass.fields[1][1]}</span>
                  <span>{contPass.sub}</span>
                </span>
                <ArrowRight className="tcn-row-go" aria-hidden="true" />
              </button>
            )}
            {modes.map(m => (
              <button type="button" key={m.key} className="tcn-row" {...navProps(m.key)}
                data-testid={m.testid} onClick={() => select('mode', m.key)}>
                <m.Icon aria-hidden="true" />
                <span className="tcn-row-text">
                  <strong>{m.label}</strong>
                  <span>{m.desc}</span>
                </span>
                {m.tag && <span className="tcn-row-tag">{m.tag}</span>}
                <ArrowUpRight className="tcn-row-go" aria-hidden="true" />
              </button>
            ))}
          </nav>
        </div>

        <aside className="tcn-tour" aria-label="Tour details">
          {routeMap}
          <div className="tcn-tour-head">
            World tour
            <span className="tcn-dots" aria-hidden="true">
              {stops.map((d, i) => (
                <span key={d.id} data-on={i === index ? '' : undefined}>
                  {i === index && !hop && shade === 'up' && auto && <i key={shownKey} data-run={!covered ? '' : undefined} />}
                </span>
              ))}
            </span>
            {index >= 0 && <span>{pad2(index + 1)} / {pad2(stops.length)}</span>}
          </div>
          {place?.blurb && <p>{place.blurb}</p>}
          {view && !hop && (
            <div className="tcn-data">
              <span>{view.coords}</span>
              {view.altFt != null && <span>{view.altFt.toLocaleString('en-US')} ft</span>}
              {(view.tempC != null || view.sky) && <span>{[view.tempC != null && view.tempC + '°C', view.sky].filter(Boolean).join(' ')}</span>}
              {view.traffic > 0 && <span className="tcn-live">{view.traffic.toLocaleString('en-US')} aircraft</span>}
            </div>
          )}
        </aside>
        {!isTouch && <p className="tcn-keys" aria-hidden="true">
          <span><kbd>↑</kbd><kbd>↓</kbd> Choose</span>
          <span><kbd>Enter</kbd> Select</span>
          <span><kbd>←</kbd><kbd>→</kbd> Places</span>
          <span><kbd>H</kbd> Watch</span>
        </p>}
      </div>
      {boarding && (
        <div className="tcn-boarding" role="dialog" aria-label="Preparing Skyloom">
          <LoadingPass aircraftId={resuming?.aircraftId ?? aircraftId} seed={resuming?.seed ?? seed}>
            <div className="loading-name">{opening || resuming?.fields[2][1] || label}</div>
            {progress || <PreparingFlight />}
            <button ref={cancelRef} type="button" className="tcn-cancel" onClick={() => useTitleShellStore.getState().resetPass()}>
              Cancel
            </button>
          </LoadingPass>
        </div>
      )}
      <footer className="tcn-foot">
        <div ref={attrRef} className="tcn-attr" data-testid="title-attribution">
          <MapSources sources={attributions}>
            <button type="button" data-testid="title-credits" disabled={boarding || covered} onClick={e => {
              e.currentTarget.closest('details').open = false;
              select('mode', 'credits');
            }}>Credits and licenses</button>
          </MapSources>
        </div>
      </footer>

      {uiHidden && (
        <p className="tcn-watch-hint" role="status">
          {isTouch ? 'Tap anywhere to return' : 'Press any key to return'}
        </p>
      )}

      {children}
    </div>
  );
}

/** The words of the finish pass or the boarding pass before it: the same props, so nothing above them changes. */
export const TitleView = FINISH_SCREENS_ON ? TitleWords : ClassicTitleView;
const SHELL_BOOT = { pct: 0, caption: 'Preparing your flight' };

// The flight plan validates saved setups before launch, including older saves.
function preview(seed, place, device) {
  const { last, now } = seed;
  const aircraftId = seed.aircraftId;
  const aircraft = previewAircraft(aircraftId);
  const name = seed.place?.name ?? last?.airportId ?? place?.name ?? 'Free flight';
  const mode = last?.flightMode === 'ops' ? 'Takeoff & landing' : 'Free flight';
  const contPass = last && {
    aircraftId: last.aircraftId,
    fields: [['Mode', mode], ['Aircraft', previewAircraft(last.aircraftId)], ['To', name]],
    sub: mode,
    seed: 'free:' + (seed.place?.id ?? name),
  };
  const sun = place && sunElevationDeg(place, now);
  const view = place ? {
    place: { ...place, key: place.id, destId: place.id }, lat:place.lat, lon:place.lon,
    coords:formatLatLon(place.lat,place.lon), light:lightPhrase(Math.sin(sun * Math.PI / 180)),
    time:new Date(now + (place.tz ?? Math.round(place.lon / 15)) * 3600000).toISOString().slice(11,16),
  } : null;
  const stops = tourStops({ now });
  return {
    device, view, contPass, aircraft, aircraftId, stops, here: stops.findIndex(d => d.id === place?.id),
    attributions: stillFor(place?.id, sun)?.credit ?? 'Skyloom',
  };
}

export function TitleShell({ children }) {
  const device = useDeviceLayout();
  const [initial] = useState(() => {
    const seed = titleSeed();
    return { ...seed, aircraftId: titleAircraft(seed.last) };
  });
  useEffect(() => {
    const id = requestAnimationFrame(() => recordBootStage('title_interactive'));
    return () => cancelAnimationFrame(id);
  }, []);
  const [place, setPlace] = useState(initial.place);
  const [presentation, publish] = useState();
  // Under tonight's sky the place of the last flight may show nothing but the inside of a cloud. The report comes while the
  // photograph stands; once the engine has its place (flight-plan.js) it is too late.
  useEffect(() => {
    if (!FINISH_SCREENS_ON || window.__flyTitleSelection || !initial.place) return undefined;
    let live = true;
    skyOverPlaces(3000).then((report) => {
      const best = report && openingPlace(initial.place, initial.now, report);
      if (!live || !best || best.id === initial.place.id || window.__flyTitleSelection || window.__flyTitleTaken || useTitleShellStore.getState().intent) return;
      window.__flyTitleSelection = best.id;
      setPlace(best);
    });
    return () => { live = false; };
  }, [initial]);
  const commit = useTitleShellStore(s => s.commit);
  const pending = useTitleShellStore(s => s.intent);
  const params = useMemo(() => preview(initial, place, device), [initial, place, device]);
  const step = dir => {
    if (pending) useTitleShellStore.getState().resetPass();
    const stop = params.stops[tourStep(params.stops.length, params.here, dir)];
    window.__flyTitleSelection = stop.id;
    setPlace(stop);
  };
  return (
    <LiveTitle value={publish}>
      {children}
      <div data-fly-root="" data-flight-ui="" data-device={deviceAttr(device)} data-orient={device.orientation} data-touch={device.isTouch ? '1' : undefined}>
        {presentation === undefined ? (
          <TitleView {...params} fast step={step} select={commit} motion="done" boot={SHELL_BOOT} modes={TITLE_MODES} />
        ) : presentation}
      </div>
    </LiveTitle>
  );
}
