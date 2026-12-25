'use client';
/* eslint-disable react-hooks/immutability -- runtime is the imperative simulation handle, not React state. */
import { useEffect, useRef, useState } from 'react';
import { useAircraftInfo } from '@/hooks/use-aircraft-info';
import { useAircraftPhoto } from '@/hooks/use-aircraft-photo';
import { ESCORT_MESSAGES, escortBlocker, relativeTo, startEscort } from '@/lib/fly/escort';
import { aircraftName, fromHere, metBefore, nowWords, operatorOf, readings, story } from '@/lib/fly/finish/screens/aircraft-words';
import { useInputDevice, useScreen } from '@/lib/fly/finish/screens/focus-stack';
import { dayOf } from '@/lib/fly/finish/screens/journal';
import { useWordInk } from '@/lib/fly/finish/screens/word-ink';
import { getRuntimeAction } from '@/lib/fly/runtime-bus';
import { trackSpotAttrs } from '@/lib/fly/spot-attrs';
import { nearestTracks } from '@/lib/fly/traffic-engine';
import { formatSquawk } from '@/lib/format';
import { calculateRarity, getRarityTier } from '@/lib/rarity';
import { useEncounterStore } from '@/stores/encounter-store';
import { useFlyStore } from '@/stores/fly-store';
import { usePassportStore } from '@/stores/passport-store';
import { Key } from './Key';
import { Line } from './Line';
import { groundOf, useContactRoute } from './Nearby';
import { numbers } from './Numbers';
import './ui.css';
import './others.css';

const POLL_MS = 500;
const TREND = 14; // rates of climb kept for the little curve
const shut = () => useFlyStore.getState().setInspectHex(null);

/** The way it takes, as a line: amber as far as it has come. */
function Way({ route }) {
  const end = (ap) => ap && <span><b>{ap.city || ap.name}</b> {ap.iata || ap.icao}</span>, pct = route?.progressPercent;
  if (!route?.origin && !route?.destination) return null;
  return (
    <div className="sk-way" data-testid="inspect-route">
      {end(route.origin)}
      <i style={{ '--gone': `${pct ?? 0}%` }}>{pct != null && <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M19 10 2 17.5 6 10 2 2.5Z" /></svg>}</i>
      {end(route.destination)}
    </div>
  );
}

function Trend({ rates }) {
  if (rates.length < 4 || rates.every((v) => Math.abs(v) < 200)) return null;
  const top = Math.max(600, ...rates.map(Math.abs));
  return <svg className="sk-trend" viewBox="0 0 60 20" aria-hidden="true" data-testid="inspect-sparkline"><polyline points={rates.map((v, i) => `${((i / (rates.length - 1)) * 58 + 1).toFixed(1)},${(10 - (v / top) * 8).toFixed(1)}`).join(' ')} /></svg>;
}

/** The photograph of this very airframe, as a print. Its author and the page it comes from belong to it. */
function Print({ photo, name }) {
  const [seen, setSeen] = useState(false);
  const large = photo?.thumbnail_large ?? photo?.thumbnail;
  if (!large?.src) return null;
  return (
    <figure className="sk-page-print" data-seen={seen ? '' : undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a small remote print, already sized */}
      <img src={large.src} alt={`${name}, a photograph`} width={large.size?.width ?? 420} height={large.size?.height ?? 280} onLoad={() => setSeen(true)} />
      <figcaption><a href={photo.link || 'https://www.planespotters.net'} target="_blank" rel="noreferrer" className="sk-plain" data-testid="inspect-photo-credit">{photo.photographer ? `Photographed by ${photo.photographer}, planespotters.net` : 'planespotters.net'}</a></figcaption>
    </figure>
  );
}

/**
 * The page about one real aircraft. The picture is that aircraft where it flies this minute (lib/fly/finish/screens/visit.js);
 * from the lounge it is the view one has of it. Keyed by its hex: nothing of one aircraft shows on the page of the next.
 */
export function Dossier({ runtime }) {
  const hex = useFlyStore((s) => s.inspectHex);
  return hex ? <Page key={hex} runtime={runtime} hex={hex} /> : null;
}

function Page({ runtime, hex }) {
  const root = useRef(null);
  const pad = useInputDevice() === 'pad';
  const ready = useFlyStore((s) => s.runtimeReady);
  const lounge = !!runtime.airportWatch?.active;
  const track = runtime.traffic?.tracks.get(hex), meta = track?.meta;
  const [live, setLive] = useState(() => (track ? readings(track, relativeTo(runtime, track)) : null));
  const [frozen, setFrozen] = useState(track?.stale === 2);
  const [rates, setRates] = useState([]);
  const [closing, setClosing] = useState(null);
  const [ground, setGround] = useState(null);
  const [leaving, setLeaving] = useState(false);
  const [notice, setNotice] = useState('');
  const { route, isLoading: routeLoading } = useContactRoute(runtime, hex);
  const { data: photo, isPending: photoPending } = useAircraftPhoto(track?.own ? null : hex);
  const { data: info, isPending: infoPending } = useAircraftInfo(track?.own ? null : hex);
  // What the journal knew before this look at it, which counts as a sighting.
  const [seen] = useState(() => { const p = usePassportStore.getState(), before = p.spottedAircraft.filter((s) => s.hex === hex); return { isNew: !p.hasSpotted(hex), count: before.length, firstAt: before.at(-1)?.timestamp ?? null }; });
  const [tier] = useState(() => (meta ? getRarityTier(calculateRarity(trackSpotAttrs(track))) : null));
  useWordInk(root, !leaving);

  useEffect(() => {
    const t = runtime.traffic?.tracks.get(hex);
    if (!t?.meta || runtime.airportWatch?.active) return;
    usePassportStore.getState().logSpot(trackSpotAttrs(t, runtime.engine?.worldToGeo({ x: t.rx, y: t.ry, z: t.rz })));
  }, [runtime, hex]);
  useEffect(() => {
    let last = null;
    const look = () => {
      const t = runtime.traffic?.tracks.get(hex);
      if (!t) { shut(); return; } // it is gone from the feed
      const now = performance.now(), r = readings(t, relativeTo(runtime, t));
      setFrozen(t.stale === 2);
      if (!r) return;
      setLive(r);
      setRates((v) => [...v, r.vs].slice(-TREND));
      setGround(groundOf(runtime, hex));
      if (last) setClosing(((last.nm - r.nm) * 36e5) / Math.max(200, now - last.at));
      last = { nm: r.nm, at: now };
    };
    look();
    const id = setInterval(look, POLL_MS);
    return () => clearInterval(id);
  }, [runtime, hex]);

  const others = runtime.others;
  /** Back to where one came from: the sky round one, the lounge or the flight. */
  const back = () => {
    if (others?.mode === 'visit' && others.came) { others.came = false; useEncounterStore.getState().setNearbyOpen(true); shut(); return; }
    leave();
  };
  const leave = (then) => {
    if (others?.mode !== 'visit') { shut(); then?.(); return; }
    others.came = false;
    setLeaving(true);
    others.leave(() => { shut(); then?.(); });
  };
  const alongside = () => {
    if (lounge) { const res = runtime.airportWatch.join(hex); if (!res.ok) setNotice(res.message); return; }
    const no = escortBlocker(runtime, hex);
    if (no) { setNotice(ESCORT_MESSAGES[no]); return; }
    leave(() => { const res = startEscort(runtime, hex, { cinematic: true, source: 'inspect' }); if (!res.ok) runtime.prompts?.push({ id: 'escort', text: res.message.replace(/\.$/, ''), priority: 4, ttlMs: 4200 }); });
  };
  const jump = () => {
    if (track?.own) { leave(() => setTimeout(() => runtime.sleigh?.jump(), 60)); return; } // AIRCRAFT: through golden snow
    if (lounge) { runtime.airportWatch.selected = hex; runtime.airportWatch.track(true); shut(); return; }
    const warp = getRuntimeAction('warpTo') ?? runtime.warpTo;
    if (warp?.(hex) !== true) setNotice(ready ? 'That aircraft has gone out of reach.' : 'The world is being rebuilt. Try again in a moment.'); // it closes this page itself
  };
  const next = (dir) => {
    const list = nearestTracks((runtime.traffic?.items ?? []).filter((t) => t.meta && t.stale !== 2), 40).map((t) => t.hex), i = list.indexOf(hex), to = list[i < 0 ? 0 : (i + dir + list.length) % list.length];
    if (to && to !== hex) useFlyStore.getState().setInspectHex(to);
  };
  useScreen({
    id: `aircraft-${hex}`, ref: root, open: !leaving, first: '.sk-choice', onBack: back, onStart: () => leave(), onSection: next, onSecondary: jump,
    onStick: (x, y, zoom) => { if (others?.mode !== 'visit') return; if (Math.hypot(x, y) > 0.14) others.spin(x * 1.6, y * 1.1); if (Math.abs(zoom) > 0.05) others.wheel(-zoom * 14); },
    onKey: (key) => {
      if (key === 't') { leave(); return true; }
      if (key === 'n') { if (lounge || others?.mode !== 'visit') return true; others.came = true; back(); return true; }
      if (key === 'f') { if (!frozen) alongside(); return true; }
      if (key === 'g') { jump(); return true; }
      if (key === 'q' || key === '[') { next(-1); return true; }
      if (key === 'e' || key === ']') { next(1); return true; }
      return false;
    },
  });
  // Drag and wheel go round it; left and right on a choice take the next one.
  useEffect(() => {
    const el = root.current;
    const change = (e) => { if (e.target.classList?.contains('sk-choice')) { e.preventDefault(); next(e.detail); } };
    const wheel = (e) => { e.preventDefault(); if (others?.mode === 'visit') others.wheel(e.deltaMode ? e.deltaY * 30 : e.deltaY); };
    el.addEventListener('sk-change', change);
    el.addEventListener('wheel', wheel, { passive: false });
    return () => { el.removeEventListener('sk-change', change); el.removeEventListener('wheel', wheel); };
  });
  const hands = {
    onPointerDown: (e) => { if (e.target !== root.current || e.button || others?.mode !== 'visit') return; e.preventDefault(); root.current.setPointerCapture(e.pointerId); others.grab(e.clientX, e.clientY); root.current.dataset.held = ''; },
    onPointerMove: (e) => { if (others?.held) others.move(e.clientX, e.clientY); },
    onPointerUp: () => { if (others?.held) { others.drop(); delete root.current.dataset.held; } },
    onPointerCancel: () => { if (others) others.held = null; delete root.current.dataset.held; },
  };

  if (!meta) return <div ref={root} />;
  const name = aircraftName(meta, hex), lines = story({ meta, route, info, live }), known = !!route?.origin || !!route?.destination;
  const owner = info?.owner && info.owner !== operatorOf(meta, route, info) ? info.owner : null;
  const print = [
    ['inspect-hex', 'ICAO', hex.toUpperCase()], [null, 'Squawk', meta.squawk && formatSquawk(meta.squawk)], [null, 'Type', meta.t || info?.typeCode], ['inspect-reg', 'Registration', meta.r || info?.registration],
    [null, 'Category', meta.category], ['inspect-owner', 'Belongs to', owner],
    ['inspect-registry-source', 'Registry', infoPending ? 'asking' : info?.found ? info.source : 'nothing public'],
    photo ? null : ['inspect-photo-state', 'Photograph', photoPending ? 'looking for one' : 'none on file'],
  ].filter((row) => row?.[2]);
  return (
    <div ref={root} data-sk="" data-sk-screen="" className="sk-page" data-testid="inspect-card" data-overlay="inspect" role="dialog" aria-modal="true" aria-label={`Aircraft ${name}`} tabIndex={-1} data-leaving={leaving ? '' : undefined} {...hands}>
      <div className="sk-page-words">
        <h2 className="sk-name" style={{ '--size': name.length > 18 ? 68 : name.length > 12 ? 88 : 104 }}>{name}</h2>
        <div className="sk-story" data-testid="inspect-model">
          <p>{lines.map((l, i) => <span key={i}>{numbers(l)} </span>)}</p>
          <p className="sk-met" data-testid="inspect-spot-log">{numbers(metBefore(seen, tier?.tier, seen.firstAt && dayOf(seen.firstAt)))}</p>
        </div>
        {known ? <Way route={route} /> : <p className="sk-way-none" data-testid="inspect-route-unknown">{routeLoading ? 'Asking where it comes from' : 'Nobody has published where it flies'}</p>}
        <p className="sk-facts" data-testid="inspect-telemetry">{live ? nowWords(live, ground).map((w, i) => <span key={i}>{numbers(w)}{i === 1 && <Trend rates={rates} />}</span>) : <span>Waiting for a position</span>}</p>
        {live && <p className="sk-facts sk-from-here" data-testid="inspect-bearing"><span>{numbers(fromHere(live))}</span>{Math.abs(closing) > 15 && <span>{numbers(`${closing > 0 ? 'closing' : 'opening'} at ${Math.round(Math.abs(closing))} knots`)}</span>}{frozen && <span>its last position, no new one arrives</span>}</p>}
        <nav className="sk-choices" aria-label={name}>
          <button type="button" className="sk-choice" data-sk-nav="" data-on="" data-testid="inspect-chase" disabled={frozen} onClick={alongside}><b>Fly alongside</b><Key>F</Key></button>
          <button type="button" className="sk-choice" data-sk-nav="" data-testid="inspect-warp" disabled={!ready} onClick={jump}><b>{lounge ? 'Follow it from the window' : 'Jump in behind it'}</b><Key>G</Key></button>
          <button type="button" className="sk-choice" data-sk-nav="" data-testid="inspect-next" onClick={() => next(1)}><b>The next aircraft</b><Key>E</Key></button>
          <button type="button" className="sk-choice" data-sk-nav="" data-testid="inspect-close" onClick={back}><b>Back</b></button>
        </nav>
        {notice && <p className="sk-page-notice" role="alert" data-testid="inspect-action-notice">{notice}</p>}
      </div>
      <Print photo={photo} name={name} />
      <dl className="sk-page-small">{print.map(([id, what, value]) => <div key={what} data-testid={id ?? undefined}><dt>{what}</dt> <dd>{numbers(String(value))}</dd></div>)}</dl>
      <div className="sk-hints sk-page-hints">{!pad && !lounge && <span><Key>Drag</Key> Go round it</span>}<span><Key>{pad ? 'LB RB' : 'Q E'}</Key> Next aircraft</span><span><Key act="back" /> Back</span></div>
      <Line root={root} />
    </div>
  );
}
