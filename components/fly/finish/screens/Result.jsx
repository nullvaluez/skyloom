'use client';
/* eslint-disable react-hooks/immutability -- runtime is the imperative simulation handle, not React state. */
import { useEffect, useRef, useState } from 'react';
import { runClock, splitWords } from '@/lib/fly/finish/screens/hud-run';
import { useInputDevice } from '@/lib/fly/finish/screens/focus-stack';
import { useWordInk } from '@/lib/fly/finish/screens/word-ink';
import { coursePath } from '@/lib/fly/finish/screens/medal';
import { thousands } from '@/lib/fly/finish/screens/hud-layout';
import { Key } from './Key';
import { Medal } from './Medal';
import './ui.css';
import './result.css';

const MEDAL = { ace: 'Ace', gold: 'Gold', silver: 'Silver', bronze: 'Bronze' };
const W = 760;
const H = 92;

/** The run as one line: speed along the way, a tick a gate, the best run behind it. */
function Trace({ trace, best, gates }) {
  const all = [...(trace ?? []), ...(best ?? [])];
  const top = Math.max(1, ...all);
  const low = Math.min(top - 1, ...all);
  const path = (t) => t.map((v, i) => `${i ? 'L' : 'M'}${((i / (t.length - 1)) * W).toFixed(1)} ${(H - 6 - ((v - low) / (top - low)) * (H - 14)).toFixed(1)}`).join('');
  return (
    <svg className="sk-result-trace" viewBox={`0 0 ${W} ${H + 26}`} aria-hidden="true">
      {best?.length > 1 && <path d={path(best)} data-best="" />}
      {trace?.length > 1 && <path d={path(trace)} pathLength="1" />}
      <line x1="0" x2={W} y1={H + 8} y2={H + 8} />
      {gates.map((g) => <line key={g.at} x1={g.at * W} x2={g.at * W} y1={H + 8} y2={H + 8 + (g.missed ? 7 : 16)} data-missed={g.missed ? '' : undefined} />)}
    </svg>
  );
}

/** What the figures say against one's own best, in one line. */
function words(r) {
  const out = [];
  if (r.timeMs != null && r.bestMs != null) out.push(r.isBest ? `${splitWords(r.timeMs - r.bestMs).slice(1)} faster than your best` : `${splitWords(r.timeMs - r.bestMs)} on your best, ${runClock(r.bestMs, true)}`);
  else if (r.score != null && r.bestScore != null) out.push(r.isBest ? 'Your best' : `Your best is ${thousands(r.bestScore)}`);
  else if (r.timeMs != null) out.push('Your first time here');
  if (r.toGo && r.timeMs != null) out.push(r.timeMs > r.toGo.ms ? `${MEDAL[r.toGo.medal]} is ${((r.timeMs - r.toGo.ms) / 1000).toFixed(2)} away` : `${MEDAL[r.toGo.medal]} asks for ${r.gates.length - r.toGo.most} rings`);
  else if (r.toGo && r.score != null && r.toGo.score > r.score) out.push(`${MEDAL[r.toGo.medal]} is ${r.toGo.score - r.score} points away`);
  if (r.note) out.push(r.note);
  return out;
}

/**
 * The end of a run, over the closing shot. The aircraft flies on by itself; taking the stick leaves this screen, so it
 * holds no focus: GAME reads Enter and Backspace, and the choices can be clicked. Opened by runtime.showResult(result).
 */
export function Result({ runtime }) {
  const root = useRef(null);
  const [r, show] = useState(null);
  const pad = useInputDevice() === 'pad';
  useWordInk(root, !!r);
  useEffect(() => {
    let since = 0;
    let now = null;
    let leaves = 0;
    // null: a cut. It goes with the picture it stood over.
    runtime.showResult = (result) => {
      since = performance.now();
      clearTimeout(leaves);
      leaves = 0;
      root.current?.removeAttribute('data-out');
      show((now = result));
    };
    // It leaves with the run: the player took the stick, or left.
    const id = setInterval(() => {
      const age = performance.now() - since;
      if (runtime.run?.state === 'running') coursePath(runtime.run.courseId); // what its medal will show, unpacked long before the finish
      if (leaves || !root.current || age < 400 || runtime.run?.state === 'finished' || !(now?.courseId || age > 9000)) return;
      root.current.dataset.out = performance.now();
      leaves = setTimeout(() => runtime.showResult?.(null), 260);
    }, 100);
    return () => { clearInterval(id); clearTimeout(leaves); delete runtime.showResult; };
  }, [runtime]);
  if (!r) return null;
  const { run } = runtime;
  const main = r.timeMs != null ? runClock(r.timeMs, true) : r.score != null ? thousands(r.score) : null;
  const go = (then) => () => { show(null); then(); };
  const gift = r.reward?.worn === false; // one thing at a time: first what was won
  return (
    <section ref={root} key={`${r.courseId}/${r.timeMs}/${r.score}`} data-sk="" data-testid="run-result" data-medal={r.medal ?? 'none'} className="sk-result" aria-label="Result" aria-live="polite">
      <div className="sk-result-head">
        {r.medal && <Medal runtime={runtime} medal={r.medal} run={{ courseId: r.courseId, name: r.name, gates: r.gates ?? [], time: main, line: r.line }} fly after={0.85} className="sk-result-coin" onBlow={() => root.current?.setAttribute('data-blow', '')} />}
        <div>
          <h2 className="sk-name" style={{ '--size': 60 }}>{r.name}</h2>
          {main && <p className="sk-result-time sk-run">{main}</p>}
          <p className="sk-result-medal">{r.medal ? MEDAL[r.medal] : null}</p>
        </div>
      </div>
      {r.facts?.length > 0 && <dl className="sk-result-facts">{r.facts.map((f) => <div key={f.label}><dt>{f.label}</dt><dd><span className="sk-run">{f.value}</span>{f.unit ? ` ${f.unit}` : ''}</dd></div>)}</dl>}
      <p className="sk-facts">{words(r).map((w) => <span key={w}>{w}</span>)}</p>
      {!r.first && (r.trace || r.gates?.length > 0) && <Trace trace={r.trace} best={r.bestTrace} gates={r.gates ?? []} />}
      <div className="sk-hints sk-result-go">
        {gift && <button type="button" onClick={() => run?.wear()}><Key>{pad ? 'A' : 'Enter'}</Key> {r.reward.aircraft ? `Paint the ${r.reward.aircraft}` : `Wear ${r.reward.name}`}<small>{r.reward.aircraft ? `${r.reward.name}, your new paint` : 'Your new paint'}</small></button>}
        {r.next && !gift && <button type="button" onClick={go(() => run?.start(r.next.id))}><Key>{pad ? 'A' : 'Enter'}</Key> {r.next.name}{r.next.why ? <small>{r.next.why}</small> : null}</button>}
        <button type="button" onClick={go(() => run?.restart())}><Key>{r.next || gift ? (pad ? 'X' : 'Backspace') : pad ? 'A' : 'Enter'}</Key> Again</button>
        {r.canReplay && <button type="button" onClick={go(() => runtime.replay?.open())}><Key>{pad ? 'View' : 'R'}</Key> Replay</button>}
        {r.courseId !== 'carrier' && <button type="button" onClick={go(() => run?.leave())}>{r.kind === 'landing' ? 'Power to fly on' : 'Steer to fly on'}</button>}
      </div>
    </section>
  );
}
