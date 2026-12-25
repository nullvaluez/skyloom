/** flightState.danger, the number behind "Pull up": early enough to be of use, silent on every landing and in low flight. */
import { D, TYPES, check, world } from './_physics-world.mjs';

const list = (bad) => bad.join('; ');
const place = (id, y, pitch, terrain) => {
  const s = world(id, { terrain, sun: 0, sky: { cover: 1 } });
  s.flight.pos.set(3e6, y, -4.9e6);
  Object.assign(s.flight, { heading: 0, pitch: pitch / D, bank: 0, speed: s.flight.dynamics.F.ias.cruise });
  return s;
};
{
  const bad = [];
  for (const id of TYPES) for (const deg of [30, 50]) {
    const s = place(id, 1000, -deg, () => 0);
    let warned = null;
    let low = Infinity;
    for (let i = 0; i < 60 * 40; i++) {
      const { core: c } = s;
      // He believes it after .35 s and pulls.
      s.frame({ pitch: warned != null && s.t > warned + 0.35 ? 1 : Math.max(-1, Math.min(1, (-deg - c.gamma * D) * 0.12)) });
      if (warned == null && s.state.danger > 0.6) warned = s.t;
      low = Math.min(low, s.flight.pos.y);
      if (warned != null && c.vel.y > 1) break;
    }
    if (warned == null || low < 3) bad.push(`${id} at ${deg} deg: ${warned == null ? 'no warning' : `lowest ${low.toFixed(0)} m`}`);
  }
  check('a dive of 30 and 50 degrees at the ground: who pulls when it says so misses it', !bad.length, list(bad));
}
{
  const bad = [];
  for (const id of TYPES) {
    const s = world(id, { wind: [10, 5] }).final(3000);
    let most = 0;
    for (let i = 0; i < 60 * 150; i++) { s.frame({ speedPreset: 'slow' }); most = Math.max(most, s.state.danger); if (s.flight.speed < 1) break; }
    if (most > 0.05) bad.push(`${id} ${most.toFixed(2)}`);
  }
  check('silent on a landing, from 3 km to the stop, thirteen types', !bad.length, list(bad));
}
{
  const bad = [];
  for (const id of ['fighter', 'warbird-prop', 'airliner']) {
    const s = place(id, 40, 0, (x, z) => 6 * Math.sin(x / 300) * Math.cos(z / 420));
    let most = 0;
    for (let i = 0; i < 60 * 25; i++) { s.frame({ pitch: Math.max(-1, Math.min(1, (40 - s.flight.pos.y) * 0.01 - s.core.gamma * 3)) }); most = Math.max(most, s.state.danger); }
    if (most > 0.3) bad.push(`${id} ${most.toFixed(2)} in low flight`);
    const wall = place(id, 200, 0, (x, z) => (z < -4.9e6 - 6000 ? 700 : 0));
    let at = null;
    for (let i = 0; i < 60 * 60 && at == null; i++) { wall.frame({}); if (wall.state.danger > 0.6) at = (wall.flight.pos.z + 4.9e6 + 6000) * 0.76 / wall.flight.speed; }
    if (!(at > 2 && at < 20)) bad.push(`${id} ${at?.toFixed(1)} s before a wall`);
  }
  check('silent 40 m over rolling land; seconds before a wall 500 m higher', !bad.length, list(bad));
}
