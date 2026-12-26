import { Vector3 } from 'three';
import { mercatorScale } from '../../coords.js';
import { hudModel } from '../screens/hud-model.js';
import { readAttitude, skyToCabin } from './attitude.js';
import { secondsToGround } from './living.js';

/** One reading of the aircraft a frame, for displays, HUD and moving parts alike. */
export const createReadings = () => ({
  pitch: 0, bank: 0, heading: 0, hdg: 0, trk: 0, kt: 0, gs: 0, ft: 0, agl: 0, vsFpm: 0, g: 1, mach: 0, spool: 0, throttle: 0, burner: 0, gear: 0, flap: 0, boards: 0, slip: 0,
  aoa: 0, time: 0, impact: Infinity, fpvX: 0, fpvY: 0, path: 0, track: 0, stickX: 0, stickY: 0, oat: 15, cabinKft: 0, east: 0, north: 0, range: 10, tick: 0, night: 0, dial: [1, 1, 1],
  mode: 'CRUISE', place: '', lat: '', lon: '', clock: '', wind: '', traffic: [], places: [],
});
const v = new Vector3();
const DEG = 180 / Math.PI;
const degrees = (x, plus, minus) => `${Math.abs(x).toFixed(2)}${x < 0 ? minus : plus}`;
let slow = 0;
/** A name in capitals and whole words, as many as fit: never "CHRIST THE R". */
export function short(name, most) {
  const words = name.toUpperCase().split(' ');
  while (words.length > 1 && (words.join(' ').length > most || /^(THE|OF|AND|AT|DE|DA|DO|DU|LA|LE|VON|&|-)$/.test(words.at(-1)))) words.pop();
  return words.join(' ').slice(0, most);
}

export function readAircraft(m, runtime, body, now) {
  const h = hudModel(runtime);
  const s = runtime.flightState;
  readAttitude(m, body);
  m.hdg = (((m.heading * DEG) % 360) + 360) % 360;
  m.kt = h.kt;
  m.ft = h.ft;
  m.agl = Math.max(0, h.aglFt);
  m.vsFpm = h.vsFpm;
  m.g = h.g;
  m.throttle = h.throttle;
  m.burner = h.burner;
  skyToCabin(v, v.fromArray(h.fpv), body);
  m.fpvX = Math.atan2(v.x, -v.z);
  m.fpvY = Math.atan2(v.y, Math.hypot(v.x, v.z));
  m.time = now / 1000;
  if (!s) return m;
  m.aoa = s.alpha ?? 0;
  m.impact = secondsToGround(s);
  m.path = s.gamma;
  m.track = s.track;
  m.trk = s.track * DEG;
  m.gs = Math.hypot(s.vel.x, s.vel.z) * 1.94384;
  m.mach = s.mach;
  m.spool = s.spool;
  m.gear = s.surf.gear;
  m.shake = Math.min(1, s.buffet + 0.3 * (s.turb || 0) + (s.grounded ? Math.min(0.3, s.tas / 160) : 0)); // what makes needles and fingers tremble
  m.slip = m.fpvX; // where the aircraft goes, beside where it points
  m.flap = Math.max(0, s.surf.flap);
  m.boards = Math.max(s.surf.brake, s.surf.spoiler);
  m.stickX = s.stick.x || runtime.pilot?.command?.turn || 0;
  m.stickY = s.stick.y || runtime.pilot?.command?.pitch || 0;
  m.oat = s.oat - 273.15;
  m.cabinKft = m.ft <= 8000 ? Math.max(0, m.ft / 1000) : Math.min(25, Math.max(8, (m.ft - 8000) / 2600 + 8)); // a fighter holds 8,000 ft, then lets the cabin rise
  if (now - slow < 200) return m;
  slow = now;
  m.tick++;
  const { pos } = s;
  const k = mercatorScale(runtime.flight.latDeg);
  m.east = pos.x / k;
  m.north = -pos.z / k;
  // Miles from the middle of the map to its rim; a tenth of slack keeps it from switching to and fro.
  m.range = [4, 10, 20].find((r, i) => i > 1 || s.agl < [750, 3500][i] * (m.range > r ? 0.9 : 1.1));
  const air = runtime.operations;
  m.mode = air?.lowSpeed ? air.phase.toUpperCase().slice(0, 9) : h.burner > 0.05 ? 'REHEAT' : 'CRUISE';
  m.place = short(runtime.nearestPoi?.split(' · ')[0] ?? '', 16);
  if (runtime.geo) { m.lat = degrees(runtime.geo.y, 'N', 'S'); m.lon = degrees(runtime.geo.x, 'E', 'W'); }
  m.clock = new Date(runtime.sun?.nowMs ?? Date.now()).toISOString().slice(11, 16) + 'Z';
  const { windX = 0, windZ = 0 } = runtime.sky ?? {};
  const w = Math.hypot(windX, windZ);
  m.wind = w < 0.5 ? 'WIND CALM' : `WIND ${String(Math.round((Math.atan2(-windX, windZ) * DEG + 360) % 360)).padStart(3, '0')}/${Math.round(w * 1.94384)}`;
  const near = m.range * 1852;
  m.traffic.length = 0;
  for (const t of runtime.traffic?.items ?? []) {
    const e = (t.rx - pos.x) / k;
    const n = (pos.z - t.rz) / k;
    if (Math.hypot(e, n) < near && m.traffic.length < 24) m.traffic.push({ e, n, dh: (t.ryd ?? t.ry ?? t.y ?? pos.y) - pos.y });
  }
  m.places.length = 0;
  for (const p of runtime.poiSlots ?? []) {
    if (!p.name || m.places.length > 4) continue;
    const e = (p.wx - pos.x) / k;
    const n = (pos.z - p.wz) / k;
    if (Math.hypot(e, n) < near) m.places.push({ e, n, name: short(p.name, 13) });
  }
  return m;
}
