'use client';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { setDevice, useInputDevice } from '@/lib/fly/finish/screens/focus-stack';
import { reservedKeyEvent } from '@/lib/fly/keyboard-target';
import { FilmCards } from './FilmCards';
import './film.css';

const REST = 2600; // ms without a hand before the words leave the film alone
const PACE = { 1: 0.25, 2: 0.5, 3: 1 };
const PACE_NAMES = { 0.25: 'Quarter speed', 0.5: 'Half speed', 1: 'Full speed' };
const STICK = ['w', 'a', 's', 'd', 'q', 'e'];
/** What the buttons of a standard controller do here, in their order, and the name each carries. */
const PAD = [[' ', 'A'], ['escape', 'B'], ['c', 'X'], ['v', 'Y'], ['arrowleft', 'LB'], ['arrowright', 'RB'], [], ['t', 'RT'], ['escape', 'View'], [], [], [], ['p', 'Up'], ['f', 'Down'], ['1', 'Left'], ['3', 'Right']];

/** Everything a replay shows over its picture: the dark at the start, one line, and the keys while a hand moves. */
export function FilmBar({ replay }) {
  const state = useSyncExternalStore(replay.subscribe, () => (replay.quiet ? 'off' : replay.state), () => 'off'); // quiet: SPOTTERS makes a print of it
  const clip = useSyncExternalStore(replay.subscribe, () => replay.clip.state, () => 'off');
  return (
    <>
      <FilmCards replay={replay} />
      <div className="film-dark" data-on={state === 'loading' ? '' : undefined} aria-hidden="true" />
      {state !== 'off' && state !== 'loading' && <Controls replay={replay} state={state} clip={clip} />}
    </>
  );
}

function Controls({ replay, state, clip }) {
  const root = useRef(null);
  const line = useRef(null);
  const name = useRef(null);
  const ago = useRef(null);
  const touched = useRef(0);
  const [, redraw] = useState(0);
  const pad = useInputDevice() === 'pad';
  const ended = replay.ended;
  const saving = replay.clip.busy;
  const toggle = () => (state === 'playing' ? replay.pause() : replay.play());
  const act = useRef(null);
  useEffect(() => {
    act.current = saving ? { escape: () => replay.clip.stop(), f: () => replay.clip.stop() } : {
      ' ': toggle, k: toggle,
      arrowleft: () => replay.seek(replay.t - 2), arrowright: () => replay.seek(replay.t + 2),
      v: () => replay.nextShot(), c: () => replay.setShot(null),
      r: () => replay.close(), escape: () => replay.close(), enter: () => replay.close(),
      p: () => replay.clip.photo(), f: () => replay.clip.start(), t: () => replay.toggleReel(),
      ...Object.fromEntries(Object.entries(PACE).map(([key, rate]) => [key, () => replay.setRate(rate)])),
    };
  });

  useEffect(() => {
    const wake = () => { touched.current = performance.now(); };
    const onKey = (e) => {
      if (reservedKeyEvent(e) || /^f\d+$/i.test(e.key)) return;
      const key = e.key.toLowerCase();
      // The film is over: a hand on the stick flies on, and the key goes on to the aircraft.
      if (replay.ended && !replay.clip.busy && STICK.includes(key)) return void replay.close();
      if (e.target.closest?.('.film-keys') && (key === 'enter' || key === ' ')) return; // a focused button does its own work
      if (key === 'tab') return wake();
      e.preventDefault();
      e.stopImmediatePropagation();
      setDevice('keys');
      wake();
      if (!e.repeat || key.startsWith('arrow')) act.current[key]?.();
    };
    const held = {};
    const readPad = () => {
      const p = navigator.getGamepads?.().find((g) => g?.connected && g.mapping === 'standard');
      if (!p) return;
      const press = (i, fn) => {
        const down = !!p.buttons[i]?.pressed;
        if (down && held[i] === false) {
          setDevice('pad');
          wake();
          fn();
        }
        held[i] = down;
      };
      PAD.forEach(([key], i) => key && press(i, () => act.current[key]?.()));
      if (replay.ended && !replay.clip.busy && Math.hypot(p.axes[0], p.axes[1]) > 0.4) replay.close();
    };
    wake();
    window.addEventListener('keydown', onKey, true);
    let raf = 0;
    const tick = (now) => {
      raf = requestAnimationFrame(tick);
      readPad();
      const { shots, t, t1 } = replay;
      [...(line.current?.children ?? [])].forEach((dash, i) => {
        const from = shots[i]?.from ?? 0;
        const to = shots[i + 1]?.from ?? t1;
        dash.firstChild.style.transform = `scaleX(${Math.min(1, Math.max(0, (t - from) / Math.max(0.01, to - from))).toFixed(3)})`;
      });
      const say = (el, text) => { if (el && el.textContent !== text) el.textContent = text; };
      const { clip: film } = replay;
      say(name.current, film.word || (film.busy ? 'Saving the film' : null) || (replay.ended ? (replay.reel ? 'Yours to keep, or fly on' : 'Take the stick to fly on') : replay.words?.place ?? (shots.findLast((s) => s.from <= t) ?? shots[0])?.name) || '');
      say(ago.current, film.word ? '' : film.busy ? `${Math.max(0, Math.ceil(t1 - t))} s left` : replay.ended || replay.reel ? '' : `${Math.round(t1 - t)} s ago`);
      root.current?.toggleAttribute('data-still', replay.state === 'playing' && !film.busy && now - touched.current > REST);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      cancelAnimationFrame(raf);
    };
  }, [replay]);

  const { shots, t0, t1, rate } = replay;
  const seek = (e) => {
    const box = line.current.getBoundingClientRect();
    replay.seek(t0 + (t1 - t0) * Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)));
  };
  const drag = {
    onPointerDown: (e) => {
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      replay.pause();
      seek(e);
    },
    onPointerMove: (e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) seek(e); },
    onPointerUp: () => { if (!replay.ended) replay.play(); },
  };
  const keys = saving ? [['Esc', 'Stop and keep', () => replay.clip.stop(), 'B']] : [
    ['Space', ended ? 'Again' : state === 'playing' ? 'Pause' : 'Play', toggle, 'A'],
    !replay.reel && ['V', 'Next camera', () => replay.nextShot(), 'Y'],
    replay.own && ['C', 'Director', () => replay.setShot(null), 'X'],
    ['1', rate === 1 ? 'Slow' : PACE_NAMES[rate], () => { replay.setRate(rate === 1 ? 0.5 : rate === 0.5 ? 0.25 : 1); redraw((n) => n + 1); }, 'Left'],
    ['P', 'Photo', () => replay.clip.photo(), 'Up'],
    ['T', replay.reel ? 'Whole flight' : 'Short film', () => replay.toggleReel(), 'RT'],
    ['F', 'Save film', () => replay.clip.start(), 'Down'],
    ['R', 'Fly on', () => replay.close(), 'B'],
  ].filter(Boolean);
  const now = shots.findLast((s) => s.from <= replay.t) ?? shots[0];
  return (
    <div ref={root} className="film" data-testid="film" data-clip={clip} tabIndex={-1} onPointerMove={() => { touched.current = performance.now(); }} onPointerDown={saving ? undefined : toggle}>
      {saving && <><i className="film-gate" /><i className="film-gate" /></>}
      <div className="film-foot" onPointerDown={(e) => e.stopPropagation()}>
        <div className="film-words">
          <div className="film-shot">
            {saving && <i className="film-lamp" aria-hidden="true" />}
            <b ref={name} aria-live="polite" />
            <span ref={ago} className="film-ago" />
          </div>
          <div className="film-keys">
            {keys.map(([key, word, run, button]) => <button key={key} type="button" onClick={run}><kbd>{pad ? button : key}</kbd>{word}</button>)}
          </div>
        </div>
        <div
          ref={line} className="film-line" role="slider" tabIndex={0} aria-label="Replay position"
          aria-valuemin={0} aria-valuemax={Math.round(t1 - t0)} aria-valuenow={Math.round(replay.t - t0)} aria-valuetext={`${Math.round(t1 - replay.t)} seconds ago, ${now?.name}`}
          {...(saving ? null : drag)}
        >
          {shots.map((s, i) => <span key={s.from} style={{ flexGrow: Math.max(0.1, (shots[i + 1]?.from ?? t1) - s.from) }}><i /></span>)}
        </div>
      </div>
    </div>
  );
}
