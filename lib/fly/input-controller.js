import { SCENIC_FLIGHTS_ON } from './scenic-flags.js';
import { FLIGHT } from './fly-constants';
import { explorerPreferences } from './explorer-preferences.mjs';
import { keyboardTarget, reservedKeyEvent } from './keyboard-target';

import { launchPassOn } from './launch-pass.js';
import { FINISH_FLIGHT_ON } from './finish-line.js';
import { cursorStick, isStick, meansToSteer, readPad, readStick } from './finish/flight/stick.js';

const pulses = { boost: [90, .22], touchdown: [160, .58], near: [100, .4], stamp: [65, .26] };
export function haptic(kind) {
  if (!launchPassOn('AVIATION_MOTION', 'haptics') || typeof navigator === 'undefined' || globalThis.document?.hidden) return;
  try {
    const pulse = pulses[kind];
    if (pulse) {
      const pad = Array.from(navigator.getGamepads?.() ?? []).find(p => p?.connected && p.mapping === 'standard');
      const actuator = pad?.vibrationActuator;
      if (actuator?.playEffect) {
        const [duration, strongMagnitude] = pulse;
        actuator.playEffect('dual-rumble', { duration, strongMagnitude, weakMagnitude: strongMagnitude / 2 }).catch(() => {});
      }
    }
    if (kind === 'confirm' || kind === 'stamp') navigator.vibrate?.(kind === 'stamp' ? 22 : 8);
  } catch { /* Rumble may be denied even when the API is present. */ }
}

const STEER_KEYS = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'];
const ROLL_KEYS = ['q', 'e'];

/**
 * Keyboard + mouse → one normalized command struct per frame.
 *
 * Default scheme is mouse-steer: the cursor's offset from screen center is
 * the direction command (deadzone + expo), so you point where to fly.
 * WASD and arrows take over from the cursor until the next pointer move.
 * Keyboard steering mode leaves the trackpad free and uses a plain drag to look.
 * Hold RMB for free-look (drag deltas orbit the chase camera, snap back on
 * release). 1/2/3 select speed presets; holding Shift boosts.
 *
 * Touch (mobile) scheme: the on-screen TouchControls overlay drives this
 * imperatively — setTouchSteer() feeds a virtual stick, setSpeedPreset()/
 * setBoost() the throttle, setLookActive()/addLook() the free-look orbit,
 * press(key) the one-shot actions (F/C/P) that have no on-screen equivalent.
 * Canvas pointer events from touch are ignored for steering (so a tap on the
 * world only inspects a plane, never lurches the stick); mouse users on the
 * same page keep the desktop scheme (the gate is per-event on pointerType).
 *
 * Pure module: attach(container) binds listeners, read() returns commands.
 */
export class InputController {
  // HUD consumers must see the metered preset even if Shift is still held.
  static powerLabel(flight, ops, cmd) {
    if (ops?.lowSpeed) return Math.round(ops.throttle * 100) + '%';
    if (flight.dynamics?.active) return flight.dynamics.preset.toUpperCase();
    return cmd?.boost ? 'BOOST' : (cmd?.speedPreset ?? 'cruise').toUpperCase();
  }

  constructor() {
    this.keys = new Set();
    this.mouse = { x: 0, y: 0 }; // -1..1 from viewport center
    this.mouseActive = false; // becomes true on first move (avoid startup lurch)
    this.grip = 0; // 0..1, how far a cursor that has come back to steering has hold of the aircraft
    this.freeLook = { active: false, dx: 0, dy: 0 };
    this.speedPreset = 'cruise';
    // Touch (virtual-stick) state — written by TouchControls, read in read()
    this.touch = { x: 0, y: 0, active: false }; // -1..1 stick deflection
    this.touchBoost = false; // hold-boost from the throttle
    // Round 17 (photo mode): wheel accumulator + a flag that turns a plain
    // button-0 drag into the free-look orbit (see setPhotoLook).
    this.photoLook = false;
    this.pilotLook = false;
    this._zoom = 0; // accumulated wheel deltaY, eaten by consumeZoom()
    this._dragLast = null; // {id, x, y} — relative-drag orbit tracker
    this._el = null;
    this._handlers = [];
    this._pressed = new Set(); // edge-triggered keys, eaten by consumePress()
  }

  /** Virtual steering stick (TouchControls). x,y ∈ -1..1; y+ = pull up. */
  setTouchSteer(x, y, roll = false) {
    this.mouseActive = false;
    this.touch.x = x;
    this.touch.y = y;
    this.touch.active = true;
    this.touch.roll = roll;
  }

  /** Release the virtual stick — the plane relaxes to level, like the mouse
   *  returning to center. */
  clearTouchSteer() {
    this.touch.x = 0;
    this.touch.y = 0;
    this.touch.active = false;
  }

  /** Throttle detent from the on-screen rail (mirrors the 1/2/3 keys). */
  setSpeedPreset(preset) {
    this.speedPreset = preset;
    const index = ['slow', 'cruise', 'boost'].indexOf(preset);
    if(index >= 0)this.press(String(index+1));
  }

  /** Hold-boost from a touch button (mirrors holding Shift). */
  setBoost(on) {
    this.touchBoost = on;
  }

  /** Enter/leave touch free-look. Leaving zeroes any pending orbit delta so
   *  the camera snaps home instead of inheriting a stale drag. */
  setLookActive(active) {
    this.freeLook.active = active;
    if (!active) {
      this.freeLook.dx = 0;
      this.freeLook.dy = 0;
    }
  }

  /** End a captured drag before dropping its state (also safe after capture loss). */
  _releaseLook() {
    const id = this._dragLast?.id;
    this._dragLast = null;
    this.setLookActive(false);
    if (id != null && this._el?.hasPointerCapture?.(id)) {
      try { this._el.releasePointerCapture(id); } catch { /* The pointer already ended. */ }
    }
  }

  /** Window changes must release every held input, including in photo mode. */
  reset(speedPreset = this.speedPreset) {
    this.padReady = this.padActive = this.padBoost = this.padSlow = false;
    this.speedPreset = speedPreset;
    this.mousePitchMoved = false;
    this.keys.clear();
    this._pressed.clear();
    this.clearTouchSteer();
    this.touchBoost = false;
    this.touchBrake = false;
    this.runwayPull = null;
    this.mouse.x = this.mouse.y = 0;
    this.mouseActive = false;
    this._zoom = 0;
    this._releaseLook();
  }

  /** Feed an orbit delta (screen fractions) — same units RMB drag produces. */
  addLook(dxFrac, dyFrac) {
    this.freeLook.dx += dxFrac;
    this.freeLook.dy += dyFrac;
  }

  /**
   * Round 17 — photo mode. While on, ANY primary-button drag on the canvas
   * (left mouse OR a finger) feeds the same free-look delta channel RMB
   * already uses, so the photo rig orbits without a modifier and mobile gets
   * an orbit with zero new plumbing. RMB keeps working exactly as today.
   */
  setPhotoLook(on) {
    if (this.photoLook === on) return;
    this.photoLook = on;
    this._dragLast = null;
    this._zoom = 0;
    if (!on) {
      this.freeLook.active = false;
      this.freeLook.dx = 0;
      this.freeLook.dy = 0;
    }
  }

  setPilotLook(on) {
    if (this.pilotLook === on) return;
    this.pilotLook = on;
    this._releaseLook();
  }

  /** One-shot wheel scrub (accumulated deltaY px). Consuming clears it. */
  consumeZoom() {
    const z = this._zoom;
    this._zoom = 0;
    return z;
  }

  /**
   * Round 17 (A5) — inject a synthetic EDGE press from a source that is not a
   * keyboard (the on-screen touch cluster).
   *
   * It writes into the SAME `_pressed` set the keydown listener writes, which
   * is the entire point: FlyScene's `consumePress('f' | 'c' | 'p')` state
   * machines — intercept toggle, cinema toggle, photo toggle, each with its own
   * guards (`!paused`, `autopilot.mode !== 'off'`, the photo/chase swap and its
   * `snap()`) — run UNMODIFIED and cannot drift from the keyboard behaviour,
   * because there is only one implementation of each.
   *
   * Edge, not hold: `keys` is deliberately NOT touched. `_pressed` is drained
   * by exactly one consumePress() call, so a double-tap is two presses and a
   * press nobody consumes is dropped by the next neutralize() — the same
   * lifecycle a real keydown gets.
   */
  press(key) {
    if (key === 'x') this.mouseActive = false;
    this._pressed.add(String(key).toLowerCase());
  }

  /** One-shot key press (edge, not hold). Consuming clears it. */
  consumePress(key) {
    if (this._pressed.has(key)) {
      this._pressed.delete(key);
      return true;
    }
    return false;
  }

  /**
   * Zero the steering (used while paused): mouse-steer re-arms on the next
   * pointer move, so resuming never inherits a stale cursor offset.
   */
  neutralize() {
    this.padReady = this.padActive = this.padBoost = this.padSlow = false;
    this.mousePitchMoved = false;
    this.keys.clear();
    this.touchBrake = false;
    this.runwayPull = null;
    this.mouse.x = 0;
    this.mouse.y = 0;
    this.mouseActive = false;
    // Touch: drop the virtual stick + any held boost/look so an overlay that
    // opened mid-gesture (inspect/atlas/pause) can't leave the plane steering
    // or the camera orbiting on stale deflection. TouchControls re-arms on the
    // next touch.
    this.touch.x = 0;
    this.touch.y = 0;
    this.touch.active = false;
    this.touchBoost = false;
    // Round 17: photo mode neutralizes the STICK, not the interface. It runs
    // this EVERY frame (the plane keeps flying while you compose, so the stick
    // must stay dead), and the orbit drag + the P key ARE the whole photo
    // interface — clearing them here would eat every camera delta and make P
    // un-pressable. Every other neutralize caller is unchanged.
    if (this.photoLook) return;
    this._pressed.clear();
    this._releaseLook();
  }

  setBrake(on) { this.touchBrake = !!on; }

  // The on-screen rotation and flare holds end automatically at liftoff
  // or contact, even if a finger is still down when the HUD changes.
  setRunwayPull(phase) { this.runwayPull = phase; }

  // Only the simulator advances phase. HUDs sampling read() for telemetry
  // must never cancel a hold between two physics frames.
  syncRunwayPhase(phase) {
    const active = phase != null;
    if (active !== !!this.runwayControl) this.mouseActive = false;
    this.runwayControl = active;
    // Power detents during a roll must not select boost at cruise handoff.
    if (active) this.speedPreset = 'cruise';
    if (this.runwayPull !== phase) this.runwayPull = null;
  }

  attach(el) {
    this._el = el;
    const on = (target, type, fn, opts) => {
      target.addEventListener(type, fn, opts);
      this._handlers.push([target, type, fn]);
    };

    if (SCENIC_FLIGHTS_ON) {
      // A controller can already be visible after a prior title-screen interaction.
      try {
        this.padIndex = window.navigator?.getGamepads?.().find(pad => pad?.connected && pad.mapping === 'standard')?.index;
      } catch { this.padIndex = null; }
      on(window, 'gamepadconnected', ({gamepad}) => {
        if (gamepad.mapping !== 'standard' && !(FINISH_FLIGHT_ON && isStick(gamepad))) return;
        this.padIndex = gamepad.index;
        this.padReady = false;
      });
      on(window, 'gamepaddisconnected', ({gamepad}) => {
        if (gamepad.index !== this.padIndex) return;
        this.padIndex = null;
        this.padActive = this.padBoost = this.padSlow = false;
      });
    }
    on(window, 'keydown', (e) => {
      if (reservedKeyEvent(e) || keyboardTarget(e.target)) return;
      const k = e.key.toLowerCase();
      // Prevent arrow/Space scrolling only when the game owns the input.
      if (k.startsWith('arrow') || k === ' ' || (this.pilotLook && (k === 'pageup' || k === 'pagedown'))) e.preventDefault();
      if (e.repeat) {
        if (FINISH_FLIGHT_ON) this.keys.add(k); // still down after a rewind or a menu let go of it
        return;
      }
      if (k === 'x' || STEER_KEYS.includes(k) || ROLL_KEYS.includes(k)) this.mouseActive = false;
      this.keys.add(k);
      this._pressed.add(k);
      if (k === '1') this.speedPreset = 'slow';
      if (k === '2') this.speedPreset = 'cruise';
      if (k === '3') this.speedPreset = 'boost';
    });
    on(window, 'keyup', (e) => {
      const key = e.key.toLowerCase();
      if (this.keys.delete(key) && ROLL_KEYS.includes(key)) {
        this.mouseActive = false;
        this.mousePitchMoved = false;
      }
    });
    on(window, 'blur', () => this.reset());
    on(window, 'focusin', (e) => { if (keyboardTarget(e.target)) this.reset(); });

    // WheelEvent units vary between a mouse, a trackpad and Firefox line mode.
    on(el, 'wheel', (e) => {
      if (e.ctrlKey || e.metaKey) return;
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientHeight : 1;
      this._zoom += e.deltaY * unit;
    }, { passive: true });

    on(el, 'pointermove', (e) => {
      // Round 17 photo drag: a RELATIVE client-position delta, not
      // movementX/Y — touch pointers report movement* as 0 on several
      // engines, and this same path has to serve finger and mouse alike.
      // Sits ABOVE the touch gate on purpose: in photo mode the stick is
      // neutralized every frame, so a canvas drag can only mean "orbit".
      if (this._dragLast && e.pointerId === this._dragLast.id) {
        const rect = el.getBoundingClientRect();
        this.freeLook.dx += (e.clientX - this._dragLast.x) / rect.width;
        this.freeLook.dy += (e.clientY - this._dragLast.y) / rect.height;
        this._dragLast.x = e.clientX;
        this._dragLast.y = e.clientY;
        return;
      }
      // Touch steers via the on-screen stick (setTouchSteer), never the
      // canvas — so tapping/dragging the world only inspects, never lurches
      // the plane. Mouse/pen fall through to the desktop mouse-steer path.
      if (e.pointerType === 'touch') return;
      if (explorerPreferences().steeringInput === 'keyboard') return;
      if (this.runwayControl && !this.freeLook.active && !(e.buttons & 1)) {
        this.mouseActive=false;
        return;
      }
      const r = el.getBoundingClientRect();
      const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
      const ny = ((e.clientY - r.top) / r.height) * 2 - 1;
      if (this.freeLook.active) {
        // Browsers coalesce fast pointermoves and the delivered event's
        // movementX can drop the intermediate deltas — sum the coalesced
        // list (round 7; also captures full precision from high-Hz mice).
        const list = (e.getCoalescedEvents && e.getCoalescedEvents()) || null;
        if (list && list.length > 1) {
          for (const ev of list) {
            this.freeLook.dx += ev.movementX / r.width;
            this.freeLook.dy += ev.movementY / r.height;
          }
        } else {
          this.freeLook.dx += e.movementX / r.width;
          this.freeLook.dy += e.movementY / r.height;
        }
      } else {
        if (FINISH_FLIGHT_ON && !this.mouseActive && !meansToSteer(this, nx, ny, r.width / r.height)) return;
        this.mouse.x = nx;
        if (Math.abs(ny - this.mouse.y) > .008) this.mousePitchMoved = true;
        this.mouse.y = ny;
        this.mouseActive = true;
      }
    });
    on(el, 'pointerdown', (e) => {
      if (this._dragLast) return; // A second pointer cannot take over a drag.
      if ((e.button === 2 && e.pointerType !== 'touch') ||
          (e.button === 0 && e.isPrimary && (this.photoLook || (this.pilotLook && (!this.runwayControl || e.pointerType==='touch')) ||
            (e.pointerType !== 'touch' && explorerPreferences().steeringInput === 'keyboard')))) {
        // Photo and laptop keyboard modes both support primary-button drag.
        // Track client positions for right-button look as well: captured
        // movementX/Y can be zero or browser-dependent on trackpads.
        this.freeLook.active = true;
        this.freeLook.dx = 0;
        this.freeLook.dy = 0;
        this._dragLast = { id: e.pointerId, x: e.clientX, y: e.clientY };
        try {
          el.setPointerCapture(e.pointerId);
        } catch {
          /* capture unsupported — drag still works on-canvas */
        }
      }
    });
    on(window, 'pointerup', (e) => {
      if (this.runwayControl && e.pointerType!=='touch') this.mouseActive = false;
      if (e.pointerId === this._dragLast?.id) this._releaseLook();
    });
    const cancelLook = e => { if (this.runwayControl) this.mouseActive=false; if (e.pointerId === this._dragLast?.id) this._releaseLook(); };
    on(el, 'pointercancel', cancelLook);
    on(el, 'lostpointercapture', cancelLook);
    on(el, 'contextmenu', (e) => e.preventDefault());
    on(el, 'pointerleave', () => {
      // Cursor left the canvas: relax to neutral so the plane flies straight
      this.mouse.x = 0;
      this.mouse.y = 0;
      this.mouseActive = false;
    });
  }

  detach() {
    for (const [t, type, fn] of this._handlers) t.removeEventListener(type, fn);
    this._handlers = [];
    this.reset();
    this._el = null;
  }

  // Only the live flight tick samples a connected standard controller.
  // A menu, lost focus or reconnect requires a neutral stick before rearming.
  sampleGamepad(enabled) {
    if (this.padIndex == null) return;
    this.padActive = this.padBoost = this.padSlow = false;
    this.padRoll = this.padBrake = this.padPower = 0;
    if (!enabled || !document.hasFocus()) { this.padReady = false; return; }
    let pad;
    try { pad = navigator.getGamepads?.()[this.padIndex]; }
    catch { this.padIndex = null; return; }
    if (FINISH_FLIGHT_ON && isStick(pad)) return readStick(this, pad, navigator.getGamepads());
    if (!pad?.connected || pad.mapping !== 'standard') { this.padReady = false; return; }
    const x = pad.axes[0] || 0, y = pad.axes[1] || 0;
    const length = Math.hypot(x, y);
    const boost = pad.buttons[7]?.value > .25;
    const slow = pad.buttons[6]?.value > .25;
    const camera = !!pad.buttons[0]?.pressed;
    if (!this.padReady) {
      this.padReady = length < .14 && !camera && !boost && !slow;
      this.padCamera = false;
      this.padHeld = Array.from(pad.buttons, b => b.pressed); // what a menu or a replay was closed with is no press here
      return;
    }
    if (FINISH_FLIGHT_ON) {
      const now = performance.now();
      readPad(this, pad, Math.min(0.1, (now - (this.padAt ?? now)) / 1000));
      this.padAt = now;
      if (this.touch.active || (this.freeLook.active && !this.padLook)) this.padActive = false;
      return;
    }
    if (camera && !this.padCamera) this.press('4');
    this.padCamera = camera;
    this.padBoost = boost;
    this.padSlow = slow && !boost;
    if (length <= .14 || this.touch.active || this.freeLook.active) return;
    const magnitude = Math.min(1, (length - .14) / .86);
    this.padX = x / length * magnitude;
    this.padY = y / length * magnitude;
    this.padActive = true;
    this.mouseActive = false;
  }

  /** Deadzone + expo shaping for one mouse axis. */
  _shape(v) {
    const dz = FLIGHT.mouseDeadzone;
    const a = Math.abs(v);
    if (a < dz) return 0;
    const t = Math.min(1, (a - dz) / (1 - dz));
    return Math.sign(v) * Math.pow(t, FLIGHT.mouseExpo);
  }

  /** Normalized commands for this frame. */
  read(flightFeel = false) {
    const moved = this.mousePitchMoved;
    if (flightFeel) this.mousePitchMoved = false;
    const comfort = explorerPreferences();
    const k = this.keys;
    let turn = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
    let pitch = (k.has('s') || k.has('arrowdown') ? 1 : 0) - (k.has('w') || k.has('arrowup') ? 1 : 0);

    const keyPitch = pitch !== 0;
    const rollKey = Number(k.has('e')) - Number(k.has('q'));
    const directionKey = STEER_KEYS.some(key => k.has(key));
    const keyboardSteer = rollKey !== 0 || directionKey;
    // Q/E own the roll axis. After a fresh pointer move the pilot can
    // still pull with the mouse, without also commanding a banked turn.
    const steers = comfort.steeringInput !== 'keyboard' && !directionKey && (!rollKey || flightFeel) &&
      this.mouseActive && !this.freeLook.active;
    if (!steers) this.grip = 0; // stick.js cursorStick
    if (steers) {
      const aim = FINISH_FLIGHT_ON
        ? cursorStick(this, (this._el?.clientWidth || 16) / (this._el?.clientHeight || 9))
        : { turn: this._shape(this.mouse.x), pitch: this._shape(-this.mouse.y) }; // cursor up = pull up
      if (!rollKey) turn += aim.turn;
      pitch += aim.pitch;
    }

    // Virtual stick (touch): same expo shaping as the mouse, and suppressed
    // in free-look just like the mouse so orbiting never also banks.
    if (this.touch.active && !this.freeLook.active) {
      if (!this.touch.roll) turn += this._shape(this.touch.x);
      pitch += this._shape(-this.touch.y); // stick up = pull up
    }

    if (this.padActive && !keyboardSteer && !this.touch.active && (!this.freeLook.active || this.padLook)) {
      turn = FINISH_FLIGHT_ON ? this.padX : this._shape(this.padX);
      pitch = FINISH_FLIGHT_ON ? this.padY : this._shape(this.padY);
    }
    let stickRoll = 0;
    const touching = this.touch.active && !this.freeLook.active;
    if (touching && this.touch.roll) {
      // Remap the circular rim in roll mode only. A diagonal can reach
      // full roll without losing fine control near the centre.
      const { x, y } = this.touch;
      const span = flightFeel ? Math.sqrt(Math.max(.5, 1 - y * y)) : 1;
      stickRoll = this._shape(x / span);
    }
    return {
      pitchIntent: pitch !== 0 && (keyPitch || touching || this.padActive || !!moved),
      roll: rollKey || stickRoll || this.padRoll || 0,
      turn: Math.max(-1, Math.min(1, turn * comfort.sensitivity)),
      pitch: this.runwayPull ? 1 : Math.max(-1, Math.min(1, pitch * comfort.sensitivity)) * (comfort.invertPitch ? -1 : 1),
      speedPreset: this.padSlow ? 'slow' : this.speedPreset,
      boost: k.has('shift') || this.touchBoost || !!this.padBoost,
      throttleDelta: (k.has('+') || k.has('=') ? 1 : 0) - (k.has('-') ? 1 : 0),
      brake: k.has(' ') || this.touchBrake ? 1 : this.padBrake || 0,
      power: this.padPower || 0,
      freeLook: this.freeLook,
    };
  }
}
