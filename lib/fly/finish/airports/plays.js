import { Matrix4, Quaternion, Vector3 } from 'three';
import { airframeLayout } from '../../fleet-layout.js';
import { airframeSpec, familyForCode, FLEET_FAMILIES } from '../../fleet-types.js';
import { Cast } from './cast.js';
import { arrival, at, departure, lasts, pushed } from './track.js';

/**
 * Aircraft that come, are served and leave, at a few stands round the eye. Scenery with a quiet timetable of its own;
 * it keeps off the runway while the player or live traffic is there. The worker finds the ways (trips.js), track.js
 * times them; here every stand goes through: come, stay (docked, served, made ready), push, start, taxi, hold, off, empty.
 * Before somebody who comes in to land a few more wait in line for that runway (guests): hold, queue behind it, and off once it is free.
 */
const MOST = 5, REACH = 330, STOP = 62; // stands, m from the eye, m of the lane left behind the nose wheel after the push
const DOCK = 40, READY = 62; // s: from the stop until the bridge is closed, from the first cart that leaves until the push
const TYPES = { jumbo: ['B744'], wide: ['B77W', 'A359', 'B789'], mid: ['B763', 'B752'], narrow: ['A320', 'B738', 'A321'], regional: ['CRJ9', 'E75L'] };
const hash = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); }, ease = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
const m = new Matrix4(), q = new Quaternion(), v = new Vector3(), one = new Vector3(), UP = new Vector3(0, 1, 0), SIDE = new Vector3(1, 0, 0), tilt = new Quaternion();

/** What of an airframe the tracks want to know. */
function bodyOf(f, spec, scale) { const l = airframeLayout(f), nose = l.legs.find((g) => g.kind === 'nose')?.z ?? -l.len * 0.37, main = l.mainContacts[0]?.z ?? l.len * 0.04; return { nose: (-nose + spec.plugF) * scale, wheels: (main - nose + spec.plugF) * scale, high: l.groundOffset * scale + 0.02, tip: (l.len / 2 + nose) * scale }; }

class Play {
  constructor(host, trip, bridge, plan, guest = null) {
    Object.assign(this, { host, trip, bridge, guest, s: guest ?? host.d.stands[trip.stand], state: 'stay', since: 0, now: {}, back: 0 });
    const r = host.d.runways[trip.runway]; this.r = trip.end ? { a: r.b, ux: -r.ux, uz: -r.uz, y0: r.yb, y1: r.ya, len: r.len } : { a: r.a, ux: r.ux, uz: r.uz, y0: r.ya, y1: r.yb, len: r.len };
    if (guest) return;
    this.spots = host.apron.take(trip.stand); this.long = 200 + 120 * hash(this.s.x, this.s.z); this.turn = 0;
    if (plan) this.wear(plan.family, plan.spec, plan.scale, plan.row, plan.look);
    this.cast = new Cast(this, host.apron);
  }
  wear(family, spec, scale, row, look) { this.family = family; this.fit = { spec, scale, row, look }; this.body = bodyOf(FLEET_FAMILIES[family], spec, scale); this.ride = null; }
  /** The next guest: another type and colour of the stand's size. */
  dress() {
    const t = TYPES[this.s.cls] ?? TYPES.narrow, known = this.host.families(this.s.cls), code = t[Math.floor(hash(this.s.x + ++this.turn, 3) * t.length)], family = known.length ? known[this.turn % known.length] : familyForCode(code), f = FLEET_FAMILIES[family], spec = airframeSpec(family, { t: f.code ?? code }, `play:${this.trip.stand}:${this.turn}`), like = this.host.d.fleet[Math.floor(hash(this.s.z, this.turn) * this.host.d.fleet.length)];
    this.wear(family, spec, Math.min(spec.scale, (this.s.span + 2) / f.span), like?.row ?? 0, (like?.look ?? 0) + this.turn * 37);
  }
  go(state, now) { this.state = state; this.since = now; this.now.i = 0; }
  /** Seconds into the present ride. Who waited in line starts where it stood, and gently. */
  ridden(now) { const t = now - this.since; return this.back ? lasts(this.ride) - this.back + t - 6 * (1 - Math.exp(-t / 6)) : t; }
  /** Seconds the present ride takes. */
  get ends() { return this.ride ? lasts(this.ride) : 0; }
  /** Seconds in the stay at which the aircraft is pushed. */
  get stays() { return DOCK + this.long + READY; }

  step(now, free) {
    const t = now - this.since;
    if (this.state === 'empty') { if (t > this.long * 0.5 && free('land')) { this.dress(); this.ride = arrival(this.trip, this.r, this.body).rows; this.go('come', now); } }
    else if (this.state === 'come') { if (t >= lasts(this.ride)) this.go('stay', now); }
    else if (this.state === 'stay') { if (t >= this.stays) { const p = pushed(this.trip, this.body, STOP), d = departure(this.trip, this.r, this.body, STOP, p.heading); this.ways = { push: p.rows, taxi: d.taxi, off: d.off }; this.ride = p.rows; this.go('push', now); } }
    else if (this.state === 'push') { if (t >= lasts(this.ride)) this.go('start', now); }
    else if (this.state === 'start') { if (t > 26 && free('taxi')) { this.ride = this.ways.taxi; this.go('taxi', now); } }
    else if (this.state === 'taxi') { if (this.ridden(now) >= lasts(this.ride)) this.go('hold', now); }
    else if (this.state === 'queue') { if (this.next.state !== 'hold' && this.next.state !== 'taxi' && this.next.state !== 'queue' && now - this.next.since > 16) this.go('taxi', now); }
    else if (this.state === 'hold') { if (t > 5 && free('off', this.trip.runway)) { this.ride = this.ways.off; this.back = 0; this.go('off', now); } }
    else if (this.state === 'off' && t >= lasts(this.ride)) { this.family = null; this.go('empty', now); }
  }
  /** Where the aircraft is; null when there is none. */
  place(now) {
    if (this.state === 'empty' || this.family === null) return null; // the A320 is number 0
    const t = now - this.since, o = this.now;
    if (this.state === 'stay') { const { s, body } = this, back = body.tip + body.nose; o.x = s.x - s.ux * back; o.z = s.z - s.uz * back; o.y = s.y + body.high; o.heading = Math.atan2(s.uz, s.ux); o.pitch = 0; o.speed = 0; o.spoil = 0; return o; }
    at(this.ride, this.state === 'start' || this.state === 'hold' ? 1e9 : this.state === 'queue' ? lasts(this.ride) - this.back : this.state === 'taxi' ? this.ridden(now) : t, o);
    if (this.state === 'hold' || this.state === 'queue') o.speed = 0;
    return o;
  }
  get engines() { const t = this.host.now - this.since; return this.state === 'stay' ? t < 9 : this.state === 'push' ? t > 25 : this.state !== 'empty'; }
}

export class Plays {
  /** ask(stand, runway, end): a promise of a trip. actors(family): the drawn aircraft of one type (fleet.js actorMesh) or null while it loads, actors.each(f) for all. still(plan, on): the parked one of the plan, shade(plan, k): its night shadow. families(cls): types already drawn here for stands of a size. */
  constructor({ d, apron, ask, actors, still, families, shade }) { Object.assign(this, { d, apron, ask, actors, still, families, shade, plays: [], asked: false, now: 0, lamps: [], heard: [] }); }

  /** Which runway is in use: into the wind, and rather one that can be watched. wind: m/s toward x, z. */
  runway(wind, seen) { let best = null; this.d.runways.forEach((r, k) => { if (r.len < 1500) return; for (const end of [0, 1]) { const head = (end ? 1 : -1) * (wind[0] * r.ux + wind[1] * r.uz), score = head + (k === seen ? 4 : 0) + r.len / 1500; if (!best || score > best[0]) best = [score, k, end]; } }); return best; }
  async begin(x, z, wind, now) {
    this.asked = [x, z]; const rw = this.runway(wind, this.d.balcony?.runway); if (!rw) return;
    const look = this.d.balcony, near = this.d.bridges.map((b) => { const s = this.d.stands[b.stand], dx = s.x - x, dz = s.z - z, l = Math.hypot(dx, dz); return { b, l, seen: look && Math.hypot(look.x - x, look.z - z) < 60 ? (dx * look.nx + dz * look.nz) / l : 1 }; }).filter((q) => q.l < REACH && q.seen > 0.25).sort((p, r) => p.l - r.l);
    for (const { b } of near) {
      const n = this.plays.filter((o) => !o.guest).length; if (n >= MOST || this.gone) break;
      const trip = await this.ask(b.stand, rw[1], rw[2]); if (!trip || this.gone) continue;
      const plan = this.d.fleet.find((p) => p.stand === b.stand), p = new Play(this, trip, b, plan), t = this.now || now;
      if (plan) this.still(plan, false);
      // What one meets on coming in: the nearest about to leave, a neighbour (a free stand, or the second one) waiting for somebody on the glide path, the others at work.
      const waits = !plan || (n === 1 && !this.plays.some((o) => o.state === 'empty')); p.plan = waits ? null : plan; if (plan && waits) this.shade(plan, 0);
      if (waits) { p.go('empty', t - (this.plays.some((o) => o.state === 'empty') ? 0 : p.long)); } else p.go('stay', t - (n === 0 ? p.stays - 95 : p.stays * (0.15 + 0.5 * hash(b.stand, 1))));
      this.plays.push(p);
    }
  }
  /** Somebody comes in to land on that runway: up to three wait in line for it, before its end where one also takes off. */
  async greet(runway, end) {
    const key = `${runway}/${end}`; if (this.met?.key === key && (this.now - this.met.at < 120 || this.plays.some((p) => p.guest))) return; // who comes round again meets the next ones
    this.met = { key, at: this.now }; const { d } = this, r = d.runways[runway], foot = end ? r.b : r.a, far = (b) => Math.hypot(d.stands[b.stand].x - foot[0], d.stands[b.stand].z - foot[1]);
    let trip = null; for (const b of [...d.bridges].sort((p, q) => far(p) - far(q)).slice(0, 8)) if ((trip = await this.ask(b.stand, runway, end)) || this.gone) break;
    if (!trip || this.gone) return;
    this.plays = this.plays.filter((p) => !p.guest || p.state === 'off');
    const many = new Map(); for (const p of d.fleet) { const c = d.stands[p.stand].cls; if (TYPES[c]) many.set(c, (many.get(c) ?? 0) + 1); }
    const all = [...many.values()].reduce((n, v) => n + v, 0), sizes = [...many].filter(([, n]) => n > all * 0.12).sort((p, q) => q[1] - p[1]).map(([c]) => c), step = sizes.length > 3 ? 2 : 1; let last = null, tail = null; // what one mostly sees here
    for (let i = 0; i < (d.rank === 'major' ? 3 : 1); i++) {
      const g = new Play(this, trip, null, null, { ...d.stands[trip.stand], cls: sizes[(i * step) % (sizes.length || 1)] ?? 'narrow', span: 99 }); g.turn = i + runway; g.dress();
      const w = departure(trip, g.r, g.body, STOP, pushed(trip, g.body, STOP).heading), whole = lasts(w.taxi), half = g.body.tip + g.body.nose, o = {}; g.ways = w; g.ride = w.taxi;
      let t = whole - (last?.back ?? 0); if (last) for (; t > 0; t -= 0.5) { at(g.ride, t, o); if (Math.hypot(o.x - tail.x, o.z - tail.z) > tail.half + half + 28) break; }
      if (t <= 0) break; // the way is too short for one more
      at(g.ride, t, o); tail = { x: o.x, z: o.z, half }; g.back = whole - t; g.next = last; g.go(last ? 'queue' : 'hold', this.now); this.plays.push(g); last = g;
    }
  }
  /** quiet: nobody but scenery is on or near the runways; clear(runway): nobody is on that one or before it. */
  update({ x, z, now, wind, quiet, clear = () => false }) {
    this.now = now; if (!this.asked || (Math.hypot(x - this.asked[0], z - this.asked[1]) > 250 && !this.plays.some((p) => !p.guest))) this.begin(x, z, wind, now).catch((e) => console.warn('[airports]', e));
    this.plays = this.plays.filter((p) => !p.guest || p.state !== 'empty');
    const on = this.plays, flying = () => on.some((p) => (p.state === 'come' && now - p.since < 118) || p.state === 'off');
    const free = (what, runway) => (what === 'taxi' ? !on.some((p) => p.state === 'taxi' && now - p.since < 60) && !on.some((p) => p.state === 'come' && lasts(p.ride) - (now - p.since) < 90) : what === 'land' ? quiet && !flying() && !on.some((p) => p.state === 'come' || p.state === 'push') : (quiet || clear(runway)) && !flying());
    const seats = new Map(); this.lamps.length = this.heard.length = 0;
    for (const p of on) {
      p.step(now, free);
      const o = p.place(now); if (!o) continue;
      if (p.engines) this.heard.push({ hex: `play:${p.trip.stand}:${p.turn}`, x: o.x, y: o.y, z: o.z, vx: Math.cos(o.heading) * o.speed, vz: Math.sin(o.heading) * o.speed, phase: p.state === 'off' ? (o.y > p.r.y0 + p.body.high + 3 ? 'climb-out' : 'runway') : p.state === 'come' && o.speed > 14 ? (o.y > p.r.y0 + p.body.high + 3 ? 'final' : 'runway') : o.speed > 0.5 ? 'taxi' : 'parked' });
      const mesh = this.actors(p.family); if (!mesh) continue;
      const i = seats.get(mesh) ?? 0; seats.set(mesh, i + 1); if (i >= mesh.userData.room) continue;
      q.setFromAxisAngle(UP, Math.atan2(-Math.cos(o.heading), -Math.sin(o.heading))); if (o.pitch) q.multiply(tilt.setFromAxisAngle(SIDE, o.pitch)); m.compose(v.set(o.x, o.y, o.z), q, one.setScalar(p.fit.scale)); mesh.setMatrixAt(i, m); mesh.instanceMatrix.needsUpdate = true;
      const air = p.state === 'come' ? ease(70, 40, now - p.since) : 0, A = mesh.geometry.attributes.aFleetA, B = mesh.geometry.attributes.aFleetB, flap = p.state === 'come' ? 1 - ease(120, 170, now - p.since) : p.state === 'taxi' || p.state === 'hold' ? ease(5, 30, p.state === 'hold' ? 99 : now - p.since) * 0.5 : p.state === 'off' ? 0.5 : 0;
      A.setXYZW(i, p.state === 'off' ? 1 - ease(4, 9, o.y - p.body.high - p.r.y0) : 1, flap, o.spoil, air > 0 || p.state === 'off' ? 0.12 + 0.6 * Math.max(air, ease(2, 20, o.y - p.r.y0 - p.body.high)) : 0.12); A.needsUpdate = true;
      const key = `${p.fit.row}/${p.fit.look}/${p.fit.spec.variant}`; if (mesh.userData.keys[i] !== key) { mesh.userData.keys[i] = key; B.setXYZW(i, p.fit.row + 256 * (p.fit.spec.variant & 255), p.fit.look, p.fit.spec.plugF, p.fit.spec.plugA); B.needsUpdate = true; }
      const foot = p.state === 'come' || p.state === 'off' ? p.r.y0 + (p.r.y1 - p.r.y0) * Math.min(1, Math.max(0, ((o.x - p.r.a[0]) * p.r.ux + (o.z - p.r.a[1]) * p.r.uz) / p.r.len)) : o.y - p.body.high; // the ground its lamps shine on
      this.lamps.push({ m: m.clone(), foot, k: (p.trip.stand * 0.37 + p.turn * 0.31) % 1, family: p.family, engines: p.engines, land: p.state === 'come' ? o.speed > 14 : p.state === 'off', taxi: (o.speed > 0.5 && p.state !== 'push') || p.state === 'hold', strobe: p.state === 'off' || (p.state === 'come' && o.speed > 14) });
    }
    this.actors.each((mesh) => { mesh.count = seats.get(mesh) ?? 0; mesh.visible = mesh.count > 0; });
    for (const p of on) { p.cast?.update(now); if (p.plan) this.shade(p.plan, p.state === 'stay' ? ease(0, 5, now - p.since) : p.state === 'push' ? 1 - ease(0, 5, now - p.since) : 0); }
  }
  dispose() { this.gone = true; for (const p of this.plays.filter((q) => !q.guest)) { p.cast.dispose(); const plan = this.d.fleet.find((f) => f.stand === p.trip.stand); if (plan) { this.still(plan, true); this.shade(plan, 1); } this.apron.give(p.trip.stand); } this.plays = []; }
}
