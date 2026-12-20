'use client';

import { use, createContext, useLayoutEffect, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Binoculars,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Compass,
  EyeOff,
  Globe2,
  Info,
  MapPin,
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
import { newPilot } from '@/lib/fly/first-flight';
import { explorerPreferences } from '@/lib/fly/explorer-preferences.mjs';
import { titleSeed, sunElevationDeg } from '@/lib/fly/title-start';
import { formatLatLon, lightPhrase, passBarcode, passFlightNo, tourStops, tourStep } from '@/lib/fly/title-tour';
import { stillFor } from '@/lib/fly/stills-manifest.mjs';
import { FLEET_PRESENTATION } from '@/lib/fly/fleet-aircraft.mjs';
import '@/components/fly/hud/title.css';
import '@/components/fly/hud/cinema-title.css';
import '@/components/fly/hud/flight-ui.css';
import '@/components/fly/hud/touch-flight.css';

const pad2 = (n) => String(n).padStart(2, '0');
const noop = () => {};
const LiveTitle = createContext(null);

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

const FLAP = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
/** Split-flap text: a change scrambles left to right before it settles (still under reduced motion). */
function FlapText({ text, reduced }) {
  const [scramble, setScramble] = useState(null); // the in-between glyphs, null when settled
  const prev = useRef(text);
  useEffect(() => {
    if (text === prev.current) return undefined;
    const from = prev.current;
    prev.current = text;
    // The first real value replaces the placeholder at once; later changes flap.
    if (from === '—' || reduced) return undefined;
    let step = 0;
    const steps = 11;
    const id = setInterval(() => {
      step++;
      const k = Math.floor((step / steps) * text.length);
      if (step >= steps) {
        clearInterval(id);
        setScramble(null);
        return;
      }
      setScramble([...text].map((ch, i) => (i < k || ch === ' ' ? ch : FLAP[(Math.random() * FLAP.length) | 0])).join(''));
    }, 36);
    return () => {
      clearInterval(id);
      setScramble(null);
    };
  }, [text, reduced]);
  return <span className="tcn-flap">{scramble ?? text}</span>;
}

function Barcode({ seed }) {
  const bars = useMemo(() => passBarcode(seed, 64), [seed]);
  return (
    <svg className="tcn-barcode" viewBox="0 0 64 20" preserveAspectRatio="none" aria-hidden="true">
      {bars.map((b) => (
        <rect key={b.x} x={b.x} y="0" width={b.w} height="20" />
      ))}
    </svg>
  );
}

/** The boarding pass: the title's one lit action. */
function BoardingPass({ pass, testid, onClick, onFocusIn, innerRef, active, reduced }) {
  const art = aircraftArt(pass.aircraftId);
  return (
    <button
      ref={innerRef}
      type="button"
      className="tcn-pass"
      data-testid={testid}
      data-tcn-nav=""
      data-active={active ? '' : undefined}
      onClick={onClick}
      onFocus={onFocusIn}
      onPointerEnter={onFocusIn}
      aria-label={`${pass.label}: ${pass.sub}`}
    >
      <span className="tcn-pass-main">
        <span className="tcn-pass-top">
          <span>Boarding pass · {passFlightNo(pass.seed)}</span>
        </span>
        <span className="tcn-pass-head">
          <span className="tcn-pass-lamp" aria-hidden="true">
            <Play size={14} fill="currentColor" />
          </span>
          <span className="tcn-pass-label">{pass.label}</span>
          <span className="tcn-pass-sub">{pass.sub}</span>
        </span>
        <span className="tcn-pass-fields">
          {pass.fields.map(([k, v]) => (
            <span key={k}>
              <small>{k}</small>
              <b>{k === 'To' || k === 'From' ? <FlapText reduced={reduced} text={String(v)} /> : v}</b>
            </span>
          ))}
        </span>
      </span>
      <span className="tcn-pass-stub" aria-hidden="true">
        <span className="tcn-pass-seat">
          <small>Seat</small>
          <b>1A</b>
          <small>Window</small>
        </span>
        <Barcode seed={pass.seed} />
      </span>
      {art && <span className="tcn-pass-art" style={{ backgroundImage: `url(${art})` }} aria-hidden="true" />}
      <span className="tcn-pass-sheen" aria-hidden="true" />
    </button>
  );
}

/** The hangar's own render of an aircraft (the fleet rail's thumbnail), or null. */
function aircraftArt(id) {
  return FLEET_PRESENTATION[id]?.thumbnail || (id === 'fighter' ? '/models/player-vector-v4.svg' : null);
}

export const TITLE_MODES = [
  { key: 'free', testid: 'title-explore', label: 'Free Flight', desc: 'Choose your aircraft and destination.', Icon: Globe2 },
  { key: 'journeys', testid: 'title-adventures', label: 'Guided Journeys', desc: 'Curated flights, four discoveries each.', Icon: Compass },
  { key: 'watch', testid: 'watch-airport', label: 'Watch an Airport', desc: 'A window seat on real arrivals.', Icon: Binoculars, tag: 'Live' },
  { key: 'ops', testid: 'title-takeoff-landing', label: 'Takeoff & Landing', desc: 'Real runways, worldwide.', Icon: PlaneTakeoff },
];

function candidates(src) {
  return [640, 1280, 1920].map(w => src[w] + ' ' + w + 'w').join(', ');
}

function TitleStill({ subject, sunElDeg, visible }) {
  const still = stillFor(subject?.destId, sunElDeg);
  return (
    <div className="tcn-shade" data-state={visible ? 'down' : 'up'} aria-hidden="true"
      style={{ '--live-fade': FAST_START_ACTIVE.liveFadeMs + 'ms' }}>
      <div className="tcn-shade-panel" style={still ? { backgroundImage: 'url(' + still.blur + ')' } : undefined}>
        {still && <picture key={still.src[1280]}>
          {still.avif && <source type="image/avif" srcSet={candidates(still.avif)} sizes="100vw" />}
          <img alt="" src={still.src[1280]} srcSet={candidates(still.src)} sizes="100vw" fetchPriority="high" />
        </picture>}
      </div>
    </div>
  );
}

export function TitleView({ device, view, pass, contPass, aircraft, select: confirmChoice, modes = TITLE_MODES,
  stops, here, step, motion, attributions, titleZ = 50, dwellMs = 48000,
  tick = noop, unlock = noop, markInput = noop, progress, shadePanel, routeMap, headingTape,
  covered, logbookOpen, bootReady, auto, hop, shade = 'down', shownKey, icons = true, children, fast = false }) {
  const { isPhone, isTouch, orientation } = device;
  const passState = useTitleShellStore(s => s.passState);
  const liveVisible = useTitleShellStore(s => s.liveVisible);
  const [uiHidden, setUiHidden] = useState(false);
  const [offerHangar] = useState(() => launchPassOn('FIRST_FLIGHT', 'skipHangar') && newPilot(explorerPreferences()));
  const changeAircraft = offerHangar && !contPass;
  const rootRef = useRef(null);
  const attrRef = useRef(null);
  const passRef = useRef(null);
  const [active, setActive] = useState('pass');
  const activate = (key) => {
    if (active === key) return;
    setActive(key);
    tick();
  };

  useEffect(() => {
    if (!isTouch) passRef.current?.focus({ preventScroll: true });
  }, [isTouch]);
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
      next.focus({ preventScroll: !isTouch });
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
  const loading = !bootReady || !!hop || (fast && passState === 'boarding');
  const boarding = fast && passState === 'boarding';
  const select = (kind, id) => confirmChoice(kind, kind === 'fly' ? place?.destId ?? place?.id : id);
  const status = boarding ? (
    <div className="loading-status launch-pending">
      <span role="status">Preparing flight…</span>
      <button type="button" onClick={() => useTitleShellStore.getState().resetPass()}>Cancel</button>
    </div>
  ) : progress;
  const displayPass = hop && !contPass ? { ...pass, fields: pass.fields.map(row => row[0] === 'To' ? ['To', hop.name] : row) } : pass;
  const index = hop ? stops.indexOf(hop) : here;
  const leftOff = !!contPass && !!place && !hop && contPass.seed === `free:${place.destId}`;
  const placeKicker = index >= 0 ? (leftOff ? 'Where you left off' : 'Now showing') : 'Live view';
  const nextStop = stops[tourStep(stops.length, here, 1)];
  const len = (place?.name ?? '').length;
  const LightIcon = view?.light?.kind === 'night' ? Moon : view?.light?.kind === 'golden' ? Sunrise : Sun;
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
      {isTouch ? (
        <div className="launch-view tcn-ui" inert={uiHidden}>
          <header>
            <div className="tcn-brand lwt"><Wordmark /></div>
            <nav aria-label="More">
              <button type="button" data-testid="title-logbook" aria-label="Travel journal" onClick={() => select('mode', 'logbook')}><BookOpen /></button>
              <button type="button" data-testid="title-credits" aria-label="Credits" onClick={() => select('mode', 'credits')}><Info /></button>
              <button type="button" data-testid="title-hide-ui" aria-label="Hide the interface and watch" onClick={hideUi}><EyeOff /></button>
              <button type="button" data-testid="title-settings" aria-label="Settings" onClick={() => select('mode', 'settings')}><Settings /></button>
            </nav>
            {status}
          </header>
          <section className="launch-place" aria-label="World tour" data-testid="title-spot">
            {place && <>
              <h2 data-len={len > 14 ? 'long' : undefined}>{place.name}</h2>
              <div className="launch-local">
                <span>{place.region}</span>
                <LightIcon size={16} aria-label={view.light?.label || 'Local time'} />
                {view.time}
              </div>
            </>}
            <div className="launch-tour">
              <button type="button" data-testid="title-tour-prev" aria-label="Previous place" onClick={e => step(-1, e)}><ChevronLeft /></button>
              <span>{index >= 0 ? `${pad2(index + 1)} / ${pad2(stops.length)}` : '—'}</span>
              <button type="button" data-testid="title-tour-next" aria-label="Next place" onClick={e => step(1, e)}><ChevronRight /></button>
              {contPass && <button type="button" data-testid="title-fly-here" onClick={() => select('fly')}>Fly here</button>}
              {changeAircraft && <button type="button" data-testid="title-change-aircraft" onClick={() => select('mode', 'free')}>Change aircraft</button>}
            </div>
          </section>
          <nav className="launch-modes" aria-label="Ways to fly">
            <button type="button" className="launch-primary" ref={passRef} {...navProps('pass')}
              data-testid={contPass ? 'title-continue' : 'title-fly-here'} onClick={() => select(contPass ? 'continue' : 'fly')}>
              <Play fill="currentColor" aria-hidden="true" />
              <strong>{displayPass.label}</strong>
              <span>{contPass ? pass.sub : aircraft}</span>
            </button>
            {modes.map(m => (
              <button type="button" key={m.key} {...navProps(m.key)} data-testid={m.testid}
                onClick={() => select('mode', m.key)}>
                <m.Icon aria-hidden="true" /><strong>{m.label}</strong>
              </button>
            ))}
          </nav>
        </div>
      ) : <>
      <div className="tcn-frame" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </div>
      <div className="tcn-reticle" aria-hidden="true">
        <span className="tcn-reticle-ring" />
        {view && (
          <span className="tcn-reticle-tag">
            <b>{view.coords}</b>
            {view.orbitKm && <span>Orbit {view.orbitKm} km</span>}
          </span>
        )}
      </div>

      <header className="tcn-top tcn-ui">
        <div className="tcn-brand lwt" data-motion={motion === 'enter' ? 'enter' : 'done'}>
          <Wordmark />
          <p className="tcn-tagline">Fly the living Earth</p>
        </div>
        {loading ? status : headingTape}
        <div className="tcn-status">
          {view?.traffic > 0 && (
            <span className="tcn-live" title="Real aircraft, live ADS-B">
              <i aria-hidden="true" />
              Live · {view.traffic.toLocaleString('en-US')} aircraft
            </span>
          )}
          {view && (
            <div className="fly-title-spot tcn-spot" data-testid="title-spot" data-sun={view.light?.kind ?? 'unknown'}>
              <MapPin size={13} aria-hidden="true" />
              <span className="fly-title-spot-name">{place.name}</span>
              <span className="fly-title-spot-sep" aria-hidden="true" />
              <span className="fly-title-spot-time">{view.time}</span>
              {view.light && (
                <span className="fly-title-spot-sun" title={view.light.label} aria-label={view.light.label}>
                  <LightIcon size={13} />
                </span>
              )}
            </div>
          )}
        </div>
      </header>

      <p className="tcn-claims tcn-ui">
        <span>Real places.</span>
        <span>Real weather.</span>
        <span>Real traffic.</span>
      </p>

      <section className="tcn-place tcn-ui" aria-label="Now showing">
        {place && (
          <div key={place.key} className="tcn-place-in">
            <p className="tcn-kicker">
              <span className="tcn-no">№ {index >= 0 ? `${pad2(index + 1)} / ${pad2(stops.length)}` : '—'}</span>
              <i aria-hidden="true" />
              <span>{placeKicker}</span>
            </p>
            <h2 className="tcn-name" data-len={len > 14 ? 'long' : len > 10 ? 'mid' : undefined}>
              {place.name}
            </h2>
            <p className="tcn-region">
              {place.region && <span>{place.region}</span>}
              <span className="tcn-coords">{view.coords}</span>
            </p>
            {place.blurb && <p className="tcn-blurb">{place.blurb}</p>}
            <dl className="tcn-data">
              <div>
                <dt>Local</dt>
                <dd>{view.time}</dd>
              </div>
              {view.light && (
                <div>
                  <dt>Light</dt>
                  <dd>
                    {view.light.label}
                    <small>{Math.round(view.light.el)}°</small>
                  </dd>
                </div>
              )}
              {view.altFt != null && (
                <div>
                  <dt>Altitude</dt>
                  <dd>
                    {view.altFt.toLocaleString('en-US')}
                    <small>ft</small>
                  </dd>
                </div>
              )}
              {(view.tempC != null || view.sky) && (
                <div>
                  <dt>Air</dt>
                  <dd>{[view.tempC != null ? `${view.tempC}°C` : null, view.sky].filter(Boolean).join(' · ')}</dd>
                </div>
              )}
            </dl>
          </div>
        )}
      </section>

      <div className="tcn-deck tcn-ui">
        <BoardingPass
          pass={displayPass}
          reduced={motion === 'still'}
          testid={contPass ? 'title-continue' : 'title-fly-here'}
          innerRef={passRef}
          active={active === 'pass'}
          onFocusIn={() => activate('pass')}
          onClick={() => select(contPass ? 'continue' : 'fly')}
        />
        <nav className="tcn-menu" aria-label="Ways to fly">
          {modes.map((m, i) => (
            <button
              key={m.key}
              type="button"
              className="tcn-row"
              data-testid={m.testid}
              {...navProps(m.key)}
              onClick={() => select('mode', m.key)}
            >
              <span className="tcn-row-no" aria-hidden="true">
                {icons ? <m.Icon size={20} strokeWidth={1.8} /> : pad2(i + 1)}
              </span>
              <span className="tcn-row-text">
                <strong>{m.label}</strong>
                <span>{m.desc}</span>
              </span>
              {m.tag && (
                <span className="tcn-row-tag" aria-hidden="true">
                  <i />
                  {m.tag}
                </span>
              )}
              <ArrowUpRight className="tcn-row-go" size={18} aria-hidden="true" />
            </button>
          ))}
        </nav>
      </div>

      <aside className="tcn-tour tcn-ui" aria-label="World tour" data-auto={auto ? '' : undefined}>
        <div className="tcn-tour-head">
          <span>World tour</span>
          <span className="tcn-tour-next">
            {hop ? (
              <>
                Flying to <b>{hop.name}</b>
              </>
            ) : nextStop && auto ? (
              <>
                Next <b>{nextStop.name}</b>
              </>
            ) : (
              <>← → to travel</>
            )}
          </span>
        </div>
        {routeMap ?? <div className="tcn-route tcn-route-space" aria-hidden="true" />}
        <div className="tcn-tour-rail">
          <button type="button" className="tcn-tour-btn" data-testid="title-tour-prev" aria-label="Previous place" onClick={(e) => step(-1, e)}>
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <span className="tcn-dots" aria-hidden="true">
            {stops.map((d, i) => (
              <span key={d.id} data-on={i === index ? '' : undefined}>
                {i === index && !hop && shade === 'up' && auto && <i key={shownKey} data-run={!covered ? '' : undefined} />}
              </span>
            ))}
          </span>
          <button type="button" className="tcn-tour-btn" data-testid="title-tour-next" aria-label="Next place" onClick={(e) => step(1, e)}>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
          {changeAircraft && (
            <button type="button" className="tcn-tour-fly" data-testid="title-change-aircraft" onClick={() => select('mode', 'free')}>
              Change aircraft
            </button>
          )}
          {contPass && (
            <button type="button" className="tcn-tour-fly" data-testid="title-fly-here" onClick={() => select('fly')}>
              Fly here
              <ArrowUpRight size={15} aria-hidden="true" />
            </button>
          )}
        </div>
      </aside>

      </>}
      <footer className="tcn-foot">
        {!isTouch && <>
        <nav className="tcn-secondary tcn-ui" aria-label="More">
          <button type="button" data-testid="title-logbook" onClick={() => select('mode', 'logbook')}>
            <BookOpen size={15} aria-hidden="true" />
            <span>Travel journal</span>
          </button>
          <button type="button" data-testid="title-settings" onClick={() => select('mode', 'settings')}>
            <Settings size={15} aria-hidden="true" />
            <span>Settings</span>
          </button>
          <button type="button" data-testid="title-credits" onClick={() => select('mode', 'credits')}>
            <Info size={15} aria-hidden="true" />
            <span>Credits</span>
          </button>
          <button type="button" data-testid="title-hide-ui" onClick={hideUi} aria-label="Hide the interface and watch">
            <EyeOff size={15} aria-hidden="true" />
            <span>Watch</span>
          </button>
        </nav>
        <p className="tcn-keys tcn-ui" aria-hidden="true">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd>
            Choose
          </span>
          <span>
            <kbd>Enter</kbd>
            Select
          </span>
          <span>
            <kbd>←</kbd>
            <kbd>→</kbd>
            Places
          </span>
          <span>
            <kbd>H</kbd>
            Watch
          </span>
        </p>
        </>}
        {/* Esri's terms: the imagery credit stays visible in every state —
            the hidden interface included — and the sheets stop above it. */}
        <div ref={attrRef} className="fly-title-attribution tcn-attr" data-testid="title-attribution">
          {typeof attributions === 'string' ? attributions : attributions.map((a) => (
            <a key={a.label} href={a.href} target="_blank" rel="noopener noreferrer">
              {a.label}
            </a>
          ))}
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

// The flight plan validates saved setups before launch, including older saves.
function preview(seed, place, device) {
  const { last, now } = seed;
  const aircraft = last?.aircraftId === 'fighter' || !last ? 'Vector' : last.aircraftId;
  const name = seed.place?.name ?? last?.airportId ?? place?.name ?? 'Free flight';
  const mode = last?.flightMode === 'ops' ? 'Takeoff & landing' : 'Free flight';
  const pass = {
    aircraftId: last?.aircraftId ?? 'fighter',
    label: last ? 'Continue' : 'Fly here',
    sub: last ? (mode === 'Free flight' ? 'Free flight over ' : mode + ' · ') + name : 'Free flight · ' + place.region,
    fields: [['Mode', mode], ['Aircraft', aircraft], ['To', last ? name : place.name]],
    seed: (last ? 'free:' : 'here:') + ((last ? seed.place : place)?.id ?? name),
  };
  const sun = place && sunElevationDeg(place, now);
  const view = place ? {
    place: { ...place, key: place.id, destId: place.id }, lat:place.lat, lon:place.lon,
    coords:formatLatLon(place.lat,place.lon), light:lightPhrase(Math.sin(sun * Math.PI / 180)),
    time:new Date(now + (place.tz ?? Math.round(place.lon / 15)) * 3600000).toISOString().slice(11,16),
  } : null;
  const stops = tourStops({ now });
  return {
    device, view, pass, contPass: last && pass, aircraft, stops, here: stops.findIndex(d => d.id === place?.id),
    attributions: stillFor(place?.id, sun)?.credit ?? 'Skyloom',
  };
}

export function TitleShell({ children }) {
  const device = useDeviceLayout();
  const [initial] = useState(titleSeed);
  useEffect(() => {
    const id = requestAnimationFrame(() => recordBootStage('title_interactive'));
    return () => cancelAnimationFrame(id);
  }, []);
  const [place, setPlace] = useState(initial.place);
  const [presentation, publish] = useState();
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
          <TitleView {...params} fast step={step} select={commit} motion="done"
            progress={pending && <div className="loading-status" role="status">Preparing your flight…</div>} />
        ) : presentation}
      </div>
    </LiveTitle>
  );
}
