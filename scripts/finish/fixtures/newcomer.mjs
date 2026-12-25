/**
 * Somebody who has never flown, on a line. Looks at the next ring five times a second and never twice at the same place,
 * answers a third of a second late, puts the cursor where the ring stands (or knows all or nothing, on the keys), is
 * now and then somewhere else with the eyes, and pushes for pulling once or twice in the first seconds. Power is left alone.
 * see: { az, el }, where the ring stands seen from where the aircraft goes, rad. Returns { turn, pitch } -1..1.
 */
export function createNewcomer({ seed = 1, delay = 0.35, keys = false, reach = 0.41 } = {}) {
  let s = (seed * 16807) % 2147483647;
  const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
  const past = [];
  const out = { turn: 0, pitch: 0 };
  let clock = 0;
  let next = 0;
  let x = 0;
  let y = 0;
  let away = 6 + 14 * rnd(); // s until the eyes wander
  let back = 0;
  let wrong = rnd() < 0.5 ? 2 + 8 * rnd() : Infinity; // when up is taken for down
  const curve = (v) => Math.sign(v) * Math.min(1, Math.abs(v) / reach) ** 1.45;
  return (dt, see) => {
    clock += dt;
    past.push({ t: clock, ...see });
    while (past.length > 1 && past[1].t <= clock - delay) past.shift();
    if (clock > away) { back = clock + 0.8 + 0.8 * rnd(); away = back + 8 + 16 * rnd(); }
    if (clock >= next && clock > back) {
      next = clock + 0.2;
      const az = past[0].az + 0.05 * (rnd() - 0.5);
      let el = past[0].el + 0.03 * (rnd() - 0.5);
      if (clock > wrong) { el = -el; if (clock > wrong + 0.9) wrong = Infinity; }
      if (keys) { x = Math.abs(az) < 0.05 ? 0 : Math.sign(az); y = Math.abs(el) < 0.035 ? 0 : Math.sign(el); }
      else { x = Math.abs(az) < 0.015 ? 0 : curve(az); y = Math.abs(el) < 0.015 ? 0 : curve(el); }
    }
    const k = 1 - Math.exp(-(keys ? 14 : 9) * dt);
    out.turn += (x - out.turn) * k;
    out.pitch += (y - out.pitch) * k;
    return out;
  };
}
