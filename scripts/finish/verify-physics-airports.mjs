/**
 * Ten real runways of the catalogue in bad weather: 18 to 32 kt from the side, gusts, two in five of them wet, hills where
 * the real ones stand. Somebody who has never landed holds the stick, the helper is on. Hills are round and rough: the
 * land of the game is not here.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { createNovice } from './fixtures/novice.mjs';
import { D, check, imp, world } from './_physics-world.mjs';

const { airportById, airportFrame, airportLocal, airportPoint, registerAirport } = await imp('operations-airports.js');
const { mercatorScale } = await imp('coords.js');
// The end one lands on; hills: m before the threshold (negative: beyond it), m to the right, height over the runway, radius.
const TEN = [
  ['KSAN', '27', [[1900, 0, 75, 900], [5200, 300, 95, 2500]]], // San Diego: houses on a hill before the threshold
  ['SBRJ', '20L', [[2600, -1300, 390, 450], [3500, 2500, 250, 1200]]], // Santos Dumont: 1.3 km, the Sugarloaf beside the way in
  ['EGLC', '27', []], // London City: 1.5 km long, 30 m wide
  ['LOWI', '26', [[3000, 3600, 1500, 1700], [2500, -3400, 1300, 1700]]], // Innsbruck: a valley
  ['NZQN', '23', [[2600, 2500, 900, 1200], [5200, -1800, 500, 1100]]], // Queenstown
  ['KLGA', '31', []],
  ['VHHH', '25R', [[1500, -5200, 900, 1700]]], // Hong Kong: Lantau
  ['LPMA', '05', [[900, 1400, 420, 550], [-600, 1500, 600, 600]]], // Madeira: a mountain beside the runway
  ['KCMH', '28L', []],
  ['KASE', '15', [[4500, 1500, 420, 900], [4500, -1500, 480, 900]]], // Aspen: high and thin
];
const catalogue = new URL('../../public/data/runways/v1/regions/', import.meta.url);
const known = new Map([['KCMH', airportById('KCMH')]]);
for (const f of readdirSync(catalogue)) for (const a of JSON.parse(readFileSync(new URL(f, catalogue))).airports) {
  const [id, pair = ''] = a.id.split(':');
  if (TEN.some(([icao, end]) => icao === id && pair.split('-').includes(end)) && !known.has(id)) known.set(id, a);
}
const hash = (i, j) => { const x = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return x - Math.floor(x); };

function land([icao, end, hills], i, type) {
  const a = airportById(known.get(icao).id) ?? registerAirport(known.get(icao));
  const back = a.runway !== end;
  const f0 = airportFrame(a);
  const course = f0.heading + (back ? Math.PI : 0);
  const sign = back ? -1 : 1;
  const threshold = back ? f0.length - (a.thresholdB || 0) : a.thresholdA || 0;
  const at = (out, side) => airportPoint(a, threshold - sign * out, side * sign);
  const base = (back ? a.b : a.a).elevation;
  const tops = hills.map(([o, side, h, r]) => ({ ...at(o, side), h, r: r * mercatorScale(a.a.lat) }));
  const terrain = (x, z) => base - 1 + tops.reduce((m, t) => m + t.h * Math.exp(-((x - t.x) ** 2 + (z - t.z) ** 2) / (t.r * t.r)), 0);
  const s = world(type, { terrain });
  const kt = (18 + 14 * hash(i, 11)) * 0.5144;
  const off = ((35 + 55 * hash(i, 13)) / D) * (hash(i, 12) < 0.5 ? 1 : -1);
  Object.assign(s.runtime.sky, { windX: -Math.sin(course + off) * kt, windZ: Math.cos(course + off) * kt, wetness: hash(i, 14) < 0.4 ? 0.8 : 0 });
  s.runtime.sky.air.turb = 0.35;
  const out = 4200 + 3300 * hash(i, 2);
  const p = at(out, (hash(i, 3) - 0.5) * 0.5 * out);
  const { flight: f } = s;
  f.pos.set(p.x, Math.max(base + Math.max(0.055 * out, 180 + 300 * hash(i, 5)), terrain(p.x, p.z) + 130), p.z);
  Object.assign(f, { heading: course + (hash(i, 4) - 0.5) * 0.7, pitch: 0, bank: 0, speed: 0.8 * f.cfg.speeds.cruise });
  const hand = createNovice({ seed: i + 1, keys: i % 2 === 1 });
  let down = null;
  let wide = 0;
  for (let q = 0; q < 60 * 600; q++) {
    const c = s.core;
    const l = airportLocal(a, f.pos.x, f.pos.z);
    const lateral = l.cross * sign;
    const track = Math.atan2(c.vel.x, -c.vel.z) - course;
    const h = down ? {} : hand(1 / 60, { distance: sign * (threshold - l.along), height: f.pos.y - base - c.wheels.clearance, lateral, track: Math.atan2(Math.sin(track), Math.cos(track)), gamma: c.gamma });
    s.frame({ speedPreset: 'slow', turn: h.turn ?? 0, pitch: h.pitch ?? 0 });
    const hit = s.world.takeHit();
    if (hit) return `hits ${hit.kind} with its ${hit.part}, ${(hit.speed ?? 0).toFixed(0)} m/s`;
    down ??= s.events.find((e) => e.type === 'touchdown');
    if (down) wide = Math.max(wide, Math.abs(lateral));
    if (down && f.speed < 0.4) return down.kind !== 'runway' ? `down on ${down.kind}` : wide > (a.width ?? 45) / 2 + 5 ? `${wide.toFixed(0)} m beside the middle` : down.sink > 3 ? `down with ${down.sink.toFixed(1)} m/s` : null;
  }
  return 'never stood';
}

for (const [type, most] of [['fighter', 0], ['military', 1], ['airliner', 1]]) {
  const bad = [];
  let n = 0;
  for (const row of TEN) for (let i = 0; i < 3; i++) {
    if (type === 'airliner' && airportFrame(airportById(known.get(row[0]).id) ?? registerAirport(known.get(row[0]))).length < 1700) continue;
    n++;
    const why = land(row, i + 7 * row[0].charCodeAt(1), type);
    if (why) bad.push(`${row[0]} ${why}`);
  }
  check(`${type}: ten airports in up to 32 kt from the side, a beginner with the helper: on the runway and stopped there`, bad.length <= most, `${n - bad.length} of ${n}${bad.length ? `: ${bad.join('; ')}` : ''}`);
}
