import { clamp } from './calc.js';

/**
 * The hands of whoever is out of the aircraft: keys, mouse and pad. While it listens nobody else hears a key: the flight behind him would answer, too.
 * The mouse belongs to the eyes (pointer lock, asked for by the key that was pressed); where a browser does not give it, dragging does it.
 */
const PASS = /^(f\d+|control|alt|meta|os|contextmenu|audio.*|media.*|browser.*|printscreen|dead|process|unidentified)$/; // keys that are the browser's or the system's
const PAD = { dead: 0.14, look: 2.5, hold: 0.5 }; // rad/s; s B is held
const shape = (v) => { const a = Math.abs(v); return a < PAD.dead ? 0 : Math.sign(v) * ((a - PAD.dead) / (1 - PAD.dead)) ** 1.5; };

export function createHands({ el, pad = () => null, doc = globalThis.document, win = globalThis.window }) {
  const down = new Set(), pressed = [], off = [];
  const hand = { ahead: 0, side: 0, w: 0, s: 0, fast: false, space: false, point: false, dx: 0, dy: 0, wheel: 0, pressed };
  let locked = false, asked = false, given = 0, drag = null, dx = 0, dy = 0, b = 0, wheel = 0;
  const on = (target, type, fn, opts) => { target?.addEventListener?.(type, fn, opts); off.push(() => target?.removeEventListener?.(type, fn, opts)); };
  const eat = (e) => { e.preventDefault?.(); e.stopImmediatePropagation?.(); };
  const say = (key) => pressed.push(key);
  const typing = (t) => t?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t?.tagName ?? '');

  const key = (e) => {
    const k = (e.key ?? '').toLowerCase();
    if (e.ctrlKey || e.metaKey || e.altKey || PASS.test(k) || typing(e.target)) return;
    eat(e);
    down.add(k); // also when it only repeats: the J that opened the door was pressed before anybody listened here
    if (e.repeat) return;
    if (k === 'escape') { if (performance.now() - given > 400) say('escape'); } else say(k === ' ' ? 'space' : k);
  };
  const up = (e) => { down.delete((e.key ?? '').toLowerCase()); };
  const move = (e) => {
    if (!locked && !drag) return;
    if (locked) { dx += e.movementX || 0; dy += e.movementY || 0; } else if (e.pointerId === drag.id) { dx += e.clientX - drag.x; dy += e.clientY - drag.y; drag.far += Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y); drag.x = e.clientX; drag.y = e.clientY; }
    eat(e);
  };
  const press = (e) => {
    if (e.target !== el && !locked) return;
    if (e.button === 0) { hand.point = true; if (!locked) drag = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0 }; }
    if (!locked) hands.lock(); // whoever left the window comes back with a click
    eat(e);
  };
  const lift = (e) => { if (e.button === 0) { if (hand.point && !(drag?.far > 8)) say('mark'); hand.point = false; drag = null; } }; // who has dragged the view has not pointed at anything
  /** The first Escape only frees the pointer, and the browser tells nobody of the key: a pointer that is gone without our asking was that key, unless the window was left. */
  const change = () => {
    const now = !!el && doc?.pointerLockElement === el;
    if (locked && !now && !asked) { given = performance.now(); win?.setTimeout?.(() => { if (listening && doc?.hasFocus?.() !== false && !doc?.hidden) say('escape'); }, 60); }
    locked = now; asked = false;
  };
  let listening = false;
  const hands = {
    hand, idle: Infinity, // s since somebody touched the pad
    get locked() { return locked; },
    /** The motors of the pad, or null. */
    motor: () => pad()?.vibrationActuator ?? null,
    listen() {
      if (listening) return;
      listening = true;
      for (const [type, fn] of [['keydown', key], ['keyup', up], ['pointermove', move], ['pointerdown', press], ['pointerup', lift]]) on(win, type, fn, true);
      on(win, 'mousemove', (e) => { if (e.isTrusted === false) { dx += e.movementX || 0; dy += e.movementY || 0; } }, true); // the hand of a film (tools/jump-film.cjs): it never gets a pointer lock
      on(win, 'wheel', (e) => { wheel += (e.deltaY || 0) * (e.deltaMode ? 30 : 1); e.stopImmediatePropagation?.(); }, { capture: true, passive: true });
      on(win, 'blur', () => { down.clear(); drag = null; hand.point = false; });
      on(doc, 'pointerlockchange', change);
      hands.lock();
    },
    /** Only in the moment of a key or a click does a browser give it. */
    lock() { try { const p = el?.requestPointerLock?.({ unadjustedMovement: true }); p?.catch?.(() => { try { el.requestPointerLock?.()?.catch?.(() => {}); } catch { /* dragging does it */ } }); } catch { /* dragging does it */ } },
    leave() {
      if (!listening) return;
      listening = false;
      for (const f of off.splice(0)) f();
      if (locked) { asked = true; try { doc.exitPointerLock?.(); } catch { /* it was gone */ } }
      locked = false; drag = null; dx = dy = wheel = 0; down.clear(); pressed.length = 0; hand.point = false;
    },
    /** For checks and for buttons on the screen. */
    say, holds: (k) => down.has(k), hold(k, is = true) { if (is) down.add(k); else down.delete(k); },
    /** Once a picture. lens: of the picture, degrees. The answer is the same object every time; whoever has read `pressed` empties it. */
    read(dt, lens, perPixel) {
      const g = pad(), is = (...keys) => keys.some((k) => down.has(k)), share = lens / 50;
      let ahead = +is('w', 'arrowup') - +is('s', 'arrowdown'), side = +is('d', 'arrowright') - +is('a', 'arrowleft');
      hand.fast = is('shift');
      hand.space = is(' ');
      hand.dx = dx * perPixel * share; hand.dy = dy * perPixel * share;
      hand.wheel = wheel; dx = dy = wheel = 0;
      hands.idle += dt;
      if (g) {
        const button = (i) => !!g.buttons[i]?.pressed;
        if (g.axes.some((a) => Math.abs(a) > PAD.dead) || g.buttons.some((q) => q.pressed)) hands.idle = 0;
        ahead = clamp(ahead - shape(g.axes[1] ?? 0) + (g.buttons[7]?.value ?? 0) - (g.buttons[6]?.value ?? 0), -1, 1);
        side = clamp(side + shape(g.axes[0] ?? 0), -1, 1);
        hand.dx += shape(g.axes[2] ?? 0) * PAD.look * dt * share; hand.dy += shape(g.axes[3] ?? 0) * PAD.look * 0.7 * dt * share;
        hand.fast ||= button(10) || button(5);
        hand.space ||= button(0);
        for (const [i, name] of [[0, 'space'], [2, 'e'], [3, 'mark'], [4, 'b'], [12, '+'], [13, '-']]) { if (button(i) && !hands.was[i]) say(name); hands.was[i] = button(i); }
        b = button(1) ? b + dt : 0;
        if (b >= PAD.hold && b - dt < PAD.hold) say('j');
      }
      hand.ahead = ahead; hand.side = side; hand.w = Math.max(0, ahead); hand.s = Math.max(0, -ahead);
      return hand;
    },
    was: [],
  };
  return hands;
}
