'use client';
/* eslint-disable react-hooks/immutability -- runtime is the imperative simulation handle, not React state. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { GuestSaveControls } from '@/components/fly/hud/GuestSaveControls';
import { useFlyStore } from '@/stores/fly-store';
import { sleighDay } from '@/lib/fly/finish/aircraft/sleigh-flight';
import { useInputDevice, useScreen } from '@/lib/fly/finish/screens/focus-stack';
import { rowNote, rowState, settingsSections, stepRow, useSettingsChanges } from '@/lib/fly/finish/screens/settings-model';
import { Key } from './Key';
import { numbers } from './Numbers';
import './ui.css';
import './settings.css';

/** What it does, its keys, its buttons on a controller. The page shows those of the device in the hand. */
const CONTROLS = [
  ['Steer', ['Mouse', 'W A S D'], ['Left stick']], ['Roll', ['Q', 'E'], ['LB', 'RB']], ['Slow, cruise, fast', ['1', '2', '3']],
  ['Full power', ['Shift'], ['RT']], ['Brake', ['Space'], ['LT']], ['Level the wings', ['X'], ['L3']],
  ['Look around', ['Right mouse'], ['Right stick']], ['Cockpit or outside', ['4']], ['See through the aircraft', ['5']], ['Read the panel', ['Z'], ['R3']],
  ['Wheels', ['G']], ['Parking brake', ['B']],
  ['The other cameras', ['V'], ['Y']], ['A film crew', ['C'], ['B']], ['Watch it again', ['R'], ['View']], ['Show smoke', ['O']],
  ['Fly alongside', ['F']], ['Read about an aircraft', ['T'], ['Right']], ['Aircraft nearby', ['N'], ['Down']],
  ['Map', ['M'], ['Up']], ['Photo', ['P'], ['Left']], ['Journal', ['L']], ['More or fewer instruments', ['H']], ['Pause', ['Esc'], ['Start']],
  ...(sleighDay() ? [['Jump to Santa', ['J']]] : []), // AIRCRAFT
];

function Row({ row, title, pick, changed }) {
  const s = rowState(row);
  const id = (!title && row.alias) || row.testid || `settings-${row.id}`;
  const scale = useRef(null);
  const step = (dir) => { stepRow(row, dir); changed(); };
  const head = useRef(null);
  useEffect(() => {
    const el = head.current;
    const change = (e) => { e.preventDefault(); step(e.detail); };
    el.addEventListener('sk-change', change);
    return () => el.removeEventListener('sk-change', change);
  });
  const drag = (e) => {
    if (row.kind !== 'range' || (e.type === 'pointermove' && !(e.buttons & 1))) return;
    if (e.type === 'pointerdown') { e.currentTarget.setPointerCapture(e.pointerId); head.current.focus({ preventScroll: true }); }
    const r = scale.current.getBoundingClientRect();
    const t = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    row.set(Math.round((row.min + t * (row.max - row.min)) / row.step) * row.step);
    changed();
  };
  const click = () => {
    if (row.kind === 'toggle') row.set(!s.value);
    else if (row.kind === 'choice') row.set(row.options[(s.index + 1) % row.options.length][0]);
    changed();
  };
  const slider = row.kind !== 'toggle';
  return (
    <div className="sk-row" data-kind={row.kind}>
      <div ref={head} className="sk-row-head" tabIndex={0} data-sk-nav={title ? 'point' : 'hold'} data-testid={id} aria-label={row.label}
        role={slider ? 'slider' : 'switch'} aria-checked={slider ? undefined : s.value} aria-valuenow={slider ? Math.round(s.at * 100) : undefined} aria-valuetext={slider ? s.text : undefined}
        onFocus={() => pick(row)} onClick={click}>
        <b>{row.label}</b><span>{numbers(s.text)}</span>
      </div>
      <div ref={scale} className="sk-scale" onPointerDown={drag} onPointerMove={drag}>
        <i style={{ transform: `scaleX(${s.at.toFixed(4)})` }} />
        {row.kind === 'choice' && row.options.map(([v, label]) => (
          <button key={v} type="button" tabIndex={-1} aria-label={`${row.label}: ${label}`} aria-pressed={v === s.value} data-testid={`${id}-${v}`}
            onClick={() => { row.set(v); changed(); head.current.focus({ preventScroll: true }); }} />
        ))}
      </div>
    </div>
  );
}

/** Settings. In the pause it opens beside the choices; on the title it takes their place. The picture behind it is the preview. */
export function Settings({ runtime, title = false, onClose, extra }) {
  const ref = useRef(null);
  const [at, setAt] = useState(0);
  const [row, setRow] = useState(null);
  const changed = useSettingsChanges();
  const pad = useInputDevice() === 'pad';
  const sections = settingsSections();
  const names = useMemo(() => [...settingsSections().map((s) => s.name), 'Controls', 'Saves'], []);
  const name = names[at];
  const section = sections.find((s) => s.name === name);
  const go = (dir) => {
    setAt((i) => (i + dir + names.length) % names.length);
    setRow(null);
    requestAnimationFrame(() => ref.current?.querySelector('[role="tab"][aria-selected="true"]')?.focus({ preventScroll: true })); // the row that had the focus is gone
  };
  useScreen({ id: 'settings', ref, first: '[role="tab"][aria-selected="true"]', onBack: onClose, onSection: go });
  // The instruments show beside their own settings.
  useEffect(() => {
    if (title || !runtime) return undefined;
    runtime.hudPreview = name === 'Instruments';
    return () => { runtime.hudPreview = false; };
  }, [runtime, title, name]);
  useEffect(() => {
    if (!runtime?.stage) return undefined;
    runtime.stage.panel = true; // the aircraft makes room
    return () => { runtime.stage.panel = false; };
  }, [runtime]);
  const credits = () => useFlyStore.getState().openCredits();
  return (
    <section ref={ref} className="sk-settings" data-title={title ? '' : undefined} data-testid="settings-sheet" data-overlay="settings" aria-label="Settings">
      {title && <h2 className="sk-name">Settings</h2>}
      <div className="sk-tabs" role="tablist" aria-label="Sections">
        {names.map((n, i) => (
          <button key={n} type="button" role="tab" aria-selected={i === at} className="sk-word" data-sk-nav="under" data-on={i === at ? '' : undefined}
            onFocus={() => { setAt(i); setRow(null); }} onClick={() => setAt(i)}>{n}</button>
        ))}
      </div>
      <div className="sk-panel" role="tabpanel" aria-label={name}>
        {section?.rows.map((r) => <Row key={r.id} row={r} title={title} pick={setRow} changed={changed} />)}
        {name === 'Controls' && (
          <dl className="sk-controls">
            {CONTROLS.map(([what, keys, buttons]) => { const all = pad ? buttons : keys; return all && <div key={what}><dt>{what}</dt><dd>{all.map((k) => <Key key={k}>{k}</Key>)}</dd></div>; })}
          </dl>
        )}
        {name === 'Saves' && (
          <div className="sk-saves">
            <GuestSaveControls />
            <div className="sk-saves-more">{extra}<button type="button" className="sk-plain" onClick={credits}>Credits and licenses</button></div>
          </div>
        )}
      </div>
      <p className="sk-note" aria-live="polite">{section && row ? rowNote(row) : ''}</p>
      <div className="sk-hints">
        <button type="button" className="sk-plain" data-testid="settings-close" onClick={onClose}><span><Key act="back" /> Back</span></button>
      </div>
    </section>
  );
}
