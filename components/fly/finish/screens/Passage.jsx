'use client';
/* eslint-disable react-hooks/immutability -- runtime is the imperative simulation handle, not React state. */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { clockAt, skyWords, sunWords, weatherOf } from '@/lib/fly/finish/screens/there';
import { km, placeAt } from '@/lib/fly/finish/screens/place';
import { LANDMARKS } from '@/lib/fly/poi';
import { useFlyStore } from '@/stores/fly-store';
import { useWordInk } from '@/lib/fly/finish/screens/word-ink';
import { EARTH_CREDIT } from '@/lib/fly/tile-sources';
import './ui.css';

const SOON_MS = 8000; // from here on a way is long enough to say more
const LATER_MS = 22000;
/** ARRIVAL: on a way one flies there is time to read from the start: the hour and the sky, then what one is about to see. */
const AHEAD_KM = 14, sights = (lat, lon) => LANDMARKS.map((l) => ({ name: l.name, off: km(lat, lon, l.lat, l.lon) })).filter((l) => l.off < AHEAD_KM).sort((a, b) => a.off - b.off).slice(0, 3).map((l) => l.name).join(', ');

/** What waits there: its hour and its sky, then, when it is a place of ours, what it is. */
function There({ lat, lon, name, falls }) {
  const [now, setNow] = useState(null);
  const [wx, setWx] = useState(null);
  const [more, setMore] = useState(false);
  useEffect(() => {
    let gone = false;
    const tick = () => setNow(window.__flySunOverride ?? Date.now());
    weatherOf({ lat, lon }).then((w) => { if (!gone) setWx(w); });
    const ids = [setTimeout(tick, falls ? 2400 : SOON_MS), setTimeout(() => setMore(true), falls ? 5600 : LATER_MS)];
    const id = setInterval(() => setNow((n) => (n == null ? n : window.__flySunOverride ?? Date.now())), 10000);
    return () => { gone = true; ids.forEach(clearTimeout); clearInterval(id); };
  }, [lat, lon, falls]);
  if (now == null) return null;
  const place = { ...placeAt(lat, lon), lat, lon };
  const sky = skyWords(wx), told = (falls && sights(lat, lon)) || ((!name || name === place.name) && place.blurb);
  return (
    <>
      <p className="sk-there"><span><span className="sk-run">{clockAt(place, now)}</span> there, {sunWords(place, now)}</span>{sky && <span>{sky}</span>}</p>
      {more && told && <p className="sk-there sk-there-more">{told}</p>}
    </>
  );
}

/** A way out for those who have waited long. held: aircraft or ground are not there yet, so one cannot go in. */
export function Impatient({ held, retry, reduced }) {
  return (
    <div className="sk-impatient">
      {held ? <button type="button" onClick={() => window.location.assign('/')}>Back to the title</button> : <button type="button" onClick={reduced}>Go in now, the rest follows</button>}
      <button type="button" onClick={retry}>Try again</button>
    </div>
  );
}

/** The words over a passage (lib/fly/finish/screens/passage.js): the name of the place and, on a long way, what waits there. */
export function Passage({ runtime, epoch, stage, name, children }) {
  const root = useRef(null);
  const [at, setAt] = useState(null);
  const leaving = stage === 'reveal';
  useWordInk(root, !leaving, !!runtime?.jumpNow); // ARRIVAL: over the Earth of a jump the words keep one ink, with a shade behind them where it is bright
  useEffect(() => {
    const geo = runtime?.geo;
    if (!geo) return undefined;
    const way = runtime.passage = { key: epoch, lat: geo.y, lon: geo.x, headingRad: runtime.flight?.heading ?? 0, leaving: false, from: runtime.passageFrom ?? null };
    runtime.passageFrom = null;
    runtime.jumpNow?.(way); // before the next picture of the world is drawn
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the place is known only once the flight has been moved
    setAt({ lat: way.lat, lon: way.lon });
    const { arrival } = useFlyStore.getState();
    return () => {
      way.leaving = true; // the Earth gives way to the world by itself (passage.js), whenever these words go
      if (useFlyStore.getState().arrival === arrival) useFlyStore.getState().setArrival(null); // the name was for this way
    };
  }, [runtime, epoch]);
  useEffect(() => { if (leaving && runtime?.passage) runtime.passage.leaving = true; }, [runtime, leaving]);
  const words = (
    <div ref={root} data-sk="" className="sk-passage" data-falls={runtime?.jumpNow ? '' : undefined} data-testid="warp-hold" data-stage={stage} data-leaving={leaving ? '' : undefined}>
      {runtime?.jumpNow && <div className="sk-shade" aria-hidden="true" />}
      {name && <h2 className="sk-name">{name}</h2>}
      <span className="sr-only" role="status">{leaving ? 'Arrived' : `On the way to ${name ?? 'the next place'}`}</span>
      <p className="sk-credit sk-low-credit">{EARTH_CREDIT}</p>
      <div className="sk-passage-more">{at && !leaving && <There {...at} name={name} falls={!!runtime?.jumpNow} />}{children}</div>
    </div>
  );
  return runtime?.jumpNow ? createPortal(words, document.body) : words; // the fall stands before the game's own canvas, these words before the fall
}
