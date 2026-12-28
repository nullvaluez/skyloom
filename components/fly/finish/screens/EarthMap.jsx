'use client';
/* eslint-disable react-hooks/immutability -- runtime is the imperative simulation handle, not React state. */
import { Suspense, lazy, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { rankAtlasEntries } from '@/lib/fly/poi/search';
import { getRuntimeAction } from '@/lib/fly/runtime-bus';
import { warmPlace } from '@/lib/fly/wild/cover';
import { FINISH_ADDRESS_ON } from '@/lib/fly/finish-line';
import { pins } from '@/lib/fly/finish/address/pin';
import { LINES } from '@/lib/fly/finish/game/catalog';
import { courses, medals, nowOnEarth, subscribeRecords } from '@/lib/fly/finish/game/records';
import { useInputDevice, useScreen } from '@/lib/fly/finish/screens/focus-stack';
import { thousands } from '@/lib/fly/finish/screens/hud-layout';
import { runClock } from '@/lib/fly/finish/screens/hud-run';
import { groundPlace, hop, kmBetween, mapPlaces, placeByKey, startOf } from '@/lib/fly/finish/screens/map-places';
import { coursePath } from '@/lib/fly/finish/screens/medal';
import { placeAt } from '@/lib/fly/finish/screens/place';
import { clockAt, lightWord, skyWords, weatherOf } from '@/lib/fly/finish/screens/there';
import { useWordInk } from '@/lib/fly/finish/screens/word-ink';
import { useFlyAtlasStore } from '@/stores/fly-atlas-store';
import { useFlyStore } from '@/stores/fly-store';
import { Key } from './Key';
import { Line } from './Line';
import { MapSources } from '@/components/MapSources';
import { EARTH_CREDIT, attributionsFor } from '@/lib/fly/tile-sources';
import './ui.css';
import './map.css';

const RESULTS = 8;
// ADDRESS: both are asked for when somebody types a house number.
const AddressRows = FINISH_ADDRESS_ON ? lazy(() => import('../address/Rows')) : null, Above = FINISH_ADDRESS_ON ? lazy(() => import('../address/Above')) : null;
const NOBODY = () => () => {};
const HERE_KM = 12;
const time = () => window.__flySunOverride ?? Date.now();
const MEDAL = { ace: 'Ace', gold: 'Gold', silver: 'Silver', bronze: 'Bronze' };

/** What is true of a place this minute, in one line. */
function Facts({ place, km }) {
  const [now, setNow] = useState(time);
  const [wx, setWx] = useState(null);
  useEffect(() => { const id = setInterval(() => setNow(time()), 10000); return () => clearInterval(id); }, []);
  useEffect(() => {
    let gone = false;
    const id = setTimeout(() => weatherOf(place).then((w) => { if (!gone) setWx({ key: place.key, w }); }), 350);
    return () => { gone = true; clearTimeout(id); };
  }, [place]);
  const sky = wx?.key === place.key ? skyWords(wx.w) : null;
  return (
    <p className="sk-facts sk-map-facts" data-testid="atlas-card">
      {place.sub && <span>{place.sub}</span>}
      <span><span className="sk-run">{clockAt(place, now)}</span></span>
      <span>{lightWord(place, now)}</span>
      {sky && <span>{sky}</span>}
      <span>{km < HERE_KM ? 'You are here' : <><span className="sk-run">{thousands(Math.round(km))}</span> km away</>}</span>
    </p>
  );
}

/**
 * The words beside the Earth (lib/fly/finish/screens/map-view.js). onTake(place): what choosing it means where the map was
 * opened from, `take` the word for it; in flight one flies there.
 */
export function EarthMap({ runtime, take = 'Fly there', onTake, onClose }) {
  const root = useRef(null);
  const words = useRef(null);
  const field = useRef(null);
  const [view] = useState(() => runtime.map);
  const aircraftId = useFlyStore((s) => s.aircraftId);
  const favorites = useFlyAtlasStore((s) => s.favorites);
  const [here] = useState(() => { const g = runtime.geo ?? { x: -74, y: 40.7 }, at = placeAt(g.y, g.x); return groundPlace(g.y, g.x, at.name, at.tz); });
  const [chosen, setChosen] = useState(() => runtime.map?.wanted ?? null); // the journal opens it on a place
  const [query, setQuery] = useState('');
  const pad = useInputDevice() === 'pad';
  const [notice, setNotice] = useState('');
  const [offers, setOffers] = useState(nowOnEarth);
  // Where there is a line to fly comes first: "rio" is Rio de Janeiro and not Rio Rancho.
  const results = useMemo(() => { const found = rankAtlasEntries(mapPlaces(), query, 40), q = query.trim().toLowerCase(), first = (p) => p.rank === 0 && p.name.toLowerCase().startsWith(q); return [...found.filter(first), ...found.filter((p) => !first(p))].slice(0, RESULTS); }, [query]);
  const won = useMemo(() => medals(), []);
  const quick = useMemo(() => {
    const { favorites: saved, recents } = useFlyAtlasStore.getState();
    return [...new Set([...saved, ...recents.map((r) => r.key)])].map(placeByKey).filter(Boolean).slice(0, 6);
  }, []);
  const place = chosen ?? here, house = chosen?.kind === 'house' ? chosen.house : null; // ADDRESS
  const own = useSyncExternalStore(FINISH_ADDRESS_ON ? pins().subscribe : NOBODY, () => (FINISH_ADDRESS_ON ? pins().home : null), () => null), aboveRef = useRef(null);
  const ownPlace = () => import('@/lib/fly/finish/address/finder').then(({ housePlace }) => choose(housePlace({ ...own, name: own.name })));
  const km = kmBetween(here, place);
  const runs = useMemo(() => (place.dest ? courses().filter((c) => c.placeId === place.dest.id && LINES.find((l) => l.id === c.id)?.craft.includes(aircraftId)) : []), [place, aircraftId]);

  useWordInk(root);
  useEffect(() => {
    if (!view) return undefined;
    const { visits, favorites: saved } = useFlyAtlasStore.getState();
    view.open({ lat: here.lat, lon: here.lon, headingRad: runtime.flight?.heading ?? 0 }, { own: new Set([...Object.keys(visits), ...saved]), medals: won });
    view.words = words.current;
    if (view.wanted) view.choose(view.wanted);
    view.wanted = null;
    // A medal lies where it was won, struck from its line.
    const coins = [];
    let gone = false;
    for (const p of mapPlaces()) {
      const medal = p.dest && won[p.dest.id];
      const line = medal && courses().find((c) => c.placeId === p.dest.id && c.medal === medal);
      if (line) coursePath(line.id).then((path) => { if (!gone && runtime.medals) coins.push(runtime.medals.add({ place: () => view.medalAt(p), die: { path, size: 256 }, medal, phase: p.lon })); });
    }
    const tell = () => setOffers(nowOnEarth()), off = subscribeRecords(tell), clock = setInterval(tell, 20000); // the minutes left run down here as well
    return () => { gone = true; off(); clearInterval(clock); for (const c of coins) runtime.medals?.remove(c); view.words = null; view.close(); };
  }, [view, runtime, here, won]);
  // The likeliest next stop: its land cover can be on its way.
  useEffect(() => { const id = setTimeout(() => { warmPlace(chosen?.lat, chosen?.lon); runtime.jumpLook?.(chosen); /* ARRIVAL */ }, 400); return () => clearTimeout(id); }, [chosen, runtime]);
  // The next press goes to what was chosen.
  useEffect(() => { if (chosen) root.current?.querySelector('.sk-choice')?.focus({ preventScroll: true }); }, [chosen]);

  const close = () => { (onClose ?? (() => useFlyStore.getState().setAtlasOpen(false)))(); };
  const choose = (p) => { if (!p) return; if (p.santa) { close(); setTimeout(() => runtime.sleigh?.jump(), 450); return; } setQuery(''); setNotice(''); setChosen(p); view?.choose(p); };
  // M begins a word here (Manhattan, Miami); twice it is the key that opened the map, and closes it.
  const back = () => { if (query) { setQuery(''); field.current?.blur(); } else if (house) { setChosen(null); setNotice(''); } else close(); };
  const jump = () => { // ADDRESS: as to Santa: back in the cockpit first, then the cloud
    if (!runtime.address?.may()) { setNotice(runtime.operations?.grounded ? 'You are on the ground. Take off first, or start over the house from the hangar.' : 'This flight cannot leave for another place now.'); return; }
    close(); setTimeout(() => runtime.address?.go(house), 450);
  };
  // The results are gone, the choices are back: one of them has the focus.
  useEffect(() => { if (!query && !root.current?.contains(document.activeElement)) root.current?.querySelector('.sk-choice')?.focus({ preventScroll: true }); }, [query]);
  const go = () => {
    if (house) pins().choose(house);
    if (onTake) { if (view) view.here = { lat: place.lat, lon: place.lon, headingRad: 0 }; onTake(place); return; } // it falls into the place that was taken
    const start = startOf(place), warp = getRuntimeAction('warpToGeo') ?? runtime.warpToGeo;
    if (!start || !warp) { setNotice('The world is being rebuilt. Try again in a moment.'); return; }
    view?.leave();
    if (warp(start.lat, start.lon, { altM: start.altM, headingRad: ((start.headingDeg ?? 0) * Math.PI) / 180, name: place.name, kind: place.kind })) {
      if (place.kind !== 'ground' && !house) useFlyAtlasStore.getState().logVisit(place.key, place.name, place.kind);
      return;
    }
    view?.leave(true);
    setNotice(runtime.operations?.grounded ? 'You are on the ground. Take off first, or end this flight in the hangar.' : 'This flight cannot leave for another place now.');
  };
  const round = (dir) => choose(hop(place, mapPlaces().filter((p) => p.rank === 0 || favorites.includes(p.key)), dir));
  useScreen({
    id: 'map', ref: root, first: '.sk-choice', onBack: back, onStart: close, onSection: round, onStick: (x, y, zoom) => (aboveRef.current ?? view)?.stick(x, y, zoom),
    onKey: (key, e) => {
      const eye = aboveRef.current, turn = (dy) => (eye ? eye.wheel(dy, window.innerWidth * 0.64, window.innerHeight * 0.5) : view?.wheel(dy));
      if (key === '+' || key === '=' || key === 'pageup') { turn(-420); return true; }
      if (key === '-' || key === 'pagedown') { turn(420); return true; }
      if (e?.key.length !== 1) return false;
      field.current?.focus(); // whoever types looks for a place
      return 'typed';
    },
  });
  // Left and right go to the next place that way; in the rows of words they walk along the row.
  useEffect(() => {
    const el = root.current;
    const change = (e) => { if (e.target.classList?.contains('sk-choice')) { e.preventDefault(); round(e.detail); } };
    el.addEventListener('sk-change', change);
    return () => el.removeEventListener('sk-change', change);
  });
  // A wheel over the page would scroll or zoom it: React's own listener may not stop that.
  useEffect(() => {
    const el = root.current;
    const turn = (e) => { e.preventDefault(); if (view) { view.pointer = [e.clientX, e.clientY]; view.wheel(e.deltaMode ? e.deltaY * 30 : e.deltaY); } };
    el.addEventListener('wheel', turn, { passive: false });
    if (view) view.onHover = (p) => { el.dataset.over = p ? '' : 'no'; };
    return () => { el.removeEventListener('wheel', turn); if (view) view.onHover = null; };
  }, [view]);
  const onEarth = (e) => e.target === root.current;
  const hands = {
    onPointerDown: (e) => { if (!onEarth(e) || !view || e.button) return; e.preventDefault(); field.current?.blur(); root.current.setPointerCapture(e.pointerId); view.grab(e.clientX, e.clientY); root.current.dataset.held = ''; },
    onPointerMove: (e) => { if (view && (view.held || onEarth(e))) view.move(e.clientX, e.clientY); else if (view) { view.pointer = null; } },
    onPointerUp: () => { if (!view?.held) return; view.drop(); delete root.current.dataset.held; choose(view.pick()); },
    onPointerCancel: () => { view?.drop(); delete root.current.dataset.held; },
  };

  return (
    <div ref={root} data-sk="" data-sk-screen="" className="sk-map" data-testid="atlas" data-overlay="map" role="dialog" aria-modal="true" aria-label="Map of the Earth" tabIndex={-1} {...hands}>
      {house && !query.trim() && <Suspense fallback={null}><Above place={chosen} onPlace={setChosen} viewRef={aboveRef} /></Suspense>}
      <div className="sk-credit sk-low-credit"><MapSources sources={attributionsFor('satellite')} summary={EARTH_CREDIT} /></div>
      <div ref={words} className="sk-map-words">
        <input ref={field} className="sk-map-find" type="search" name="place" autoComplete="off" spellCheck={false} placeholder={FINISH_ADDRESS_ON ? 'Type a place or an address' : 'Type to find a place'} aria-label={FINISH_ADDRESS_ON ? 'Find a city, an airport, a landmark or a street address' : 'Find a city, an airport or a landmark'} data-testid="atlas-search" data-sk-nav="under"
          value={query} onChange={(e) => { if (/^mm$/i.test(e.target.value)) close(); else { setQuery(e.target.value); setNotice(''); } }} onKeyDown={(e) => { if (e.key !== 'Enter') return; e.preventDefault(); e.stopPropagation(); if (results.length) choose(results[0]); else root.current?.querySelector('[data-testid="address-row"]')?.click(); }} />
        {query.trim() ? (
          <div className="sk-map-results" aria-live="polite">
            {results.map((p) => (
              <button key={p.key} type="button" className="sk-word" data-sk-nav="under" data-testid="atlas-result" onFocus={() => view?.choose(p)} onClick={() => choose(p)}><b>{p.name}</b>{p.sub && <span>{p.sub}</span>}</button>
            ))}
            {AddressRows && /\d/.test(query) && query.trim().length > 4 ? <Suspense fallback={null}><AddressRows query={query} near={place} places={results.length} onChoose={choose} /></Suspense>
              : !results.length && <p role="status">{FINISH_ADDRESS_ON ? 'No place of that name. Try a city, an airport code or an address.' : 'No place of that name. Try a city or an airport code.'}</p>}
          </div>
        ) : (
          <>
            <h2 className="sk-name sk-map-name" style={{ '--size': place.name.length > 20 ? 72 : place.name.length > 13 ? 92 : 116 }} aria-live="polite" data-testid="atlas-card-name">{place.name}</h2>
            <Facts place={place} km={km} />
            {place.dest?.blurb && <p className="sk-map-blurb">{place.dest.blurb}</p>}
            {house && <p className="sk-map-blurb">{house.on === 'roof' ? 'Not the one? Click the right roof.' : house.on === 'block' ? 'The Census knows the block, not the house. Click the right roof.' : 'Click the roof of the house.'}</p>}
            {runs.map((c) => (
              <p key={c.id} className="sk-map-run"><b>{c.name}</b> <span>{c.medal ? <>{MEDAL[c.medal]}, <span className="sk-run">{runClock(c.bestMs, true)}</span></> : c.bestMs ? <>your best <span className="sk-run">{runClock(c.bestMs, true)}</span></> : 'not flown yet'}</span></p>
            ))}
            <nav className="sk-choices sk-map-choices" aria-label="Map">
              {house && !onTake && <button type="button" className="sk-choice" data-sk-nav="" data-on="" data-testid="address-jump" onClick={jump}><b>Jump to it</b></button>}
              {house && !onTake ? <button type="button" className="sk-choice" data-sk-nav="" data-testid="atlas-warp" onClick={go}><b>Fly over it</b></button> : km >= HERE_KM || onTake
                ? <button type="button" className="sk-choice" data-sk-nav="" data-on="" data-testid="atlas-warp" onClick={go}><b>{take}</b></button>
                : <button type="button" className="sk-choice" data-sk-nav="" data-on="" onClick={close}><b>Fly on</b></button>}
              {house && <button type="button" className="sk-choice" data-sk-nav="" data-testid="address-home" aria-pressed={pins().isHome(house)} onClick={() => { const mine = pins().isHome(house); pins().keep(mine ? null : house); if (!mine) pins().choose(house); }}><b>{pins().isHome(house) ? 'This is my house' : 'Make it my house'}</b></button>}
              {place.kind !== 'ground' && !house && <button type="button" className="sk-choice" data-sk-nav="" data-testid="atlas-card-fav" aria-pressed={favorites.includes(place.key)} onClick={() => useFlyAtlasStore.getState().toggleFavorite(place.key)}><b>{favorites.includes(place.key) ? 'Saved' : 'Save this place'}</b></button>}
              {!house && <button type="button" className="sk-choice" data-sk-nav="" data-testid="atlas-random" onClick={() => { const c = mapPlaces().filter((p) => p.rank <= 3); choose(c[Math.floor(Math.random() * c.length)]); }}><b>Surprise me</b></button>}
              <button type="button" className="sk-choice" data-sk-nav="" data-testid="atlas-close" onClick={house ? back : close}><b>{house ? 'Back to the map' : 'Back'}</b></button>
            </nav>
            {notice && <p className="sk-map-notice" role="alert" data-testid="atlas-warp-notice">{notice}</p>}
          </>
        )}
      </div>
      <nav className="sk-map-now" aria-label="Now on Earth">
        {!house && offers.map((o) => <button key={o.placeId} type="button" className="sk-word" data-sk-nav="under" onClick={() => choose(mapPlaces().find((p) => p.dest?.id === o.placeId))}>{o.text}</button>)}
      </nav>
      {(quick.length > 0 || own) && !house && <nav className="sk-map-quick" aria-label="Your places">{own && <button type="button" className="sk-word" data-sk-nav="under" data-testid="address-own" onClick={ownPlace}><b>My house</b></button>}{quick.map((p) => <button key={p.key} type="button" className="sk-word" data-sk-nav="under" onClick={() => choose(p)}>{p.name}</button>)}</nav>}
      <div className="sk-hints sk-map-hints"><span><Key>{pad ? 'LB RB' : '\u2190 \u2192'}</Key> Next place</span><span><Key act="back" /> Back</span></div>
      <Line root={root} />
    </div>
  );
}
