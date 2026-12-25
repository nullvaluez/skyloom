'use client';
import { useEffect, useRef, useState } from 'react';
import { MPS_TO_KT } from '@/lib/fly/coords';
import { aircraftName } from '@/lib/fly/finish/screens/aircraft-words';
import { thousands } from '@/lib/fly/finish/screens/hud-layout';
import { useFlyStore } from '@/stores/fly-store';

const AGAIN_MS = 45000; // on a long way the sentence comes back

/** "Republic 3709 is 85 nm away, 6 minutes". rate: metres a second, or null while it is not known. */
export function wayTo(name, distM, rate) {
  const nm = distM / 1852, far = nm < 10 ? nm.toFixed(1) : thousands(nm), left = rate > 15 ? distM / rate / 60 : Infinity;
  return `${name} is ${far} nm away${left < 1 ? ', less than a minute' : left < 1.5 ? ', a minute' : left < 60 ? `, ${Math.round(left)} minutes` : ''}`;
}

/** Flying to another aircraft and beside it: who it is, how far, and what the keys do. A sentence when it begins and when it changes; the bracket round the aircraft says the rest. */
export function Chase({ runtime }) {
  const lock = useFlyStore((s) => s.lockState);
  const hex = useFlyStore((s) => s.lockedHex);
  const cinema = useFlyStore((s) => s.cameraMode === 'cinema');
  const on = lock === 'intercepting' || lock === 'formation';
  const [line, setLine] = useState('');
  const run = useRef(null);
  useEffect(() => {
    if (!on) {
      const last = run.current, t = last && runtime.traffic?.tracks.get(last.hex);
      run.current = null; runtime.prompts?.drop('chase');
      if (last && (!t || t.stale === 2)) runtime.prompts?.push({ id: 'chase', lead: `Lost contact with ${last.name}`, text: '', priority: 4, ttlMs: 5000 });
      return undefined;
    }
    const tick = () => {
      const t = runtime.targeting?.target;
      if (!t) return;
      const now = performance.now(), name = aircraftName(t.meta, t.hex), beside = lock === 'formation', r = (run.current ??= { d: t.distM, at: now, since: now, rate: null, said: -Infinity, how: '' });
      r.hex = t.hex; r.name = name;
      if (now - r.at >= 500) { const raw = ((r.d - t.distM) * 1000) / (now - r.at); r.rate = r.rate == null ? raw : r.rate + (raw - r.rate) * 0.35; r.d = t.distM; r.at = now; }
      setLine(`${name} · ${(t.distM / 1852).toFixed(1)} nm · ${r.rate == null ? 'closing in' : `${Math.abs(Math.round(r.rate * MPS_TO_KT))} kt ${r.rate < 0 ? 'opening' : 'closing'}`}`);
      const slow = !beside && now - r.since > 25000 && r.rate < 5; // it runs away from a slow aircraft
      const how = beside ? `beside ${cinema}` : slow ? 'slow' : 'way';
      if (how === r.how && (beside || now - r.said < AGAIN_MS || t.distM < 3 * 1852)) return;
      if (!beside && r.rate == null) return; // half a second later it can say how long
      r.how = how; r.said = now;
      if (beside) runtime.prompts?.push({ id: 'chase', lead: `Beside ${name}`, key: 'C', pad: 'B', text: cinema ? 'Back behind my aircraft' : 'Film the two of us', priority: 4, ttlMs: 7000 });
      else runtime.prompts?.push({ id: 'chase', lead: slow ? `${name} is too fast for this aircraft` : wayTo(name, t.distM, r.rate), key: 'F', text: 'Let it go', priority: 4, ttlMs: 8000 });
    };
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [on, lock, hex, cinema, runtime]);
  // For a screen reader and for scripts.
  return <div className="sr-only" role="status" data-testid="hud-chase-chip" data-active={on ? '1' : '0'} aria-hidden={!on} style={{ opacity: on ? 1 : 0 }}>{on ? `${lock === 'formation' ? 'FORMATION' : 'INTERCEPT'}${cinema ? ' CINEMA' : ''} ${line}` : ''}</div>;
}
