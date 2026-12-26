'use client';
import { useEffect, useRef, useState } from 'react';
import { MapSources } from '@/components/MapSources';
import { useTitleShellStore } from '@/stores/title-shell-store';
import { FAST_START_ACTIVE } from '@/lib/fly/launch-pass';
import { sizesOf, srcSetOf, stillFor } from '@/lib/fly/stills-manifest.mjs';
import { useScreen } from '@/lib/fly/finish/screens/focus-stack';
import { drawnSky } from '@/lib/fly/finish/screens/there';
import { wake } from '@/lib/fly/finish/screens/still-alive';
import { falling, fallTo } from '@/lib/fly/finish/arrival/client';
import { useOwnStill, wall } from '@/lib/fly/finish/screens/own-still';
import { inkStill, useWordInk } from '@/lib/fly/finish/screens/word-ink';
import { FINISH_GAME_ON, FINISH_ARRIVAL_ON, FINISH_SCREENS_CFG } from '@/lib/fly/finish-line';
import { EARTH_CREDIT } from '@/lib/fly/tile-sources';
import { NowOnEarth } from '../game/NowOnEarth';
import { Key } from './Key';
import { Line } from './Line';
import './ui.css';
import './title.css';

const WORDS = { free: 'Choose aircraft and place', journeys: 'Journeys', watch: 'Watch an airport', ops: 'Take off and land' };
const noop = () => {};
/** Concorde has no article. */
const inThe = (name) => (name === 'Concorde' ? 'in Concorde' : `in the ${name}`);
/** What the sky over the live world looks like, in words; null while a photograph stands there. */
function useDrawnSky(runtime, live) {
  const [word, setWord] = useState(null);
  useEffect(() => {
    if (!live) return undefined;
    const look = () => setWord(drawnSky(runtime?.sky)), soon = setTimeout(look, 60), id = setInterval(look, 2000);
    return () => { clearTimeout(soon); clearInterval(id); };
  }, [runtime, live]);
  return live ? word : null;
}

/** The still of the place, until its live world takes over and whenever a new one is loading. */
function Still({ place, at, sunElDeg, shown, craft, quiet }) {
  const own = useOwnStill(at, sunElDeg, craft, place?.destId ?? place?.name), still = own ? null : stillFor(place?.destId, sunElDeg); // one's own photograph of the place, else one of ours
  const first = globalThis.window?.__flyFirstPhoto, stands = !!first && (own ? !!first.url && first.src === own.src : !!first.still && !!still?.avif?.[640]?.startsWith(first.still + '-')); // it is on the screen since the HTML was read (first-paint.js): no soft one in between
  const hangs = !!(own?.src || still);
  useEffect(() => { wall.photo = hangs; return () => { wall.photo = false; }; }, [hangs]);
  const box = useRef(null);
  const ink = () => {
    const img = box.current?.querySelector('img');
    if (img?.complete && img.naturalWidth) inkStill(img);
  };
  useEffect(() => {
    const id = shown && setInterval(ink, 250); // the words over it change
    return () => clearInterval(id);
  }, [shown]);
  // It flies, slowly, from the moment its parts are here until the live world lies under it.
  const film = useRef(null), ends = useRef(null), id = place?.destId, flies = !!still?.alive && !!FINISH_SCREENS_CFG.alive && !quiet;
  useEffect(() => {
    const canvas = film.current;
    if (!canvas?.transferControlToOffscreen || canvas.dataset.used !== undefined) return undefined;
    canvas.dataset.used = '';
    const end = wake(canvas, still, id, { sharp: canvas.clientHeight * (32 / 9) * Math.min(window.devicePixelRatio || 1, 2), craft: craft === still.alive.aircraft }); // whoever flies another aircraft sees the land alone, until his own is there
    ends.current = end;
    return end;
  }, [flies, still, id, craft]);
  useEffect(() => {
    const t = !shown && setTimeout(() => ends.current?.(), FAST_START_ACTIVE.liveFadeMs + 800); // the live world has gone on from there
    return () => clearTimeout(t);
  }, [shown]);
  return (
    <div ref={box} className="sk-still" data-shown={shown ? '' : undefined} data-wide={own || still?.avif?.[3840] ? '' : undefined} aria-hidden="true" style={{ '--fade': `${FAST_START_ACTIVE.liveFadeMs}ms`, '--blur': stands ? 'var(--first)' : own || still ? `url(${(own ?? still).blur})` : 'none' }}>
      {own?.src && <img key={own.src} alt="" src={own.src} decoding="sync" fetchPriority="high" onLoad={ink} />}
      {still && (
        <picture key={still.src[1280]}>
          {still.avif && <source type="image/avif" srcSet={srcSetOf(still.avif)} sizes={sizesOf(still)} />}
          <img alt="" width="1280" height="720" src={still.src[1280]} srcSet={srcSetOf(still.src)} sizes={sizesOf(still)} fetchPriority="high" onLoad={ink} />
        </picture>
      )}
      {flies && <canvas key={still.alive.far} ref={film} />}
    </div>
  );
}

const Arrow = ({ flip }) => <svg viewBox="0 0 12 14" aria-hidden="true"><path d={flip ? 'M11 1 1 7l10 6z' : 'M1 1l10 6L1 13z'} fill="currentColor" /></svg>;

/**
 * The title. The same props as the view before the pass (components/title/TitleShell.jsx), so the logic in
 * CinemaTitle.jsx and the shell that paints before the engine drive both.
 */
export function TitleWords({ runtime, view, contPass, aircraft, select: confirm, modes, stops, here, step = noop, tick = noop, unlock = noop,
  markInput = noop, boot, covered, logbookOpen, bootReady, hop, shade = 'down', attributions, settings, motion, onStop, children }) {
  const root = useRef(null);
  const intent = useTitleShellStore((s) => s.intent);
  const passState = useTitleShellStore((s) => s.passState);
  const liveVisible = useTitleShellStore((s) => s.liveVisible);
  const [away, setAway] = useState(false); // the words are hidden to watch the place
  const place = hop ? { ...hop, destId: hop.id } : view?.place;
  const name = place?.name || 'Skyloom';
  const waiting = passState === 'boarding' && (!bootReady || !!hop || shade !== 'up'); // a click is heard at once, whatever it still has to wait for
  const still = motion === 'still';
  const sky = useDrawnSky(runtime, liveVisible && shade === 'up' && !hop) ?? view?.light?.label;
  const select = (kind, id) => confirm(kind, kind === 'fly' ? place?.destId ?? place?.id : id);
  const cancel = () => useTitleShellStore.getState().resetPass();
  const open = !covered && !logbookOpen;
  // The fall to Earth (lib/fly/finish/arrival/) stands behind the words until the world is there; it goes to whatever place is chosen meanwhile.
  const [falls, setFalls] = useState(falling);
  useEffect(() => {
    if (!falls) return undefined;
    const look = () => { if (!falling()) setFalls(false); };
    window.addEventListener('sk-fall', look);
    return () => window.removeEventListener('sk-fall', look);
  }, [falls]);
  // Its photographs and the measuring of the words wait until the first seconds of the game are over.
  const [after, setAfter] = useState(!falls);
  useEffect(() => {
    if (falls || after) return undefined;
    const timer = setTimeout(() => setAfter(true), 2500);
    return () => clearTimeout(timer);
  }, [falls, after]);
  const lat = hop?.lat ?? view?.lat, lon = hop?.lon ?? view?.lon;
  useEffect(() => { if (falls) fallTo(hop ?? { ...place, lat, lon }); }, [falls, lat, lon]); // eslint-disable-line react-hooks/exhaustive-deps -- a place is where it lies
  useWordInk(root, !away && !logbookOpen && after, FINISH_ARRIVAL_ON);
  useScreen({
    id: 'title', ref: root, open, first: '.sk-choice[data-on], .sk-choice',
    onBack: () => (away ? setAway(false) : waiting ? cancel() : null),
    onKey: (key) => {
      if (away) { setAway(false); return true; }
      if (key === 'h') { setAway(true); return true; }
      return false;
    },
  });
  // Left and right travel while a choice has the focus; in the rows of words they walk along the row.
  useEffect(() => {
    const el = root.current;
    const change = (e) => {
      if (!e.target.classList?.contains('sk-choice')) return;
      e.preventDefault();
      step(e.detail, { timeStamp: performance.now() });
    };
    el.addEventListener('sk-change', change);
    return () => el.removeEventListener('sk-change', change);
  }, [step]);

  const facts = [
    view?.time && !hop && <span key="t" className="sk-run">{view.time}</span>,
    place?.region && <span key="r">{place.region}</span>,
    view?.tempC != null && !hop && <span key="c"><span className="sk-run">{String(view.tempC).replace('-', '−')}°</span></span>,
    !hop && sky && <span key="s">{sky}</span>,
    view?.overhead > 0 && !hop && <span key="a"><span className="sk-run">{view.overhead}</span> aircraft overhead</span>,
  ];
  const nav = (kind, id, testid, label, extra) => (
    <button type="button" className="sk-choice" data-sk-nav="" data-testid={testid} onFocus={tick} onClick={() => select(kind, id)} {...extra}><b>{label}</b></button>
  );
  const grow = bootReady || falls ? 1 : Math.min(0.985, (boot?.pct ?? 0) / 100);

  return (
    <div ref={root} data-sk="" data-sk-screen="" className="sk-title" data-testid="title-screen" data-overlay="title" data-ready={bootReady ? 'true' : 'false'}
      data-shade={shade} data-falls={falls ? '' : undefined} data-ui={away ? 'hidden' : 'shown'} data-waiting={waiting ? '' : undefined} data-still={still ? '' : undefined} data-pass-state={passState}
      hidden={logbookOpen} tabIndex={-1}
      onPointerDownCapture={(e) => { unlock(); markInput(e); }} onPointerDown={() => away && setAway(false)} onPointerMove={markInput}>
      {(after || (!falls && (hop || shade !== 'up'))) && <Still place={place} at={hop ?? view} sunElDeg={view?.light?.el} shown={shade !== 'up' || !liveVisible} craft={aircraft} quiet={motion === 'still'} />}
      <div className="sk-title-words" inert={away || covered || undefined}>
        {FINISH_ARRIVAL_ON && <div className="sk-shade" aria-hidden="true" />}
        <h1 className="sk-brand">Skyloom</h1>
        <nav className="sk-title-top" aria-label="More">
          <button type="button" className="sk-word" data-sk-nav="under" data-testid="title-logbook" onClick={() => select('mode', 'logbook')}>Journal</button>
          <button type="button" className="sk-word" data-sk-nav="under" data-testid="title-hide-ui" onClick={() => setAway(true)}>Just the view</button>
          <button type="button" className="sk-word" data-sk-nav="under" data-testid="title-settings" onClick={() => select('mode', 'settings')}>Settings</button>
        </nav>
        {settings ?? <>
          <section className="sk-title-place" data-testid="title-spot" aria-live="polite">
            <h2 className="sk-name" style={{ '--size': name.length > 15 ? 118 : 148 }}>{name}</h2>
            <p className="sk-facts">{facts}</p>
          </section>
          <nav className="sk-choices sk-title-choices" aria-label="Ways to fly" data-boot={bootReady ? undefined : ''}>
            <div className="sk-title-fly">
              {nav('fly', undefined, 'title-fly-here', 'Fly now', { 'data-on': '', 'aria-label': `Fly now, ${name}, ${inThe(aircraft)}` })}
              {boot || waiting ? <p className="sk-title-boot">{waiting ? <>Starting when {name} is ready <button type="button" className="sk-plain" onClick={cancel}>Cancel</button></> : falls ? <span className="sr-only">{boot.caption}</span> : boot.caption}{FINISH_ARRIVAL_ON && boot?.help}</p>
                : <button type="button" className="sk-word sk-title-aircraft" data-sk-nav="under" data-testid="title-change-aircraft" aria-label={`${inThe(aircraft)}: choose another`} onClick={() => select('mode', 'free')}>{inThe(aircraft)}</button>}
            </div>
            {!FINISH_ARRIVAL_ON && boot?.help}
            {contPass && nav('continue', undefined, 'title-continue', `Continue in ${contPass.fields[2][1]}`)}
            {modes.map((m) => nav('mode', m.key, m.testid, WORDS[m.key], { key: m.key }))}
          </nav>
          <nav className="sk-places" aria-label="Places" data-overlay="places">
            <button type="button" className="sk-word sk-step" data-testid="title-tour-prev" aria-label="Previous place" tabIndex={-1} onClick={(e) => step(-1, e)}><Arrow flip /></button>
            {stops.map((d, i) => (
              <button type="button" key={d.id} className="sk-word" data-sk-nav="under" data-on={(hop ? hop === d : i === here) ? '' : undefined} aria-current={i === here ? 'true' : undefined}
                onClick={(e) => (onStop ? onStop(i, e) : step(i - here, e))}>{d.name}</button>
            ))}
            <button type="button" className="sk-word sk-step" data-testid="title-tour-next" aria-label="Next place" tabIndex={-1} onClick={(e) => step(1, e)}><Arrow /></button>
          </nav>
          {FINISH_GAME_ON && <NowOnEarth here={place?.destId ?? place?.id} go={(id) => confirm('fly', id)} onFocus={tick} />}
        </>}
        {waiting && intent?.kind === 'mode' && <p className="sr-only" role="status">Opening {WORDS[intent.id] ?? intent.id} when ready</p>}
        <Line root={root} grow={settings ? 1 : grow} still={still} />
      </div>
      <div className="sk-credit sk-low-credit" data-testid="title-attribution">
        <MapSources sources={attributions} summary={FINISH_ARRIVAL_ON ? EARTH_CREDIT : undefined}>
          <button type="button" className="sk-plain" data-testid="title-credits" onClick={(e) => { e.currentTarget.closest('details').open = false; select('mode', 'credits'); }}>Credits and licenses</button>
        </MapSources>
      </div>
      {away && <p className="sk-title-away sk-hints" role="status"><span><Key act="back" /> Show the words</span></p>}
      {children}
    </div>
  );
}
