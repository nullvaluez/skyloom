/**
 * When numbers and names are to be seen: by what the pilot does, how high and how fast he is. Nobody switches them, and whoever races past or flies high sees
 * plain roofs. Pure.
 */
const ss = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const STANDS = 3.5, WAVE = 260, FAR = 2400; // s of the film of the opening from which on all is quiet; m a second they run outwards, and how far

/**
 * How strong, 0..1: { roofs, streets, doors }. mode: of runtime.foot, 'seat' in the aircraft; agl: m over the land, of the aircraft in the seat, else of the
 * eye; speed: m/s; down: how steeply one looks down, 0 ahead .. 1 at one's feet; roof: he stands on one; film: s of the opening.
 */
export function wants({ mode = 'seat', agl = 0, speed = 0, down = 0, roof = false, film = 9 }) {
  if (mode === 'seat') {
    const slow = ss(84, 66, speed) * ss(430, 330, agl), looks = ss(0.5, 0.75, down) * ss(150, 115, speed) * ss(900, 700, agl), all = Math.max(slow, looks);
    return { roofs: all, streets: all, doors: ss(130, 100, agl) };
  }
  if (mode === 'sill') return { roofs: 0, streets: ss(1400, 1100, agl), doors: 0 };
  if (mode === 'fall') return { roofs: 0, streets: ss(1000, 850, agl), doors: 0 }; // the ground gets names, not a crowd of figures
  if (mode === 'open' || mode === 'canopy') return { roofs: film < STANDS ? 0 : 1, streets: 1, doors: 1 };
  if (mode === 'rise') return { roofs: ss(12, 25, agl), streets: ss(7, 22, agl), doors: 1 };
  return { roofs: roof ? 1 : ss(12, 25, agl), streets: ss(7, 22, agl), doors: 1 }; // on his feet the doors have them
}

/** From which side the roofs are read (a turn, 0..1). A number that changes its slope does so in 0.4 s and then stands, however slowly one turns: nobody sees half of it on either. */
export function createSide() {
  const s = { was: 0, now: null, t: 1 }, off = (a, b) => Math.abs(((((a - b) % 1) + 1.5) % 1) - 0.5);
  return Object.assign(s, { step(dt, way) { s.now ??= s.was = way; s.t = Math.min(1, s.t + dt / 0.4); if (s.t === 1 && off(way, s.now) > 0.009) Object.assign(s, { was: s.now, now: way, t: 0 }); return s; } });
}

/** What is shown follows what is wanted without a jump. When the wing stands the numbers run outwards from under one's boots. */
export function createShow() {
  const s = { roofs: 0, streets: 0, doors: 0, run: FAR, x: 0, z: 0 }, to = (v, want, dt) => (v < want ? Math.min(want, v + dt / 0.6) : Math.max(want, v - dt / 0.8));
  return Object.assign(s, {
    /** at: { mode, ... } of wants(), and where he is (scene x, z). */
    step(dt, at, x, z) {
      const want = wants(at); if (s.roofs === 0 && want.roofs > 0) { const wave = at.mode === 'open' || at.mode === 'canopy'; Object.assign(s, { run: wave ? 0 : FAR, x, z, roofs: wave ? want.roofs : 0 }); }
      s.run = Math.min(FAR, s.run + WAVE * dt); for (const k of ['roofs', 'streets', 'doors']) s[k] = to(s[k], want[k], dt); return s;
    },
  });
}
