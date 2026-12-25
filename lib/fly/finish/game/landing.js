import { clamp } from '../flight/core.js';
import { crossing, RULES } from './run.js';

/**
 * The rules of a landing. Three numbers say what it was: how softly the wheels met the runway, how far beside its
 * middle, how far from the box they were to meet it in. Each is worth a hundred points. Pure, like run.js: the wheels
 * are PHYSICS's (runtime.flightState events), the way in is a line like any other, its rings only show it.
 */
export const LANDING = Object.freeze({
  aimM: 300, // the box, from the landing threshold: where PHYSICS's helped path and the lamps beside the runway point
  sink: [0.3, 2.6], // m/s: full marks, and none
  cross: [0.5, 11], // m
  point: [12, 70, 2.2], // m: full marks; none at so much, plus so many times what this aircraft floats with nobody at the stick
  bounce: 20, // points a hop costs
  back: 45, // and a contact that had to be wound back
  medals: [['ace', 290], ['gold', 272], ['silver', 220], ['bronze', 150]], // whoever lines up and lets go has silver
  rollSec: 9, // after the wheels: then it is over, or sooner
  walk: 16, // m/s, once it is as slow as this
  waySec: 80, // the way in is flown from where an aircraft needs so long, or from its beginning
  hurry: [1.45, 1.2], // times the approach speed: at the start, and on average
  wind: [5, 1.5, 30], // kt across the runway: from here on a point and a half a knot, so many at most. A windy evening is worth more
  round: 4, // s in the air again after a touch: he has gone round, and nothing is judged
});
/** The box on the runway, half its length and half its width, m. */
export const BOX = Object.freeze([22.5, 4.5]);
const FT = 3.28084;
const KT = 1.943844;
const share = (v, full, none) => clamp((none - v) / (none - full), 0, 1);

/** Where a place p (course metres) is on a landing's runway: { crossM + right of its middle, alongM from the landing threshold, on }. */
export function onRunway({ at, heading, wide, length }, p) {
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
  const [dx, dz] = [p.x - at[0], p.z - at[2]];
  const crossM = dx * cos + dz * sin;
  const alongM = dx * sin - dz * cos;
  return { crossM, alongM, on: Math.abs(crossM) < wide / 2 && alongM > -2 && alongM < length };
}
/** touch: { sink m/s, crossM + right of the middle, alongM from the threshold }; floatM: see point. Returns { points: [sink, middle, box], sum }. */
export function judge({ sink, crossM, alongM }, floatM = 100) {
  const [near, room, times] = LANDING.point;
  const points = [
    share(sink, ...LANDING.sink),
    share(Math.abs(crossM), ...LANDING.cross),
    share(Math.abs(alongM - LANDING.aimM), near, near + room + times * Math.abs(floatM)),
  ].map((p) => Math.round(100 * p));
  return { points, sum: points[0] + points[1] + points[2] };
}
export const medalOf = (score) => LANDING.medals.find(([, least]) => score >= least)?.[0] ?? null;
/** The medal to land for after this score: { medal, score }, or null above ace. */
export const nextOf = (score) => { const [medal, least] = LANDING.medals.findLast(([, l]) => l > (score ?? -1)) ?? []; return medal ? { medal, score: least } : null; };

/** The wind across a runway, kt, + from the left. wind: the way the air moves, m/s, east and south. */
export const crossWind = ({ heading }, { x, z }) => (x * Math.cos(heading) + z * Math.sin(heading)) * KT;
const windPoints = (kt) => { const [from, a, most] = LANDING.wind; return Math.round(clamp(a * (Math.abs(kt) - from), 0, most)); };

/** What it was, as one reads it, in the units of the flight display. */
export function figures({ sink, crossM, alongM, windKt = 0 }) {
  const long = alongM - LANDING.aimM;
  const feet = (m) => String(Math.round(Math.abs(m) * FT));
  return [
    { label: 'Sink', value: String(5 * Math.round((sink * 60 * FT) / 5)), unit: 'ft/min' },
    { label: 'Beside the middle', value: feet(crossM), unit: Math.abs(crossM) * FT < 0.5 ? 'ft' : crossM < 0 ? 'ft left' : 'ft right' },
    { label: 'From the box', value: feet(long), unit: long < 0 ? 'ft short' : 'ft long' },
    ...(windPoints(windKt) ? [{ label: 'Wind across', value: String(Math.round(Math.abs(windKt))), unit: windKt > 0 ? 'kt from the left' : 'kt from the right' }] : []),
  ];
}

/** Where an aircraft with this approach speed (m/s) begins: { s, v }. A slow one begins nearer. */
export const wayIn = (line, approach) => ({ s: Math.max(60, line.length - LANDING.waySec * LANDING.hurry[1] * approach), v: LANDING.hurry[0] * approach });

/** One landing, with the face of a Run (run.js), so that the session, the marks and the display need not know which it is. */
export class Landing {
  /** gates: rings on the way in, the last one the box on the runway; floatM: this aircraft's; best: { score } or null. */
  constructor({ line, gates, floatM = 100, best = null }) {
    Object.assign(this, { line, gates, floatM, best });
    this.state = 'running'; // 'running' until the wheels have rolled, then 'finished'; 'left'
    this.next = 0;
    this.sec = this.misses = this.hits = this.clean = 0;
    this.marks = new Uint8Array(gates.length);
    this.splits = [];
    this.s = 0;
    this.away = 0;
    this.backs = 0;
    this.touched = null; // { sink, crossM, alongM, windKt, hops, on }
    this.rolled = this.aloft = 0;
    this.result = null;
  }
  get timeMs() { return null; }
  /** A contact on the way: the aircraft is being set back. */
  wait(sec) { this.sec += sec; }
  setBack() {
    this.backs++;
    if (!this.touched) return;
    this.touched = null;
    this.next = this.gates.length - 1;
    this.marks[this.next] = 0;
  }

  /** It begins on the way, at s: what lies behind that is nobody's. */
  join(s) {
    this.s = s;
    this.next = this.gates.findIndex((g) => g.s > s + 250);
  }

  /** The aircraft moved from a to b in dt. Returns events: { type: 'ring', i, off, clean } or { type: 'left' }. */
  step(a, b, dt) {
    const out = this.events ??= [];
    out.length = 0;
    if (!(dt > 0) || this.state !== 'running') return out;
    this.sec += dt;
    const box = this.gates.length - 1;
    for (let i = this.next; i < box; i++) {
      const x = crossing(this.gates[i], a, b);
      if (!x) continue;
      for (; this.next < i; this.next++) this.marks[this.next] = 3;
      this.next = i + 1;
      const inside = x.off <= RULES.touch;
      this.marks[i] = inside ? 1 : 3;
      if (inside) {
        this.hits++;
        out.push({ type: 'ring', i, off: Math.min(1, x.off), clean: x.off <= RULES.clean, splitMs: null, h: x.h, w: x.w });
      }
    }
    this.s = this.line.nearest(b, this.s, 400, 700);
    const p = this.line.at(this.s, probe);
    this.away = !this.touched && Math.hypot(p.x - b.x, p.z - b.z) > 3000 ? this.away + dt : 0;
    if (this.away > 5) { this.state = 'left'; out.push({ type: 'left' }); }
    return out;
  }

  /** The wheels met the ground. at: { sink, crossM, alongM, windKt }; on: this landing's runway. True for the first time, a hop is part of it. */
  touch(at, on) {
    if (this.state !== 'running') return false;
    if (this.touched) {
      this.touched.hops++;
      this.touched.sink = Math.max(this.touched.sink, at.sink);
      return false;
    }
    this.touched = { ...at, on, hops: 0 };
    this.rolled = this.aloft = 0;
    this.next = this.gates.length;
    this.marks[this.gates.length - 1] = on && Math.abs(at.alongM - LANDING.aimM) < BOX[0] && Math.abs(at.crossM) < BOX[1] + 3 ? 1 : 3;
    return true;
  }

  /** After the wheels. speed m/s over the ground, on: they still are on the runway, up: they have left it. Returns the result once it is over. */
  roll(dt, speed, on, up) {
    if (!this.touched || this.state !== 'running') return null;
    this.rolled += dt;
    this.aloft = up ? this.aloft + dt : 0;
    if (this.aloft > LANDING.round) { this.state = 'left'; return null; }
    if (!up) this.touched.on &&= on;
    if (up || this.rolled < 2.5 || (this.rolled < LANDING.rollSec && speed > LANDING.walk)) return null;
    const { points, sum } = judge(this.touched, this.floatM);
    const score = Math.max(0, sum + windPoints(this.touched.windKt ?? 0) - LANDING.bounce * this.touched.hops - LANDING.back * this.backs);
    const medal = this.touched.on ? medalOf(score) : null;
    this.state = 'finished';
    return (this.result = { ...this.touched, points, score, medal, backs: this.backs, better: !this.best || score > this.best.score, next: nextOf(Math.max(score, this.best?.score ?? 0)) });
  }
}
const probe = {};
