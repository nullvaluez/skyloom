import { useEffect, useRef, useSyncExternalStore } from 'react';
import { editableTarget } from '../../keyboard-target.js';

/**
 * One focus system for every screen. The top screen owns the arrow keys, Enter, Escape and the gamepad;
 * focus is the browser's own, and the amber line shows it. Elements take part with `data-sk-nav`.
 * A row whose value changes with left and right listens for the `sk-change` event (detail: -1 or 1), a dial that up and
 * down turn for `sk-turn`.
 */
const stack = [];
const PAD = { a: 0, b: 1, x: 2, lb: 4, rb: 5, lt: 6, rt: 7, start: 9, up: 12, down: 13, left: 14, right: 15 };
const FIRST_MS = 380;
const NEXT_MS = 90;

let device = 'keys'; // the last thing used: 'keys' 'pad' 'mouse'
const deviceSubs = new Set();
export function setDevice(d) {
  if (d === device) return;
  device = d;
  for (const fn of deviceSubs) fn();
}
export const inputDevice = () => device;
/** Which glyphs a prompt shows. */
export const useInputDevice = () => useSyncExternalStore((fn) => { deviceSubs.add(fn); return () => deviceSubs.delete(fn); }, () => device, () => 'keys');

const top = () => stack.at(-1);
const visible = (el) => !el.disabled && !el.closest('[inert]') && el.getClientRects().length > 0;
export const navItems = (root) => [...(root?.querySelectorAll('[data-sk-nav]') ?? [])].filter(visible);

/** The next element in a direction: near along the way asked for, and little to the side. */
export function pickInDirection(from, others, dir) {
  const vertical = dir === 'up' || dir === 'down';
  const sign = dir === 'down' || dir === 'right' ? 1 : -1;
  let best = null;
  let bestScore = Infinity;
  for (const r of others) {
    const along = vertical ? (sign > 0 ? r.top - from.bottom : from.top - r.bottom) : sign > 0 ? r.left - from.right : from.left - r.right;
    if (along < -Math.min(vertical ? from.height : from.width, vertical ? r.height : r.width) * 0.5) continue;
    // Words start at the same left edge, so the side step is measured there and only when they do not overlap.
    const gap = vertical ? Math.max(0, r.left - from.right, from.left - r.right) : Math.max(0, r.top - from.bottom, from.top - r.bottom);
    const lean = vertical ? Math.abs(r.left - from.left) : Math.abs((r.top + r.bottom - from.top - from.bottom) / 2);
    const score = Math.max(0, along) + gap * 3 + lean * 0.35;
    if (score < bestScore) { bestScore = score; best = r; }
  }
  return best;
}

function move(dir) {
  const root = top()?.root();
  if (!root) return;
  const at = document.activeElement;
  const e = new CustomEvent(dir === 'left' || dir === 'right' ? 'sk-change' : 'sk-turn', { detail: dir === 'left' || dir === 'down' ? -1 : 1, bubbles: true, cancelable: true });
  if (root.contains(at) && !at.dispatchEvent(e)) return;
  const items = navItems(root);
  if (!items.length) return;
  if (!root.contains(at) || !items.includes(at)) { items[0].focus({ preventScroll: true }); return; }
  const rects = items.filter((el) => el !== at).map((el) => { const r = el.getBoundingClientRect(); return { el, left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }; });
  const from = at.getBoundingClientRect();
  let next = pickInDirection(from, rects, dir);
  // A list goes round: past the last choice comes the first.
  if (!next && (dir === 'up' || dir === 'down')) next = rects.filter((r) => Math.abs(r.left - from.left) < from.height).sort((a, b) => (dir === 'down' ? a.top - b.top : b.top - a.top))[0];
  next?.el.focus();
}

const ARROWS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
function onKeyDown(e) {
  const s = top();
  if (!s || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
  setDevice('keys');
  const typing = editableTarget(e.target) && e.target.type !== 'checkbox';
  const take = () => { e.preventDefault(); e.stopImmediatePropagation(); };
  if (e.key === 'Escape') {
    if (e.repeat) return take();
    // Only a screen with a way back answers; the title is the root.
    take();
    s.live.current.onBack?.();
    return;
  }
  if (typing && e.key === 'Enter') return; // the field's own business
  if (typing && !(e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.stopPropagation(); return; }
  if (ARROWS[e.key]) { take(); move(ARROWS[e.key]); return; }
  if (e.key === 'Tab') {
    const turn = s.live.current.onTab;
    if (turn) { take(); turn(e.shiftKey ? -1 : 1); } else trap(e, s);
    return;
  }
  if (e.key === 'Enter' || e.key === ' ') {
    if (e.repeat) take();
    // Rows are sliders and switches of our own: Enter works them like a click.
    else if (e.target.matches?.('[role="slider"], [role="switch"]')) { take(); e.target.click(); }
    else if (e.key === 'Enter' && !focused(s)) { const at = marked(s); if (at) { take(); at.click(); } else if (s.live.current.onKey?.('enter', e)) take(); }
    return;
  }
  const took = !e.repeat && s.live.current.onKey?.(e.key.toLowerCase(), e);
  if (took === 'typed') e.stopImmediatePropagation(); // the letter goes on into the field that has the focus now
  else if (took) take();
}

/** What Enter presses: the element that has the focus or, where that was lost, the choice the line still points at. */
const focused = (s) => { const at = document.activeElement; return s.root()?.contains(at) && at !== s.root() && visible(at) ? at : null; };
const marked = (s) => [...(s.root()?.querySelectorAll('.sk-choice[data-on]') ?? [])].find(visible);

function trap(e, s) {
  const root = s.root();
  const items = [...(root?.querySelectorAll('button, a[href], input, select, summary, [tabindex="0"]') ?? [])].filter(visible);
  if (!items.length) return;
  const i = items.indexOf(document.activeElement);
  const next = i < 0 ? 0 : (i + (e.shiftKey ? -1 : 1) + items.length) % items.length;
  e.preventDefault();
  e.stopImmediatePropagation();
  items[next].focus();
}

let raf = 0;
let armed = false; // buttons held when a screen opens do nothing until released
const held = {};
function readPad() {
  try { return Array.from(navigator.getGamepads?.() ?? []).find((p) => p?.connected && p.mapping === 'standard'); } catch { return null; }
}
function poll(now) {
  raf = stack.length ? requestAnimationFrame(poll) : 0;
  const s = top();
  const pad = s && document.hasFocus() ? readPad() : null;
  if (!pad) return;
  const down = (i) => !!pad.buttons[i]?.pressed;
  const { onStick } = s.live.current;
  if (onStick) onStick(pad.axes[0] || 0, pad.axes[1] || 0, (pad.buttons[PAD.rt]?.value ?? 0) - (pad.buttons[PAD.lt]?.value ?? 0));
  const ax = onStick ? 0 : pad.axes[0] || 0; // a screen that turns something with the stick leaves the words to the cross
  const ay = onStick ? 0 : pad.axes[1] || 0;
  const want = {
    up: down(PAD.up) || ay < -0.55, down: down(PAD.down) || ay > 0.55, left: down(PAD.left) || ax < -0.55, right: down(PAD.right) || ax > 0.55,
    a: down(PAD.a), b: down(PAD.b), x: down(PAD.x), lb: down(PAD.lb), rb: down(PAD.rb), start: down(PAD.start),
  };
  if (!armed) { armed = !Object.values(want).some(Boolean); return; }
  for (const [k, on] of Object.entries(want)) {
    if (!on) { held[k] = 0; continue; }
    const dir = k === 'up' || k === 'down' || k === 'left' || k === 'right';
    if (held[k] && (!dir || now < held[k])) continue;
    const first = !held[k];
    held[k] = now + (first ? FIRST_MS : NEXT_MS);
    setDevice('pad');
    const live = s.live.current;
    if (dir) move(k);
    else if (k === 'a') { const at = focused(s) ?? marked(s); if (at) at.click(); else if (!live.onKey?.('enter')) move('down'); }
    else if (k === 'b') live.onBack?.();
    else if (k === 'start') (live.onStart ?? live.onBack)?.();
    else if (k === 'lb') live.onSection?.(-1);
    else if (k === 'rb') live.onSection?.(1);
    else if (k === 'x') live.onSecondary?.();
    if (top() !== s) { armed = false; return; }
  }
}

const onPointer = (e) => { if (e.pointerType !== 'touch') setDevice('mouse'); };
/** A press beside the words (the picture is dragged) leaves the focus where it was: Enter still means what the screen says. */
const onMouse = (e) => { if (top() && !e.target.closest?.('button, a, input, select, textarea, summary, label, [tabindex="0"]')) e.preventDefault(); };
function listen(on) {
  const f = on ? 'addEventListener' : 'removeEventListener';
  window[f]('keydown', onKeyDown, true);
  window[f]('pointermove', onPointer, { passive: true });
  window[f]('mousedown', onMouse, true);
}

/**
 * Push a screen while the component is mounted and `open`. ref: its root. onBack, onKey(key), onSection(dir), onStart,
 * onSecondary, onTab(dir) and onStick(x, y, zoom) may change freely. `first` is a selector for the first focus. onKey gets
 * 'enter' (or the pad's A) only when nothing has the focus.
 */
export function useScreen({ id, ref, open = true, first = '[data-sk-nav]', ...handlers }) {
  const live = useRef(handlers);
  useEffect(() => { live.current = handlers; });
  useEffect(() => {
    if (!open) return undefined;
    const before = document.activeElement;
    const entry = { id, live, root: () => ref.current };
    if (!stack.length) listen(true);
    stack.push(entry);
    armed = false;
    if (!raf) raf = requestAnimationFrame(poll);
    if (!ref.current?.contains(document.activeElement)) (ref.current?.querySelector(first) ?? ref.current)?.focus({ preventScroll: true });
    return () => {
      stack.splice(stack.indexOf(entry), 1);
      if (!stack.length) listen(false);
      if (before?.isConnected && (document.activeElement === document.body || !document.activeElement)) before.focus({ preventScroll: true });
    };
  }, [id, open, first, ref]);
}
export const screenOpen = () => stack.length > 0;

/** The few buttons a pilot may press without a menu. Called once a frame while flying; edges only. */
const flying = {};
export function flightPad(actions) {
  const pad = stack.length ? null : readPad();
  if (!pad) return;
  for (const [name, fn] of Object.entries(actions)) {
    const on = !!pad.buttons[PAD[name]]?.pressed;
    if (on && flying[name] === false) { setDevice('pad'); fn(); }
    flying[name] = on;
  }
}
