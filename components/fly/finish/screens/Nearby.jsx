'use client';
/* eslint-disable react-hooks/immutability -- runtime is the imperative simulation handle, not React state. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRoute } from '@/hooks/use-route';
import { ESCORT_MESSAGES, escortBlocker, relativeTo, startEscort } from '@/lib/fly/escort';
import { pickInDirection, useInputDevice, useScreen } from '@/lib/fly/finish/screens/focus-stack';
import { aircraftName, aircraftType, believable, fromHere, nowWords, readings, wayWords } from '@/lib/fly/finish/screens/aircraft-words';
import { placeAt } from '@/lib/fly/finish/screens/place';
import { useWordInk } from '@/lib/fly/finish/screens/word-ink';
import { useEncounterStore } from '@/stores/encounter-store';
import { useFlyStore } from '@/stores/fly-store';
import { Key } from './Key';
import { Line } from './Line';
import { numbers } from './Numbers';
import './ui.css';
import './others.css';

const POLL_MS = 400;
const shut = () => useEncounterStore.getState().setNearbyOpen(false);

/** What the route table wants to know of a contact; null when its call sign is only its registration. */
export function contactOf(runtime, hex) {
  const t = runtime.traffic?.tracks.get(hex), m = t?.meta;
  if (!m || t.own) return null;
  const g = runtime.engine?.worldToGeo({ x: t.rx, y: t.ry, z: t.rz }), live = readings(t, null);
  return { hex, flight: m.flight, r: m.r, t: m.t, category: m.category, lat: g?.y, lon: g?.x, gs: live?.kt, track: live?.hdg };
}
/** The name of the ground under a contact. */
export function groundOf(runtime, hex) {
  const c = contactOf(runtime, hex);
  return Number.isFinite(c?.lat) ? placeAt(c.lat, c.lon).name : null;
}
/** Asked once an aircraft, when it is looked at. */
export function useContactRoute(runtime, hex) {
  const contact = useMemo(() => (hex ? contactOf(runtime, hex) : null), [runtime, hex]);
  const { route, isLoading } = useRoute(contact), { own } = runtime.traffic?.tracks.get(hex) ?? {};
  if (own) return { route: own.route, isLoading: false };
  return { route: believable(route, contact), isLoading };
}

/** The names under the aircraft follow them without React: the camera (visit.js) says every frame where they are. */
function Names({ runtime, rows, chosen, hover, route, onPick }) {
  const box = useRef(null);
  useEffect(() => {
    let raf = 0;
    const put = () => {
      if (!box.current) return; // the last frame after it has closed
      raf = requestAnimationFrame(put);
      const { others } = runtime, u = others.unit;
      box.current.style.opacity = others.mode === 'sky' ? Math.max(0, others.t * 2.5 - 1.5).toFixed(2) : 0;
      for (const el of box.current.children) {
        const c = others.known.get(el.dataset.hex);
        if (c?.sx === undefined || !others.shown.includes(c)) { el.style.visibility = 'hidden'; continue; }
        el.style.visibility = 'visible';
        el.style.transform = `translate(${c.sx.toFixed(1)}px,${(c.sy + c.r * 0.34 + 4 * u).toFixed(1)}px) translateX(-50%)`;
      }
    };
    put();
    return () => cancelAnimationFrame(raf);
  }, [runtime]);
  return (
    <div ref={box} className="sk-near-names">
      {rows.map((c) => {
        const strong = c.hex === hover || c.hex === chosen, way = strong && route.hex === c.hex && route.words;
        return (
          <button key={c.hex} type="button" tabIndex={-1} className="sk-other" data-hex={c.hex} data-on={strong ? '' : undefined} data-testid={`nearby-contact-live:${c.hex}`} onClick={() => onPick(c.hex)}>
            {c.name}{way && <>, {way}</>}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Nearby: the sky round one, seen from high above it. The aircraft are the real ones of this minute, drawn larger where
 * they are (lib/fly/finish/screens/visit.js); one points at them. Skyloom's own discoveries within reach stand in a row.
 */
export function Nearby({ runtime }) {
  const root = useRef(null);
  const pad = useInputDevice() === 'pad';
  const candidates = useEncounterStore((s) => s.candidates);
  const [rows, setRows] = useState([]);
  const [count, setCount] = useState(null);
  const [chosen, setChosen] = useState(null);
  const [hover, setHover] = useState(null);
  const [live, setLive] = useState(null);
  const [leaving, setLeaving] = useState(false);
  const [notice, setNotice] = useState('');
  const spots = candidates.filter((c) => c.kind !== 'traffic');
  const pointed = hover ?? chosen;
  const { route } = useContactRoute(runtime, pointed);
  const own = useContactRoute(runtime, chosen).route;
  useWordInk(root, !leaving);

  // Who is there, and the figures of the chosen one, some times a second. The nearest is chosen to begin with.
  useEffect(() => {
    const look = () => {
      const { others } = runtime;
      if (others?.mode !== 'sky') return;
      setCount(others.list.length);
      setRows((before) => {
        const next = others.shown.map((c) => ({ hex: c.hex, name: aircraftName(c.track.meta, c.hex) })).sort((a, b) => (a.hex < b.hex ? -1 : 1));
        return next.length === before.length && next.every((c, i) => c.hex === before[i].hex && c.name === before[i].name) ? before : next;
      });
      if (!others.track() && others.t > 0.6) {
        const first = [...others.shown].sort((a, b) => !!b.track.own - !!a.track.own || a.dist - b.dist)[0] ?? others.list[0]; // nobody in the picture: it turns to the nearest
        if (first) others.choose(first.hex); else others.hex = null;
      }
      setChosen(others.hex);
      const t = others.track();
      setLive(t ? { ...readings(t, relativeTo(runtime, t)), hex: t.hex } : null);
    };
    look();
    const id = setInterval(look, POLL_MS);
    return () => clearInterval(id);
  }, [runtime]);

  const choose = (hex) => { if (!hex) return; runtime.others.choose(hex); setNotice(''); setChosen(hex); };
  const there = !!chosen;
  useEffect(() => { root.current?.querySelector('.sk-choice')?.focus({ preventScroll: true }); }, [there]); // what Enter does first

  const look = (hex = chosen) => {
    if (!hex) return;
    runtime.others.came = true; // Esc on its page comes back here
    useFlyStore.getState().setInspectHex(hex);
    shut();
  };
  const leave = (then) => { setLeaving(true); runtime.others.leave(() => { shut(); then?.(); }); };
  const say = (res) => { if (res && !res.ok) runtime.prompts?.push({ id: 'escort', text: (res.message ?? 'That is not possible now.').replace(/\.$/, ''), priority: 4, ttlMs: 4200 }); };
  const alongside = () => {
    const no = chosen ? escortBlocker(runtime, chosen) : 'lost';
    if (no) { setNotice(ESCORT_MESSAGES[no]); return; }
    leave(() => {
      const known = useEncounterStore.getState().candidates.find((c) => c.hex === chosen);
      say(known ? runtime.encounters?.fly(known.id) : startEscort(runtime, chosen, { cinematic: true, source: 'nearby' }));
    });
  };
  const goTo = (id) => leave(() => say(runtime.encounters?.fly(id)));
  /** The next aircraft that way in the picture. */
  const hop = (dir) => {
    const { shown, hex } = runtime.others, box = (c) => ({ hex: c.hex, left: c.sx - 20, right: c.sx + 20, top: c.sy - 20, bottom: c.sy + 20, width: 40, height: 40 }), from = shown.find((c) => c.hex === hex);
    choose(from ? pickInDirection(box(from), shown.filter((c) => c !== from).map(box), dir)?.hex : shown[0]?.hex);
  };
  const nearer = (dir) => { const { list, hex } = runtime.others, i = list.findIndex((c) => c.hex === hex); choose(list[(i + dir + list.length) % list.length]?.hex); };
  useScreen({
    id: 'nearby', ref: root, open: !leaving, first: '.sk-choice', onBack: () => leave(), onStart: () => leave(), onSection: nearer, onSecondary: () => look(),
    onStick: (x, y, zoom) => { if (Math.hypot(x, y) > 0.14) runtime.others.spin(x * 1.1, y * 0.8); if (Math.abs(zoom) > 0.05) runtime.others.wheel(-zoom * 14); },
    onKey: (key) => {
      if (key === 'n') { leave(); return true; }
      if (key === 'f') { alongside(); return true; }
      if (key === 't') { look(); return true; }
      if (key === 'q' || key === 'e') { nearer(key === 'q' ? -1 : 1); return true; }
      return false;
    },
  });
  useEffect(() => {
    const el = root.current;
    const change = (e) => { if (e.target.classList?.contains('sk-choice')) { e.preventDefault(); hop(e.detail < 0 ? 'left' : 'right'); } };
    const wheel = (e) => { e.preventDefault(); runtime.others.wheel(e.deltaMode ? e.deltaY * 30 : e.deltaY); };
    el.addEventListener('sk-change', change);
    el.addEventListener('wheel', wheel, { passive: false });
    return () => { el.removeEventListener('sk-change', change); el.removeEventListener('wheel', wheel); };
  });
  const free = (e) => e.target === root.current || e.target.closest?.('.sk-near-names');
  const hands = {
    onPointerDown: (e) => { if (!free(e) || e.button) return; e.preventDefault(); root.current.setPointerCapture(e.pointerId); runtime.others.grab(e.clientX, e.clientY); root.current.dataset.held = ''; },
    onPointerMove: (e) => { const { others } = runtime; if (!others.held && !free(e)) { others.hover = null; setHover(null); return; } others.move(e.clientX, e.clientY); setHover(others.hover); },
    onPointerUp: (e) => {
      const { others } = runtime;
      if (!others.held) return;
      delete root.current.dataset.held;
      if (!others.drop()) return;
      const hex = others.pick(e.clientX, e.clientY);
      if (hex && hex === chosen) look(hex); else choose(hex);
    },
    onPointerCancel: () => { runtime.others.held = null; delete root.current.dataset.held; },
  };

  const track = chosen ? runtime.traffic?.tracks.get(chosen) : null, name = track ? aircraftName(track.meta, chosen) : null;
  const type = track && aircraftType(track.meta, null), way = wayWords(own), figures = live?.hex === chosen ? live : null;
  return (
    <div ref={root} data-sk="" data-sk-screen="" className="sk-near" data-testid="nearby-panel" data-overlay="nearby" role="dialog" aria-modal="true" aria-label="Aircraft nearby" tabIndex={-1} data-leaving={leaving ? '' : undefined} data-over={hover ? '' : undefined} {...hands}>
      <Names runtime={runtime} rows={rows} chosen={chosen} hover={hover} route={{ hex: pointed, words: wayWords(route) }} onPick={(hex) => (hex === chosen ? look(hex) : choose(hex))} />
      <div className="sk-near-words">
        <p className="sk-near-count" role="status">{count == null ? '' : count ? numbers(`${count} aircraft in the air within 45 nm`) : 'Nobody else is in the air within 45 nm'}</p>
        {name && <>
          <h2 className="sk-name" style={{ '--size': name.length > 18 ? 68 : name.length > 12 ? 88 : 104 }} aria-live="polite">{name}</h2>
          <p className="sk-near-type">{[type ?? 'It does not say its type', way].filter(Boolean).join(', ')}</p>
          <p className="sk-facts">{nowWords(figures, null).slice(0, 2).map((w) => <span key={w}>{numbers(w)}</span>)}{figures && <span>{numbers(fromHere(figures).split(',')[0])}</span>}</p>
        </>}
        <nav className="sk-choices" aria-label="Nearby">
          {name && <button type="button" className="sk-choice" data-sk-nav="" data-on="" data-testid="nearby-escort" onClick={alongside}><b>Fly alongside</b><Key>F</Key></button>}
          {name && <button type="button" className="sk-choice" data-sk-nav="" data-testid="nearby-look" onClick={() => look()}><b>Go and look at it</b><Key>T</Key></button>}
          <button type="button" className="sk-choice" data-sk-nav="" data-on={name ? undefined : ''} data-testid="nearby-close" onClick={() => leave()}><b>Back to the flight</b></button>
        </nav>
        {notice && <p className="sk-near-notice" role="alert">{notice}</p>}
      </div>
      {spots.length > 0 && (
        <nav className="sk-near-spots" aria-label="Discoveries within reach">
          {spots.map((c) => <button key={c.id} type="button" className="sk-word" data-sk-nav="under" data-testid={`nearby-contact-${c.id}`} title={c.description} onClick={() => goTo(c.id)}>{c.name}, {numbers(`${(c.distanceM / 1852).toFixed(1)} nm`)}</button>)}
        </nav>
      )}
      <div className="sk-hints sk-near-hints"><span><Key>{pad ? 'LB RB' : '← →'}</Key> Next aircraft</span>{!pad && <span><Key>Drag</Key> Turn</span>}<span><Key act="back" /> Back</span></div>
      <Line root={root} />
    </div>
  );
}
