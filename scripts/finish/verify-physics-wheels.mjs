/** FINISH_PHYSICS: every type stands, takes off, lands by itself and stops on the runway, with the forces of its wheels and wings alone. */
import { COURSE, D, RUNWAY, TYPES, check, imp, world } from './_physics-world.mjs';

const { FINISH_PHYSICS_ON } = await imp('finish-line.js');
const { AIRFRAMES } = await imp('finish/flight/airframes.js');
const { gearOf, stallSpeed } = await imp('finish/physics/gear.js');
check('the switch is on for a desktop', FINISH_PHYSICS_ON);
const POWERED = TYPES.filter((id) => id !== 'glider');
const list = (rows) => rows.join(', ');

// ---- standing ------------------------------------------------------------------
{
  const moved = [];
  for (const id of POWERED) {
    const s = world(id, { wind: [40, 0] });
    s.operations.begin(s.flight, id, RUNWAY.id);
    s.operations.lineUp(s.flight);
    const at = s.flight.pos.clone();
    for (let i = 0; i < 1800; i++) s.frame();
    const off = Math.hypot(s.flight.pos.x - at.x, s.flight.pos.z - at.z);
    const load = s.core.wheels.legs.reduce((sum, g) => sum + g.load * g.share, 0);
    if (off > 0.3 || Math.abs(load - 1) > 0.12 || Math.abs(s.core.bank) > 2 / D) moved.push(`${id} ${off.toFixed(1)} m, carries ${load.toFixed(2)}`);
  }
  check('parked for half a minute in 40 kt from the side: it stays, on its three legs', moved.length === 0, list(moved));
}
// ---- speeds ----------------------------------------------------------------------
{
  const low = TYPES.filter((id) => gearOf(id).approach < 1.23 * stallSpeed(AIRFRAMES[id], 1)); // 14 CFR 25.125(b)(2)
  check('nobody comes in slower than 1.23 times the stall', low.length === 0, list(low));
}
// ---- take-off, hands off: press 3 and wait -----------------------------------------
for (const across of [0, 15]) {
  const wrong = [];
  for (const id of POWERED) {
    const s = world(id, { wind: [across, 0] });
    s.operations.begin(s.flight, id, RUNWAY.id);
    s.operations.lineUp(s.flight);
    let wide = 0;
    for (let i = 0; i < 60 * 60; i++) {
      s.frame({ powerPreset: i === 30 ? 2 : null });
      if (s.core.wheels.touching) wide = Math.max(wide, Math.abs(s.runway?.lateral ?? 0));
    }
    const off = s.events.find((e) => e.type === 'takeoff');
    const h = s.flight.pos.y - RUNWAY.a.elevation;
    if (!off || off.rollM > 2200 || wide > 12 || h < 25 || s.core.gear > 0.01 && !gearOf(id).fixed || Math.abs(s.core.bank) > 0.1) wrong.push(`${id} ${off ? `${off.rollM.toFixed(0)} m, ${wide.toFixed(0)} m wide, at ${h.toFixed(0)} m` : 'never left'}`);
  }
  check(`take-off with one key, ${across} kt across: off, clean and climbing within a minute`, wrong.length === 0, list(wrong));
}
// ---- landing, hands off from 3 km: preset 1 and nothing else -----------------------------
for (const [across, against, sink, off, crab, ids] of [[0, 0, 1.7, 3, 1, TYPES], [15, 8, 1.8, 8, 7, TYPES], [25, 0, 2.2, 14, 9, TYPES.filter((id) => AIRFRAMES[id].m > 5e3)]]) {
  const wrong = [];
  let worst = 0;
  for (const id of ids) {
    const s = world(id, { wind: [across, against] }).final(3000);
    let down = null;
    let stopped = false;
    let wide = 0;
    for (let i = 0; i < 60 * 240 && !stopped; i++) {
      s.frame({ speedPreset: 'slow' });
      if (!down && s.core.wheels.touching) down = { sink: s.events.find((e) => e.type === 'touchdown').sink, off: Math.abs(s.runway.lateral), past: -s.runway.distance, crab: Math.abs(s.flight.heading - COURSE) };
      if (down) wide = Math.max(wide, Math.abs(s.runway?.lateral ?? 999));
      stopped = !!down && s.flight.speed < 0.3;
    }
    worst = Math.max(worst, down?.sink ?? 9);
    if (!down || !stopped || down.sink > sink || down.off > off || down.past < 20 || down.past > 900 || wide > 30 || Math.abs(s.core.bank) > (id === 'glider' ? 0.2 : 0.06) || down.crab > crab / D) {
      wrong.push(`${id} ${down ? `sink ${down.sink.toFixed(1)}, ${down.off.toFixed(0)} m off, ${down.past.toFixed(0)} m past, ${wide.toFixed(0)} m wide${stopped ? '' : ', not stopped'}` : 'never down'}`);
    }
  }
  check(`hands off from 3 km, ${across} kt across, ${against} against: ${ids.length} types down and stopped on the runway`, wrong.length === 0, wrong.length ? list(wrong) : `hardest ${worst.toFixed(1)} m/s`);
}
// ---- the same landing at every frame rate -----------------------------------------------
{
  const ends = [30, 60, 144].map((hz) => {
    const s = world('airliner', { wind: [12, 5] }).final(900);
    for (let i = 0; i < hz * 25; i++) s.frame({ speedPreset: 'slow' }, 1 / hz);
    return { x: s.runway.distance, sink: s.events.find((e) => e.type === 'touchdown')?.sink ?? 9 };
  });
  const apart = Math.max(...ends.map((e) => Math.abs(e.x - ends[1].x)));
  check('30, 60 and 144 frames a second land the same aircraft', apart < 60 && ends.every((e) => e.sink < 2), `${apart.toFixed(0)} m apart, sink ${ends.map((e) => e.sink.toFixed(2)).join(' ')}`);
}
