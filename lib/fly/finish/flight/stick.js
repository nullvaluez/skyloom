const REACH = 0.42; // share of the canvas height from the middle to full deflection, the same both ways
const DEAD = 0.035;
const CURVE = 1.45;
const LOOK = 1.1; // share of the canvas a held right stick drags the view, a second

/**
 * The cursor as a stick. The middle of the screen is where the aircraft goes, so the cursor says "there": both axes
 * are measured with one radius, whatever the shape of the screen, and a corner gives both in full.
 * mouse is -1..1 across the canvas, y down. Returns { turn, pitch }, pitch back positive.
 */
function mouseStick(mouse, aspect) {
  const x = (mouse.x * aspect) / (2 * REACH);
  const y = mouse.y / (2 * REACH);
  const { along, scale } = shape(x, y, DEAD);
  return along ? { turn: x * scale, pitch: -y * scale } : { turn: 0, pitch: 0 };
}
/**
 * The same for the frame, taking hold gently. A cursor that has not been steering, after a button, a menu, the keys or a
 * look round, is where it is for another reason: near the middle it has the aircraft at once, far out after a second
 * and a half. Without that a click on "Fly now" banks the aircraft toward the button.
 */
export function cursorStick(input, aspect) {
  const aim = mouseStick(input.mouse, aspect);
  aim.pitch = there(aim, input.tilt ?? 0);
  const now = performance.now();
  const dt = Math.min(0.1, (now - (input.gripAt ?? now)) / 1000);
  input.gripAt = now;
  input.grip = Math.min(1, input.grip + dt / (0.25 + 1.25 * Math.max(Math.abs(aim.turn), Math.abs(aim.pitch)) ** 2));
  const held = input.grip * input.grip * (3 - 2 * input.grip);
  return { turn: aim.turn * held, pitch: aim.pitch * held };
}
/**
 * The picture leans with the wings, and what stands on the horizon to the right of it stands higher on the screen: who
 * points at it wants a turn, not a climb. So nothing between the middle line of the screen and the horizon pulls or
 * pushes. A cursor far out means a hard turn, and there the core makes a level one of any pull by itself.
 * tilt: rad the picture leans to the right.
 */
function there({ turn, pitch }, tilt) {
  const over = pitch * Math.cos(tilt) - turn * Math.sin(tilt); // above the horizon drawn through the middle
  const level = pitch * over <= 0 ? 0 : Math.sign(pitch) * Math.min(Math.abs(pitch), Math.abs(over));
  const far = Math.max(0, Math.min(1, (Math.abs(turn) - 0.6) / 0.35));
  return level + (pitch - level) * far;
}
const NUDGE = 0.03; // half heights of the canvas: less is the hand that has just clicked
/** Whether a cursor that rested means to steer. x and y as input.mouse. */
export function meansToSteer(input, x, y, aspect) {
  const from = (input.restedAt ??= { x, y });
  if (Math.hypot((x - from.x) * aspect, y - from.y) < NUDGE) return false;
  input.restedAt = null;
  return true;
}
/** rim: how much earlier full deflection comes: few sticks reach the edge of their circle all the way round. */
function shape(x, y, dead, rim = 0) {
  const along = Math.max(0, Math.min(1, (Math.hypot(x, y) - dead) / (1 - dead - rim)));
  return { along, scale: along ? along ** CURVE / Math.max(Math.abs(x), Math.abs(y)) : 0 };
}

/**
 * A joystick, or a stick and a throttle on their own: the browser calls neither of them standard and gives their
 * axes by HID usage (X 0, Y 1, Z 2, twist 5, slider 6). A device without a stick, or one that calls itself a
 * throttle, is the lever.
 */
export const isStick = (pad) => !!pad?.connected && pad.mapping !== 'standard' && pad.axes.length >= 2 && !isLever(pad);
const isLever = (pad) => /throttle|quadrant|twcs/i.test(pad.id);
const LEVER_AXES = [6, 2, 5];

/**
 * Writes the same pad fields as readPad. Side to side turns, twist rolls, the trigger brakes, the second button is
 * the next camera, the third the director, the fourth the replay, the fifth the smoke. The lever is the whole range of speed: slow, on
 * through cruise at .4, the burner in the last seventh.
 */
export function readStick(input, pad, pads) {
  const { axes, buttons } = pad;
  const stick = shape(axes[0] ?? 0, axes[1] ?? 0, 0.05, 0.03);
  input.padX = axes[0] * stick.scale;
  input.padY = axes[1] * stick.scale;
  const twist = axes[5] ?? 0;
  input.padRoll = Math.abs(twist) > 0.25 ? (Math.sign(twist) * (Math.abs(twist) - 0.25)) / 0.75 : 0;
  input.padBrake = buttons[0]?.pressed ? 1 : 0;
  const box = [...pads].find((p) => p?.connected && p !== pad && p.mapping !== 'standard' && isLever(p)) ?? pad;
  // The lever is the first of its axes that moves. Until one does, the keys 1, 2 and 3 keep the speed.
  const lever = (input.lever ??= { rest: [...box.axes], axis: null });
  lever.axis ??= LEVER_AXES.find((i) => (box !== pad || i !== 5) && Math.abs((box.axes[i] ?? 0) - (lever.rest[i] ?? 0)) > 0.04) ?? null;
  const power = lever.axis == null ? 0.4 : (1 - box.axes[lever.axis]) / 2;
  input.padSlow = power < 0.4;
  input.padBoost = power > 0.86;
  input.padPower = input.padSlow ? power / 0.4 : Math.min(1, (power - 0.4) / 0.4);
  pressOnce(input, buttons, [[1, 'v'], [2, 'c'], [3, 'r'], [4, 'o']]);
  input.padActive = stick.along > 0;
  if (input.padActive || input.padRoll) input.mouseActive = false;
}
function pressOnce(input, buttons, keys) {
  const held = (input.padHeld ??= {});
  for (const [button, key] of keys) {
    const down = !!buttons[button]?.pressed;
    if (down && !held[button]) input.press(key);
    held[button] = down;
  }
}

/**
 * A standard controller. Left stick steers, right stick looks, right trigger is power (burner past 60 %), left
 * trigger brakes, both and a pull are High-G, the shoulders roll, Y is the next camera, B the director, View the
 * replay, L3 levels, a press on the right stick reads the panel.
 * Writes the pad fields InputController.read() uses. Start and the D-pad belong to the menus.
 */
export function readPad(input, pad, dt) {
  const [lx = 0, ly = 0, rx = 0, ry = 0] = pad.axes;
  const value = (i) => pad.buttons[i]?.value ?? 0;
  const down = (i) => (pad.buttons[i]?.pressed ? 1 : 0);
  const left = shape(lx, ly, 0.12, 0.05);
  input.padX = lx * left.scale;
  input.padY = ly * left.scale;
  input.padRoll = down(5) - down(4);
  input.padBrake = value(6) > 0.08 ? value(6) : 0;
  input.padBoost = value(7) > 0.6;
  input.padPower = value(7) > 0.08 ? Math.min(1, value(7) / 0.6) : 0;
  input.padZoom = !!down(11);
  pressOnce(input, pad.buttons, [[3, 'v'], [1, 'c'], [8, 'r'], [10, 'x']]);
  const look = shape(rx, ry, 0.14, 0.05);
  if (look.along) {
    input.freeLook.active = input.padLook = true;
    input.addLook(rx * look.scale * LOOK * dt, ry * look.scale * LOOK * dt);
  } else if (input.padLook) {
    input.padLook = false;
    input.setLookActive(false);
  }
  input.padActive = left.along > 0;
  if (input.padActive || input.padRoll) input.mouseActive = false;
}
