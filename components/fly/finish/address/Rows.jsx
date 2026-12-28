'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FINISH_ADDRESS_CFG } from '@/lib/fly/finish-line';
import { forCensus, looksLike, readAsk } from '@/lib/fly/finish/address/ask';
import { CENSUS, askCensus } from '@/lib/fly/finish/address/census';
import { findAddress, groundAt, housePlace, namesOf, roofAt } from '@/lib/fly/finish/address/finder';
import { STATES } from '@/lib/fly/finish/address/places';
import { placeAt } from '@/lib/fly/finish/screens/place';

const WAIT_MS = 600; // no question a letter
const SLOW_MS = 2600; // of looking, after which one may ask somebody else

/** What somebody typed, once he has stopped: { ask, looks, found, failed, slow }. */
function useFind(query, near) {
  const ask = useMemo(() => (looksLike(query) ? readAsk(query) : null), [query]), key = ask ? JSON.stringify(ask) : '';
  const [state, setState] = useState({ key: '' }), from = useRef(near);
  useEffect(() => { from.current = near; }, [near]);
  useEffect(() => {
    if (!key) return undefined; const stop = new AbortController(), asked = JSON.parse(key), put = (more) => { if (!stop.signal.aborted) setState((s) => (s.key === key ? { ...s, ...more } : { key, ...more })); }; let slow = 0;
    const wait = setTimeout(() => {
      put({ looks: true }); slow = setTimeout(() => put({ slow: true }), SLOW_MS);
      const work = asked.point ? roofAt(asked.point[0], asked.point[1], 4).then((r) => ({ rows: [{ ...r, point: true }], beside: [], areas: [] })) : findAddress(asked, { near: from.current, signal: stop.signal, said: ({ town }) => put({ town }) });
      work.then((found) => put({ looks: false, found }), () => put({ looks: false, failed: true })).finally(() => clearTimeout(slow));
    }, asked.point ? 60 : WAIT_MS);
    return () => { clearTimeout(wait); clearTimeout(slow); stop.abort(new Error('something else was typed')); };
  }, [key]);
  return { ask, ...(state.key === key ? state : null) };
}

const word = (h) => { const n = namesOf(h); return [n.name, [n.sub, h.zip && n.town ? h.zip : ''].filter(Boolean).join(' ')]; };

function Row({ h, more = null, take }) {
  const near = h.point ? placeAt(h.lat, h.lon).name : '', [name, sub] = h.point ? [h.ring ? 'This house' : 'This place', near] : word(h);
  return <button type="button" className="sk-word" data-sk-nav="under" data-testid="address-row" onClick={() => take(h.point ? { ...h, name, town: near } : h)}><b>{name}</b>{sub && <span>{sub}</span>}{more && <span>{more}</span>}</button>;
}

/** Under the places of the one field: the house with that number. near: { lat, lon } the globe shows; onChoose(place). */
export default function Rows({ query, near, onChoose, places = 0 }) {
  const { ask, looks, found, failed, slow, town } = useFind(query, near), [census, setCensus] = useState({ key: '' });
  if (!ask) return null;
  const line = ask.point ? '' : forCensus(ask), said = census.key === line ? census : {}, rows = found?.rows ?? [], best = rows[0], typed = { number: ask.number, street: ask.street, town: ask.town, state: ask.state };
  const exact = best && (best.point || (best.fit > 2.5 && (!ask.zip || best.zip.startsWith(ask.zip) || !best.zip)));
  const american = !ask.point && !ask.after && !ask.post && (ask.zip || ask.state || (found?.areas ?? []).some((a) => a.state) || !ask.town), area = found?.areas?.[0], asks = american && FINISH_ADDRESS_CFG.census !== false && (ask.town || ask.zip || ask.state) && !exact && (found || slow || failed);
  const take = (h) => onChoose(housePlace(h));
  const point = async () => { // the town from above, to look for the house oneself
    const { lat, lon } = area; let ground = null; try { ground = await groundAt(lat, lon); } catch { /* it is asked again once a roof is chosen */ }
    onChoose({ ...housePlace({ ...typed, street: area.words ?? ask.street, town: area.town, state: area.state, lat, lon, ground, on: 'point' }), wide: true });
  };
  const askThem = () => {
    setCensus({ key: line, looks: true });
    askCensus(line).then(async ([m]) => {
      if (!m) { setCensus({ key: line, none: true }); return; }
      const [street, city, state, zip] = m.line.split(',').map((s) => s.trim()), [, number, road] = /^(\S+)\s+(.*)$/.exec(street) ?? [null, ask.number, ask.street], h = { number, street: road, town: city, state, zip, lat: m.lat, lon: m.lon, ring: null, on: 'block', country: 'US' };
      setCensus({ key: line, row: { ...h, ground: await groundAt(m.lat, m.lon).catch(() => null) } });
    }, () => setCensus({ key: line, silent: true }));
  };
  const nothing = found && !best && !said.row, lacks = found && !ask.point && !(found.areas ?? []).length;
  return (
    <div className="sk-address" data-testid="address-rows" data-rule={places ? '' : undefined} aria-live="polite">
      {looks && !best && <p role="status">{town ? `Looking for ${ask.number} in ${town}` : 'Looking for the house'}</p>}
      {failed && <p role="status">The address book does not answer. Try again in a moment.</p>}
      {lacks && <p role="status">{ask.town ? `No town called ${ask.town}${ask.state ? ` in ${STATES[ask.state]}` : ''}. Add the ZIP code.` : 'Add the town or the ZIP code.'}</p>}
      {rows.map((h) => <Row key={`${h.lat},${h.lon}`} take={take} h={h} more={h.on === 'point' && !h.point ? 'at the entry, not on a roof' : null} />)}
      {nothing && found.beside.length > 0 && <><p role="status">No {ask.number} in the open registers. Next to it:</p>{found.beside.map((h) => <Row key={`${h.lat},${h.lon}`} take={take} h={h} />)}</>}
      {nothing && !lacks && !found.beside.length && <p role="status">{found.told ? 'The open registers do not have this house.' : 'House numbers are not open here.'}</p>}
      {said.row && <Row take={take} h={said.row} more="its block, by the US Census" />}
      {said.none && <p role="status">The US Census does not know it either.</p>}{said.silent && <p role="status">The US Census does not answer.</p>}{said.looks && <p role="status">Asking the US Census</p>}
      {asks && !said.looks && !said.row && !said.none && <button type="button" className="sk-word" data-sk-nav="under" data-testid="address-census" onClick={askThem}><b>Ask the US Census</b><span>sends what you typed to {CENSUS.host}</span></button>}
      {(nothing || said.none) && area && <button type="button" className="sk-word" data-sk-nav="under" data-testid="address-point" onClick={point}><b>Find it from above</b><span>{area.town || 'on the photograph'}</span></button>}
    </div>
  );
}
