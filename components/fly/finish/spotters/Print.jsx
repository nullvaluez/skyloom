'use client';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useScreen } from '@/lib/fly/finish/screens/focus-stack';
import { minuteOf } from '@/lib/fly/finish/spotters/paper';
import { Key } from '../screens/Key';
import './print.css';

/** What he hands over: a white sheet that comes in from the side, the picture coming up on it, and away again. The world waits behind it. */
export function Print({ room }) {
  const phase = useSyncExternalStore(room.subscribe, () => room.phase, () => 'off'), behind = useSyncExternalStore(room.subscribe, () => room.behind, () => null);
  const [shown, setShown] = useState(false); // still on the screen while it is put away
  if (phase !== 'off' && !shown) setShown(true);
  if (!shown) return null;
  return <Sheet room={room} phase={phase} behind={behind} onGone={() => setShown(false)} />;
}

function Sheet({ room, phase, behind, onGone }) {
  const root = useRef(null), back = useRef(null), [kept, setKept] = useState(false), leaving = phase === 'off';
  const away = useCallback(() => { if (room.phase !== 'off') room.close(); return true; }, [room]);
  const keep = useCallback(() => {
    if (!room.url) return;
    const a = document.createElement('a');
    a.href = room.url; a.download = `${room.pass.stand.name} ${minuteOf(room.pass.at).replace(':', '.')}.jpg`; a.click();
    setKept(true);
  }, [room]);
  useScreen({ id: 'print', ref: root, open: !leaving, onBack: away, onKey: (key) => { if (key === 'enter' || key === ' ') return away(); if (key === 'k') { keep(); return true; } return false; } });
  useEffect(() => { if (behind && back.current) { const c = back.current; c.width = behind.width; c.height = behind.height; c.getContext('2d').drawImage(behind, 0, 0); } }, [behind]);
  useEffect(() => { if (leaving) { const id = setTimeout(onGone, 460); return () => clearTimeout(id); } return undefined; }, [leaving, onGone]);
  return (
    <div ref={root} data-sk="" className={`sp-print${behind ? ' has-behind' : ''}${leaving ? ' is-leaving' : ''}`} role="dialog" aria-label={room.pass ? `Print from ${room.pass.stand.name}: ${room.pass.word}. ${room.pass.why}` : 'Print'}>
      <canvas ref={back} className="sp-print-behind" aria-hidden="true" />
      <div className="sp-print-dark" />
      {behind && (
        <figure className="sp-print-sheet">
          <div className="sp-print-bath" />
          {room.url && phase !== 'making' && <img src={room.url} alt={`${room.pass.stand.name}. ${room.pass.word}. ${room.pass.why}`} className="sp-print-picture" />}
        </figure>
      )}
      <div className="sk-hints sp-print-hints">{room.url && !leaving && <><span><Key act="accept" /> Fly on</span><span><kbd>K</kbd> {kept ? 'Saved' : 'Save as a file'}</span></>}</div>
    </div>
  );
}
