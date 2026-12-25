/**
 * Somebody who has never landed: sees the runway, wants the middle of the picture on it, answers a third of a second
 * late, holds the stick coarsely and lets go of it when it looks right. No flare, no idea of a crosswind, no brakes.
 * see: { distance to the threshold, height of the wheels, lateral (+ right of it), track minus runway heading, gamma }, m and rad.
 * Returns { turn, pitch } -1..1. keys: somebody on the keyboard, who only knows all or nothing.
 * aim: how far past the threshold he looks, m; near: over how many metres he still tries to line up in front of it.
 */
export function createNovice({ seed = 1, delay = 0.35, keys = false, aim = 450, near = 260 } = {}) {
  let s = (seed * 16807) % 2147483647;
  const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647 - 0.5;
  const past = [];
  const out = { turn: 0, pitch: 0 };
  let next = 0;
  let clock = 0;
  let x = 0;
  let y = 0;
  const limit = (v, m) => Math.max(-m, Math.min(m, v));
  return (dt, see) => {
    clock += dt;
    past.push({ t: clock, ...see });
    while (past.length > 1 && past[1].t <= clock - delay) past.shift();
    const p = past[0];
    if (clock >= next) { // he looks again five times a second, and never twice at the same place
      next = clock + 0.2;
      // Line up first, then point at the first third of the runway. From far away it looks flat and he stays level.
      const offX = limit(-p.lateral / Math.max(near, 0.42 * (p.distance + 500)), 0.7) - p.track + rnd() * 0.025;
      const down = -Math.atan2(p.height, Math.max(aim / 3, p.distance + aim));
      const offY = (p.distance > 4200 && down > -0.045 ? 0 : Math.max(-0.12, down)) - p.gamma + rnd() * 0.012;
      if (keys) {
        x = Math.abs(offX) < 0.05 ? 0 : Math.sign(offX);
        y = p.height < 6 || Math.abs(offY) < 0.03 ? 0 : Math.sign(offY);
      } else {
        x = Math.abs(offX) < 0.02 ? 0 : limit(offX * 2.2, 0.75);
        y = p.height < 6 || Math.abs(offY) < 0.014 ? 0 : limit(offY * 3.5, 0.5);
      }
    }
    const k = 1 - Math.exp(-(keys ? 12 : 8) * dt);
    out.turn += (x - out.turn) * k;
    out.pitch += (y - out.pitch) * k;
    if (Math.abs(out.turn) < 0.02) out.turn = 0;
    if (Math.abs(out.pitch) < 0.02) out.pitch = 0;
    return out;
  };
}
