'use client';
/* eslint-disable react-hooks/immutability -- runtime is the imperative simulation handle, not React state. */
import { useEffect, useRef, useState } from 'react';
import { useInputDevice, useScreen } from '@/lib/fly/finish/screens/focus-stack';
import { DIALS, START, applyPhoto, frameOf, keepPhoto, leavePhoto, shoot, turn } from '@/lib/fly/finish/screens/photo';
import { useFlyStore } from '@/stores/fly-store';
import { Key } from './Key';
import { Line } from './Line';
import { numbers } from './Numbers';
import './ui.css';
import './photo.css';

const REST_MS = 3500; // without a hand on it the row leaves the picture
const SLIDE = { w: [0, 1], s: [0, -1], a: [-1, 0], d: [1, 0] };

/** One dial: its name over its value. Up and down turn it, so do the wheel over it and a click. */
function Dial({ dial, value, onTurn, onShoot }) {
  const el = useRef(null);
  useEffect(() => {
    const at = el.current;
    const go = (e) => { e.preventDefault(); onTurn(dial.id, e.detail); };
    const wheel = (e) => { e.preventDefault(); e.stopPropagation(); if (Math.abs(e.deltaY) > 1) onTurn(dial.id, e.deltaY < 0 ? 1 : -1); };
    at.addEventListener('sk-turn', go);
    at.addEventListener('wheel', wheel, { passive: false });
    return () => { at.removeEventListener('sk-turn', go); at.removeEventListener('wheel', wheel); };
  });
  return (
    <div ref={el} className="sk-dial" role="slider" tabIndex={0} data-sk-nav="under" data-testid={`photo-${dial.id}`} aria-label={dial.name}
      aria-valuenow={dial.steps.indexOf(value)} aria-valuetext={dial.text(value)} onClick={(e) => (e.detail ? onTurn(dial.id, 1) : onShoot())}>
      <span>{dial.name}</span><b>{numbers(dial.text(value))}</b>
    </div>
  );
}

/** Photo mode: the world holds still, the picture is the screen, a camera's dials stand at its foot. */
export function Photo({ runtime }) {
  const root = useRef(null);
  const [set, setSet] = useState(START);
  const [seen, setSeen] = useState(true);
  const [hidden, setHidden] = useState(false);
  const [state, setState] = useState({ busy: false }); // { busy, print: { url, note, size }, error }
  const pad = useInputDevice() === 'pad';
  const [size, setSize] = useState(() => [window.innerWidth, window.innerHeight]);
  const now = useRef(set);
  useEffect(() => { now.current = set; }, [set]);

  // The hour of a picture is the picture's: the flight gets its own back.
  useEffect(() => {
    const store = useFlyStore.getState(), before = store.conditionsHour, held = new Set();
    let raf = 0, last = 0, rest = 0;
    const tick = (t) => {
      raf = requestAnimationFrame(tick);
      const rig = runtime.photoRig, dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      for (const k of held) rig?.slide(SLIDE[k][0] * dt * 0.7, SLIDE[k][1] * dt * 0.7);
      applyPhoto(now.current, rig);
    };
    raf = requestAnimationFrame(tick);
    const wake = () => { setSeen(true); clearTimeout(rest); rest = setTimeout(() => setSeen(false), REST_MS); };
    const key = (e) => { wake(); const k = e.key.toLowerCase(); if (!SLIDE[k]) return; if (e.type === 'keydown') held.add(k); else held.delete(k); };
    const fit = () => setSize([window.innerWidth, window.innerHeight]);
    wake();
    const on = [['keydown', key], ['keyup', key], ['pointermove', wake], ['pointerdown', wake], ['wheel', wake], ['resize', fit]];
    for (const [n, f] of on) window.addEventListener(n, f, { capture: true, passive: true });
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(rest);
      for (const [n, f] of on) window.removeEventListener(n, f, { capture: true });
      leavePhoto(runtime.photoRig);
      useFlyStore.getState().setConditionsHour(before);
    };
  }, [runtime]);
  useEffect(() => { if (set.hour != null) useFlyStore.getState().setConditionsHour(set.hour / 4); }, [set.hour]);
  useEffect(() => { const { print } = state; if (!print) return undefined; const id = setTimeout(() => setState({ busy: false }), 6000); return () => { clearTimeout(id); URL.revokeObjectURL(print.url); }; }, [state]);

  const leave = () => useFlyStore.getState().setCameraMode('chase');
  const onTurn = (id, dir) => setSet((s) => turn(s, id, dir));
  const take = async () => {
    if (state.busy || !runtime.photoRig) return;
    setState({ busy: true });
    try {
      const photo = await shoot(set, runtime.photoRig, ...size), note = await keepPhoto(photo);
      setState(note ? { busy: false, print: { url: URL.createObjectURL(photo.blob), note, size: `${photo.width} × ${photo.height}` } } : { busy: false });
    } catch (e) { setState({ busy: false, error: e?.message === 'superseded' ? '' : 'This picture did not come out. Try once more.' }); }
  };
  useScreen({
    id: 'photo', ref: root, first: '.sk-dial', onBack: () => (hidden ? setHidden(false) : leave()), onStart: leave, onSecondary: () => setHidden((h) => !h),
    onStick: (x, y, zoom) => { if (Math.hypot(x, y) > 0.14 || Math.abs(zoom) > 0.05) { setSeen(true); runtime.photoRig?.orbit(x * 0.03, -y * 0.02, zoom * 0.02); } },
    onKey: (key) => {
      if (key === 'enter') { take(); return true; }
      if (key === 'p') { leave(); return true; }
      if (key === 'h') { setHidden((h) => !h); return true; }
      if (key === 'r') { setSet(START); runtime.photoRig?.snap(); return true; }
      return false;
    },
  });
  const frame = frameOf(set, ...size);
  const cut = set.frame !== 'Screen';
  return (
    <div ref={root} data-sk="" data-sk-screen="" className="sk-photo" data-testid="photo-bar" data-seen={seen && !hidden ? '' : undefined} role="dialog" aria-label="Photo" tabIndex={-1}>
      {cut && <div className="sk-photo-frame" aria-hidden="true" style={{ width: frame.width, height: frame.height }}><i /><i /></div>}
      {state.busy && <div className="sk-photo-blink" aria-hidden="true" />}
      <div className="sk-photo-foot">
        <div className="sk-dials">{DIALS.map((d) => <Dial key={d.id} dial={d} value={set[d.id]} onTurn={onTurn} onShoot={take} />)}</div>
        <div className="sk-hints">
          <button type="button" data-testid="photo-shutter" disabled={state.busy} onClick={take}><Key act="accept" /> {state.busy ? 'Developing' : 'Take the picture'}</button>
          <span><Key>{pad ? 'X' : 'H'}</Key> Hide</span>
          <button type="button" data-testid="photo-exit" onClick={leave}><Key act="back" /> Back</button>
        </div>
      </div>
      {state.error && <p className="sk-photo-note" role="alert">{state.error}</p>}
      {state.print && (
        // eslint-disable-next-line @next/next/no-img-element -- the player's own picture, from memory
        <figure className="sk-print"><img src={state.print.url} alt="The picture you took" /><figcaption role="status">{state.print.note} <span className="sk-run">{state.print.size}</span></figcaption></figure>
      )}
      <Line root={root} />
    </div>
  );
}
