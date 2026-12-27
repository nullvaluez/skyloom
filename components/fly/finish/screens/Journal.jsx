'use client';
/* eslint-disable react-hooks/immutability -- runtime is the imperative simulation handle, not React state. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { readMemoryPhoto } from '@/lib/fly/encounter-photo';
import { useScreen } from '@/lib/fly/finish/screens/focus-stack';
import { runClock } from '@/lib/fly/finish/screens/hud-run';
import { dayOf, marksOf, onMap, placesOf, typesOf, wallOf } from '@/lib/fly/finish/screens/journal';
import { coursePath } from '@/lib/fly/finish/screens/medal';
import { lowWords } from '@/lib/fly/finish/game/low-run';
import { lowRuns } from '@/lib/fly/finish/game/saves';
import { useExplorationStore } from '@/stores/exploration-store';
import { useFlyAtlasStore } from '@/stores/fly-atlas-store';
import { useFlyStore } from '@/stores/fly-store';
import { usePassportStore } from '@/stores/passport-store';
import { Key } from './Key';
import { Line } from './Line';
import { Medal } from './Medal';
import './ui.css';
import './journal.css';
import { FINISH_SPOTTERS_ON } from '@/lib/fly/finish-line';
import { Given } from '../spotters/Given';
import { givenCount } from '@/lib/fly/finish/spotters/album';

const WORD = { ace: 'Ace', gold: 'Gold', silver: 'Silver', bronze: 'Bronze' };
const some = (n, one, many = `${one}s`) => <span><span className="sk-run">{n}</span> {n === 1 ? one : many}</span>;

/** The way a line takes, cut into the wall where its medal will hang. */
function Hollow({ id }) {
  const [path, setPath] = useState(null);
  useEffect(() => { let gone = false; coursePath(id).then((p) => { if (!gone) setPath(p); }); return () => { gone = true; }; }, [id]);
  return (
    <svg className="sk-coin-face" viewBox="-1.05 -1.05 2.1 2.1" aria-hidden="true">
      <circle r="1" /><circle r=".86" />
      {path && <polyline points={path.map(([x, y]) => `${(x * 0.6).toFixed(3)},${(y * 0.6).toFixed(3)}`).join(' ')} />}
    </svg>
  );
}

function Wall({ runtime, rows, open }) {
  return (
    <div className="sk-wall">
      {rows.map((c, i) => (
        <button key={c.id} type="button" className="sk-coin" data-sk-nav="under" data-won={c.medal ?? undefined} data-testid={`journal-${c.id}`} onClick={() => open(c.at)}>
          {c.medal ? <Medal runtime={runtime} medal={c.medal} run={{ courseId: c.id }} size={384} phase={i * 0.7} className="sk-coin-face" /> : <Hollow id={c.id} />}
          <b>{c.name}</b>
          <span>{c.medal ? <>{WORD[c.medal]} {c.bestMs ? <span className="sk-run">{runClock(c.bestMs, true)}</span> : c.bestScore != null && <span className="sk-run">{c.bestScore}</span>}</> : c.at?.name ?? 'not flown yet'}</span>
        </button>
      ))}
    </div>
  );
}

function Print({ photo }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    let gone = false, made = null;
    readMemoryPhoto(photo.thumbnail).then((blob) => { if (blob && !gone) setUrl(made = URL.createObjectURL(blob)); });
    return () => { gone = true; if (made) URL.revokeObjectURL(made); };
  }, [photo.thumbnail]);
  return (
    // eslint-disable-next-line @next/next/no-img-element -- the player's own picture, from this browser's store
    <figure className="sk-print-small">{url ? <img src={url} alt={photo.name} /> : <i />}<figcaption><b>{photo.name}</b> {dayOf(photo.at)}</figcaption></figure>
  );
}

const Rows = ({ rows, empty, children }) => (rows.length ? <div className="sk-journal-rows">{rows.map(children)}</div> : <p className="sk-journal-empty">{empty}</p>);

/** The journal: medals on a wall, and the places, photographs, aircraft and marks of all flights. */
export function Journal({ runtime }) {
  const root = useRef(null);
  const [part, setPart] = useState('medals');
  const flying = useFlyStore((s) => s.screen === 'flight');
  const journal = useExplorationStore((s) => s.journal);
  const visits = useFlyAtlasStore((s) => s.visits);
  const spots = usePassportStore((s) => s.spottedAircraft);
  const earned = usePassportStore((s) => s.badges);
  const wall = useMemo(() => wallOf(), []);
  const places = useMemo(() => placesOf(journal, visits), [journal, visits]);
  const types = useMemo(() => typesOf(spots), [spots]);
  const marks = useMemo(() => marksOf(earned), [earned]);
  const lows = useMemo(() => lowRuns(), []);
  const photos = journal.photos ?? [];
  const won = wall.filter((c) => c.medal).length;
  const PARTS = [['medals', 'Medals', won], ['low', 'Low runs', lows.length], ['places', 'Places', places.length], ['photos', 'Photographs', photos.length], ...(FINISH_SPOTTERS_ON ? [['given', 'Handed to me', givenCount()]] : []), ['aircraft', 'Aircraft', spots.length], ['marks', 'Marks', earned.length]];

  useEffect(() => {
    useExplorationStore.getState().hydrate();
    runtime.wall = 0.93; // the world goes dark behind it (HudRig.jsx), and the medals hang in front of that
    return () => { runtime.wall = 0; };
  }, [runtime]);
  // The first of a new part has the focus.
  useEffect(() => { root.current?.querySelector('.sk-journal-body')?.scrollTo(0, 0); }, [part]);

  const close = () => useFlyStore.getState().setLogbookOpen(false);
  // Its word has the focus then, and with that the page is turned.
  const show = (dir) => { const i = PARTS.findIndex(([id]) => id === part); root.current?.querySelectorAll('.sk-journal-parts > button')[(i + dir + PARTS.length) % PARTS.length].focus({ preventScroll: true }); };
  // A place of the journal is a place to fly to: the map opens on it.
  const open = (place) => {
    if (!flying || !place || !runtime.map) return;
    runtime.map.wanted = place;
    close();
    useFlyStore.getState().setAtlasOpen(true);
  };
  useScreen({
    id: 'journal', ref: root, first: '.sk-journal-parts [data-on]', onBack: close, onStart: close, onSection: show, onTab: show,
    onKey: (key) => { if (key === 'l') { close(); return true; } return false; },
  });
  return (
    <div ref={root} data-sk="" data-sk-screen="" className="sk-journal" data-testid="logbook" data-overlay="journal" role="dialog" aria-modal="true" aria-label="Journal" tabIndex={-1}>
      <h2 className="sk-name">Journal</h2>
      <nav className="sk-journal-parts" aria-label="Journal">
        {PARTS.map(([id, name, n]) => <button key={id} type="button" className="sk-word" data-sk-nav="under" data-on={part === id ? '' : undefined} aria-pressed={part === id} data-testid={`journal-part-${id}`} onFocus={() => setPart(id)} onClick={() => setPart(id)}><b>{name}</b> <span className="sk-run">{n}</span></button>)}
      </nav>
      <div className="sk-journal-body" key={part}>
        {part === 'medals' && <Wall runtime={runtime} rows={wall} open={open} />}
        {part === 'low' && <Rows rows={lows} empty="Stay below 200 feet, faster than 250 knots, for a mile or more. The longest run of every place stands here.">
          {(r) => <button key={r.key} type="button" className="sk-word" data-sk-nav="under" onClick={() => open(onMap({ name: r.place, lat: r.lat, lon: r.lon }))}><b>{r.place}</b> <span>{lowWords(r)}, <span className="sk-run">{r.kt}</span> knots, {dayOf(r.at)}</span></button>}
        </Rows>}
        {part === 'places' && <>
          <p className="sk-facts">{some(places.length, 'place')}{some(journal.landings.length, 'landing')}</p>
          <Rows rows={places.slice(0, 80)} empty="Fly low over a place, or land there, and its name stands here.">
            {(p) => <button key={p.name} type="button" className="sk-word" data-sk-nav="under" onClick={() => open(onMap(p))}><b>{p.name}</b> <span>{[p.note, p.at && dayOf(p.at)].filter(Boolean).join(' ')}</span></button>}
          </Rows>
        </>}
        {part === 'photos' && (photos.length ? <div className="sk-prints">{photos.slice(0, 40).map((p) => <Print key={p.id} photo={p} />)}</div> : <p className="sk-journal-empty">Press P in flight. The pictures you take hang here.</p>)}
        {part === 'given' && <Given />}
        {part === 'aircraft' && <>
          <p className="sk-facts">{some(spots.length, 'aircraft', 'aircraft')}{some(types.length, 'type')}</p>
          <Rows rows={types.slice(0, 80)} empty="Fly alongside another aircraft, or read about it, and it is remembered here.">
            {(t) => <div key={t.key} className="sk-word" data-sk-nav="under" tabIndex={0}><b>{t.name}</b> <span>{t.tier.toLowerCase()}{t.count > 1 && <>, <span className="sk-run">{t.count}</span> times</>}, {dayOf(t.at)}</span></div>}
          </Rows>
        </>}
        {part === 'marks' && <Rows rows={marks} empty="">{(m) => <div key={m.id} className="sk-word" data-sk-nav="under" tabIndex={0} data-off={m.at ? undefined : ''}><b>{m.name}</b> <span>{m.at ? `${m.what}, ${dayOf(m.at)}` : m.what}</span></div>}</Rows>}
      </div>
      <div className="sk-hints sk-journal-hints"><span><Key act="sections" /> Next page</span><span><Key act="back" /> Back</span></div>
      <Line root={root} />
    </div>
  );
}
