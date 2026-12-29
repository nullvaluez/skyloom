'use client';
/* eslint-disable react-hooks/immutability -- runtime is the imperative simulation handle, not React state. */
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { airportChoices } from '@/lib/fly/ops-labels.mjs';
import { ADVENTURES, LIVERIES, adventureById } from '@/lib/fly/adventures.mjs';
import { adventureMinutes, aircraftAdvice } from '@/lib/fly/adventure-activities.mjs';
import { PRESET_LIVERIES } from '@/lib/fly/aircraft-liveries.mjs';
import { contentAccess } from '@/lib/fly/content-access.mjs';
import { FEATURED_DESTINATIONS, destinationFromEntry } from '@/lib/fly/flight-plan';
import { PAINTS, paintById } from '@/lib/fly/finish/aircraft/paints';
import { paintLeft } from '@/lib/fly/finish/game/rewards';
import { performanceFacts } from '@/lib/fly/finish/flight/performance';
import { thousands } from '@/lib/fly/finish/screens/hud-layout';
import { useScreen } from '@/lib/fly/finish/screens/focus-stack';
import { FINISH_ADDRESS_ON, PAINTS_OPEN, US_PAINTS_ON } from '@/lib/fly/finish-line';
import { pins } from '@/lib/fly/finish/address/pin';
import { startOf } from '@/lib/fly/finish/screens/map-places';
import { useHangar } from '@/lib/fly/finish/screens/use-hangar';
import { useWordInk } from '@/lib/fly/finish/screens/word-ink';
import { airportById, airportEligible } from '@/lib/fly/operations-airports';
import { PLAYER_AIRCRAFT } from '@/lib/fly/player-aircraft';
import { scenicTime } from '@/lib/fly/scenic-flights.mjs';
import { useAdventureStore } from '@/stores/adventure-store';
import { useFlyStore } from '@/stores/fly-store';
import { EarthMap } from './EarthMap';
import { Key } from './Key';
import { Line } from './Line';
import './ui.css';
import './hall.css';
import { AIRLINERS } from '@/lib/fly/finish/aircraft/airliners';
import { fleetGroups } from '@/lib/fly/finish/screens/fleet-order';

const CLASS = { ...Object.fromEntries(Object.entries(AIRLINERS).map(([id, r]) => [id, r.kind])), bane: 'Stealth bomber', shrike: 'Stealth fighter', fighter: 'Interceptor', military: 'Tactical jet', 'warbird-jet': 'Classic jet', 'warbird-prop': 'Warbird', prop: 'Light aircraft', glider: 'Glider', bizjet: 'Business jet', airliner: 'Airliner', cargo: 'Heavy transport', 'flying-wing': 'Stealth wing', f35: 'Stealth fighter', c17: 'Strategic airlift', concorde: 'Supersonic airliner' };
const START = { apron: 'From the apron', runway: 'On the runway', approach: 'On final approach' };
const VIEWS = [['quarter', 'All of it'], ['front', 'The nose'], ['side', 'The side'], ['rear', 'The tail'], ['canopy', 'The canopy'], ['field', 'The doorway']];
const FACTS = [['maxKt', 'Top speed', 'knots'], ['turnDps', 'Turn', 'degrees a second'], ['climbFpm', 'Climb', 'feet a minute']];

/** Where this aircraft stands among all of them: a thin line with a tick for each, its own in amber. */
function Scale({ id, fact }) {
  const [key, label, unit] = fact;
  const all = useMemo(() => PLAYER_AIRCRAFT.map((a) => ({ id: a.id, v: performanceFacts(a.id)[key] })), [key]);
  const top = Math.max(...all.map((a) => a.v));
  const mine = all.find((a) => a.id === id).v;
  return (
    <div className="sk-fact">
      <b>{label}</b><span><span className="sk-run">{thousands(mine)}</span> {unit}</span>
      <i aria-hidden="true">{all.map((a) => <u key={a.id} data-on={a.id === id ? '' : undefined} style={{ left: `${(a.v / top) * 100}%` }} />)}</i>
    </div>
  );
}

/** What is still to be flown for a paint. */
const MEDAL = { ace: 'Ace', gold: 'gold', silver: 'silver', bronze: '' };
const toWin = ({ left, medal }) => `after ${left === 1 ? 'one' : left} more ${MEDAL[medal]} medal${left === 1 ? '' : 's'}`.replace('  ', ' ');

function Paints({ id }) {
  const progress = useAdventureStore((s) => s.progress);
  const [told, setTold] = useState(null); // the one the hand is on
  const now = progress.liveries[id] || 'standard';
  const earned = LIVERIES[id];
  const open = PAINTS_OPEN || contentAccess(`livery:${id}`, progress).allowed;
  const from = ADVENTURES.find((a) => a.reward === id);
  // Those that medals open come first: they are the ones to fly for.
  const won = (PAINTS[id] ?? []).map((p) => { const need = paintLeft(p); return { id: p.id, name: p.name, base: p.swatches[0], accent: p.swatches[1], trim: p.swatches[2], note: p.note, need: need.left ? toWin(need) : null }; });
  const free = (PRESET_LIVERIES[id] ?? []).map((p) => (US_PAINTS_ON ? { ...p, base: p.hull, accent: p.trim, trim: p.accent, note: p.description } : p));
  const all = [{ id: 'standard', name: 'House colours' }, ...won, ...free, ...(earned ? [{ ...earned, id: 'earned', need: open ? null : from ? `after ${from.place}` : 'not yet' }] : [])];
  return (
    <>
      {all.map((p) => (
        <button key={p.id} type="button" className="sk-word sk-paint" data-sk-nav="under" data-on={p.id === now ? '' : undefined} aria-pressed={p.id === now} aria-disabled={!!p.need} data-testid={`skin-${p.id}`}
          onFocus={() => setTold(p)} onPointerEnter={() => setTold(p)} onClick={() => { if (!p.need) useAdventureStore.getState().equip(id, p.id); }}>
          <i aria-hidden="true" style={{ background: `linear-gradient(105deg, ${p.base ?? '#c9cdc9'} 62%, ${p.accent ?? '#2c3338'} 62% 84%, ${p.trim ?? '#ffc21f'} 84%)` }} />
          <b>{p.name}</b>{p.need && <small>{p.need}</small>}
        </button>
      ))}
      <p className="sk-paint-note" aria-live="polite">{(told ?? all.find((p) => p.id === now))?.note}</p>
    </>
  );
}

const AddressRows = FINISH_ADDRESS_ON ? lazy(() => import('../address/Rows')) : null; // ADDRESS: when somebody types a house number
function Places({ h, pick, done, map }) {
  const address = AddressRows && /\d/.test(h.query) && h.query.trim().length > 4, toHouse = (p) => { pins().choose(p.house); pick(startOf(p)); };
  return (
    <>
      <input className="sk-find" type="search" name="destination" autoComplete="off" spellCheck={false} placeholder={FINISH_ADDRESS_ON ? 'Find a place or type an address' : 'Find a city, an airport, a landmark'} aria-label={FINISH_ADDRESS_ON ? 'Find a place or an address' : 'Find a place'} data-testid="hangar-dest-search" data-sk-nav="under"
        value={h.query} onChange={(e) => h.setQuery(e.target.value)} onKeyDown={(e) => { h.searchKey(e); if (e.key === 'Enter' && h.results.length) done(); }} />
      <div className="sk-place-list">
        {!h.query.trim() && <button type="button" className="sk-word" data-sk-nav="under" data-testid="hangar-dest-map" onClick={map}>Choose on the Earth</button>}
        {(h.query.trim() ? h.results : FEATURED_DESTINATIONS).map((d, n) => (
          <button key={d.id} type="button" className="sk-word" data-sk-nav="under" data-on={h.dest?.id === d.id ? '' : undefined} aria-pressed={h.dest?.id === d.id}
            data-testid={h.query.trim() ? `hangar-dest-result-${n}` : `hangar-dest-${d.id}`} onClick={() => pick(d)}>{d.name}</button>
        ))}
        {address ? <Suspense fallback={null}><AddressRows query={h.query} near={h.dest} places={h.results.length} onChoose={toHouse} /></Suspense> : h.query.trim() && !h.results.length && <p role="status">No match. Try a city or an airport code.</p>}
      </div>
    </>
  );
}

let shapes = null;
const FLEET = fleetGroups(PLAYER_AIRCRAFT);
/** All aircraft from above at one true scale: the shortest way to say how large a 747 is. */
function Fleet({ id, pick }) {
  const [paths, setPaths] = useState(shapes);
  useEffect(() => {
    if (!shapes) fetch('/finish/screens/silhouettes.json').then((r) => r.json()).then((d) => setPaths(shapes = d), () => {}); // the names stay
  }, []);
  return (
    <nav className="sk-fleet" aria-label="Aircraft" data-groups={FLEET.length > 1 ? '' : undefined}>
      {FLEET.map(({ kind, list }) => (
        <div key={kind ?? 'all'} className="sk-fleet-kind" role="group" aria-label={kind ?? undefined}>
          {kind && <span aria-hidden="true">{kind}</span>}
          {list.map((a) => {
        const p = paths?.[a.id];
        return (
          <button key={a.id} type="button" data-sk-nav="under" aria-label={a.name} title={a.name} data-testid={`hangar-pick-${a.id}`} aria-pressed={a.id === id} data-on={a.id === id ? '' : undefined}
            disabled={!contentAccess(`aircraft:${a.id}`).allowed} onClick={() => pick(a.id)}>
            {p ? <svg viewBox={`${-p.w / 2} ${-p.l / 2} ${p.w} ${p.l}`} style={{ '--w': p.w, '--l': p.l }} aria-hidden="true"><path d={p.d} fillRule="evenodd" /></svg> : a.name}
          </button>
        );
          })}
        </div>
      ))}
    </nav>
  );
}

/** The hangar's words: which aircraft, where to, in what paint. The room itself is Hall.jsx. */
export function HallWords({ runtime }) {
  const draft = useAdventureStore((s) => s.preflight);
  return <Words key={draft?.id ?? 'standard'} runtime={runtime} />;
}

function Words({ runtime }) {
  const h = useHangar({ runtime });
  const root = useRef(null);
  const drag = useRef(null);
  const [open, setOpen] = useState(null); // 'place' 'paint' 'start' 'view' 'trip'
  const [gone, setGone] = useState(false); // the launch runs
  const { id, aircraft, stage, dest, free, adventure } = h;
  const hall = () => runtime.titleCam?.hall;
  const paint = usePaintName(id);
  // What was chosen in a list goes with the list, and the focus with it: the next press is Fly, as soon as one may.
  const canFly = h.ready && h.live && (free ? !!dest : h.compatible || !h.profile);
  useEffect(() => { if (canFly && !root.current?.contains(document.activeElement)) root.current?.querySelector('[data-testid="hangar-fly"]')?.focus({ preventScroll: true }); }, [canFly, open]);
  useWordInk(root, !gone);
  // The room shows what the words choose.
  useEffect(() => { if (runtime.stage) runtime.stage.aircraftId = id; useFlyStore.setState({ hallAircraft: id }); }, [runtime, id]);
  useEffect(() => { const timer = setInterval(() => { if (hall()?.ready === id) h.loaded(id); }, 100); return () => clearInterval(timer); }); // the exhibit stands in its final colours
  useEffect(() => () => { if (runtime.stage) runtime.stage.aircraftId = null; useFlyStore.setState({ hallAircraft: null }); }, [runtime]);
  const back = () => {
    if (gone) hall()?.launch();
    else if (open) setOpen(null);
    else if (!h.toTitle()) useFlyStore.getState().setHangarOpen(false);
  };
  const pick = (d) => { setOpen(null); if (!d) return; const room = hall(); if (room && d.id !== dest?.id) room.shut = true; h.chooseDest(d); }; // the doors start at once
  const go = () => {
    if (!h.ready || !h.live) return;
    if (!free && !adventure) { h.start(); return; } // a runway start is somewhere else: the camera follows it there
    setGone(true);
    useFlyStore.getState().setAircraftId(id); // the one that will fly gets ready beside the one that stands here
    hall().launch(h.start);
  };
  useScreen({
    id: 'hall', ref: root, first: '.sk-choice', onBack: back, onSection: (d) => h.changeAircraft(d),
    onKey: (key) => { if (gone) { hall()?.launch(); return true; } if (key === 'i') { setOpen('view'); return true; } return false; },
  });
  useEffect(() => {
    const el = root.current;
    const change = (e) => {
      if (!e.target.classList?.contains('sk-choice')) return;
      e.preventDefault();
      h.changeAircraft(e.detail);
    };
    el.addEventListener('sk-change', change);
    return () => el.removeEventListener('sk-change', change);
  });
  const orbit = {
    onPointerDown: (e) => { if (e.target === e.currentTarget) { drag.current = [e.clientX, e.clientY]; e.currentTarget.setPointerCapture(e.pointerId); } },
    onPointerMove: (e) => {
      if (!drag.current) return;
      hall()?.orbit((e.clientX - drag.current[0]) * 0.0045, (e.clientY - drag.current[1]) * 0.003);
      drag.current = [e.clientX, e.clientY];
    },
    onPointerUp: () => { drag.current = null; },
    onWheel: (e) => hall()?.lens(e.deltaY * 0.0006),
  };
  if (h.confirmReturn) {
    return (
      <div ref={root} data-sk="" data-sk-screen="" data-overlay="hangar" className="sk-hall" role="dialog" aria-modal="true" aria-label="Return to the hangar" tabIndex={-1}>
        <h2 className="sk-name sk-hall-name">Back to the hangar?</h2>
        <p className="sk-facts sk-hall-facts">This ends the flight you are on.</p>
        <nav className="sk-choices sk-hall-choices" aria-label="Return">
          <button type="button" className="sk-choice" data-sk-nav="" data-on="" onClick={() => { runtime.adventures?.leaveScenic(); runtime.operations.returnToHangar(); h.setConfirmReturn(false); }}><b>End this flight</b></button>
          <button type="button" className="sk-choice" data-sk-nav="" onClick={() => useFlyStore.getState().setHangarOpen(false)}><b>Keep flying</b></button>
        </nav>
        <Line root={root} />
      </div>
    );
  }
  const status = !h.ready ? `Bringing out the ${aircraft.entry.name}` : !h.live || (runtime.staging?.warped && (stage.state === 'staging' || stage.state === 'pending')) ? `Opening on ${dest?.name ?? 'the field'}` : '';
  const choice = (key, label, value, extra) => (
    <button type="button" className="sk-choice" data-sk-nav="" aria-expanded={open === key} onClick={() => setOpen(open === key ? null : key)} {...extra}><b>{label}</b><span>{value}</span></button>
  );
  return (
    <>
    <div ref={root} data-sk="" data-sk-screen="" data-overlay="hangar" data-testid="hangar" className="sk-hall" data-gone={gone || open === 'map' ? '' : undefined} role="dialog" aria-modal="true" aria-label="Hangar" tabIndex={-1} {...orbit}>
      <div className="sk-hall-words" inert={gone || open === 'map' || undefined}>
        <h2 className="sk-name sk-hall-name" aria-live="polite">{aircraft.entry.name}</h2>
        <p className="sk-facts sk-hall-facts"><span>{CLASS[id]}. {adventure ? aircraftAdvice(id, adventure.aircraftId) : aircraft.entry.blurb}</span></p>
        <nav className="sk-choices sk-hall-choices" aria-label="Hangar">
          <button type="button" className="sk-choice" data-sk-nav="" data-on="" data-testid="hangar-fly" disabled={!canFly} onClick={go}><b>{h.restart ? 'Start again' : 'Fly'}</b><span role="status" data-testid="hangar-stage-status" data-state={stage.state}>{status}</span></button>
          {free && choice('place', 'Place', <span data-testid="hangar-dest-selected" data-dest={dest?.id}>{dest?.name}</span>)}
          {!free && !adventure && choice('start', 'Start', `${START[h.startMode]}, ${airportById(h.airport)?.name ?? h.airport}`)}
          {adventure && <p className="sk-hall-trip">{adventureById(adventure.id).name}, about {adventureMinutes(adventure, id)} minutes</p>}
          {free && h.route && choice('trip', 'Flight', h.short?.course.name ?? (h.full ? 'The whole journey' : 'Free flight'), { 'data-testid': 'scenic-picker' })}
          {choice('paint', 'Paint', paint, { 'data-testid': 'hangar-customize' })}
          {choice('view', 'Look closer', '', { 'data-testid': 'hangar-inspect' })}
          <button type="button" className="sk-choice" data-sk-nav="" data-testid="hangar-back" onClick={back}><b>{open ? 'Back' : 'Leave the hangar'}</b></button>
        </nav>
        <section className="sk-hall-side" data-open={open ?? undefined}>
          {open === 'place' && <Places h={h} pick={pick} done={() => setOpen(null)} map={() => setOpen('map')} />}
          {open === 'paint' && <Paints id={id} />}
          {open === 'view' && VIEWS.map(([key, label]) => <button key={key} type="button" className="sk-word" data-sk-nav="under" data-testid={`hangar-view-${key}`} aria-pressed={h.view === key} data-on={h.view === key ? '' : undefined} onClick={() => { h.setView(key); hall()?.look(key); }}>{label}</button>)}
          {open === 'trip' && <>
            <button type="button" className="sk-word" data-sk-nav="under" data-testid="scenic-free" aria-pressed={h.choice === 'free'} onClick={() => h.selectTrip('free')}>Free flight</button>
            {h.trips.map((p) => <button key={p.course.id} type="button" className="sk-word" data-sk-nav="under" data-testid={`scenic-${p.course.id.split(':').at(-1)}`} aria-pressed={h.choice === p.course.id} onClick={() => h.selectTrip(p.course.id)}>{p.course.name} <span className="sk-run">{scenicTime(p.seconds)}</span></button>)}
            <button type="button" className="sk-word" data-sk-nav="under" data-testid="scenic-journey" aria-pressed={h.choice === 'journey'} onClick={() => h.selectTrip('journey')}>{h.continued ? 'Go on with the journey' : 'The whole journey'}</button>
          </>}
          {open === 'start' && <>
            {Object.entries(START).filter(([key]) => key !== 'apron' || airportById(h.airport)?.authored !== false).map(([key, label]) => <button key={key} type="button" className="sk-word" data-sk-nav="under" aria-pressed={h.startMode === key} onClick={() => h.setStartMode(key)}>{label}</button>)}
            {airportChoices(id, { ineligible: false }).filter((a) => airportEligible(a, id)).slice(0, 12).map((a) => <button key={a.id} type="button" className="sk-word" data-sk-nav="under" aria-pressed={a.id === h.airport} onClick={() => h.setAirport(a.id)}>{a.name}</button>)}
          </>}
          {!open && FACTS.map((f) => <Scale key={f[0]} id={id} fact={f} />)}
        </section>
        {h.launchError && <p className="sk-hall-error" role="alert">{h.launchError}</p>}
        <Fleet id={id} pick={h.pick} />
        <Line root={root} grow={status ? Math.max(0.06, (h.ready ? stage.pct : 0) / 100) : 1} />
      </div>
      {gone && <p className="sk-hints sk-hall-skip"><span><Key act="accept" /> Skip</span></p>}
    </div>
    {open === 'map' && <EarthMap runtime={runtime} take="Start here" onTake={(p) => pick(p.kind === 'ground' ? destinationFromEntry({ ...p, kind: 'city' }) : startOf(p))} onClose={() => setOpen('place')} />}
    </>
  );
}

function usePaintName(id) {
  const saved = useAdventureStore((s) => s.progress.liveries[id]);
  if (!saved || saved === 'standard') return 'House colours';
  return (saved === 'earned' ? LIVERIES[id]?.name : paintById(id, saved)?.name ?? PRESET_LIVERIES[id]?.find((p) => p.id === saved)?.name) ?? 'House colours';
}
