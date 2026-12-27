/** The brake parachute (lib/fly/finish/landing/chute.js): who gets one, when it goes out, when it is let go, and that going back in time packs it. */
import { D, TYPES, check, imp, world, RUNWAY, COURSE } from './_physics-world.mjs';

const { airportPoint } = await imp('operations-airports.js');
const { createLanding } = await imp('finish/landing/service.js');
const { CHUTES, CHUTE, chutePull, createChute, fills } = await imp('finish/landing/chute.js');
const KT = 1.9438;

function land(type, { brake = () => 1, boost = () => false, sec = 200 } = {}) {
  const s = world(type), { flight: f, runtime } = s;
  runtime.input = { speedPreset: 'cruise' };
  const L = (runtime.landing = createLanding({ runtime }));
  const own = 'chute' in L ? null : createChute({ runtime }); // until the service steps it
  const p = airportPoint(RUNWAY, (RUNWAY.thresholdA || 0) - 5000, 0);
  f.pos.set(p.x, RUNWAY.a.elevation + 330, p.z);
  Object.assign(f, { heading: COURSE, pitch: 0, bank: 0, speed: f.cfg.speeds.cruise });
  const r = { type, log: [], most: 0, touch: null, air: 0 };
  for (let q = 0; q < sec * 60; q++) {
    const down = f.dynamics?.core?.down;
    if (down && r.touch === null) r.touch = s.t;
    const roll = r.touch === null ? -1 : s.t - r.touch;
    s.frame({ speedPreset: boost(roll) ? 'boost' : runtime.input.speedPreset, boost: boost(roll), brake: brake(roll) });
    own?.step(1 / 60, f, L);
    for (const e of L.events) if (e.type.startsWith('chute')) r.log.push({ type: e.type, after: s.t - r.touch, kt: f.speed * KT });
    r.most = Math.max(r.most, L.chute);
    if (!f.dynamics.core.down) r.air = Math.max(r.air, L.chute);
    if (r.touch !== null && (f.speed < 0.3 || roll > 60)) break;
  }
  return r;
}
const line = (r) => `${r.type} ${r.log.map((e) => `${e.type} ${e.after.toFixed(1)} s ${e.kt.toFixed(0)} kt`).join(', ') || 'none'}`;
const all = TYPES.map((t) => land(t));
const jets = all.filter((r) => CHUTES[r.type]), rest = all.filter((r) => !CHUTES[r.type]);
check('Space held: each jet that has one puts it out once, all wheels down, and lets it go at a run', jets.length === 6 && jets.every((r) => r.log.length === 2 && r.log[0].type === 'chute' && r.log[0].kt > 79 && r.log[1].kt < 16), jets.map(line).join('; '));
check('nobody else has one, nobody has it in the air', rest.every((r) => !r.log.length && !r.most) && all.every((r) => r.air === 0), rest.map((r) => r.type).join(' '));
check('not a finger on Space after the touch: none', !land('fighter', { brake: (t) => (t < 0 ? 1 : 0) }).log.length);
const away = land('fighter', { boost: (t) => t > 3.2, brake: (t) => (t > 3.2 ? 0 : 1), sec: 90 });
check('off again with it out: it goes at once', away.log.length === 2 && away.log[1].after < 3.6, line(away));
check('it fills once, a little too far, and pulls a quarter of g at 130 knots', fills(0.3) === 0 && Math.abs(fills(CHUTE.full) - 1.12) < 0.01 && Math.abs(fills(6) - 1) < 0.01 && Math.abs(chutePull('fighter', 66.9) / 9.80665 - 0.25) < 0.001);
{
  const runtime = { flightState: { t: 10 } }, c = createChute({ runtime }), L = { phase: 'roll', holding: true, events: [], chute: 0 };
  const f = { speed: 60, cfg: { aircraftId: 'fighter' }, dynamics: { core: { down: true, wheels: { legs: [{ load: 1 }, { load: 1 }, { load: 1 }] } }, crew: { climbing: 0 } } };
  for (let i = 0; i < 120; i++) { runtime.flightState.t += 1 / 60; c.step(1 / 60, f, L); }
  const was = L.chute;
  runtime.flightState.t = 9; L.holding = false; c.step(1 / 60, f, L);
  const packed = L.chute;
  L.holding = true;
  for (let i = 0; i < 120; i++) { runtime.flightState.t += 1 / 60; c.step(1 / 60, f, L); }
  check('five seconds back it is packed, and goes out again', was > 0.9 && packed === 0 && L.chute > 0.9 && L.events.length === 2);
}
void D;
