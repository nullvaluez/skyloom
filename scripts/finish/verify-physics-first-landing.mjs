/** Somebody who has never landed lands the first time, with stick and throttle alone: thirteen types, stick and keyboard, from anywhere within 25 degrees of the runway, in up to 20 kt. */
import { createNovice } from './fixtures/novice.mjs';
import { COURSE, D, RUNWAY, TYPES, check, imp, world } from './_physics-world.mjs';

const { airportFrame, airportPoint } = await imp('operations-airports.js');
const { mercatorScale } = await imp('coords.js');
const frame = airportFrame(RUNWAY);
const hash = (i, j) => { const x = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return x - Math.floor(x); };

function land(type, i, keys) {
  const kt = [0, 10, 15, 20][i % 4];
  const from = hash(i, 1) * 2 * Math.PI;
  const s = world(type, { wind: [kt * Math.sin(from), kt * Math.cos(from)] });
  const out = 4200 + 3300 * hash(i, 2);
  const side = (hash(i, 3) - 0.5) * 0.6 * out;
  const high = Math.max(180 + 380 * hash(i, 5), type === 'glider' ? out / 13 : 0);
  const p = airportPoint(RUNWAY, (RUNWAY.thresholdA || 0) - out, side);
  const { flight: f } = s;
  f.pos.set(p.x, RUNWAY.a.elevation + high, p.z);
  Object.assign(f, { heading: COURSE + (hash(i, 4) - 0.5) * 0.9, pitch: 0, bank: 0, speed: f.cfg.speeds.cruise });
  const hand = createNovice({ seed: i + 1, keys });
  const none = { turn: 0, pitch: 0 };
  let down = null;
  let wide = 0;
  for (let q = 0; q < 60 * 520; q++) {
    const c = s.core;
    const k = mercatorScale(f.latDeg || 40.6);
    const dx = (f.pos.x - p.x) / k;
    const dz = (f.pos.z - p.z) / k;
    const lateral = side - dx * frame.uz + dz * frame.ux;
    const track = Math.atan2(c.vel.x, -c.vel.z) - COURSE;
    const h = down ? none : hand(1 / 60, { distance: out - dx * frame.ux - dz * frame.uz, height: f.pos.y - RUNWAY.a.elevation - c.wheels.clearance, lateral, track: Math.atan2(Math.sin(track), Math.cos(track)), gamma: c.gamma });
    s.frame({ speedPreset: 'slow', turn: h.turn, pitch: h.pitch });
    down ??= s.events.find((e) => e.type === 'touchdown');
    if (down) wide = Math.max(wide, Math.abs(lateral));
    if (down && f.speed < 0.4) return { ok: down.kind === 'runway' && wide < 30 && down.sink < 3, sink: down.sink, why: `${down.kind} ${wide.toFixed(0)} m wide, ${down.sink.toFixed(1)} m/s` };
  }
  return { ok: false, sink: 9, why: 'never stopped' };
}

for (const keys of [false, true]) {
  const missed = [];
  let n = 0;
  let hardest = 0;
  for (const type of TYPES) {
    for (let i = 0; i < 6; i++) {
      const r = land(type, i + (keys ? 40 : 0), keys);
      n++;
      hardest = Math.max(hardest, r.ok ? r.sink : 0);
      if (!r.ok) missed.push(`${type} #${i} ${r.why}`);
    }
  }
  check(`first landings with ${keys ? 'the keyboard' : 'a stick'}: at least 97 of 100 on the runway and stopped there`, missed.length <= 0.03 * n, `${n - missed.length} of ${n}, hardest ${hardest.toFixed(1)} m/s${missed.length ? `; ${missed.slice(0, 5).join('; ')}` : ''}`);
}
